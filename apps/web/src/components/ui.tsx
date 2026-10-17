import clsx from 'clsx';
import { AlertOctagon, AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info, Loader2, X } from 'lucide-react';
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import type { Severity } from '../lib/types';

// ─── Buttons ────────────────────────────────────────────────────────────────

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md';
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors select-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50 disabled:cursor-not-allowed',
        size === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-10 px-4 text-sm',
        variant === 'primary' && 'bg-primary text-on-primary hover:opacity-90',
        variant === 'secondary' && 'bg-surface text-ink ring-1 ring-ring hover:bg-surface-2',
        variant === 'ghost' && 'text-ink-2 hover:bg-surface-2 hover:text-ink',
        variant === 'danger' && 'bg-critical text-white hover:opacity-90',
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

export function IconButton({ label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={clsx('inline-flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-ink', className)}
      {...rest}
    />
  );
}

// ─── Form controls ──────────────────────────────────────────────────────────

const control =
  'h-10 rounded-lg bg-surface px-3 text-sm text-ink ring-1 ring-ring placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ink disabled:opacity-60';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={clsx(control, fullWidthUnlessSized(className), className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={clsx(control, fullWidthUnlessSized(className), 'appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-8', className)} style={{ backgroundImage: CHEVRON }} {...rest}>
      {children}
    </select>
  );
});
/** Controls fill their container unless the caller gives an explicit width (two w-* classes would otherwise conflict). */
const fullWidthUnlessSized = (className?: string) => (/(^|\s)(\w+:)?w-/.test(className ?? '') ? undefined : 'w-full');

const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23898781' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`;

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-ink-2">
        {label}
      </label>
      {children(id)}
      {error ? <p className="text-[13px] text-critical">{error}</p> : hint ? <p className="text-[13px] text-muted">{hint}</p> : null}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; size?: 'sm' | 'md' }) {
  return (
    <div role="radiogroup" className="inline-flex rounded-lg bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            'rounded-md font-medium transition-colors',
            size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13px]',
            value === o.value ? 'bg-surface text-ink shadow-sm ring-1 ring-ring' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ─── Surfaces ───────────────────────────────────────────────────────────────

export function Card({ title, subtitle, action, children, className, bodyClassName, id }: { title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string; id?: string }) {
  return (
    <section id={id} className={clsx('rounded-2xl bg-surface ring-1 ring-ring', className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-4 px-5 pt-4">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {/* A body that opts into p-0 is flush (lists/tables manage their own padding). */}
      <div className={clsx(bodyClassName?.split(' ').includes('p-0') ? title && 'mt-3' : ['p-5', title && 'pt-3'], bodyClassName)}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <div className="mb-3 text-muted">{icon}</div>}
      <p className="font-medium text-ink">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-ink-2">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('size-5 animate-spin text-muted', className)} />;
}

export function PageLoader() {
  return (
    <div className="flex h-64 items-center justify-center">
      <Spinner />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded-lg bg-surface-2', className)} />;
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg bg-critical/10 px-3 py-2.5 text-sm text-critical">
      <AlertOctagon className="mt-0.5 size-4 shrink-0" />
      <span>{error instanceof Error ? error.message : String(error)}</span>
    </div>
  );
}

export function Dot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={clsx('inline-block size-2.5 shrink-0 rounded-full', className)} style={{ background: color }} />;
}

export function UserAvatar({ name, className }: { name?: string; className?: string }) {
  const initials = (name || 'U')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div
      className={clsx(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/80 text-xs font-semibold text-on-primary shadow-2xs select-none',
        className,
      )}
    >
      {initials}
    </div>
  );
}

export { BankLogo } from './BankLogo';


// ─── Pagination ─────────────────────────────────────────────────────────────

/** 1 … 4 5 [6] 7 8 … 20: first, last, and a window around the current page. */
export function pageWindow(page: number, totalPages: number, radius = 1): (number | 'gap')[] {
  const pages = new Set([1, totalPages]);
  for (let p = page - radius; p <= page + radius; p++) if (p >= 1 && p <= totalPages) pages.add(p);
  // Avoid a gap that would hide exactly one page.
  if (page - radius === 3) pages.add(2);
  if (page + radius === totalPages - 2) pages.add(totalPages - 1);
  const sorted = [...pages].sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1]! > 1 ? ['gap' as const, p] : [p]));
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
  pageSizes = [25, 50, 100],
  busy,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  onPageSize?: (s: number) => void;
  pageSizes?: number[];
  busy?: boolean;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const nav = 'inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-[13px] font-medium disabled:pointer-events-none disabled:opacity-40';
  return (
    <nav aria-label="Pagination" className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
      <p className="tnum text-[13px] text-ink-2" aria-live="polite">
        {busy ? <Spinner className="mr-1.5 inline size-3.5 align-[-2px]" /> : null}
        Showing <span className="font-medium text-ink">{from.toLocaleString()}–{to.toLocaleString()}</span> of{' '}
        <span className="font-medium text-ink">{total.toLocaleString()}</span>
      </p>
      <div className="flex items-center gap-3">
        {onPageSize && (
          <label className="hidden items-center gap-2 text-[13px] text-ink-2 sm:flex">
            Per page
            <Select className="h-8 w-20 text-[13px]" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} aria-label="Transactions per page">
              {pageSizes.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </label>
        )}
        <div className="flex items-center gap-1">
          <button className={clsx(nav, 'text-ink-2 hover:bg-surface-2 hover:text-ink')} onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page">
            <ChevronLeft className="size-4" />
          </button>
          {/* Full page list on wider screens; compact "3 / 12" on phones. */}
          <span className="tnum px-2 text-[13px] text-ink-2 sm:hidden">
            {page} / {totalPages}
          </span>
          <div className="hidden items-center gap-1 sm:flex">
            {pageWindow(page, totalPages).map((p, i) =>
              p === 'gap' ? (
                <span key={`gap-${i}`} className="px-1 text-muted" aria-hidden>…</span>
              ) : (
                <button
                  key={p}
                  onClick={() => onPage(p)}
                  aria-current={p === page ? 'page' : undefined}
                  aria-label={`Page ${p}`}
                  className={clsx(nav, 'tnum', p === page ? 'bg-primary text-on-primary' : 'text-ink-2 hover:bg-surface-2 hover:text-ink')}
                >
                  {p}
                </button>
              ),
            )}
          </div>
          <button className={clsx(nav, 'text-ink-2 hover:bg-surface-2 hover:text-ink')} onClick={() => onPage(page + 1)} disabled={page >= totalPages} aria-label="Next page">
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
    </nav>
  );
}

// ─── Status ─────────────────────────────────────────────────────────────────

const SEVERITY: Record<Severity, { icon: typeof Info; label: string; color: string }> = {
  critical: { icon: AlertOctagon, label: 'Act now', color: 'var(--critical)' },
  warning: { icon: AlertTriangle, label: 'Watch', color: 'var(--serious)' },
  info: { icon: Info, label: 'Tip', color: 'var(--muted)' },
  good: { icon: CheckCircle2, label: 'On track', color: 'var(--good)' },
};

/** Status is never colour-only: icon + label always travel together. */
export function SeverityTag({ severity }: { severity: Severity }) {
  const s = SEVERITY[severity];
  const Icon = s.icon;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-2">
      <Icon className="size-3.5" style={{ color: s.color }} aria-hidden />
      {s.label}
    </span>
  );
}

export function SeverityIcon({ severity, className }: { severity: Severity; className?: string }) {
  const s = SEVERITY[severity];
  const Icon = s.icon;
  return <Icon className={clsx('size-5 shrink-0', className)} style={{ color: s.color }} aria-label={s.label} />;
}

/** Progress meter. Fill carries severity; track is a lighter step of the same hue. */
export function Meter({ value, max = 1, status = 'ok', marker, label }: { value: number; max?: number; status?: 'ok' | 'warning' | 'at_risk' | 'over'; marker?: number; label: string }) {
  const pctVal = Math.min(100, Math.max(0, (value / max) * 100));
  const color = status === 'over' ? 'var(--critical)' : status === 'at_risk' ? 'var(--serious)' : status === 'warning' ? 'var(--warning)' : 'var(--series-income)';
  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full" style={{ background: `color-mix(in oklab, ${color} 16%, transparent)` }} role="meter" aria-label={label} aria-valuenow={Math.round(pctVal)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pctVal}%`, background: color }} />
      {marker !== undefined && marker > 0 && marker <= max * 1.5 && (
        <div className="absolute top-0 h-full w-0.5 bg-ink/60" style={{ left: `${Math.min(99.5, (marker / max) * 100)}%` }} title="Projected by month end" />
      )}
    </div>
  );
}

// ─── Modal ──────────────────────────────────────────────────────────────────

export function Modal({ open, onClose, title, children, footer, width = 'max-w-lg' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; width?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('input,select,textarea,button:not([data-close])')?.focus());
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus();
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={clsx('animate-in flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-surface shadow-2xl ring-1 ring-ring sm:rounded-2xl', width)}>
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <IconButton label="Close" data-close onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </header>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, body, confirmLabel = 'Delete', loading, disabled }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; body: ReactNode; confirmLabel?: string; loading?: boolean; disabled?: boolean }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      width="max-w-md"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={onConfirm} loading={loading} disabled={disabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm text-ink-2">{body}</div>
    </Modal>
  );
}

// ─── Toasts ─────────────────────────────────────────────────────────────────

interface Toast {
  id: number;
  message: ReactNode;
  action?: { label: string; onClick: () => void };
  tone?: 'default' | 'error';
}
const ToastCtx = createContext<(t: Omit<Toast, 'id'>) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [...ts, { ...t, id }]);
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), t.action ? 9000 : 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      {createPortal(
        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4">
          {toasts.map((t) => (
            <div key={t.id} className={clsx('animate-in pointer-events-auto flex max-w-md items-center gap-3 rounded-xl px-4 py-3 text-sm shadow-lg', t.tone === 'error' ? 'bg-critical text-white' : 'bg-primary text-on-primary')}>
              <span>{t.message}</span>
              {t.action && (
                <button
                  className="shrink-0 font-semibold underline underline-offset-2"
                  onClick={() => {
                    t.action!.onClick();
                    setToasts((ts) => ts.filter((x) => x.id !== t.id));
                  }}
                >
                  {t.action.label}
                </button>
              )}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastCtx.Provider>
  );
}
