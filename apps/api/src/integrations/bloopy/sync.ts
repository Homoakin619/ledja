/**
 * Provisions Ledger's tools on a Bloopy agent through Bloopy's admin API.
 *
 * Planning is a pure function (tested); applying is a thin HTTP layer. It only
 * ever touches tools it manages (Ledger tool names / Ledger tool routes), merges
 * secrets, and unions customerRefFields — so it is safe on a tenant shared with
 * other integrations (e.g. Carepak's `mobile_number`).
 */
import { bloopyToolDefinitions, DEFAULT_KEY_SECRET, DEFAULT_REF_FIELD } from '../../modules/agent/bloopy-toolkit.js';

export type DesiredTool = ReturnType<typeof bloopyToolDefinitions>[number];

export interface ExistingTool {
  _id?: string;
  id?: string;
  name: string;
  description?: string;
  inputSchema?: unknown;
  active?: boolean;
  http?: { url?: string; path?: string; method?: string; headers?: Record<string, string> } | null;
}

export interface SyncPlan {
  create: DesiredTool[];
  update: { id: string; name: string; patch: Partial<DesiredTool>; changed: string[] }[];
  deactivate: { id: string; name: string }[];
  unchanged: string[];
  refFields: { before: string[]; after: string[] };
  enableFreeformTools: boolean;
}

/** Key-order-independent JSON, so schema comparisons don't flap. */
const stable = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(stable).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(v);

const toolId = (t: ExistingTool) => String(t._id ?? t.id);
const isManagedRoute = (t: ExistingTool) => Boolean(t.http?.path?.startsWith('/agent/v1/users/{{') || t.http?.path?.startsWith('/agent/v1/tools/'));

export function planSync(input: {
  existingTools: ExistingTool[];
  desired: DesiredTool[];
  existingRefFields: string[];
  refField?: string;
  agentAllowsFreeformTools: boolean;
}): SyncPlan {
  const refField = input.refField ?? DEFAULT_REF_FIELD;
  const byName = new Map(input.existingTools.map((t) => [t.name, t]));
  const desiredNames = new Set(input.desired.map((d) => d.name));
  const plan: SyncPlan = {
    create: [],
    update: [],
    deactivate: [],
    unchanged: [],
    refFields: { before: input.existingRefFields, after: [...new Set([...input.existingRefFields, refField])] },
    enableFreeformTools: !input.agentAllowsFreeformTools,
  };

  for (const d of input.desired) {
    const e = byName.get(d.name);
    if (!e) {
      plan.create.push(d);
      continue;
    }
    const changed: string[] = [];
    if ((e.description ?? '') !== d.description) changed.push('description');
    if (stable(e.inputSchema ?? {}) !== stable(d.inputSchema)) changed.push('inputSchema');
    const eh = e.http ?? {};
    if (eh.url !== d.http.url || eh.path !== d.http.path || (eh.method ?? '').toUpperCase() !== d.http.method || stable(eh.headers ?? {}) !== stable(d.http.headers)) changed.push('http');
    if (e.active === false) changed.push('active');
    if (changed.length) {
      plan.update.push({ id: toolId(e), name: d.name, changed, patch: { description: d.description, inputSchema: d.inputSchema, http: d.http, active: true } });
    } else plan.unchanged.push(d.name);
  }

  // Ledger routes that no longer exist in the registry are switched off, never deleted.
  for (const e of input.existingTools) {
    if (!desiredNames.has(e.name) && isManagedRoute(e) && e.active !== false) plan.deactivate.push({ id: toolId(e), name: e.name });
  }
  return plan;
}

export const planHasChanges = (p: SyncPlan, secretToSet: boolean) =>
  p.create.length + p.update.length + p.deactivate.length > 0 ||
  p.refFields.after.length !== p.refFields.before.length ||
  p.enableFreeformTools ||
  secretToSet;

/** Minimal client for the Bloopy admin endpoints the sync needs (staff JWT). */
export class BloopyAdminClient {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl.replace(/\/+$/, '')}${path}`, {
      method,
      headers: { authorization: `Bearer ${this.token}`, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    const data = (await res.json().catch(() => ({}))) as T & { message?: unknown };
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${JSON.stringify(data.message ?? data)}`);
    return data;
  }

  getAgent = (agentId: string) => this.call<{ _id: string; tenantId: string; name?: string; allowFreeformTools?: boolean }>('GET', `/admin/agents/${agentId}`);
  listTools = async (agentId: string) => (await this.call<{ data: ExistingTool[] }>('GET', `/admin/agents/${agentId}/tools`)).data;
  createTool = (agentId: string, tenantId: string, tool: DesiredTool) => this.call('POST', `/admin/agents/${agentId}/tools`, { tenantId, ...tool });
  updateTool = (agentId: string, id: string, patch: Record<string, unknown>) => this.call('PATCH', `/admin/agents/${agentId}/tools/${id}`, patch);
  getRefFields = async (tenantId: string) => (await this.call<{ data: { customerRefFields: string[] } }>('GET', `/admin/tools/context?tenantId=${encodeURIComponent(tenantId)}`)).data.customerRefFields ?? [];
  setRefFields = (tenantId: string, customerRefFields: string[]) => this.call('PUT', '/admin/tools/context', { tenantId, customerRefFields });
  /** Merges: other keys on the tenant are untouched. */
  mergeSecrets = (tenantId: string, secrets: Record<string, string>) => this.call('PUT', '/admin/tools/secrets', { tenantId, secrets });
  enableFreeformTools = (agentId: string) => this.call('PATCH', `/admin/agents/${agentId}`, { allowFreeformTools: true });
  setIdentity = (agentId: string, body: { identity: Record<string, unknown>; businessInstructions: Record<string, unknown> }) =>
    this.call('PATCH', `/admin/agents/${agentId}`, body);
  setInstructions = (agentId: string, body: Record<string, unknown>) => this.call('PATCH', `/admin/agents/${agentId}/instructions`, body);
  publish = (agentId: string) => this.call('POST', `/admin/agents/${agentId}/publish`);
}

export interface SyncOptions {
  admin: BloopyAdminClient;
  agentId: string;
  publicUrl: string;
  toolsApiKey?: string;
  refField?: string;
  keySecret?: string;
  apply: boolean;
  log: (line: string) => void;
}

export async function syncBloopy(o: SyncOptions) {
  const refField = o.refField ?? DEFAULT_REF_FIELD;
  const keySecret = o.keySecret ?? DEFAULT_KEY_SECRET;
  const agent = await o.admin.getAgent(o.agentId);
  const tenantId = String(agent.tenantId);
  const desired = bloopyToolDefinitions({ publicUrl: o.publicUrl, refField, keySecret });
  const plan = planSync({
    existingTools: await o.admin.listTools(o.agentId),
    desired,
    existingRefFields: await o.admin.getRefFields(tenantId),
    refField,
    agentAllowsFreeformTools: Boolean(agent.allowFreeformTools),
  });

  o.log(`Agent ${agent.name ?? o.agentId} (tenant ${tenantId}) · tools → ${o.publicUrl}`);
  plan.create.forEach((t) => o.log(`  + create   ${t.name}`));
  plan.update.forEach((t) => o.log(`  ~ update   ${t.name} (${t.changed.join(', ')})`));
  plan.deactivate.forEach((t) => o.log(`  - disable  ${t.name} (no longer in Ledger)`));
  if (plan.unchanged.length) o.log(`  = unchanged ${plan.unchanged.length} tool(s)`);
  o.log(`  customerRefFields: [${plan.refFields.before.join(', ')}] → [${plan.refFields.after.join(', ')}]`);
  if (plan.enableFreeformTools) o.log('  ~ enable freeform tool calling on the agent');
  o.log(o.toolsApiKey ? `  ~ store tenant secret ${keySecret} (merge; other secrets untouched)` : `  ! AGENT_TOOLS_API_KEY not set: tools will fail until secret ${keySecret} is stored`);

  if (!o.apply) {
    o.log(planHasChanges(plan, Boolean(o.toolsApiKey)) ? '\nDry run. Re-run with --apply to make these changes.' : '\nEverything is already in sync.');
    return plan;
  }

  for (const t of plan.create) await o.admin.createTool(o.agentId, tenantId, t);
  for (const t of plan.update) await o.admin.updateTool(o.agentId, t.id, t.patch);
  for (const t of plan.deactivate) await o.admin.updateTool(o.agentId, t.id, { active: false });
  if (plan.refFields.after.length !== plan.refFields.before.length) await o.admin.setRefFields(tenantId, plan.refFields.after);
  if (o.toolsApiKey) await o.admin.mergeSecrets(tenantId, { [keySecret]: o.toolsApiKey });
  if (plan.enableFreeformTools) await o.admin.enableFreeformTools(o.agentId);
  o.log('\nApplied.');
  return plan;
}
