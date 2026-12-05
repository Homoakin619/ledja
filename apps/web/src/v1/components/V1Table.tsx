import React, { type TableHTMLAttributes } from 'react';
import clsx from 'clsx';

export interface V1TableProps extends TableHTMLAttributes<HTMLTableElement> {
  ariaLabel?: string;
}

export function V1Table({ ariaLabel = 'Financial Ledger', className, children, ...props }: V1TableProps) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={ariaLabel}
      className="w-full overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4DB1] rounded-[8px] border border-[#E3E8EF]"
    >
      <table className={clsx('w-full border-collapse text-left text-[14px]', className)} {...props}>
        {children}
      </table>
    </div>
  );
}

export function V1TableHead({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <thead className={clsx('bg-[#F5F7FA] border-b border-[#E3E8EF]', className)}>
      {children}
    </thead>
  );
}

export function V1TableTh({
  children,
  align = 'left',
  className,
}: {
  children: React.ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
}) {
  return (
    <th
      scope="col"
      className={clsx(
        'py-3 px-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#5B6779] select-none whitespace-nowrap',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        align === 'left' && 'text-left',
        className
      )}
    >
      {children}
    </th>
  );
}

export function V1TableBody({ children, className }: { children: React.ReactNode; className?: string }) {
  return <tbody className={clsx('divide-y divide-[#E3E8EF] bg-[#FFFFFF]', className)}>{children}</tbody>;
}

export function V1TableRow({
  children,
  selected = false,
  className,
  onClick,
}: {
  children: React.ReactNode;
  selected?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <tr
      onClick={onClick}
      className={clsx(
        'transition-colors duration-150',
        selected ? 'bg-[#EAF0FB]' : 'hover:bg-[#F5F7FA]/75',
        onClick && 'cursor-pointer',
        className
      )}
    >
      {children}
    </tr>
  );
}

export function V1TableTd({
  children,
  align = 'left',
  numeric = false,
  className,
  colSpan,
}: {
  children: React.ReactNode;
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
  className?: string;
  colSpan?: number;
}) {
  return (
    <td
      colSpan={colSpan}
      className={clsx(
        'py-[14px] px-4 text-[14px] text-[#0B1B33]',
        align === 'right' || numeric ? 'text-right' : 'text-left',
        align === 'center' && 'text-center',
        numeric && 'font-sans',
        className
      )}
      style={numeric ? { fontVariantNumeric: 'tabular-nums' } : undefined}
    >
      {children}
    </td>
  );
}
