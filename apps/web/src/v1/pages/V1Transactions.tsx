import { useState, useMemo } from 'react';
import { Search, Filter, ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Download } from 'lucide-react';
import {
  V1Table,
  V1TableHead,
  V1TableTh,
  V1TableBody,
  V1TableRow,
  V1TableTd,
} from '../components/V1Table';
import { V1Button } from '../components/V1Button';
import { V1Badge } from '../components/V1Badge';
import { V1Money } from '../components/V1Money';
import { V1Card } from '../components/V1Card';
import { formatV1Date, formatV1Money } from '../format';
import { useTransactions, useCategories, useAccounts } from '../../lib/queries';

export function V1Transactions() {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'INFLOW' | 'OUTFLOW'>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const filters = useMemo(() => {
    const f: Record<string, string | undefined> = {};
    if (search.trim()) f.search = search.trim();
    if (categoryFilter) f.category = categoryFilter;
    if (directionFilter !== 'ALL') f.direction = directionFilter;
    return f;
  }, [search, categoryFilter, directionFilter]);

  const { data: pageData, isLoading } = useTransactions(filters, page, pageSize);
  const { data: categories } = useCategories();
  const { data: accounts } = useAccounts();

  const transactions = pageData?.transactions ?? [];
  const totalCount = pageData?.totals?.count ?? pageData?.pagination?.total ?? transactions.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  // Compute summary metrics for current view
  const summary = useMemo(() => {
    let inflowSum = 0;
    let outflowSum = 0;
    transactions.forEach((tx) => {
      if (tx.direction === 'INFLOW') {
        inflowSum += Math.abs(tx.amount);
      } else {
        outflowSum += Math.abs(tx.amount);
      }
    });
    const totalVolume = inflowSum + outflowSum;
    const inflowRatio = totalVolume > 0 ? (inflowSum / totalVolume) * 100 : 50;
    return {
      inflow: inflowSum,
      outflow: outflowSum,
      net: inflowSum - outflowSum,
      inflowRatio,
    };
  }, [transactions]);

  const handleExportCSV = () => {
    const headers = ['Date', 'Narration', 'Account', 'Category', 'Direction', 'Amount'];
    const rows = transactions.map((t) => [
      t.date,
      `"${(t.counterparty || t.narration).replace(/"/g, '""')}"`,
      accounts?.find((a) => a.id === t.accountId)?.name || 'Account',
      t.category?.name || 'Unassigned',
      t.direction,
      t.amount,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `ledger_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 text-left">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-[#5B6779]">
              Double-Entry General Ledger
            </span>
            <span className="w-1 h-1 rounded-full bg-[#5B6779]" />
            <span className="text-[12px] font-medium text-[#0F7B5F]">
              NIP Deduplicated
            </span>
          </div>
          <h1 className="text-[24px] sm:text-[28px] font-bold text-[#0B1B33] tracking-tight">
            Transaction Ledger
          </h1>
          <p className="text-[14px] text-[#5B6779] mt-0.5">
            Immutable bank records with verified categorisation and audit trail.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[13px] text-[#5B6779] font-medium" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {totalCount} total entries
          </span>
          <V1Button
            variant="secondary"
            size="sm"
            onClick={handleExportCSV}
            icon={<Download className="w-3.5 h-3.5 stroke-[1.5]" />}
          >
            Export CSV
          </V1Button>
        </div>
      </div>

      {/* Summary Strip (Page Context with Cash Flow Ratio Bar) */}
      <div className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <V1Card padding="dense" className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-[6px] bg-[#E6F5F0] text-[#0F7B5F] flex items-center justify-center">
                <ArrowDownLeft className="w-4 h-4 stroke-[1.5]" />
              </div>
              <div>
                <span className="text-[12px] text-[#5B6779] font-medium">Page Inflow</span>
                <div className="text-[16px] font-bold text-[#0F7B5F]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  +{formatV1Money(summary.inflow, { decimals: true })}
                </div>
              </div>
            </div>
          </V1Card>

          <V1Card padding="dense" className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-[6px] bg-[#FCECEB] text-[#B42318] flex items-center justify-center">
                <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
              </div>
              <div>
                <span className="text-[12px] text-[#5B6779] font-medium">Page Outflow</span>
                <div className="text-[16px] font-bold text-[#B42318]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  −{formatV1Money(summary.outflow, { decimals: true })}
                </div>
              </div>
            </div>
          </V1Card>

          <V1Card padding="dense" className="flex items-center justify-between">
            <div>
              <span className="text-[12px] text-[#5B6779] font-medium">Page Net Flow</span>
              <div
                className={`text-[16px] font-bold ${
                  summary.net >= 0 ? 'text-[#0F7B5F]' : 'text-[#B42318]'
                }`}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {summary.net >= 0 ? '+' : '−'}
                {formatV1Money(Math.abs(summary.net), { decimals: true })}
              </div>
            </div>
            <V1Badge variant={summary.net >= 0 ? 'positive' : 'negative'}>
              {summary.net >= 0 ? 'Net Positive' : 'Net Negative'}
            </V1Badge>
          </V1Card>
        </div>

        {/* Visual Inflow vs Outflow distribution meter */}
        <div className="h-1.5 w-full bg-[#E3E8EF] rounded-full overflow-hidden flex">
          <div
            style={{ width: `${summary.inflowRatio}%` }}
            className="bg-[#0F7B5F] h-full"
            title={`Inflow: ${summary.inflowRatio.toFixed(1)}%`}
          />
          <div
            style={{ width: `${100 - summary.inflowRatio}%` }}
            className="bg-[#B42318] h-full"
            title={`Outflow: ${(100 - summary.inflowRatio).toFixed(1)}%`}
          />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#FFFFFF] p-3.5 rounded-[8px] border border-[#E3E8EF] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#5B6779] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none stroke-[1.5]" />
          <input
            type="text"
            placeholder="Search narration, reference, or recipient..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full h-[40px] pl-10 pr-4 text-[14px] bg-[#FFFFFF] text-[#0B1B33] border border-[#C9D1DC] rounded-[6px] placeholder:text-[#5B6779]/60 focus:outline-none focus:border-[#1B4DB1]"
          />
        </div>

        {/* Direction Switcher */}
        <div className="flex items-center gap-1 bg-[#F5F7FA] p-1 rounded-[6px] border border-[#E3E8EF] self-start md:self-auto">
          {(['ALL', 'INFLOW', 'OUTFLOW'] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => {
                setDirectionFilter(dir);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-[12px] font-semibold rounded-[4px] transition-colors cursor-pointer ${
                directionFilter === dir
                  ? 'bg-[#FFFFFF] text-[#1B4DB1] border border-[#C9D1DC]'
                  : 'text-[#5B6779] hover:text-[#0B1B33]'
              }`}
            >
              {dir === 'ALL' ? 'All' : dir === 'INFLOW' ? 'Inflows' : 'Outflows'}
            </button>
          ))}
        </div>

        {/* Category Selector */}
        {categories && categories.length > 0 && (
          <div className="w-full md:w-[200px]">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Category"
              className="w-full h-[40px] px-3 text-[13px] bg-[#FFFFFF] text-[#0B1B33] border border-[#C9D1DC] rounded-[6px] focus:outline-none focus:border-[#1B4DB1]"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Ledger Table */}
      {transactions.length > 0 ? (
        <div className="space-y-4">
          <V1Table ariaLabel="Verified Transactions Ledger">
            <V1TableHead>
              <tr>
                <V1TableTh>Date</V1TableTh>
                <V1TableTh>Narration / Entity</V1TableTh>
                <V1TableTh>Account</V1TableTh>
                <V1TableTh>Category</V1TableTh>
                <V1TableTh align="right">Amount</V1TableTh>
              </tr>
            </V1TableHead>
            <V1TableBody>
              {transactions.map((tx) => {
                const isOutflow = tx.direction === 'OUTFLOW';
                const accountName = accounts?.find((a) => a.id === tx.accountId)?.name || 'Default Account';
                const displayCategory = tx.category?.name || 'Unassigned';
                const mainText = tx.counterparty || tx.narration;
                return (
                  <V1TableRow key={tx.id}>
                    <V1TableTd className="text-[#5B6779] whitespace-nowrap text-[13px]">
                      {formatV1Date(tx.date, true)}
                    </V1TableTd>

                    <V1TableTd>
                      <div className="font-semibold text-[#0B1B33]">
                        {mainText}
                      </div>
                      {tx.counterparty && tx.counterparty !== tx.narration && (
                        <div className="text-[12px] text-[#5B6779] truncate max-w-[380px]" title={tx.narration}>
                          {tx.narration}
                        </div>
                      )}
                    </V1TableTd>

                    <V1TableTd className="whitespace-nowrap">
                      <span className="text-[12px] font-medium text-[#5B6779] px-2 py-0.5 rounded bg-[#F5F7FA] border border-[#E3E8EF]">
                        {accountName}
                      </span>
                    </V1TableTd>

                    <V1TableTd>
                      <V1Badge variant="neutral">
                        {displayCategory}
                      </V1Badge>
                    </V1TableTd>

                    <V1TableTd align="right" numeric>
                      <V1Money
                        amount={tx.amount}
                        direction={isOutflow ? 'OUTFLOW' : 'INFLOW'}
                        colorize
                        decimals
                        className="font-semibold text-[14px]"
                      />
                    </V1TableTd>
                  </V1TableRow>
                );
              })}
            </V1TableBody>
          </V1Table>

          {/* Pagination Bar */}
          <div className="flex items-center justify-between pt-2">
            <span className="text-[13px] text-[#5B6779]">
              Page {page} of {totalPages}
            </span>

            <div className="flex items-center gap-2">
              <V1Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                icon={<ChevronLeft className="w-4 h-4 stroke-[1.5]" />}
              >
                Previous
              </V1Button>
              <V1Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                icon={<ChevronRight className="w-4 h-4 stroke-[1.5]" />}
              >
                Next
              </V1Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-[#FFFFFF] border border-[#E3E8EF] rounded-[8px] p-12 text-center flex flex-col items-center justify-center gap-3">
          <Filter className="w-8 h-8 text-[#5B6779] stroke-[1.5]" />
          <h3 className="text-[16px] font-semibold text-[#0B1B33]">
            {isLoading ? 'Loading transactions...' : 'No transactions match these filters.'}
          </h3>
          <p className="text-[13px] text-[#5B6779] max-w-[360px]">
            Try adjusting your search criteria, clearing selected categories, or resetting filters.
          </p>
          {(search || categoryFilter || directionFilter !== 'ALL') && (
            <V1Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearch('');
                setCategoryFilter('');
                setDirectionFilter('ALL');
                setPage(1);
              }}
            >
              Reset filters
            </V1Button>
          )}
        </div>
      )}
    </div>
  );
}
