import { Check } from 'lucide-react';
import { COPY } from '../content/compliance';

export function DeterministicBadge({ className }: { className?: string }) {
  return (
    <div
      title="Ledja calculates this from your imported transactions with fixed formulas. AI never does the arithmetic."
      className={`inline-flex items-center gap-1.5 rounded-sm bg-accent-subtle px-2.5 py-1 text-xs font-medium text-accent ${className ?? ''}`}
    >
      <Check className="size-3.5 stroke-[2.5]" aria-hidden />
      <span>{COPY.deterministic}</span>
    </div>
  );
}
