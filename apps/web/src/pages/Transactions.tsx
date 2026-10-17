import clsx from 'clsx';
import { ArrowLeftRight, Download, Filter, Plus, Receipt, Search, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CategoryOptions, TransactionModal, TransferModal } from '../components/forms';
import { BankLogo, Button, Card, ConfirmDialog, Dot, Empty, ErrorNote, IconButton, Input, PageHeader, Pagination, Select, Skeleton, useToast } from '../components/ui';
import { api, download, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dateLabel, money, signedMoney } from '../lib/format';
import { useAccounts, useCategories, useInvalidateMoney, useTransactions } from '../lib/queries';
import type { Transaction } from '../lib/types';

const FILTER_KEYS = ['q', 'accountId', 'categoryId', 'direction', 'from', 'to', 'counterparty'] as const;
const PAGE_SIZES = [25, 50, 100];
const DEFAULT_PAGE_SIZE = 50;

function readPageSize(params: URLSearchParams) {
  const fromUrl = Number(params.get('pageSize'));
  if (PAGE_SIZES.includes(fromUrl)) return fromUrl;
  try {
    const saved = Number(localStorage.getItem('ledger.pageSize'));
    if (PAGE_SIZES.includes(saved)) return saved;
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_PAGE_SIZE;
}

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function Transactions() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const toast = useToast();
  const invalidate = useInvalidateMoney();
  const { data: accounts = [] } = useAccounts();
  const { data: categories = [] } = useCategories();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const debounced = useDebounced(search);
  const [editing, setEditing] = useState<Transaction | null | 'new'>(null);
  const [transfer, setTransfer] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<'bulk' | Transaction | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (debounced) next.set('q', debounced);
    else next.delete('q');
    if ((params.get('q') ?? '') !== debounced) next.delete('page'); // new search starts at page 1
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  const filters = useMemo(() => Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? undefined])), [params]);
  const setFilter = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete('page'); // any filter change starts at page 1
    setParams(next, { replace: true });
    setSelected(new Set());
  };

  const page = Math.max(1, Math.floor(Number(params.get('page')) || 1));
  const pageSize = readPageSize(params);
  const listTop = useRef<HTMLDivElement>(null);
  const goToPage = (p: number, replace = false) => {
    const next = new URLSearchParams(params);
    if (p > 1) next.set('page', String(p));
    else next.delete('page');
    // Page changes are real history entries, so Back returns to the previous page.
    setParams(next, { replace });
    setSelected(new Set());
    listTop.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const changePageSize = (s: number) => {
    try {
      localStorage.setItem('ledger.pageSize', String(s));
    } catch {
      /* storage unavailable */
    }
    const next = new URLSearchParams(params);
    next.set('pageSize', String(s));
    next.delete('page');
    setParams(next, { replace: true });
    setSelected(new Set());
  };
  const activeFilters = FILTER_KEYS.filter((k) => k !== 'q' && params.get(k)).length;

  const query = useTransactions(filters, page, pageSize);
  const rows = query.data?.transactions ?? [];
  const totals = query.data?.totals;
  const pagination = query.data?.pagination;

  // Deleting the last rows of the last page (or a stale link) can leave us past the end.
  useEffect(() => {
    if (pagination && !query.isPlaceholderData && page > pagination.totalPages) goToPage(pagination.totalPages, true);
  }, [pagination, page, query.isPlaceholderData]); // eslint-disable-line react-hooks/exhaustive-deps

  const allOnPageSelected = rows.length > 0 && rows.every((t) => selected.has(t.id));
  const toggleAllOnPage = () => setSelected(allOnPageSelected ? new Set() : new Set(rows.map((t) => t.id)));
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const currencyOf = (t: Transaction) => accountById.get(t.accountId)?.currency ?? user?.baseCurrency ?? 'NGN';

  const recategorize = async (t: Transaction, categoryId: string) => {
    await api(`/transactions/${t.id}`, { method: 'PATCH', body: { categoryId: categoryId || null } });
    await invalidate();
    const cat = categories.find((c) => c.id === categoryId);
    if (t.counterparty && cat) {
      toast({
        message: (
          <>
            Moved to {cat.name}. Do the same for every <strong>{t.counterparty}</strong> transaction?
          </>
        ),
        action: {
          label: 'Apply & remember',
          onClick: async () => {
            const r = await api<{ updated: number }>(`/transactions/${t.id}/categorize-similar`, { method: 'POST', body: { categoryId, createRule: true } });
            await invalidate();
            toast({ message: `Updated ${r.updated} transactions. Future ones will be categorised automatically.` });
          },
        },
      });
    }
  };

  const bulk = async (action: 'categorize' | 'delete', categoryId?: string) => {
    const r = await api<{ count: number }>('/transactions/bulk', { method: 'POST', body: { ids: [...selected], action, categoryId: categoryId || null } });
    setSelected(new Set());
    await invalidate();
    toast({ message: action === 'delete' ? `Deleted ${r.count} transactions` : `Recategorised ${r.count} transactions` });
  };

  const removeOne = async (t: Transaction) => {
    const r = await api<{ deleted: number }>(`/transactions/${t.id}`, { method: 'DELETE' });
    await invalidate();
    toast({ message: r.deleted > 1 ? 'Transfer deleted (both sides)' : 'Transaction deleted' });
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  // Group rows by date for a statement-like reading rhythm.
  const groups: [string, Transaction[]][] = [];
  for (const t of rows) {
    const last = groups[groups.length - 1];
    if (last && last[0] === t.date) last[1].push(t);
    else groups.push([t.date, [t]]);
  }

  return (
    <div>
      <PageHeader
        title="Transactions"
        subtitle="Every inflow and outflow across your accounts, with the original narration."
        actions={
          <>
            <Button icon={<Download className="size-4" />} onClick={() => download(`/transactions/export${qs(filters)}`, 'transactions.csv')}>
              Export
            </Button>
            <Button icon={<ArrowLeftRight className="size-4" />} onClick={() => setTransfer(true)} disabled={accounts.length < 2}>
              Transfer
            </Button>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
              Add
            </Button>
          </>
        }
      />

      <Card bodyClassName="p-0">
        {/* Filter bar */}
        <div className="flex flex-col gap-3 border-b border-line p-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search narration, merchant, reference or notes" className="pl-9" aria-label="Search transactions" />
            </div>
            <Button className="md:hidden" onClick={() => setShowFilters((s) => !s)} icon={<Filter className="size-4" />}>
              {activeFilters || ''}
            </Button>
          </div>
          <div className={clsx('grid gap-2 sm:grid-cols-2 md:grid-cols-5', !showFilters && 'hidden md:grid')}>
            <Select aria-label="Account" value={filters.accountId ?? ''} onChange={(e) => setFilter('accountId', e.target.value)}>
              <option value="">All accounts</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.institution}
                </option>
              ))}
            </Select>
            <Select aria-label="Category" value={filters.categoryId ?? ''} onChange={(e) => setFilter('categoryId', e.target.value)}>
              <option value="">All categories</option>
              <option value="uncategorized">Uncategorised</option>
              <CategoryOptions categories={categories} />
            </Select>
            <Select aria-label="Direction" value={filters.direction ?? ''} onChange={(e) => setFilter('direction', e.target.value)}>
              <option value="">In & out</option>
              <option value="INFLOW">Money in</option>
              <option value="OUTFLOW">Money out</option>
            </Select>
            <Input type="date" aria-label="From date" value={filters.from ?? ''} onChange={(e) => setFilter('from', e.target.value)} />
            <Input type="date" aria-label="To date" value={filters.to ?? ''} onChange={(e) => setFilter('to', e.target.value)} />
          </div>
          {(activeFilters > 0 || totals) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2">
              {totals && (
                <>
                  <span>
                    <span className="tnum font-medium text-ink">{totals.count.toLocaleString()}</span> transactions
                  </span>
                  <span>
                    In <span className="tnum font-medium text-good-text">{money(totals.inflow, user?.baseCurrency, { decimals: true })}</span>
                  </span>
                  <span>
                    Out <span className="tnum font-medium text-ink">{money(totals.outflow, user?.baseCurrency, { decimals: true })}</span>
                  </span>
                </>
              )}
              {filters.counterparty && (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5">
                  {filters.counterparty}
                  <button onClick={() => setFilter('counterparty', '')} aria-label="Clear merchant filter"><X className="size-3" /></button>
                </span>
              )}
              {activeFilters > 0 && (
                <button className="font-medium text-ink underline underline-offset-2" onClick={() => (setSearch(''), setParams({}, { replace: true }))}>
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>

        {/* Bulk bar */}
        {selected.size > 0 && (
          <div className="sticky top-14 z-10 flex flex-wrap items-center gap-2 border-b border-line bg-surface-2 px-4 py-2.5 lg:top-0">
            <span className="text-sm font-medium">{selected.size} selected</span>
            <Select aria-label="Set category for selected" className="h-8 w-56 text-[13px]" value="" onChange={(e) => e.target.value && void bulk('categorize', e.target.value)}>
              <option value="">Set category…</option>
              <CategoryOptions categories={categories} />
            </Select>
            <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete('bulk')}>
              Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Cancel
            </Button>
          </div>
        )}

        <div ref={listTop} className="scroll-mt-20" />
        <ErrorNote error={query.error} />
        {query.isLoading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : rows.length === 0 ? (
          <Empty
            icon={<Receipt className="size-8" />}
            title={activeFilters || filters.q ? 'No transactions match these filters' : 'No transactions yet'}
            body={activeFilters || filters.q ? 'Try widening the date range or clearing filters.' : 'Add one by hand, or import a CSV statement from your bank.'}
          />
        ) : (
          <div className={clsx('transition-opacity', query.isPlaceholderData && 'pointer-events-none opacity-60')} aria-busy={query.isPlaceholderData}>
            <label className="flex items-center gap-3 border-b border-line px-4 py-2 text-xs text-muted">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={allOnPageSelected} onChange={toggleAllOnPage} aria-label="Select all on this page" />
              Select all {rows.length} on this page
            </label>
            {groups.map(([date, txns]) => (
              <div key={date}>
                <div className="sticky top-14 z-[5] bg-surface/95 px-4 py-1.5 text-xs font-medium text-muted backdrop-blur lg:top-0">{dateLabel(date, true)}</div>
                <ul className="divide-y divide-line">
                  {txns.map((t) => {
                    const acc = accountById.get(t.accountId);
                    return (
                      <li key={t.id} className={clsx('group grid grid-cols-[auto_auto_1fr_auto] items-center gap-x-3 px-4 py-2.5 hover:bg-surface-2/50 md:grid-cols-[auto_auto_minmax(0,1fr)_200px_140px_auto]', selected.has(t.id) && 'bg-surface-2/70')}>
                        <input type="checkbox" className="size-4 accent-[var(--primary)] shrink-0" checked={selected.has(t.id)} onChange={() => toggle(t.id)} aria-label={`Select ${t.narration}`} />
                        <BankLogo nameOrInstitution={t.counterparty || acc?.institution || t.narration} size="sm" />
                        <button className="min-w-0 text-left" onClick={() => setEditing(t)}>
                          <p className="truncate text-sm font-semibold text-ink">
                            {t.counterparty ?? t.narration}
                            {t.transferGroupId && <span className="ml-2 rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">Transfer</span>}
                          </p>
                          <p className="truncate text-xs text-muted" title={t.narration}>
                            <span className="inline-flex items-center gap-1 font-medium text-ink-2">
                              {acc?.institution}
                            </span>
                            {' · '}
                            {t.narration}
                          </p>
                        </button>
                        <div className="col-span-4 col-start-2 row-start-2 mt-1 md:col-span-1 md:col-start-auto md:row-start-auto md:mt-0">
                          <label className="relative flex items-center">
                            <Dot color={t.category?.color ?? 'var(--axis)'} className="pointer-events-none absolute left-2.5 size-2" />
                            <select
                              aria-label="Category"
                              value={t.categoryId ?? ''}
                              onChange={(e) => void recategorize(t, e.target.value)}
                              className={clsx('h-7 w-full truncate rounded-md bg-transparent pr-2 pl-6 text-[13px] hover:bg-surface-2 focus:ring-2 focus:ring-ink focus:outline-none', t.categoryId ? 'text-ink-2' : 'font-medium text-ink italic')}
                            >
                              <option value="">Uncategorised</option>
                              <CategoryOptions categories={categories} direction={t.direction} />
                            </select>
                            {t.autoCategorized && t.categoryId && <Sparkles className="pointer-events-none ml-1 size-3 shrink-0 text-muted" aria-label="Auto-categorised" />}
                          </label>
                        </div>
                        <span className={clsx('tnum col-start-4 row-start-1 text-right text-sm font-semibold md:col-start-auto md:row-start-auto', t.direction === 'INFLOW' ? 'text-good-text' : 'text-ink')}>{signedMoney(t.amount, t.direction, currencyOf(t))}</span>
                        <IconButton label="Delete" className="hidden opacity-0 group-hover:opacity-100 focus:opacity-100 md:inline-flex" onClick={() => setConfirmDelete(t)}>
                          <Trash2 className="size-4" />
                        </IconButton>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {pagination && (
              <div className="border-t border-line px-4 py-3">
                <Pagination
                  page={pagination.page}
                  pageSize={pagination.pageSize}
                  total={pagination.total}
                  onPage={goToPage}
                  onPageSize={changePageSize}
                  pageSizes={PAGE_SIZES}
                  busy={query.isFetching}
                />
              </div>
            )}
          </div>
        )}
      </Card>

      {editing && <TransactionModal open onClose={() => setEditing(null)} transaction={editing === 'new' ? null : editing} />}
      {transfer && <TransferModal open onClose={() => setTransfer(false)} />}
      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title={confirmDelete === 'bulk' ? `Delete ${selected.size} transactions?` : 'Delete transaction?'}
        body={
          confirmDelete === 'bulk'
            ? 'This permanently removes the selected transactions. Transfers are removed on both sides.'
            : confirmDelete && typeof confirmDelete === 'object'
              ? `“${confirmDelete.narration}” will be permanently removed${confirmDelete.transferGroupId ? ', along with the other side of this transfer' : ''}.`
              : ''
        }
        onConfirm={async () => {
          const target = confirmDelete;
          setConfirmDelete(null);
          if (target === 'bulk') await bulk('delete');
          else if (target) await removeOne(target);
        }}
      />
    </div>
  );
}
