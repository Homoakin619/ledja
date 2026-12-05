import { Eye, EyeOff, Lock, X } from 'lucide-react';
import { useState } from 'react';

export function PdfPasswordModal({
  open,
  onClose,
  onSubmit,
  loading = false,
  fileName,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (password: string) => void;
  loading?: boolean;
  fileName?: string;
}) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password) onSubmit(password);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in"
    >
      <div className="w-full max-w-md rounded-2xl bg-surface border border-line shadow-overlay p-6 flex flex-col gap-5">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-accent-subtle border border-accent/20 flex items-center justify-center text-accent">
              <Lock className="size-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-ink">
                Unlock PDF statement
              </h3>
              <p className="text-xs text-ink-3 mt-0.5 truncate max-w-[240px]">
                {fileName || 'Encrypted statement file'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-ink-3 hover:text-ink hover:bg-surface-raised transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-ink-2">
              Statement password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoFocus
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="e.g. Phone number, DOB (DDMMYYYY) or Last 4 digits"
                className="w-full h-10 px-3.5 pr-10 rounded-lg bg-surface-raised border border-line-strong text-sm text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-focus font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink cursor-pointer"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <span className="text-[11px] text-ink-3 leading-tight mt-0.5">
              Nigerian banks typically encrypt PDFs with your registered phone number, date of birth, or account number.
            </span>
          </div>

          <div className="p-3 rounded-lg bg-accent-subtle/30 border border-accent/20 text-[11px] text-ink-2">
            🔒 Password is processed strictly in-memory to extract tabular transaction data and is never stored or logged.
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md text-xs font-medium text-ink-2 hover:bg-surface-raised cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !password}
              className="px-4 py-2 rounded-md bg-brand text-on-brand text-xs font-semibold hover:bg-brand-hover disabled:opacity-50 cursor-pointer shadow-xs transition-colors"
            >
              {loading ? 'Decrypting…' : 'Unlock & parse statement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
