import { type HTMLAttributes, forwardRef } from 'react';
import clsx from 'clsx';

export interface V1CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: 'normal' | 'dense' | 'none';
  interactive?: boolean;
}

export const V1Card = forwardRef<HTMLDivElement, V1CardProps>(
  ({ padding = 'normal', interactive = false, className, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={clsx(
          'bg-[#FFFFFF] border border-[#E3E8EF] rounded-[8px] text-[#0B1B33]',
          padding === 'normal' && 'p-6', // 24px per DESIGN.md
          padding === 'dense' && 'p-4',  // 16px
          padding === 'none' && 'p-0',
          interactive && 'hover:border-[#C9D1DC] transition-colors duration-150 cursor-pointer',
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);

V1Card.displayName = 'V1Card';
