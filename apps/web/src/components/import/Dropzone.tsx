import clsx from 'clsx';
import { AlertCircle, FileUp, Loader2, Lock } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import type { Account } from '../../lib/types';

export interface DropzoneProps {
  onFileSelected: (file: File) => void;
  busy?: boolean;
  parsingStep?: 'reading' | 'cleaning' | 'categorising' | null;
  accounts?: Account[];
  selectedAccountId?: string;
  onSelectAccount?: (id: string) => void;
  error?: string | null;
  className?: string;
}

export function Dropzone({
  onFileSelected,
  busy = false,
  parsingStep = null,
  accounts = [],
  selectedAccountId,
  onSelectAccount,
  error = null,
  className,
}: DropzoneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) || accounts[0];

  const stepLabels = {
    reading: '1/3 Reading statement file…',
    cleaning: '2/3 Cleaning counterparties & narrations…',
    categorising: '3/3 Applying deterministic rules…',
  };

  return (
    <div
      className={clsx(
        'rounded-2xl bg-surface border border-line p-5 sm:p-6 flex flex-col justify-between transition-all',
        className
      )}
    >
      <div>
        {/* Header & Target Account Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-semibold text-ink">Upload bank statement</h3>
            <p className="text-xs text-ink-3 mt-0.5">
              Direct ingestion for GTBank, Zenith, Access, Kuda, OPay, and all Nigerian banks
            </p>
          </div>

          {accounts.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-ink-3 whitespace-nowrap">Target:</span>
              <select
                value={selectedAccount?.id || ''}
                onChange={(e) => onSelectAccount?.(e.target.value)}
                className="text-xs font-semibold bg-surface-raised border border-line rounded-lg px-2.5 py-1.5 text-ink focus:outline-none focus:ring-2 focus:ring-focus cursor-pointer"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.institution})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Drag & Drop Box */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !busy && fileInputRef.current?.click()}
          className={clsx(
            'min-h-[220px] rounded-xl border-1.5 border-dashed flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-all select-none',
            isDragOver
              ? 'border-brand bg-brand-subtle/50 scale-[1.01]'
              : error
              ? 'border-danger/60 bg-danger-subtle/20'
              : 'border-line-strong hover:border-brand/60 bg-surface-raised/20 hover:bg-surface-raised/40'
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.pdf,text/csv,application/pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFileSelected(file);
            }}
          />

          {busy ? (
            <div className="flex flex-col items-center gap-3 max-w-sm w-full py-4">
              <Loader2 className="size-8 text-brand animate-spin" />
              <p className="text-sm font-semibold text-ink">
                {parsingStep ? stepLabels[parsingStep] : 'Ingesting statement…'}
              </p>
              <div className="w-full h-1.5 rounded-full bg-surface-raised overflow-hidden mt-1">
                <div
                  className="h-full bg-brand rounded-full transition-[width] duration-300 animate-pulse"
                  style={{
                    width:
                      parsingStep === 'reading'
                        ? '33%'
                        : parsingStep === 'cleaning'
                        ? '66%'
                        : '95%',
                  }}
                />
              </div>
              <span className="text-[11px] text-ink-3">
                Deduplicating entries and matching counterparties
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2.5">
              <div className="size-12 rounded-xl bg-surface-raised border border-line flex items-center justify-center text-brand shadow-2xs">
                <FileUp className="size-6 stroke-[1.75]" />
              </div>

              <div>
                <p className="text-sm font-semibold text-ink">
                  Drag and drop your bank statement here
                </p>
                <p className="text-xs text-ink-3 mt-1">
                  or <span className="text-brand font-semibold hover:underline">browse files</span> from your computer
                </p>
              </div>

              {/* Supported Format Badges */}
              <div className="flex items-center gap-2 mt-2">
                <span className="px-2 py-0.5 rounded-sm bg-surface-raised border border-line text-[11px] font-mono text-ink-2">
                  .CSV
                </span>
                <span className="px-2 py-0.5 rounded-sm bg-surface-raised border border-line text-[11px] font-mono text-ink-2">
                  .XLSX
                </span>
                <span className="px-2 py-0.5 rounded-sm bg-surface-raised border border-line text-[11px] font-mono text-ink-2">
                  .PDF
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Error Note */}
        {error && (
          <div className="mt-3 flex items-start gap-2 p-3 rounded-lg bg-danger-subtle border border-danger/30 text-xs text-danger">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}
      </div>

      {/* Password-Protected PDF Hint (accent callout per §4.9) */}
      <div className="mt-4 rounded-xl bg-accent-subtle/50 border border-accent/20 p-3.5 flex items-start gap-3 text-xs text-ink-2">
        <Lock className="size-4 text-accent shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-ink block">
            Uploading a password-protected PDF statement?
          </span>
          <span className="text-ink-3 text-[11px] leading-relaxed mt-0.5 block">
            A secure in-memory prompt will ask for your statement password. We decrypt it locally to parse tables and never persist passwords.
          </span>
        </div>
      </div>
    </div>
  );
}
