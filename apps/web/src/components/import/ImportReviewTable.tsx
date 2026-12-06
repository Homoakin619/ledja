import clsx from 'clsx';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Undo2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { dateLabel } from '../../lib/format';
import { Money } from '../Money';

export interface ReviewRow {
  line: number;
  date: string;
  counterparty: string;
  narration: string;
  direction: 'INFLOW' | 'OUTFLOW';
  amount: number;
  category: string;
  categoryColor?: string;
  needsReview?: boolean;
}

const CATEGORY_OPTIONS = [
  { name: 'Income', color: '#10B981' },
  { name: 'Food & Dining', color: '#F59E0B' },
  { name: 'Rent & Housing', color: '#06B6D4' },
  { name: 'Transport & Fuel', color: '#3B82F6' },
  { name: 'Subscriptions', color: '#EC4899' },
  { name: 'Utilities & Bills', color: '#8B5CF6' },
  { name: 'Transfer & Sweep', color: '#64748B' },
  { name: 'Bank Charges & Fees', color: '#EF4444' },
];

export function ImportReviewTable({
  fileName,
  bankName = 'GTBank',
  dateRange = '01 Aug – 30 Sep',
  totalCount = 342,
  duplicateCount = 4,
  rows = [],
  onConfirm,
  onUndo,
  loading = false,
  className,
}: {
  fileName: string;
  bankName?: string;
  dateRange?: string;
  totalCount?: number;
  duplicateCount?: number;
  rows: ReviewRow[];
  onConfirm: () => void;
  onUndo?: () => void;
  loading?: boolean;
  className?: string;
}) {
  const [filterNeedsReview, setFilterNeedsReview] = useState(false);
  const [expandedLine, setExpandedLine] = useState<number | null>(null);
  const [localRows, setLocalRows] = useState<ReviewRow[]>(rows);
  const [activeEditingLine, setActiveEditingLine] = useState<number | null>(null);

  const needsReviewCount = useMemo(
    () => localRows.filter((r) => r.needsReview).length,
    [localRows]
  );

  const displayedRows = useMemo(() => {
    if (filterNeedsReview) {
      return localRows.filter((r) => r.needsReview);
    }
    return localRows;
  }, [localRows, filterNeedsReview]);

  const handleUpdateCategory = (line: number, newCategory: string, newColor: string) => {
    setLocalRows((prev) =>
      prev.map((r) =>
        r.line === line
          ? {
              ...r,
              category: newCategory,
              categoryColor: newColor,
              needsReview: false,
            }
          : r
      )
    );
    setActiveEditingLine(null);
  };

  return (
    <div
      className={clsx(
        'rounded-2xl bg-surface border border-line overflow-hidden shadow-xs',
        className
      )}
    >
      {/* Table Top Header Bar */}
      <div className="p-5 border-b border-line flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-base font-semibold text-ink">{fileName}</h3>
            <span className="px-2.5 py-0.5 rounded-md bg-surface-raised border border-line text-xs font-medium text-ink-2">
              {bankName} · {totalCount} transactions · {dateRange}
            </span>
          </div>

          <p className="text-xs text-ink-3 mt-1 flex items-center gap-2">
            <span>{duplicateCount} duplicates identified and skipped automatically.</span>
            {needsReviewCount > 0 && (
              <span className="text-amber-400 font-medium">
                {needsReviewCount} entries require category review.
              </span>
            )}
          </p>
        </div>

        {/* Filter Chip & Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          {needsReviewCount > 0 && (
            <button
              type="button"
              onClick={() => setFilterNeedsReview((prev) => !prev)}
              className={clsx(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer',
                filterNeedsReview
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-2xs'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20'
              )}
            >
              <AlertCircle className="size-3.5" />
              <span>Needs review ({needsReviewCount})</span>
            </button>
          )}

          {onUndo && (
            <button
              type="button"
              onClick={onUndo}
              title="Revert within 30 days"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-danger/30 text-danger hover:bg-danger-subtle text-xs font-semibold transition-colors cursor-pointer"
            >
              <Undo2 className="size-3.5" />
              <span>Undo last import</span>
            </button>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand text-on-brand text-xs font-semibold hover:bg-brand-hover shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <Check className="size-3.5 stroke-[2.5]" />
            <span>{loading ? 'Committing…' : 'Confirm import'}</span>
          </button>
        </div>
      </div>

      {/* Transactions Review Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-surface-raised/40 border-b border-line text-ink-3 font-medium">
            <tr>
              <th className="py-3 px-5">Date</th>
              <th className="py-3 px-4">Counterparty / Cleaned Merchant</th>
              <th className="py-3 px-4">Raw Narration</th>
              <th className="py-3 px-3 text-center">Type</th>
              <th className="py-3 px-4 text-right">Amount</th>
              <th className="py-3 px-5">Auto-category</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {displayedRows.map((row) => {
              const isExpanded = expandedLine === row.line;
              const isEditing = activeEditingLine === row.line;

              return (
                <tr
                  key={row.line}
                  className={clsx(
                    'hover:bg-surface-raised/40 transition-colors',
                    row.needsReview && 'bg-amber-500/5'
                  )}
                >
                  {/* Date */}
                  <td className="py-3.5 px-5 whitespace-nowrap text-ink-2">
                    {dateLabel(row.date)}
                  </td>

                  {/* Cleaned Counterparty */}
                  <td className="py-3.5 px-4">
                    <span className="font-semibold text-ink text-sm block">
                      {row.counterparty}
                    </span>
                  </td>

                  {/* Raw Bank Narration (Truncated with Inline Expand) */}
                  <td className="py-3.5 px-4 max-w-xs">
                    <div
                      onClick={() => setExpandedLine(isExpanded ? null : row.line)}
                      title="Click to toggle full bank narration"
                      className="cursor-pointer group flex items-baseline gap-1"
                    >
                      <span
                        className={clsx(
                          'num font-mono text-[11px] text-ink-3 transition-colors group-hover:text-ink',
                          !isExpanded && 'truncate block'
                        )}
                      >
                        {row.narration}
                      </span>
                    </div>
                  </td>

                  {/* Debit / Credit Badge */}
                  <td className="py-3.5 px-3 text-center whitespace-nowrap">
                    <span
                      className={clsx(
                        'text-[10px] font-semibold px-2 py-0.5 rounded-sm border uppercase',
                        row.direction === 'INFLOW'
                          ? 'bg-brand-subtle text-brand border-brand/20'
                          : 'bg-surface-raised text-ink-2 border-line'
                      )}
                    >
                      {row.direction === 'INFLOW' ? 'Credit' : 'Debit'}
                    </span>
                  </td>

                  {/* Amount */}
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <Money
                      amount={row.direction === 'INFLOW' ? row.amount : -row.amount}
                      size="sm"
                      tone={row.direction === 'INFLOW' ? 'positive' : 'neutral'}
                      sign={row.direction === 'INFLOW' ? 'always' : 'auto'}
                      className="font-semibold"
                    />
                  </td>

                  {/* Auto-category Badge / Editable Selector */}
                  <td className="py-3.5 px-5 relative">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <select
                          autoFocus
                          value={row.category}
                          onChange={(e) => {
                            const match = CATEGORY_OPTIONS.find((c) => c.name === e.target.value);
                            handleUpdateCategory(
                              row.line,
                              e.target.value,
                              match?.color || 'var(--c-accent)'
                            );
                          }}
                          onBlur={() => setActiveEditingLine(null)}
                          className="text-xs bg-surface border border-line-strong rounded px-2 py-1 text-ink focus:outline-none focus:ring-1 focus:ring-focus cursor-pointer"
                        >
                          {CATEGORY_OPTIONS.map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveEditingLine(row.line)}
                        title="Click to recategorise"
                        className={clsx(
                          'group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer',
                          row.needsReview
                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/30 hover:bg-amber-500/25'
                            : 'bg-surface-raised hover:bg-surface border-line text-ink-2 hover:text-ink'
                        )}
                      >
                        <span
                          className="size-1.5 rounded-full shrink-0"
                          style={{ background: row.categoryColor || 'var(--c-brand)' }}
                        />
                        <span className="truncate">{row.category}</span>
                        {row.needsReview && (
                          <span className="text-[10px] text-amber-400 font-bold ml-1">
                            • Review
                          </span>
                        )}
                        <ChevronDown className="size-3 opacity-0 group-hover:opacity-100 transition-opacity ml-0.5" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {displayedRows.length === 0 && (
        <div className="p-8 text-center text-xs text-ink-3">
          No transactions match the selected filter.
        </div>
      )}
    </div>
  );
}
