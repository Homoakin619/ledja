import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Monitor, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { CategoryOptions } from '../components/forms';
import { Button, Card, ConfirmDialog, Dot, ErrorNote, Field, IconButton, Input, Modal, PageHeader, Segmented, Select, useToast } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { keys, useCategories, useInvalidateMoney, useRules } from '../lib/queries';
import type { Bucket, Category, CategoryKind, User } from '../lib/types';
import { AccessTokens } from './AccessTokens';
import { passwordProblems } from './auth/AuthPages';

import { AutoSyncHub } from '../components/AutoSyncHub';

type Tab = 'autosync' | 'profile' | 'security' | 'categories' | 'rules' | 'access';

export function Settings() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'autosync';
  return (
    <div>
      <PageHeader title="Settings & Integrations" />
      <div className="mb-6 overflow-x-auto">
        <Segmented
          value={tab}
          onChange={(t) => setParams({ tab: t }, { replace: true })}
          options={[
            { value: 'autosync', label: '⚡ Real-Time Auto-Sync Hub' },
            { value: 'profile', label: 'Profile' },
            { value: 'security', label: 'Security' },
            { value: 'categories', label: 'Categories' },
            { value: 'rules', label: 'Auto-categorise rules' },
            { value: 'access', label: 'API & AI access' },
          ]}
        />
      </div>
      {tab === 'autosync' && <AutoSyncHub />}
      {tab === 'profile' && <Profile />}
      {tab === 'security' && <Security />}
      {tab === 'categories' && <Categories />}
      {tab === 'rules' && <Rules />}
      {tab === 'access' && <AccessTokens />}
    </div>
  );
}

function Profile() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const invalidate = useInvalidateMoney();
  const [name, setName] = useState(user?.name ?? '');
  const [currency, setCurrency] = useState(user?.baseCurrency ?? 'NGN');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [password, setPassword] = useState('');
  const save = useMutation({
    mutationFn: () => api<User>('/me', { method: 'PATCH', body: { name, baseCurrency: currency } }),
    onSuccess: async (u) => {
      setUser(u);
      await invalidate();
      toast({ message: 'Profile saved' });
    },
  });
  const del = useMutation({
    mutationFn: () => api('/me', { method: 'DELETE', body: { password } }),
    onSuccess: () => void logout(),
  });

  return (
    <div className="grid max-w-2xl gap-6">
      <Card title="Profile">
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="sm:col-span-2"><ErrorNote error={save.error} /></div>
          <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} required />}</Field>
          <Field label="Email" hint="Used to sign in and for password resets.">{(id) => <Input id={id} value={user?.email ?? ''} disabled />}</Field>
          <Field label="Base currency" hint="Insights and budgets use accounts in this currency.">
            {(id) => (
              <Select id={id} value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD'].map((c) => <option key={c}>{c}</option>)}
              </Select>
            )}
          </Field>
          <div className="flex items-end justify-end">
            <Button variant="primary" type="submit" loading={save.isPending}>Save</Button>
          </div>
        </form>
      </Card>
      <Card title="Delete account" subtitle="Permanently removes your profile, accounts, transactions, budgets and rules.">
        <Button variant="danger" onClick={() => setDeleteOpen(true)}>Delete my account</Button>
      </Card>
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete everything?"
        confirmLabel="Delete permanently"
        loading={del.isPending}
        disabled={!password}
        onConfirm={() => del.mutate()}
        body={
          <div className="space-y-3">
            <p>This cannot be undone. Export your transactions first if you want a copy.</p>
            <ErrorNote error={del.error} />
            <Field label="Confirm with your password">{(id) => <Input id={id} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />}</Field>
          </div>
        }
      />
    </div>
  );
}

function Security() {
  const { acceptSession, logout } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<unknown>(null);
  const sessions = useQuery({
    queryKey: ['sessions'],
    queryFn: () => api<{ sessions: { id: string; userAgent: string | null; ip: string | null; createdAt: string }[] }>('/auth/sessions').then((r) => r.sessions),
  });
  const change = useMutation({
    mutationFn: () => api<{ user: User; accessToken: string }>('/auth/change-password', { method: 'POST', body: { currentPassword: current, newPassword: next } }),
    onSuccess: (s) => {
      acceptSession(s);
      setCurrent('');
      setNext('');
      setConfirm('');
      void sessions.refetch();
      toast({ message: 'Password changed. Other devices have been signed out.' });
    },
    onError: setError,
  });
  const signOutAll = useMutation({ mutationFn: () => api('/auth/sessions/revoke-all', { method: 'POST' }), onSuccess: () => void logout() });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (next !== confirm) return setError(new Error('New passwords do not match.'));
    const problems = passwordProblems(next);
    if (problems.length) return setError(new Error(`Password needs ${problems.join(', ')}.`));
    change.mutate();
  };

  const device = (ua: string | null) => {
    if (!ua) return 'Unknown device';
    const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /okhttp|Dart|Expo|CFNetwork/i.test(ua) ? 'Mobile app' : 'Browser';
    const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
    return `${browser}${os ? ` on ${os}` : ''}`;
  };

  return (
    <div className="grid max-w-2xl gap-6">
      <Card title="Change password" subtitle="You'll stay signed in here; every other device is signed out.">
        <form onSubmit={submit} className="grid gap-4">
          <ErrorNote error={error} />
          <Field label="Current password">{(id) => <Input id={id} type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="New password" hint="At least 10 characters, with a letter and a number.">{(id) => <Input id={id} type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required />}</Field>
            <Field label="Confirm new password">{(id) => <Input id={id} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />}</Field>
          </div>
          <div className="flex justify-end">
            <Button variant="primary" type="submit" loading={change.isPending}>Change password</Button>
          </div>
        </form>
      </Card>
      <Card title="Active sessions" action={<Button size="sm" onClick={() => signOutAll.mutate()} loading={signOutAll.isPending}>Sign out everywhere</Button>}>
        <ul className="-my-2 divide-y divide-line">
          {(sessions.data ?? []).map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2.5 text-sm">
              <Monitor className="size-4 text-muted" />
              <div className="flex-1">
                <p className="font-medium">{device(s.userAgent)}</p>
                <p className="text-xs text-muted">
                  Signed in {new Date(s.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
                  {s.ip && ` · ${s.ip}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

const KIND_LABEL: Record<CategoryKind, string> = { INCOME: 'Income', EXPENSE: 'Spending', SAVINGS: 'Savings & investments', TRANSFER: 'Transfers between accounts', LOAN: 'Money lent' };

function Categories() {
  const { data: categories = [] } = useCategories();
  const invalidate = useInvalidateMoney();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [reassignTo, setReassignTo] = useState('');
  const [form, setForm] = useState({ name: '', kind: 'EXPENSE' as CategoryKind, bucket: 'WANTS' as Bucket, color: '#2a78d6' });

  const update = async (c: Category, body: Partial<Category>) => {
    await api(`/categories/${c.id}`, { method: 'PATCH', body });
    await invalidate();
  };
  const create = useMutation({
    mutationFn: () => api('/categories', { method: 'POST', body: form }),
    onSuccess: async () => {
      await invalidate();
      setAdding(false);
      setForm({ ...form, name: '' });
      toast({ message: 'Category added' });
    },
  });
  const remove = async () => {
    if (!deleting) return;
    await api(`/categories/${deleting.id}${reassignTo ? `?reassignTo=${reassignTo}` : ''}`, { method: 'DELETE' });
    await invalidate();
    toast({ message: `${deleting.name} deleted` });
    setDeleting(null);
    setReassignTo('');
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>New category</Button>
      </div>
      {(['EXPENSE', 'INCOME', 'LOAN', 'SAVINGS', 'TRANSFER'] as CategoryKind[]).map((kind) => (
        <Card key={kind} title={KIND_LABEL[kind]} subtitle={kind === 'EXPENSE' ? 'Need or want decides where spending lands in the 50/30/20 check.' : kind === 'LOAN' ? "Money you lend and get back. Neither income nor spending. Loans you receive are under Income." : undefined} bodyClassName="p-0">
          <ul className="divide-y divide-line">
            {categories.filter((c) => c.kind === kind).map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-5 py-2.5">
                <input type="color" value={c.color} onChange={(e) => void update(c, { color: e.target.value })} className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label={`${c.name} colour`} />
                <span className="flex-1 truncate text-sm font-medium">{c.name}</span>
                <span className="hidden text-xs text-muted sm:inline">{c.transactionCount ?? 0} txns</span>
                {kind === 'EXPENSE' && (
                  <Select aria-label={`${c.name} type`} className="h-8 w-28 text-[13px]" value={c.bucket} onChange={(e) => void update(c, { bucket: e.target.value as Bucket })}>
                    <option value="NEEDS">Need</option>
                    <option value="WANTS">Want</option>
                  </Select>
                )}
                <IconButton label={`Delete ${c.name}`} onClick={() => setDeleting(c)}><Trash2 className="size-4" /></IconButton>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="New category"
        footer={<><Button onClick={() => setAdding(false)}>Cancel</Button><Button variant="primary" type="submit" form="cat-form" loading={create.isPending}>Add</Button></>}
      >
        <form id="cat-form" className="grid gap-4" onSubmit={(e) => (e.preventDefault(), create.mutate())}>
          <ErrorNote error={create.error} />
          <Field label="Name">{(id) => <Input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={40} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type">
              {(id) => (
                <Select id={id} value={form.kind} onChange={(e) => { const kind = e.target.value as CategoryKind; setForm({ ...form, kind, bucket: kind === 'EXPENSE' ? 'WANTS' : kind === 'SAVINGS' ? 'SAVINGS' : 'NONE' }); }}>
                  {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </Select>
              )}
            </Field>
            {form.kind === 'EXPENSE' && (
              <Field label="Need or want?">
                {(id) => (
                  <Select id={id} value={form.bucket} onChange={(e) => setForm({ ...form, bucket: e.target.value as Bucket })}>
                    <option value="NEEDS">Need</option>
                    <option value="WANTS">Want</option>
                  </Select>
                )}
              </Field>
            )}
          </div>
          <Field label="Colour">{(id) => <input id={id} type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="h-10 w-16 cursor-pointer rounded-lg bg-transparent" />}</Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        onConfirm={() => void remove()}
        body={
          <div className="space-y-3">
            <p>Its rules and budget are removed too. {deleting?.transactionCount ? `Its ${deleting.transactionCount} transactions can move to another category:` : ''}</p>
            {!!deleting?.transactionCount && (
              <Select value={reassignTo} onChange={(e) => setReassignTo(e.target.value)} aria-label="Move transactions to">
                <option value="">Leave uncategorised</option>
                <CategoryOptions categories={categories.filter((c) => c.id !== deleting.id)} />
              </Select>
            )}
          </div>
        }
      />
    </div>
  );
}

function Rules() {
  const { data: rules = [] } = useRules();
  const { data: categories = [] } = useCategories();
  const qc = useQueryClient();
  const invalidate = useInvalidateMoney();
  const toast = useToast();
  const [form, setForm] = useState({ pattern: '', matchType: 'CONTAINS' as 'CONTAINS' | 'REGEX', direction: '' as '' | 'INFLOW' | 'OUTFLOW', categoryId: '', priority: 50 });
  const [test, setTest] = useState<{ count: number; sample: string[] } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: keys.rules }), invalidate()]);

  const body = () => ({ ...form, direction: form.direction || null, categoryId: form.categoryId || categories.find((c) => c.kind === 'EXPENSE')?.id });
  const runTest = async () => {
    setError(null);
    try {
      setTest(await api('/rules/test', { method: 'POST', body: body() }));
    } catch (e) {
      setError(e);
    }
  };
  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const r = await api<{ applied: number }>('/rules', { method: 'POST', body: body() });
      await refresh();
      setForm({ ...form, pattern: '' });
      setTest(null);
      toast({ message: `Rule saved and applied to ${r.applied} transactions` });
    } catch (err) {
      setError(err);
    }
  };
  const remove = async (id: string) => {
    await api(`/rules/${id}`, { method: 'DELETE' });
    await refresh();
  };
  const reapply = async () => {
    const r = await api<{ updated: number }>('/rules/apply', { method: 'POST', body: {} });
    await refresh();
    toast({ message: `Re-ran rules: ${r.updated} transactions updated` });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <Card title="New rule" subtitle="When a narration matches, the transaction gets this category. Lower priority numbers run first.">
        <form onSubmit={create} className="grid gap-4">
          <ErrorNote error={error} />
          <Field label="Narration contains">{(id) => <Input id={id} value={form.pattern} onChange={(e) => setForm({ ...form, pattern: e.target.value })} placeholder="e.g. CHOWDECK" required />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Match">
              {(id) => (
                <Select id={id} value={form.matchType} onChange={(e) => setForm({ ...form, matchType: e.target.value as 'CONTAINS' | 'REGEX' })}>
                  <option value="CONTAINS">Contains text</option>
                  <option value="REGEX">Regular expression</option>
                </Select>
              )}
            </Field>
            <Field label="Applies to">
              {(id) => (
                <Select id={id} value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value as '' | 'INFLOW' | 'OUTFLOW' })}>
                  <option value="">Money in and out</option>
                  <option value="OUTFLOW">Money out only</option>
                  <option value="INFLOW">Money in only</option>
                </Select>
              )}
            </Field>
            <Field label="Category">
              {(id) => (
                <Select id={id} value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} required>
                  <option value="" disabled>Choose…</option>
                  <CategoryOptions categories={categories} />
                </Select>
              )}
            </Field>
            <Field label="Priority">{(id) => <Input id={id} type="number" min={0} max={10000} value={form.priority} onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })} />}</Field>
          </div>
          {test && (
            <div className="rounded-lg bg-surface-2 p-3 text-[13px]">
              <p className="font-medium">Matches {test.count} of your recent transactions</p>
              <ul className="mt-1 space-y-0.5 text-ink-2">{test.sample.slice(0, 5).map((s, i) => <li key={i} className="truncate">{s}</li>)}</ul>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" icon={<FlaskConical className="size-4" />} onClick={() => void runTest()} disabled={!form.pattern}>Test</Button>
            <Button type="submit" variant="primary" disabled={!form.pattern || !form.categoryId}>Save & apply</Button>
          </div>
        </form>
      </Card>

      <Card title={`${rules.length} rules`} subtitle="Ledger ships with rules for common Nigerian narrations. Categorising a transaction by hand can add more." action={<Button size="sm" icon={<RefreshCw className="size-3.5" />} onClick={() => void reapply()}>Re-run</Button>} bodyClassName="p-0">
        <ul className="max-h-[640px] divide-y divide-line overflow-y-auto">
          {rules.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-5 py-2.5">
              <span className="tnum w-8 text-xs text-muted">{r.priority}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-[12px] text-ink" title={r.pattern}>{r.matchType === 'REGEX' ? `/${r.pattern}/` : `“${r.pattern}”`}</p>
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  → {r.category && <Dot color={r.category.color} className="size-2" />}
                  {r.category?.name ?? 'Deleted category'}
                  {r.direction && ` · ${r.direction === 'INFLOW' ? 'money in' : 'money out'}`}
                </p>
              </div>
              <IconButton label="Delete rule" onClick={() => void remove(r.id)}><Trash2 className="size-4" /></IconButton>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
