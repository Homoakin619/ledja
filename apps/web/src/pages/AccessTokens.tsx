import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, KeyRound, Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, ConfirmDialog, Empty, ErrorNote, Field, IconButton, Input, Modal, Segmented, Select, useToast } from '../components/ui';
import { api } from '../lib/api';
import type { ApiTokenInfo } from '../lib/types';

function CopyBlock({ label, value }: { label?: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the text is still selectable */
    }
  };
  return (
    <div>
      {label && <p className="mb-1 text-[13px] font-medium text-ink-2">{label}</p>}
      <div className="relative">
        <pre className="overflow-x-auto rounded-lg bg-surface-2 p-3 pr-11 font-mono text-[12px] leading-relaxed whitespace-pre text-ink">{value}</pre>
        <IconButton label={copied ? 'Copied' : 'Copy'} onClick={() => void copy()} className="absolute top-1.5 right-1.5">
          {copied ? <Check className="size-4 text-good" /> : <Copy className="size-4" />}
        </IconButton>
      </div>
    </div>
  );
}

const ago = (iso: string | null) => {
  if (!iso) return 'Never used';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 2) return 'Used just now';
  if (mins < 60) return `Used ${mins} min ago`;
  if (mins < 1440) return `Used ${Math.round(mins / 60)} h ago`;
  return `Used ${new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
};

type Client = 'claude-code' | 'claude-desktop' | 'http';

export function AccessTokens() {
  const qc = useQueryClient();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('Claude Desktop');
  const [expiry, setExpiry] = useState('90');
  const [fresh, setFresh] = useState<{ name: string; token: string } | null>(null);
  const [revoking, setRevoking] = useState<ApiTokenInfo | null>(null);
  const [client, setClient] = useState<Client>('claude-code');

  const tokens = useQuery({ queryKey: ['tokens'], queryFn: () => api<{ tokens: ApiTokenInfo[] }>('/tokens').then((r) => r.tokens) });
  const create = useMutation({
    mutationFn: () => api<{ token: string; name: string }>('/tokens', { method: 'POST', body: { name, expiresInDays: expiry === 'never' ? null : Number(expiry) } }),
    onSuccess: (r) => {
      setFresh({ name: r.name, token: r.token });
      setCreating(false);
      void qc.invalidateQueries({ queryKey: ['tokens'] });
    },
  });
  const revoke = async () => {
    if (!revoking) return;
    await api(`/tokens/${revoking.id}`, { method: 'DELETE' });
    setRevoking(null);
    void qc.invalidateQueries({ queryKey: ['tokens'] });
    toast({ message: 'Token revoked. Anything using it has lost access.' });
  };

  const origin = window.location.origin;
  const token = fresh?.token ?? 'ldg_pat_YOUR_TOKEN';
  const snippets: Record<Client, { label: string; value: string }[]> = {
    'claude-code': [{ label: 'Run in your terminal', value: `claude mcp add --transport http ledger ${origin}/mcp \\\n  --header "Authorization: Bearer ${token}"` }],
    'claude-desktop': [
      { label: 'Build the bridge once (in the finance-tracker folder)', value: 'npm run build --workspace=@ledger/api' },
      {
        label: 'Add to claude_desktop_config.json',
        value: JSON.stringify(
          { mcpServers: { ledger: { command: 'node', args: ['/path/to/finance-tracker/apps/api/dist/mcp/stdio.js'], env: { LEDGER_URL: origin, LEDGER_TOKEN: token } } } },
          null,
          2,
        ),
      },
    ],
    http: [
      { label: 'List tools (JSON Schema inputs, ready for function calling)', value: `curl ${origin}/api/tools \\\n  -H "Authorization: Bearer ${token}"` },
      { label: 'Call a tool', value: `curl -X POST ${origin}/api/tools/get_financial_overview \\\n  -H "Authorization: Bearer ${token}" \\\n  -H "content-type: application/json" -d '{"period":"month"}'` },
      { label: 'Or speak MCP (Streamable HTTP) directly', value: `${origin}/mcp` },
    ],
  };

  return (
    <div className="grid max-w-3xl gap-6">
      <Card
        title="Access tokens"
        subtitle="Let AI agents and MCP clients read your finances. Tokens are read-only: they can't move money, edit data, or sign in to this app."
        action={<Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>New token</Button>}
      >
        {fresh && (
          <div className="mb-4 rounded-xl bg-good/10 p-4">
            <p className="flex items-center gap-2 text-sm font-medium text-good-text">
              <ShieldCheck className="size-4" /> Copy your “{fresh.name}” token now. You won't see it again.
            </p>
            <div className="mt-3">
              <CopyBlock value={fresh.token} />
            </div>
          </div>
        )}
        {tokens.isLoading ? null : !tokens.data?.length ? (
          <Empty icon={<KeyRound className="size-7" />} title="No tokens yet" body="Create one for each app you connect, so you can revoke them separately." />
        ) : (
          <ul className="-my-2 divide-y divide-line">
            {tokens.data.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2.5">
                <KeyRound className="size-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{t.name}</p>
                  <p className="text-xs text-muted">
                    <span className="font-mono">{t.prefix}…</span> · {ago(t.lastUsedAt)} · {t.expiresAt ? `expires ${new Date(t.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'no expiry'}
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setRevoking(t)}>Revoke</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Connect an agent" subtitle={fresh ? 'Your new token is already filled in below.' : 'Create a token, then paste one of these.'}>
        <div className="mb-4 overflow-x-auto">
          <Segmented
            value={client}
            onChange={setClient}
            options={[
              { value: 'claude-code', label: 'Claude Code' },
              { value: 'claude-desktop', label: 'Claude Desktop' },
              { value: 'http', label: 'Any agent (HTTP)' },
            ]}
          />
        </div>
        <div className="space-y-4">
          {snippets[client].map((s) => (
            <CopyBlock key={s.label} label={s.label} value={s.value} />
          ))}
        </div>
        <p className="mt-4 text-xs text-muted">
          Tools: financial overview, spending breakdown, cash-flow trend, accounts, transaction search, merchant summary, recurring payments, budgets, categories and profile.
        </p>
      </Card>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New access token"
        footer={
          <>
            <Button onClick={() => setCreating(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="token-form" loading={create.isPending}>Create token</Button>
          </>
        }
      >
        <form id="token-form" className="grid gap-4" onSubmit={(e) => (e.preventDefault(), create.mutate())}>
          <ErrorNote error={create.error} />
          <Field label="Name" hint="Where you'll use it, e.g. “Claude Desktop on my laptop”.">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />}</Field>
          <Field label="Expires">
            {(id) => (
              <Select id={id} value={expiry} onChange={(e) => setExpiry(e.target.value)}>
                <option value="30">In 30 days</option>
                <option value="90">In 90 days</option>
                <option value="365">In a year</option>
                <option value="never">Never</option>
              </Select>
            )}
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!revoking}
        onClose={() => setRevoking(null)}
        title={`Revoke “${revoking?.name}”?`}
        body="Any agent or app using this token loses access immediately."
        confirmLabel="Revoke"
        onConfirm={() => void revoke()}
      />
    </div>
  );
}
