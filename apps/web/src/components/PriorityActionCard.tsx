import clsx from 'clsx';
import { AlertTriangle, TrendingUp, Utensils } from 'lucide-react';
import type { ReactNode } from 'react';

export interface PriorityAction {
  id: string;
  icon?: 'warning' | 'alert' | 'invest';
  title: string;
  body: string;
  cta: string;
  primary?: boolean;
  onAction?: () => void;
}

export function PriorityActionCard({
  icon = 'warning',
  title,
  body,
  cta,
  primary = false,
  onAction,
}: PriorityAction) {
  let iconEl: ReactNode;
  let iconBg: string;

  if (icon === 'invest') {
    iconEl = <TrendingUp className="size-4 text-brand" />;
    iconBg = 'bg-brand-subtle';
  } else if (icon === 'alert') {
    iconEl = <Utensils className="size-4 text-amber-500" />;
    iconBg = 'bg-amber-500/15';
  } else {
    iconEl = <AlertTriangle className="size-4 text-amber-500" />;
    iconBg = 'bg-amber-500/15';
  }

  return (
    <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-surface-raised/40 hover:bg-surface-raised/70 border border-line transition-colors">
      <div className="flex items-center gap-3.5 min-w-0">
        <div className={clsx('size-9 rounded-lg flex items-center justify-center shrink-0', iconBg)}>
          {iconEl}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink truncate">{title}</p>
          <p className="text-xs text-ink-3 truncate mt-0.5">{body}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onAction}
        className={clsx(
          'shrink-0 text-xs font-medium px-3.5 py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap',
          primary
            ? 'bg-brand text-on-brand font-semibold hover:bg-brand-hover shadow-xs'
            : 'bg-surface-raised hover:bg-surface border border-line-strong text-ink'
        )}
      >
        {cta}
      </button>
    </div>
  );
}
