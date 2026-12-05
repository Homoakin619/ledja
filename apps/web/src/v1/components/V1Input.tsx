import { type InputHTMLAttributes, forwardRef, useId } from 'react';
import clsx from 'clsx';

export interface V1InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string;
  optional?: boolean;
}

export const V1Input = forwardRef<HTMLInputElement, V1InputProps>(
  ({ label, helperText, error, optional, className, id: customId, ...props }, ref) => {
    const generatedId = useId();
    const id = customId || generatedId;
    const errorId = `${id}-error`;
    const helperId = `${id}-helper`;

    return (
      <div className="flex flex-col gap-1.5 text-left w-full">
        <label
          htmlFor={id}
          className="text-[13px] font-semibold text-[#0B1B33] flex items-center justify-between"
        >
          <span>{label}</span>
          {optional && <span className="text-[12px] font-normal text-[#5B6779]">Optional</span>}
        </label>
        <div className="relative">
          <input
            ref={ref}
            id={id}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : helperText ? helperId : undefined}
            className={clsx(
              'w-full h-[44px] px-3.5 text-[15px] bg-[#FFFFFF] text-[#0B1B33]',
              'rounded-[6px] border transition-colors duration-150',
              'placeholder:text-[#5B6779]/60',
              'focus-visible:outline-2 focus-visible:outline-[#1B4DB1] focus-visible:outline-offset-2',
              error
                ? 'border-[#B42318] focus-visible:outline-[#B42318]'
                : 'border-[#C9D1DC] hover:border-[#5B6779]',
              props.disabled && 'opacity-40 cursor-not-allowed bg-[#F5F7FA]',
              className
            )}
            {...props}
          />
        </div>
        {error ? (
          <p id={errorId} className="text-[13px] text-[#B42318] font-normal">
            {error}
          </p>
        ) : helperText ? (
          <p id={helperId} className="text-[13px] text-[#5B6779] font-normal">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);

V1Input.displayName = 'V1Input';
