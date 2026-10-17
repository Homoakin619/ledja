#!/usr/bin/env node
/**
 * stdio MCP bridge for clients that launch local servers (e.g. Claude Desktop).
 * It holds no data and no database access: it forwards to a running Ledger API
 * using a personal access token.
 *
 *   LEDGER_URL=https://ledger.example.com LEDGER_TOKEN=ldg_pat_… node dist/mcp/stdio.js
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const base = (process.env.LEDGER_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const token = process.env.LEDGER_TOKEN ?? '';
if (!token.startsWith('ldg_pat_')) {
  // stdout is the protocol channel; diagnostics go to stderr.
  console.error('Set LEDGER_TOKEN to a Ledger personal access token (Settings → API & AI access).');
  process.exit(1);
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${base}/api/tools${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init?.headers },
  });
  const body = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (res.status === 401) throw new Error('Ledger rejected the access token (revoked or expired).');
  if (!res.ok && res.status !== 404) throw new Error(body.message ?? `Ledger API error ${res.status}`);
  return body;
}

interface RemoteTool {
  name: string;
  title: string;
  description: string;
  inputSchema: { type: 'object'; [k: string]: unknown };
}

const server = new Server(
  { name: 'ledger', version: '1.0.0' },
  { capabilities: { tools: {} }, instructions: "Read-only access to the user's Ledger finances: accounts, transactions, budgets and analysis." },
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  const { tools } = await call<{ tools: RemoteTool[] }>('');
  return { tools: tools.map((t) => ({ ...t, annotations: { readOnlyHint: true, openWorldHint: false } })) };
});

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  try {
    const r = await call<{ ok: boolean; data?: unknown; error?: string }>(`/${encodeURIComponent(req.params.name)}`, {
      method: 'POST',
      body: JSON.stringify(req.params.arguments ?? {}),
    });
    if (!r.ok) return { isError: true, content: [{ type: 'text' as const, text: r.error ?? 'Tool failed' }] };
    return { content: [{ type: 'text' as const, text: JSON.stringify(r.data) }], structuredContent: r.data as Record<string, unknown> };
  } catch (e) {
    return { isError: true, content: [{ type: 'text' as const, text: (e as Error).message }] };
  }
});

await server.connect(new StdioServerTransport());
