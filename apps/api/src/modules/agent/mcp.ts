/**
 * MCP server over Streamable HTTP (stateless, JSON responses) at POST /mcp.
 * Any MCP client can connect with a personal access token:
 *   claude mcp add --transport http ledger https://<host>/mcp --header "Authorization: Bearer ldg_pat_…"
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { TOOLS, inputJsonSchema, runTool } from './tools.js';

const INSTRUCTIONS = `Ledger is the user's personal finance tracker. These read-only tools return their own accounts, transactions, budgets and analysis.
Start with get_financial_overview for general questions. Amounts are in major currency units (e.g. naira) in the user's base currency.
Quote numbers from tool results rather than estimating them, and name the period you are describing.`;

/** A fresh server per request: stateless mode keeps horizontal scaling trivial. */
export function createMcpServer(userId: string) {
  const server = new Server({ name: 'ledger', version: '1.0.0' }, { capabilities: { tools: {} }, instructions: INSTRUCTIONS });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS.map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema: inputJsonSchema(t) as { type: 'object'; [k: string]: unknown },
      annotations: { readOnlyHint: true, openWorldHint: false },
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const result = await runTool({ userId }, request.params.name, request.params.arguments ?? {});
    if (!result.ok) return { isError: true, content: [{ type: 'text' as const, text: result.error }] };
    return {
      content: [{ type: 'text' as const, text: JSON.stringify(result.data) }],
      structuredContent: result.data as Record<string, unknown>,
    };
  });

  return server;
}

export async function mcpRoutes(app: FastifyInstance) {
  const rateLimit = { max: 120, timeWindow: '1 minute', keyGenerator: (req: FastifyRequest) => req.headers.authorization ?? req.ip };

  app.post('/', { preHandler: app.authenticateAgent, config: { rateLimit } }, async (req, reply) => {
    const server = createMcpServer(req.userId);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    reply.hijack(); // the transport writes the raw response itself
    reply.raw.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req.raw, reply.raw, req.body);
  });

  // Stateless server: no server-initiated streams or sessions to resume or end.
  const notAllowed = async (_req: FastifyRequest, reply: import('fastify').FastifyReply) =>
    reply.code(405).header('allow', 'POST').send({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
  app.get('/', notAllowed);
  app.delete('/', notAllowed);
}
