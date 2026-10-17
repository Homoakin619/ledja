/**
 * Generates Bloopy tool definitions from Ledger's tool registry, so the external
 * agent platform always offers exactly the tools Ledger implements.
 */
import { TOOLS, inputJsonSchema } from './tools.js';

export interface BloopyToolkitOptions {
  /** Public base URL of the Ledger API that Bloopy will call. */
  publicUrl: string;
  /** Placeholder Bloopy fills from the conversation's customerRef. */
  refField?: string;
  /** Name of the tenant secret holding Ledger's AGENT_TOOLS_API_KEY. */
  keySecret?: string;
}

export const DEFAULT_REF_FIELD = 'ledger_user_ref';
export const DEFAULT_KEY_SECRET = 'LEDGER_TOOLS_API_KEY';

type JsonSchema = { type?: string; description?: string; properties?: Record<string, JsonSchema>; required?: string[]; enum?: unknown[] };

/** Bloopy's `parameters` map (the admin UI's view); the full JSON Schema travels in `inputSchema`. */
function parametersFrom(schema: JsonSchema) {
  const required = new Set(schema.required ?? []);
  return Object.fromEntries(
    Object.entries(schema.properties ?? {}).map(([name, p]) => {
      const choices = p.enum ? ` One of: ${p.enum.join(', ')}.` : '';
      return [name, { type: p.type ?? 'string', description: `${p.description ?? ''}${choices}`.trim(), required: required.has(name) }];
    }),
  );
}

/** Payloads for `POST /admin/agents/:agentId/tools` (minus tenantId), one per Ledger tool. */
export function bloopyToolDefinitions({ publicUrl, refField = DEFAULT_REF_FIELD, keySecret = DEFAULT_KEY_SECRET }: BloopyToolkitOptions) {
  const url = publicUrl.replace(/\/+$/, '');
  return TOOLS.map((tool) => {
    const inputSchema = inputJsonSchema(tool) as JsonSchema;
    return {
      name: tool.name,
      description: tool.description,
      riskLevel: 'low' as const,
      permissions: [] as string[],
      confirmationRequired: false,
      idempotent: false,
      active: true,
      inputSchema,
      http: {
        url,
        path: `/agent/v1/tools/${tool.name}`,
        method: 'POST' as const,
        parameters: parametersFrom(inputSchema),
        // The user is identified from the conversation's customerRef, which the model cannot set.
        // A header (not the path) because Bloopy doesn't URL-encode placeholders and emails belong out of URLs.
        headers: { 'x-api-key': `{{${keySecret}}}`, 'x-ledger-user': `{{${refField}}}`, 'content-type': 'application/json' },
        // No body template: Bloopy sends the model's arguments as the JSON body.
        body: null,
      },
    };
  });
}

/** Parameters left out of the import file: Ledger's defaults are right and every imported parameter becomes mandatory. */
const IMPORT_OMIT = new Set(['page', 'pageSize']);

/** How the model says "no filter" for each optional parameter once import makes it mandatory. */
const NOT_SET_HINTS: Record<string, string> = {
  month: 'Send "any" for the current month.',
  query: 'Send "any" to match everything.',
  account: 'Send "any" for all accounts.',
  category: 'Send "any" for all categories.',
  direction: 'Send "any" for money in and out.',
  from: 'Send "any" for no start date.',
  to: 'Send "any" for no end date.',
  minAmount: 'Send 0 for no minimum.',
  maxAmount: 'Send 0 for no maximum.',
};

type PropSchema = JsonSchema & { default?: unknown };

function importParameter(name: string, p: PropSchema, required: boolean) {
  const parts = [p.description ?? name];
  if (p.enum) parts.push(`One of: ${p.enum.join(', ')}.`);
  if (!required) {
    if (p.default !== undefined) parts.push(`Use "${String(p.default)}" unless the question needs otherwise.`);
    else parts.push(NOT_SET_HINTS[name] ?? (p.type === 'number' ? 'Send 0 if not needed.' : 'Send "any" if not needed.'));
  }
  return { type: p.type === 'number' || p.type === 'integer' ? 'number' : 'string', description: parts.join(' '), required: true };
}

/**
 * Toolkit export for Bloopy's admin-UI import (`sample_toolkit.json` shape).
 * Import forces every parameter to required and treats "" as missing, so optional
 * filters carry explicit "no filter" values ("any", 0) that Ledger's /agent/v1
 * routes translate back to "not set" (see dropNotSetArgs).
 */
export function bloopyToolkitExport(options: BloopyToolkitOptions) {
  return {
    identifier: 'ledger',
    config: bloopyToolDefinitions(options).map((t) => {
      const schema = t.inputSchema as { properties?: Record<string, PropSchema>; required?: string[] };
      const required = new Set(schema.required ?? []);
      const parameters = Object.fromEntries(
        Object.entries(schema.properties ?? {})
          .filter(([name]) => !IMPORT_OMIT.has(name))
          .map(([name, p]) => [name, importParameter(name, p, required.has(name))]),
      );
      return { id: null, name: t.name, description: t.description, url: t.http.url, path: t.http.path, method: t.http.method, parameters, headers: t.http.headers, body: null };
    }),
    // The import DTO expects a string here (Bloopy's encrypted blob); secrets are set separately.
    secrets: '',
  };
}
