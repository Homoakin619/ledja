import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { V1Card } from './V1Card';
import { V1Badge } from './V1Badge';

export interface V1InsightCardProps {
  icon: React.ReactNode;
  category?: string;
  title: string;
  finding: React.ReactNode; // e.g. "You spent ₦41,200 more on dining than last month."
  actionText?: string;
  onAction?: () => void;
  whyThis?: string;
  assumption?: string;
}

export function V1InsightCard({
  icon,
  category,
  title,
  finding,
  actionText,
  onAction,
  whyThis,
  assumption,
}: V1InsightCardProps) {
  const [isWhyOpen, setIsWhyOpen] = useState(false);

  return (
    <V1Card padding="normal" className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[6px] bg-[#EAF0FB] text-[#1B4DB1] flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div>
            <h3 className="text-[15px] font-semibold text-[#0B1B33] leading-snug">{title}</h3>
            {category && (
              <span className="text-[12px] text-[#5B6779] font-medium block">
                {category}
              </span>
            )}
          </div>
        </div>

        {category && !title && (
          <V1Badge variant="neutral">{category}</V1Badge>
        )}
      </div>

      <div className="text-[14px] text-[#0B1B33] leading-relaxed">
        {finding}
      </div>

      {(actionText || whyThis) && (
        <div className="pt-2 border-t border-[#E3E8EF] flex items-center justify-between text-[13px] flex-wrap gap-2">
          {actionText && (
            <button
              type="button"
              onClick={onAction}
              className="text-[#1B4DB1] font-semibold hover:underline cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#1B4DB1]"
            >
              {actionText} →
            </button>
          )}

          {whyThis && (
            <button
              type="button"
              onClick={() => setIsWhyOpen(!isWhyOpen)}
              className="inline-flex items-center gap-1 text-[#5B6779] hover:text-[#0B1B33] font-medium cursor-pointer ml-auto focus:outline-none"
              aria-expanded={isWhyOpen}
            >
              <span>Why this?</span>
              {isWhyOpen ? <ChevronUp className="w-3.5 h-3.5 stroke-[1.5]" /> : <ChevronDown className="w-3.5 h-3.5 stroke-[1.5]" />}
            </button>
          )}
        </div>
      )}

      {isWhyOpen && whyThis && (
        <div className="p-3 bg-[#F5F7FA] rounded-[6px] border border-[#E3E8EF] text-[13px] text-[#5B6779] flex flex-col gap-1.5 animate-in">
          <p className="leading-relaxed">{whyThis}</p>
          {assumption && (
            <p className="text-[12px] text-[#5B6779]/80 italic">
              Basis: {assumption}
            </p>
          )}
        </div>
      )}
    </V1Card>
  );
}
