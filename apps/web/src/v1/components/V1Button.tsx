import React, { type ButtonHTMLAttributes } from 'react';
import clsx from 'clsx';

export interface V1ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'md' | 'sm';
  fullWidth?: boolean;
  icon?: React.ReactNode;
}

/**
 * V1Button per DESIGN.md §Components:
 * Height 44 (md), padding 0 20, radius 6, 14/600.
 * Primary: #1B4DB1 bg, white text, #143A85 hover
 * Secondary: white bg, #C9D1DC border, #0B1B33 text
 * Ghost: text only, #1B4DB1
 * Focus: 2px primary outline, 2px offset.
 * Disabled: 40% opacity.
 */
export function V1Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  icon,
  className,
  children,
  disabled,
  ...props
}: V1ButtonProps) {
  return (
    <button
      disabled={disabled}
      className={clsx(
        'inline-flex items-center justify-center gap-2 font-semibold transition-colors duration-150',
        'focus-visible:outline-2 focus-visible:outline-[#1B4DB1] focus-visible:outline-offset-2',
        size === 'md' ? 'h-[44px] px-5 text-[14px] leading-none' : 'h-[36px] px-3.5 text-[13px] leading-none',
        'rounded-[6px] shrink-0',
        disabled && 'opacity-40 cursor-not-allowed pointer-events-none',
        variant === 'primary' &&
          'bg-[#1B4DB1] text-[#FFFFFF] hover:bg-[#143A85] active:bg-[#143A85] border-transparent shadow-none',
        variant === 'secondary' &&
          'bg-[#FFFFFF] text-[#0B1B33] border border-[#C9D1DC] hover:bg-[#F5F7FA] active:bg-[#E3E8EF]',
        variant === 'ghost' &&
          'bg-transparent text-[#1B4DB1] hover:bg-[#EAF0FB] active:bg-[#EAF0FB] border-transparent',
        fullWidth && 'w-full',
        className
      )}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </button>
  );
}
