import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from './api';
import { useInvalidateMoney } from './queries';
import type {
  ApproveProposalResult,
  InvestmentProfile,
  InvestmentProposal,
  PortfolioSummary,
  ProposalStatus,
  RiskProfile,
  SurplusCalculation,
  WithdrawalIntent,
} from './types';

export const investmentKeys = {
  profile: ['investments', 'profile'] as const,
  proposals: (status?: string) => ['investments', 'proposals', status ?? 'all'] as const,
  portfolio: ['investments', 'portfolio'] as const,
};

export interface ProfileResponse {
  profile: InvestmentProfile;
  surplus: SurplusCalculation;
}

export function useInvestmentProfile() {
  return useQuery({
    queryKey: investmentKeys.profile,
    queryFn: () => api<ProfileResponse>('/investments/profile'),
  });
}

export function useProposals(status?: ProposalStatus) {
  return useQuery({
    queryKey: investmentKeys.proposals(status),
    queryFn: () =>
      api<{ proposals: InvestmentProposal[] }>(`/investments/proposals${qs({ status })}`).then(
        (r) => r.proposals,
      ),
  });
}

export function usePortfolio() {
  return useQuery({
    queryKey: investmentKeys.portfolio,
    queryFn: () => api<PortfolioSummary>('/investments/portfolio'),
  });
}

export function useApproveProposal() {
  const qc = useQueryClient();
  const invalidateMoney = useInvalidateMoney();

  return useMutation({
    mutationFn: ({ id }: { id: string }) =>
      api<ApproveProposalResult>(`/investments/proposals/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['investments'] });
      void invalidateMoney();
    },
  });
}

export function useExecuteAvailableProposal() {
  const qc = useQueryClient();
  const invalidateMoney = useInvalidateMoney();

  return useMutation({
    mutationFn: ({ id }: { id: string }) =>
      api<ApproveProposalResult>(`/investments/proposals/${encodeURIComponent(id)}/execute-available`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['investments'] });
      void invalidateMoney();
    },
  });
}

export function useRejectProposal() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id }: { id: string }) =>
      api<{ ok: boolean; status: ProposalStatus }>(`/investments/proposals/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['investments', 'proposals'] });
    },
  });
}

export interface KycInput {
  bvn: string;
  phoneNumber?: string;
  firstName?: string;
  lastName?: string;
}

export function useKycOnboarding() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (data: KycInput) =>
      api<{
        ok: boolean;
        kycStatus: string;
        virtualNubanAccountNumber?: string;
        virtualNubanBankName?: string;
        virtualNubanAccountName?: string;
      }>('/investments/onboarding/kyc', {
        method: 'POST',
        body: data,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['investments'] });
    },
  });
}

export function useUpdateSuitability() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (data: { riskProfile?: RiskProfile; horizonMonths?: number }) =>
      api<{ ok: boolean; profile: InvestmentProfile }>('/investments/suitability', {
        method: 'PUT',
        body: data,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['investments', 'profile'] });
    },
  });
}

export function useLiquidateHolding() {
  const qc = useQueryClient();
  const invalidateMoney = useInvalidateMoney();

  return useMutation({
    mutationFn: ({ id, amount, units }: { id: string; amount?: string; units?: string }) =>
      api<{ ok: boolean; status: string; walletBalance?: number }>(
        `/investments/portfolio/${encodeURIComponent(id)}/liquidate`,
        {
          method: 'POST',
          body: { amount, units },
        },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['investments'] });
      void invalidateMoney();
    },
  });
}

export function useSimulateFunding() {
  const qc = useQueryClient();
  const invalidateMoney = useInvalidateMoney();

  return useMutation({
    mutationFn: (data: { amount: number; userId?: string }) =>
      api<{ ok: boolean; newBalance: number; executedCount: number }>('/investments/dev/simulate-funding', {
        method: 'POST',
        body: data,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['investments'] });
      void invalidateMoney();
    },
  });
}

export function useWithdrawalIntents() {
  return useQuery({
    queryKey: ['investments', 'withdrawals'] as const,
    queryFn: () => api<{ intents: WithdrawalIntent[] }>('/investments/withdrawals').then((r) => r.intents),
  });
}

export function useCancelWithdrawal() {
  const qc = useQueryClient();
  const invalidateMoney = useInvalidateMoney();

  return useMutation({
    mutationFn: (reference: string) =>
      api<{ ok: boolean }>(`/investments/withdrawals/${encodeURIComponent(reference)}/cancel`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['investments'] });
      void invalidateMoney();
    },
  });
}

export function useInitiateWithdrawal() {
  const qc = useQueryClient();
  const invalidateMoney = useInvalidateMoney();

  return useMutation({
    mutationFn: (data: { bankId: string; amount: number }) =>
      api<{ reference: string; status: string }>('/investments/withdrawals/initiate', {
        method: 'POST',
        body: data,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['investments'] });
      void invalidateMoney();
    },
  });
}

