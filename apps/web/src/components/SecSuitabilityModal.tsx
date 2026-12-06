import clsx from 'clsx';
import { Check, Scale, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useUpdateSuitability } from '../lib/investments';
import type { RiskProfile } from '../lib/types';
import { Button, Modal, useToast } from './ui';

interface SecSuitabilityModalProps {
  open: boolean;
  onClose: () => void;
  currentRiskProfile?: RiskProfile;
  currentHorizonMonths?: number;
  onSuccess?: () => void;
}

interface Question {
  id: string;
  title: string;
  subtitle: string;
  options: { label: string; description: string; score: number }[];
}

const QUESTIONS: Question[] = [
  {
    id: 'income',
    title: '1. Income Predictability & Cash Flow',
    subtitle: 'How consistent is your monthly inflow into your bank accounts?',
    options: [
      { label: 'Highly Predictable', description: 'Stable monthly salary or long-term contract', score: 3 },
      { label: 'Moderate Fluctuations', description: 'Base income with periodic commissions/bonuses', score: 2 },
      { label: 'Variable / Freelance', description: 'Irregular inflows depending on project cycles', score: 1 },
    ],
  },
  {
    id: 'horizon',
    title: '2. Investment Horizon',
    subtitle: 'How long do you intend to keep your surplus capital invested before needing liquidity?',
    options: [
      { label: 'Short Term (1–3 Months)', description: 'Primarily high-liquidity working capital buffer', score: 1 },
      { label: 'Medium Term (3–12 Months)', description: 'Allocating surplus for planned medium-term goals', score: 2 },
      { label: 'Long Term (1–3+ Years)', description: 'Multi-year capital compounding with low liquidity needs', score: 3 },
    ],
  },
  {
    id: 'drawdown',
    title: '3. Market Drawdown & Risk Tolerance',
    subtitle: 'How would you react if an asset temporarily dipped in value due to macro rates?',
    options: [
      { label: 'Zero Capital Loss', description: 'Strict capital preservation only (Money Market & T-Bills)', score: 1 },
      { label: 'Tolerant of Small Fluctuation', description: 'Accept minor rate variations for higher net returns', score: 2 },
      { label: 'Growth Oriented', description: 'Comfortable with volatility for maximum upside', score: 3 },
    ],
  },
  {
    id: 'objective',
    title: '4. Primary Wealth Objective',
    subtitle: 'What is your main financial goal for automated surplus allocation?',
    options: [
      { label: 'Emergency Fund Protection', description: 'Preserve purchasing power while maintaining instant access', score: 1 },
      { label: 'Inflation-Beating Yield', description: 'Consistently outpace inflation via sovereign & institutional assets', score: 2 },
      { label: 'Aggressive Capital Accumulation', description: 'Compound wealth systematically over extended horizons', score: 3 },
    ],
  },
];

export function SecSuitabilityModal({
  open,
  onClose,
  currentRiskProfile = 'conservative',
  currentHorizonMonths = 6,
  onSuccess,
}: SecSuitabilityModalProps) {
  const toast = useToast();
  const suitabilityMutation = useUpdateSuitability();

  const [answers, setAnswers] = useState<Record<string, number>>({
    income: currentRiskProfile === 'aggressive' ? 3 : currentRiskProfile === 'moderate' ? 2 : 1,
    horizon: currentHorizonMonths > 12 ? 3 : currentHorizonMonths >= 3 ? 2 : 1,
    drawdown: currentRiskProfile === 'aggressive' ? 3 : currentRiskProfile === 'moderate' ? 2 : 1,
    objective: currentRiskProfile === 'aggressive' ? 3 : currentRiskProfile === 'moderate' ? 2 : 1,
  });

  const totalScore = Object.values(answers).reduce((sum, v) => sum + v, 0);

  // SEC Classification Rule:
  // Score 4 - 6: Conservative (T-Bills, Money Market)
  // Score 7 - 9: Moderate (Balanced Fixed Income, Ethical Sukuk)
  // Score 10 - 12: Aggressive (Equity / High Yield)
  const computedProfile: RiskProfile =
    totalScore >= 10 ? 'aggressive' : totalScore >= 7 ? 'moderate' : 'conservative';

  const computedHorizon =
    answers.horizon === 3 ? 24 : answers.horizon === 2 ? 6 : 2;

  const handleSelect = (questionId: string, score: number) => {
    setAnswers((prev) => ({ ...prev, [questionId]: score }));
  };

  const handleSave = async () => {
    try {
      await suitabilityMutation.mutateAsync({
        riskProfile: computedProfile,
        horizonMonths: computedHorizon,
      });

      toast({
        message: `Suitability profile updated to ${computedProfile.toUpperCase()} (${computedHorizon} months horizon).`,
      });

      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      toast({
        message: err instanceof Error ? err.message : 'Failed to update suitability profile.',
        tone: 'error',
      });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="SEC Investor Suitability Assessment"
      width="max-w-xl"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted">Determined Tier:</span>
            <span
              className={clsx(
                'rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider',
                computedProfile === 'conservative' && 'bg-good/15 text-good-text',
                computedProfile === 'moderate' && 'bg-primary/15 text-primary',
                computedProfile === 'aggressive' && 'bg-warning/20 text-warning-text',
              )}
            >
              {computedProfile}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose} disabled={suitabilityMutation.isPending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSave}
              loading={suitabilityMutation.isPending}
              icon={<ShieldCheck className="size-4" />}
            >
              Save Suitability Tier
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6 text-sm">
        <div className="rounded-2xl border border-line bg-surface-2/40 p-3.5 text-xs text-ink-2">
          <div className="flex items-start gap-2.5">
            <Scale className="mt-0.5 size-4 shrink-0 text-primary" />
            <p className="leading-relaxed">
              In accordance with Securities and Exchange Commission (SEC) guidelines, this 4-step diagnostic determines your maximum asset risk ceiling. The AI agent will never propose assets exceeding your certified suitability tier.
            </p>
          </div>
        </div>

        {/* 4 Questions */}
        <div className="space-y-5">
          {QUESTIONS.map((q) => (
            <div key={q.id} className="space-y-2.5">
              <div>
                <h4 className="font-bold text-ink">{q.title}</h4>
                <p className="text-xs text-muted mt-0.5">{q.subtitle}</p>
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                {q.options.map((opt) => {
                  const isSelected = answers[q.id] === opt.score;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => handleSelect(q.id, opt.score)}
                      className={clsx(
                        'flex flex-col text-left p-3 rounded-xl border transition-all text-xs',
                        isSelected
                          ? 'border-primary bg-primary/10 text-ink shadow-2xs ring-1 ring-primary/30 font-semibold'
                          : 'border-line bg-surface text-ink-2 hover:bg-surface-2',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold">{opt.label}</span>
                        {isSelected && <Check className="size-3.5 text-primary shrink-0" />}
                      </div>
                      <p className="mt-1 text-[11px] text-muted line-clamp-2 leading-relaxed">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
