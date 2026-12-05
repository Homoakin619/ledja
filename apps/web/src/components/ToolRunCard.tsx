import clsx from 'clsx';
import { Check, ChevronDown, ChevronUp, Loader2, Sparkles, TriangleAlert } from 'lucide-react';
import { useState } from 'react';

export interface ToolRunCardProps {
  label: string;
  status?: 'running' | 'done' | 'error';
  result?: string;
  tone?: 'done' | 'passed' | 'warning' | 'error';
  className?: string;
}

export function ToolRunCard({
  label,
  status = 'done',
  result,
  tone,
  className,
}: ToolRunCardProps) {
  const [expanded, setExpanded] = useState(false);

  const isRunning = status === 'running';
  const isError = status === 'error' || tone === 'error';

  return (
    <div
      className={clsx(
        'group rounded-xl border border-line bg-surface-raised/40 transition-all text-xs overflow-hidden select-none',
        isRunning && 'border-brand/30 bg-brand-subtle/10 animate-pulse',
        isError && 'border-critical/30 bg-critical/5',
        className
      )}
    >
      <div
        className={clsx(
          'flex items-center justify-between gap-2.5 px-3 py-2',
          result && 'cursor-pointer hover:bg-surface-raised/80'
        )}
        onClick={() => result && setExpanded((e) => !e)}
      >
        {/* Left: status indicator + label */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="shrink-0">
            {isRunning ? (
              <Loader2 className="size-3.5 animate-spin text-brand" />
            ) : isError ? (
              <div className="flex size-4 items-center justify-center rounded-full bg-critical/15 text-critical">
                <TriangleAlert className="size-2.5" />
              </div>
            ) : (
              <div className="flex size-4 items-center justify-center rounded-full bg-brand-subtle text-brand border border-brand/20">
                <Check className="size-2.5" />
              </div>
            )}
          </div>

          <span className="font-mono text-[11px] text-ink-2 truncate">
            {label}
          </span>
        </div>

        {/* Right: inline result badge or chevron */}
        <div className="flex items-center gap-2 shrink-0">
          {result && !expanded && (
            <span
              className={clsx(
                'num font-mono text-[11px] font-semibold px-2 py-0.5 rounded border',
                tone === 'passed'
                  ? 'bg-good/15 text-good-text border-good/20'
                  : 'bg-surface border-line text-ink'
              )}
            >
              {result}
            </span>
          )}

          {result && (
            <button
              type="button"
              className="text-ink-3 group-hover:text-ink transition-colors p-0.5"
              aria-label={expanded ? 'Collapse tool output' : 'Expand tool output'}
            >
              {expanded ? (
                <ChevronUp className="size-3" />
              ) : (
                <ChevronDown className="size-3" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Expandable detailed output */}
      {expanded && result && (
        <div className="border-t border-line/60 bg-surface px-3 py-2 text-[11px] font-mono text-ink-2">
          <div className="flex items-center justify-between text-ink-3 mb-1">
            <span>Result payload</span>
            <span className="flex items-center gap-1 text-[10px] text-brand">
              <Sparkles className="size-2.5" /> Deterministic
            </span>
          </div>
          <div className="text-ink font-semibold whitespace-pre-wrap">{result}</div>
        </div>
      )}
    </div>
  );
}
