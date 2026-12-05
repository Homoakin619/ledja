import React from 'react';
import clsx from 'clsx';

export interface V1BadgeProps {
  children: React.ReactNode;
  variant?: 'primary' | 'positive' | 'negative' | 'caution' | 'neutral';
  icon?: React.ReactNode;
  className?: string;
}

export function V1Badge({
  children,
  variant = 'neutral',
  icon,
  className,
}: V1BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[999px] text-[12px] font-semibold tracking-wide whitespace-nowrap',
        variant === 'primary' && 'bg-[#EAF0FB] text-[#1B4DB1]',
        variant === 'positive' && 'bg-[#E6F5F0] text-[#0F7B5F]',
        variant === 'negative' && 'bg-[#FCECEB] text-[#B42318]',
        variant === 'caution' && 'bg-[#FEF3EB] text-[#B54708]',
        variant === 'neutral' && 'bg-[#F0F4F8] text-[#5B6779]',
        className
      )}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}
