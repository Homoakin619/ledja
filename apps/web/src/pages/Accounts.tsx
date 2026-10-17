import clsx from 'clsx';
import { Archive, ArchiveRestore, FileUp, Landmark, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AccountModal, accountTypeLabel } from '../components/forms';
import { BankLogo, Button, Card, ConfirmDialog, Empty, ErrorNote, IconButton, Input, PageHeader, Skeleton, useToast } from '../components/ui';
import { api } from '../lib/api';
import { dateLabel } from '../lib/format';
import { Balance, BalanceToggle, usePrivacy } from '../lib/privacy';
import { useAccounts, useInvalidateMoney } from '../lib/queries';
import type { Account } from '../lib/types';

function Menu({ items }: { items: { label: string; icon: React.ReactNode; onClick: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div ref={ref} className="relative">
      <IconButton label="Account actions" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <MoreHorizontal className="size-4" />
      </IconButton>
      {open && (
        <div className="animate-in absolute right-0 z-20 mt-1 w-44 rounded-xl bg-surface p-1 shadow-lg ring-1 ring-ring">
          {items.map((i) => (
            <button key={i.label} onClick={() => (setOpen(false), i.onClick())} className={clsx('flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-surface-2', i.danger && 'text-critical')}>
              {i.icon}
              {i.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Accounts() {
  const { data: accounts, isLoading, error } = useAccounts();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Account | 'new' | null>(params.get('welcome') ? 'new' : null);
  const [deleting, setDeleting] = useState<Account | null>(null);
  const [confirmName, setConfirmName] = useState('');
  const invalidate = useInvalidateMoney();
  const toast = useToast();
  const { hidden } = usePrivacy();

  const active = (accounts ?? []).filter((a) => !a.archived);
  const archived = (accounts ?? []).filter((a) => a.archived);
  const byCurrency = active.reduce<Record<string, number>>((m, a) => ((m[a.currency] = (m[a.currency] ?? 0) + a.balance), m), {});

  const setArchived = async (a: Account, value: boolean) => {
    await api(`/accounts/${a.id}`, { method: 'PATCH', body: { archived: value } });
    await invalidate();
    toast({ message: value ? `${a.name} archived` : `${a.name} restored` });
  };

  const remove = async () => {
    if (!deleting) return;
    await api(`/accounts/${deleting.id}`, { method: 'DELETE' });
    await invalidate();
    toast({ message: `${deleting.name} deleted` });
    setDeleting(null);
    setConfirmName('');
  };

  const AccountCard = ({ a }: { a: Account }) => (
    <Card className={clsx(a.archived && 'opacity-70')}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <BankLogo nameOrInstitution={a.institution} size="lg" customColor={a.color} />
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{a.name}</p>
            <p className="truncate text-xs text-muted">
              {a.institution} · {accountTypeLabel(a.type)}
              {a.accountNumberLast4 && ` · •••• ${a.accountNumberLast4}`}
            </p>
          </div>
        </div>
        <Menu
          items={[
            { label: 'Edit', icon: <Pencil className="size-4" />, onClick: () => setEditing(a) },
            a.archived
              ? { label: 'Restore', icon: <ArchiveRestore className="size-4" />, onClick: () => void setArchived(a, false) }
              : { label: 'Archive', icon: <Archive className="size-4" />, onClick: () => void setArchived(a, true) },
            { label: 'Delete', icon: <Trash2 className="size-4" />, onClick: () => setDeleting(a), danger: true },
          ]}
        />
      </div>
      <p className={clsx('mt-5 text-2xl font-bold tracking-tight text-ink', a.balance < 0 && !hidden && 'text-critical')}>
        <Balance value={a.balance} currency={a.currency} decimals />
      </p>
      <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-ink-2">
        <Link to={`/transactions?accountId=${a.id}`} className="font-medium text-ink-2 hover:text-ink hover:underline">
          {a.transactionCount ?? 0} transactions
        </Link>
        <span>{a.lastTransactionDate ? `Last: ${dateLabel(String(a.lastTransactionDate).slice(0, 10), true)}` : 'No activity yet'}</span>
      </div>
    </Card>
  );

  return (
    <div>
      <PageHeader
        title="Accounts"
        subtitle={
          Object.keys(byCurrency).length ? (
            <>
              {Object.entries(byCurrency).map(([c, v], i) => (
                <span key={c}>
                  {i > 0 && ' · '}
                  <Balance value={v} currency={c} />
                </span>
              ))}{' '}
              across active accounts
            </>
          ) : (
            'Every bank account, wallet and cash pot you use.'
          )
        }
        actions={
          <>
            <BalanceToggle />
            <Link to="/import"><Button icon={<FileUp className="size-4" />}>Import statement</Button></Link>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Add account</Button>
          </>
        }
      />
      <ErrorNote error={error} />
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44" />)}</div>
      ) : active.length === 0 && archived.length === 0 ? (
        <Card>
          <Empty icon={<Landmark className="size-8" />} title="Add your first account" body="Start with the account your salary lands in. You can add wallets like OPay or PalmPay, and cash, too." action={<Button variant="primary" onClick={() => setEditing('new')}>Add account</Button>} />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{active.map((a) => <AccountCard key={a.id} a={a} />)}</div>
          {archived.length > 0 && (
            <>
              <h2 className="mt-10 mb-3 text-sm font-semibold text-ink-2">Archived</h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{archived.map((a) => <AccountCard key={a.id} a={a} />)}</div>
            </>
          )}
        </>
      )}

      {editing && (
        <AccountModal
          open
          account={editing === 'new' ? null : editing}
          onClose={() => {
            setEditing(null);
            if (params.get('welcome')) setParams({}, { replace: true });
          }}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => (setDeleting(null), setConfirmName(''))}
        title={`Delete ${deleting?.name}?`}
        confirmLabel="Delete account and transactions"
        disabled={confirmName !== deleting?.name}
        onConfirm={() => {
          if (confirmName === deleting?.name) void remove();
        }}
        body={
          <div className="space-y-3">
            <p>
              This permanently deletes the account and all <strong className="text-ink">{deleting?.transactionCount ?? 0}</strong> of its transactions. To keep the history, archive it instead.
            </p>
            <p>Type <strong className="text-ink">{deleting?.name}</strong> to confirm.</p>
            <Input value={confirmName} onChange={(e) => setConfirmName(e.target.value)} aria-label="Account name" />
          </div>
        }
      />
    </div>
  );
}
