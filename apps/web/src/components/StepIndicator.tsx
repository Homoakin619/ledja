import clsx from 'clsx';
import { Check } from 'lucide-react';

export interface StepItem {
  id: string | number;
  label: string;
}

export function StepIndicator({
  steps,
  currentStep,
  className,
}: {
  steps: StepItem[];
  currentStep: number; // 0-indexed
  className?: string;
}) {
  return (
    <div className={clsx('w-full flex items-center justify-between', className)}>
      {steps.map((step, idx) => {
        const isDone = idx < currentStep;
        const isCurrent = idx === currentStep;

        return (
          <div key={step.id} className="flex-1 flex items-center">
            {/* Step node */}
            <div className="flex items-center gap-2.5">
              <div
                className={clsx(
                  'size-7 rounded-full flex items-center justify-center text-xs font-semibold select-none transition-all',
                  isDone
                    ? 'bg-brand text-on-brand shadow-glow-brand'
                    : isCurrent
                    ? 'border-2 border-brand text-brand bg-brand-subtle'
                    : 'border border-line-strong text-ink-3 bg-surface-raised'
                )}
                aria-current={isCurrent ? 'step' : undefined}
              >
                {isDone ? <Check className="size-3.5 stroke-[2.5]" /> : idx + 1}
              </div>
              <span
                className={clsx(
                  'text-xs font-medium hidden sm:inline whitespace-nowrap',
                  isDone
                    ? 'text-ink font-semibold'
                    : isCurrent
                    ? 'text-brand font-semibold'
                    : 'text-ink-3'
                )}
              >
                {step.label}
              </span>
            </div>

            {/* Connecting line */}
            {idx < steps.length - 1 && (
              <div
                className={clsx(
                  'flex-1 h-0.5 mx-3 rounded-full transition-colors',
                  isDone ? 'bg-brand' : 'bg-surface-raised'
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
