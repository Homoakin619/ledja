import clsx from 'clsx';
import { useEffect, useState } from 'react';

export interface HealthSubMetric {
  label: string;
  value: string | number;
  pct: number; // 0 to 100
  color?: 'brand' | 'warning' | 'danger' | 'accent';
  isMoney?: boolean;
}

export interface HealthDialProps {
  score: number;
  band?: string;
  subMetrics?: HealthSubMetric[];
  className?: string;
  compact?: boolean;
}

export function HealthDial({
  score = 82,
  band = 'Strong',
  subMetrics,
  className,
  compact = false,
}: HealthDialProps) {
  const [animatedScore, setAnimatedScore] = useState(0);

  useEffect(() => {
    // Respect reduced motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setAnimatedScore(score);
      return;
    }
    const timer = setTimeout(() => {
      setAnimatedScore(score);
    }, 100);
    return () => clearTimeout(timer);
  }, [score]);

  // Color band
  const bandColor =
    score >= 70 ? 'var(--c-brand)' : score >= 40 ? 'var(--c-warning)' : 'var(--c-danger)';
  const bandBadgeBg =
    score >= 70
      ? 'bg-brand-subtle text-brand-text'
      : score >= 40
      ? 'bg-warning-subtle text-warning'
      : 'bg-danger-subtle text-danger';

  // SVG Gauge Math (260 degree arc)
  const size = compact ? 160 : 200;
  const strokeWidth = compact ? 12 : 14;
  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  
  // 260 degrees arc (from 140deg to 400deg)
  const totalAngle = 260;
  const circumference = 2 * Math.PI * radius;
  const arcLength = (totalAngle / 360) * circumference;
  const strokeDashoffset = arcLength - (arcLength * Math.min(100, Math.max(0, animatedScore))) / 100;

  const defaultMetrics: HealthSubMetric[] = subMetrics ?? [
    { label: 'Savings rate', value: '25%', pct: 25, color: 'brand' },
    { label: 'Emergency runway', value: '6.2 months', pct: 62, color: 'brand' },
    { label: 'Cash flow', value: '+₦340,000', pct: 68, color: 'brand' },
    { label: '50/30/20 adherence', value: '78%', pct: 78, color: 'warning' },
  ];

  return (
    <div className={clsx('flex flex-col h-full justify-between', className)}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-base font-semibold text-ink">Financial health</h3>
        <span className={clsx('px-2.5 py-0.5 rounded-sm text-xs font-medium', bandBadgeBg)}>
          {band}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6 my-auto pt-2">
        {/* Radial Gauge */}
        <div
          className="relative shrink-0 flex items-center justify-center select-none"
          style={{ width: size, height: size }}
          role="img"
          aria-label={`Financial health score: ${score} of 100, ${band}`}
        >
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="transform rotate-[140deg] overflow-visible"
          >
            {/* Background Track */}
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="var(--c-surface-raised)"
              strokeWidth={strokeWidth}
              strokeDasharray={`${arcLength} ${circumference}`}
              strokeLinecap="round"
            />
            {/* Animated Value Arc */}
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke={bandColor}
              strokeWidth={strokeWidth}
              strokeDasharray={`${arcLength} ${circumference}`}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className="transition-[stroke-dashoffset] duration-900 ease-out"
            />
          </svg>

          {/* Center text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="num text-4xl sm:text-5xl font-medium tracking-tight text-ink">
              {score}
            </span>
            <span className="text-xs text-ink-3 font-normal mt-0.5">of 100</span>
          </div>
        </div>

        {/* Sub-metrics Progress Bars */}
        <div className="w-full flex-1 flex flex-col justify-center space-y-4">
          {defaultMetrics.map((m) => {
            const barBg =
              m.color === 'warning'
                ? 'bg-amber-500'
                : m.color === 'danger'
                ? 'bg-rose-500'
                : 'bg-brand';

            return (
              <div key={m.label} className="w-full flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-2 font-medium">{m.label}</span>
                  <span className="num font-semibold text-ink">{m.value}</span>
                </div>
                <div className="w-full h-1 bg-surface-raised rounded-full overflow-hidden">
                  <div
                    className={clsx('h-full rounded-full transition-[width] duration-700', barBg)}
                    style={{ width: `${Math.min(100, Math.max(0, m.pct))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
