import clsx from 'clsx';
import { PiggyBank, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { MonthPicker } from '../components/Layout';
import { Button, Card, Dot, Empty, ErrorNote, IconButton, Input, Meter, PageHeader, Skeleton, useToast } from '../components/ui';
import { api } from '../lib/api';
import { money, monthLabel, pct } from '../lib/format';
import { useMonth } from '../lib/month';
import { useBudgets, useInvalidateMoney } from '../lib/queries';
import type { BudgetRow } from '../lib/types';

const STATUS_TEXT: Record<BudgetRow['status'], string> = {
  ok: 'On track',
  warning: 'Over 80% used',
  at_risk: 'On pace to overspend',
  over: 'Over budget',
};

function LimitEditor({ categoryId, initial, onDone }: { categoryId: string; initial: number; onDone: () => void }) {
  const [value, setValue] = useState(String(initial || ''));
  const [error, setError] = useState<unknown>(null);
  const invalidate = useInvalidateMoney();
  const save = async () => {
    try {
      await api(`/budgets/${categoryId}`, { method: 'PUT', body: { limit: value.replace(/,/g, '') } });
      await invalidate();
      onDone();
    } catch (e) {
      setError(e);
    }
  };
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Input autoFocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="tnum h-8 w-32 text-[13px]" aria-label="Monthly limit" />
      <Button size="sm" variant="primary" type="submit">Save</Button>
      <Button size="sm" variant="ghost" type="button" onClick={onDone}>Cancel</Button>
      {!!error && <span className="text-xs text-critical">{(error as Error).message}</span>}
    </form>
  );
}

export function Budgets() {
  const { month } = useMonth();
  const { data, isLoading, error } = useBudgets(month);
  const invalidate = useInvalidateMoney();
  const toast = useToast();
  const [editing, setEditing] = useState<string | null>(null);
  const currency = data?.currency ?? 'NGN';

  const remove = async (b: BudgetRow) => {
    await api(`/budgets/${b.categoryId}`, { method: 'DELETE' });
    await invalidate();
    toast({ message: `Removed ${b.name} budget` });
  };

  const addSuggested = async (categoryId: string, amount: number, name: string) => {
    await api(`/budgets/${categoryId}`, { method: 'PUT', body: { limit: amount } });
    await invalidate();
    toast({ message: `Budget set for ${name}` });
  };

  const totalPct = data && data.totals.limit > 0 ? data.totals.spent / data.totals.limit : 0;

  return (
    <div>
      <PageHeader title="Budgets" subtitle="Monthly limits per category. Ledger projects where you'll land by month end." actions={<MonthPicker />} />
      <ErrorNote error={error} />
      {isLoading || !data ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Card
            title={`${monthLabel(month)} budgets`}
            subtitle={data.budgets.length ? `${money(data.totals.spent, currency)} of ${money(data.totals.limit, currency)} used (${pct(totalPct)})` : undefined}
          >
            {data.budgets.length === 0 ? (
              <Empty icon={<PiggyBank className="size-8" />} title="No budgets yet" body="Pick a suggestion on the right. Limits are based on what you actually spent over the last three months." />
            ) : (
              <ul className="divide-y divide-line">
                {data.budgets.map((b) => (
                  <li key={b.categoryId} className="py-4 first:pt-0 last:pb-0">
                    <div className="mb-2.5 flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Dot color={b.color} className="size-3" />
                          <span className="font-semibold text-ink">{b.name}</span>
                          <span
                            className={clsx(
                              'rounded-full px-2 py-0.5 text-[11px] font-semibold select-none',
                              b.status === 'ok' && 'bg-good/15 text-good-text',
                              b.status === 'warning' && 'bg-serious/15 text-ink',
                              (b.status === 'at_risk' || b.status === 'over') && 'bg-critical/15 text-critical',
                            )}
                          >
                            {STATUS_TEXT[b.status]}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-ink-2">
                          {b.remaining >= 0 ? `${money(b.remaining, currency)} left` : `${money(-b.remaining, currency)} over limit`}
                          {b.projected > b.spent && b.status !== 'over' && ` · projected ${money(b.projected, currency)} at month end`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button className="tnum rounded-lg px-2 py-1 text-right text-sm transition-colors hover:bg-surface-2" onClick={() => setEditing(b.categoryId)} title="Edit limit">
                          <span className="font-bold text-ink">{money(b.spent, currency)}</span>
                          <span className="text-muted font-normal"> / {money(b.limit, currency)}</span>
                        </button>
                        <IconButton label={`Remove ${b.name} budget`} onClick={() => void remove(b)}>
                          <Trash2 className="size-4" />
                        </IconButton>
                      </div>
                    </div>
                    {editing === b.categoryId ? (
                      <LimitEditor categoryId={b.categoryId} initial={b.limit} onDone={() => setEditing(null)} />
                    ) : (
                      <Meter value={b.spent} max={b.limit} status={b.status} marker={b.projected} label={`${b.name}: ${pct(b.pct)} used`} />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Suggested budgets" subtitle="Based on your 3-month average, rounded up">
            {data.suggestions.length === 0 ? (
              <p className="text-sm text-muted">Every expense category has a budget.</p>
            ) : (
              <ul className="-my-1 divide-y divide-line">
                {data.suggestions.map((s) => (
                  <li key={s.categoryId} className="flex items-center gap-3 py-2.5">
                    <Dot color={s.color} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{s.name}</p>
                      <p className="text-xs text-muted">avg {money(s.average3, currency)}/mo</p>
                    </div>
                    {editing === s.categoryId ? (
                      <LimitEditor categoryId={s.categoryId} initial={s.suggested} onDone={() => setEditing(null)} />
                    ) : s.suggested > 0 ? (
                      <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => void addSuggested(s.categoryId, s.suggested, s.name)}>
                        {money(s.suggested, currency, { compact: true })}
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => setEditing(s.categoryId)}>Set</Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
