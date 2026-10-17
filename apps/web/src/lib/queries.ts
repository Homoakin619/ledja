import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from './api';
import type { Account, BudgetRow, Category, Insights, Rule, TransactionPage } from './types';

export const keys = {
  accounts: ['accounts'] as const,
  categories: ['categories'] as const,
  rules: ['rules'] as const,
  insights: (month: string, period: string) => ['insights', period, period === 'all' ? 'all' : month] as const,
  budgets: (month: string) => ['budgets', month] as const,
  transactions: (f: Record<string, string | undefined>, page: number, pageSize: number) => ['transactions', f, page, pageSize] as const,
  imports: ['imports'] as const,
};

export const useAccounts = () => useQuery({ queryKey: keys.accounts, queryFn: () => api<{ accounts: Account[] }>('/accounts').then((r) => r.accounts) });
export const useCategories = () =>
  useQuery({ queryKey: keys.categories, queryFn: () => api<{ categories: Category[] }>('/categories').then((r) => r.categories), staleTime: 60_000 });
export const useRules = () => useQuery({ queryKey: keys.rules, queryFn: () => api<{ rules: Rule[] }>('/rules').then((r) => r.rules) });
export const useInsights = (month: string, period: 'month' | 'all' = 'month') =>
  useQuery({
    queryKey: keys.insights(month, period),
    queryFn: () => api<Insights>(`/insights${qs(period === 'all' ? { period } : { month })}`),
    placeholderData: keepPreviousData,
  });

export interface BudgetsResponse {
  month: string;
  currency: string;
  budgets: BudgetRow[];
  totals: { limit: number; spent: number };
  suggestions: { categoryId: string; name: string; color: string; bucket: string; average3: number; suggested: number; spent: number }[];
}
export const useBudgets = (month: string) => useQuery({ queryKey: keys.budgets(month), queryFn: () => api<BudgetsResponse>(`/budgets${qs({ month })}`) });

/** One numbered page. The previous page stays on screen while the next loads, so the table never flashes empty. */
export const useTransactions = (filters: Record<string, string | undefined>, page = 1, pageSize = 50) =>
  useQuery({
    queryKey: keys.transactions(filters, page, pageSize),
    queryFn: () => api<TransactionPage>(`/transactions${qs({ ...filters, page, pageSize })}`),
    placeholderData: keepPreviousData,
  });

/** Anything that changes money invalidates every money-derived view. */
export function useInvalidateMoney() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      ['transactions', 'accounts', 'insights', 'budgets', 'categories', 'imports'].map((k) => qc.invalidateQueries({ queryKey: [k] })),
    );
}

export function useMoneyMutation<TVars, TResult = unknown>(fn: (v: TVars) => Promise<TResult>) {
  const invalidate = useInvalidateMoney();
  return useMutation({ mutationFn: fn, onSuccess: () => invalidate() });
}
