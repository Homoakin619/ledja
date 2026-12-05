import clsx from 'clsx';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  Filter,
  Layers,
  Plus,
  Receipt,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CategoryOptions, TransactionModal, TransferModal } from '../components/forms';
import { Money } from '../components/Money';
import { RecategorizeRuleModal } from '../components/RecategorizeRuleModal';
import { RulesStudioTable } from '../components/RulesStudioTable';
import { TransactionRow } from '../components/TransactionRow';
import {
  Button,
  Card,
  ConfirmDialog,
  Empty,
  ErrorNote,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  useToast,
} from '../components/ui';
import { api, download, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dateLabel } from '../lib/format';
import {
  useAccounts,
  useCategories,
  useInvalidateMoney,
  useRules,
  useTransactions,
} from '../lib/queries';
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
  const { data: rules = [] } = useRules();

  // Active Tab: 'ledger' | 'rules'
  const [tab, setTab] = useState<'ledger' | 'rules'>('ledger');

  const [search, setSearch] = useState(params.get('q') ?? '');
  const debounced = useDebounced(search);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [editing, setEditing] = useState<Transaction | 'new' | null>(null);
  const [recategorizing, setRecategorizing] = useState<Transaction | null>(null);
  const [transfer, setTransfer] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<Transaction | 'bulk' | null>(null);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Keyboard shortcut ⌘/ to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (debounced) next.set('q', debounced);
    else next.delete('q');
    if ((params.get('q') ?? '') !== debounced) next.delete('page');
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  const filters = useMemo(
    () => Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? undefined])),
    [params]
  );

  const setFilter = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete('page');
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

  useEffect(() => {
    if (pagination && !query.isPlaceholderData && page > pagination.totalPages) {
      goToPage(pagination.totalPages, true);
    }
  }, [pagination, page, query.isPlaceholderData]); // eslint-disable-line react-hooks/exhaustive-deps

  const allOnPageSelected = rows.length > 0 && rows.every((t) => selected.has(t.id));
  const toggleAllOnPage = () =>
    setSelected(allOnPageSelected ? new Set() : new Set(rows.map((t) => t.id)));

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const currencyOf = (t: Transaction) =>
    accountById.get(t.accountId)?.currency ?? user?.baseCurrency ?? 'NGN';

  const bulk = async (action: 'categorize' | 'delete', categoryId?: string) => {
    const r = await api<{ count: number }>('/transactions/bulk', {
      method: 'POST',
      body: { ids: [...selected], action, categoryId: categoryId || null },
    });
    setSelected(new Set());
    await invalidate();
    toast({
      message:
        action === 'delete'
          ? `Deleted ${r.count} transactions`
          : `Recategorised ${r.count} transactions`,
    });
  };

  const removeOne = async (t: Transaction) => {
    const r = await api<{ deleted: number }>(`/transactions/${t.id}`, { method: 'DELETE' });
    await invalidate();
    toast({ message: r.deleted > 1 ? 'Transfer deleted (both sides)' : 'Transaction deleted' });
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Group rows by date for a statement-like reading rhythm with daily net calculations
  const groups: [string, Transaction[], number][] = useMemo(() => {
    const result: [string, Transaction[], number][] = [];
    for (const t of rows) {
      const last = result[result.length - 1];
      const delta = t.direction === 'INFLOW' ? t.amount : -t.amount;
      if (last && last[0] === t.date) {
        last[1].push(t);
        last[2] += delta;
      } else {
        result.push([t.date, [t], delta]);
      }
    }
    return result;
  }, [rows]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Transactions"
        subtitle="Every inflow and outflow across your accounts with merchant resolution and auto-rules."
        actions={
          <div className="flex items-center gap-2">
            <Button
              icon={<Download className="size-4" />}
              onClick={() => download(`/transactions/export${qs(filters)}`, 'transactions.csv')}
            >
              Export CSV
            </Button>
            <Button
              icon={<ArrowLeftRight className="size-4" />}
              onClick={() => setTransfer(true)}
              disabled={accounts.length < 2}
            >
              Transfer
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="size-4" />}
              onClick={() => setEditing('new')}
            >
              Add Entry
            </Button>
          </div>
        }
      />

      {/* Tabs Switcher: Ledger vs Rules Studio */}
      <div className="flex items-center gap-3 border-b border-line pb-px">
        <button
          type="button"
          onClick={() => setTab('ledger')}
          className={clsx(
            'flex items-center gap-2 pb-2 text-sm font-semibold transition-all border-b-2 -mb-px cursor-pointer',
            tab === 'ledger'
              ? 'border-brand text-brand'
              : 'border-transparent text-ink-3 hover:text-ink'
          )}
        >
          <Receipt className="size-4" />
          <span>Ledger</span>
          {totals && (
            <span className="rounded-full bg-surface-raised px-2 py-0.5 text-xs text-ink-2 font-mono">
              {totals.count.toLocaleString()}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab('rules')}
          className={clsx(
            'flex items-center gap-2 pb-2 text-sm font-semibold transition-all border-b-2 -mb-px cursor-pointer',
            tab === 'rules'
              ? 'border-brand text-brand'
              : 'border-transparent text-ink-3 hover:text-ink'
          )}
        >
          <Layers className="size-4" />
          <span>Rules Studio</span>
          {rules.length > 0 && (
            <span className="rounded-full bg-brand-subtle text-brand border border-brand/20 px-2 py-0.5 text-xs font-mono">
              {rules.length}
            </span>
          )}
        </button>
      </div>

      {tab === 'rules' ? (
        <RulesStudioTable />
      ) : (
        <Card bodyClassName="p-0 overflow-hidden">
          {/* Glass Filter Bar */}
          <div className="flex flex-col gap-3 border-b border-line bg-surface/80 backdrop-blur-md p-4">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-3" />
                <Input
                  ref={searchInputRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search merchant, narration, notes…"
                  className="pl-9 pr-14 h-9.5 text-sm"
                  aria-label="Search transactions"
                />
                <kbd className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 hidden sm:inline-flex items-center gap-0.5 rounded border border-line bg-surface-raised px-1.5 py-0.5 text-[10px] font-mono text-ink-3">
                  ⌘/
                </kbd>
              </div>

              <Button
                className="md:hidden"
                onClick={() => setShowMobileFilters((s) => !s)}
                icon={<Filter className="size-4" />}
              >
                {activeFilters ? `Filters (${activeFilters})` : 'Filters'}
              </Button>
            </div>

            {/* Filter controls row */}
            <div
              className={clsx(
                'grid gap-2 sm:grid-cols-2 md:grid-cols-5 pt-1',
                !showMobileFilters && 'hidden md:grid'
              )}
            >
              {/* Account select */}
              <Select
                aria-label="Account"
                value={filters.accountId ?? ''}
                onChange={(e) => setFilter('accountId', e.target.value)}
                className="h-9 text-xs"
              >
                <option value="">All Accounts</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.institution}
                  </option>
                ))}
              </Select>

              {/* Category select */}
              <Select
                aria-label="Category"
                value={filters.categoryId ?? ''}
                onChange={(e) => setFilter('categoryId', e.target.value)}
                className="h-9 text-xs"
              >
                <option value="">All Categories</option>
                <option value="uncategorized">Uncategorised</option>
                <CategoryOptions categories={categories} />
              </Select>

              {/* Direction Segmented Control */}
              <div className="inline-flex rounded-lg border border-line bg-surface-raised p-0.5 h-9 items-center">
                <button
                  type="button"
                  onClick={() => setFilter('direction', '')}
                  className={clsx(
                    'flex-1 text-[11px] font-medium py-1 rounded transition-colors text-center cursor-pointer',
                    !filters.direction
                      ? 'bg-surface text-ink shadow-xs font-semibold'
                      : 'text-ink-3 hover:text-ink'
                  )}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('direction', 'INFLOW')}
                  className={clsx(
                    'flex-1 text-[11px] font-medium py-1 rounded transition-colors text-center cursor-pointer flex items-center justify-center gap-1',
                    filters.direction === 'INFLOW'
                      ? 'bg-good/20 text-good-text font-semibold shadow-xs'
                      : 'text-ink-3 hover:text-ink'
                  )}
                >
                  <ArrowDownLeft className="size-3" />
                  <span>In</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('direction', 'OUTFLOW')}
                  className={clsx(
                    'flex-1 text-[11px] font-medium py-1 rounded transition-colors text-center cursor-pointer flex items-center justify-center gap-1',
                    filters.direction === 'OUTFLOW'
                      ? 'bg-surface text-ink font-semibold shadow-xs'
                      : 'text-ink-3 hover:text-ink'
                  )}
                >
                  <ArrowUpRight className="size-3" />
                  <span>Out</span>
                </button>
              </div>

              {/* Date pickers */}
              <Input
                type="date"
                aria-label="From date"
                value={filters.from ?? ''}
                onChange={(e) => setFilter('from', e.target.value)}
                className="h-9 text-xs"
              />
              <Input
                type="date"
                aria-label="To date"
                value={filters.to ?? ''}
                onChange={(e) => setFilter('to', e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            {/* Filter Meta / Totals Bar */}
            {(activeFilters > 0 || totals) && (
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-2 border-t border-line/60 text-xs">
                {totals && (
                  <div className="flex items-center gap-3 text-ink-3 flex-wrap">
                    <span>
                      <strong className="num text-ink font-semibold">
                        {totals.count.toLocaleString()}
                      </strong>{' '}
                      records
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <span>Inflow:</span>
                      <Money
                        amount={totals.inflow}
                        currency={user?.baseCurrency}
                        size="sm"
                        tone="positive"
                        className="font-semibold"
                      />
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <span>Outflow:</span>
                      <Money
                        amount={-totals.outflow}
                        currency={user?.baseCurrency}
                        size="sm"
                        tone="neutral"
                        className="font-semibold"
                      />
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2 ml-auto">
                  {filters.counterparty && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-subtle text-brand border border-brand/20 px-2.5 py-0.5 text-xs font-medium">
                      <span>Merchant: {filters.counterparty}</span>
                      <button
                        onClick={() => setFilter('counterparty', '')}
                        aria-label="Clear merchant filter"
                        className="cursor-pointer hover:text-ink"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  )}
                  {activeFilters > 0 && (
                    <button
                      type="button"
                      className="font-medium text-brand hover:underline underline-offset-2 cursor-pointer text-xs"
                      onClick={() => {
                        setSearch('');
                        setParams({}, { replace: true });
                      }}
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Bulk Selection Action Bar */}
          {selected.size > 0 && (
            <div className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-raised px-4 py-2.5 lg:top-0 animate-in fade-in">
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-brand px-2 py-0.5 rounded bg-brand-subtle border border-brand/20">
                  {selected.size} selected
                </span>
                <div className="flex items-center gap-2">
                  <Select
                    aria-label="Set category for selected"
                    className="h-8 w-52 text-xs"
                    value=""
                    onChange={(e) => e.target.value && void bulk('categorize', e.target.value)}
                  >
                    <option value="">Move to category…</option>
                    <CategoryOptions categories={categories} />
                  </Select>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 className="size-3.5 text-danger" />}
                    onClick={() => setConfirmDelete('bulk')}
                  >
                    Delete Selected
                  </Button>
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                Cancel Selection
              </Button>
            </div>
          )}

          <div ref={listTop} className="scroll-mt-20" />
          <ErrorNote error={query.error} />

          {/* Main List Content */}
          {query.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8">
              <Empty
                icon={<Receipt className="size-8 text-ink-3" />}
                title={
                  activeFilters || filters.q
                    ? 'No transactions match these filters'
                    : 'No transactions yet'
                }
                body={
                  activeFilters || filters.q
                    ? 'Try clearing the search query or widening the date range.'
                    : 'Add a manual entry or import a bank statement CSV to get started.'
                }
              />
            </div>
          ) : (
            <div
              className={clsx(
                'transition-opacity divide-y divide-line',
                query.isPlaceholderData && 'pointer-events-none opacity-60'
              )}
              aria-busy={query.isPlaceholderData}
            >
              {/* Select All on Page bar */}
              <div className="flex items-center justify-between border-b border-line bg-surface-raised/30 px-4 py-2 text-xs text-ink-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="size-4 rounded border-line bg-surface text-brand focus:ring-brand accent-brand cursor-pointer"
                    checked={allOnPageSelected}
                    onChange={toggleAllOnPage}
                    aria-label="Select all on this page"
                  />
                  <span>Select all {rows.length} transactions on this page</span>
                </label>
                {pagination && (
                  <span className="font-mono text-[11px] text-ink-3">
                    Page {pagination.page} of {pagination.totalPages}
                  </span>
                )}
              </div>

              {/* Day-grouped list */}
              {groups.map(([date, txns, dailyDelta]) => (
                <div key={date} className="relative">
                  {/* Sticky Day Header with formatted date & daily net balance */}
                  <div className="sticky top-14 z-10 flex items-center justify-between border-b border-line bg-surface/95 px-4 py-1.5 text-xs font-medium text-ink-3 backdrop-blur-md lg:top-0">
                    <span className="font-semibold text-ink">{dateLabel(date, true)}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px]">Day net:</span>
                      <Money
                        amount={dailyDelta}
                        currency={user?.baseCurrency}
                        size="sm"
                        tone={dailyDelta > 0 ? 'positive' : dailyDelta < 0 ? 'neutral' : 'neutral'}
                        sign={dailyDelta > 0 ? 'always' : 'auto'}
                        className="font-semibold"
                      />
                    </div>
                  </div>

                  {/* Transactions within this date */}
                  <div className="divide-y divide-line">
                    {txns.map((t) => {
                      const acc = accountById.get(t.accountId);
                      return (
                        <TransactionRow
                          key={t.id}
                          transaction={t}
                          accountName={acc?.institution || acc?.name || 'Account'}
                          currency={currencyOf(t)}
                          selected={selected.has(t.id)}
                          onToggleSelect={() => toggleSelect(t.id)}
                          onOpenDetails={() => setEditing(t)}
                          onRecategorizeClick={() => setRecategorizing(t)}
                          onDeleteClick={() => setConfirmDelete(t)}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Pagination footer */}
              {pagination && (
                <div className="border-t border-line bg-surface p-4">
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
      )}

      {/* Recategorize & Save Rule Modal */}
      <RecategorizeRuleModal
        open={!!recategorizing}
        onClose={() => setRecategorizing(null)}
        transaction={recategorizing}
      />

      {/* Edit/Create Transaction Modal */}
      {editing && (
        <TransactionModal
          open
          onClose={() => setEditing(null)}
          transaction={editing === 'new' ? null : editing}
        />
      )}

      {/* Transfer Modal */}
      {transfer && <TransferModal open onClose={() => setTransfer(false)} />}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title={confirmDelete === 'bulk' ? `Delete ${selected.size} transactions?` : 'Delete transaction?'}
        body={
          confirmDelete === 'bulk'
            ? 'This permanently removes the selected transactions. Linked transfers will be removed on both sides.'
            : confirmDelete && typeof confirmDelete === 'object'
            ? `“${confirmDelete.narration}” will be permanently removed${
                confirmDelete.transferGroupId ? ', along with the other side of this transfer' : ''
              }.`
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
