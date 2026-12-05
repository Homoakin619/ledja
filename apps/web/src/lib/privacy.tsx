import { Eye, EyeOff } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Money } from '../components/Money';

const STORAGE_KEYS = ['ledja:privacy', 'ledger.hideBalances'];

interface PrivacyContextType {
  hidden: boolean;
  toggle: () => void;
  setHidden: (val: boolean) => void;
}

const Ctx = createContext<PrivacyContextType>({
  hidden: false,
  toggle: () => {},
  setHidden: () => {},
});

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHiddenState] = useState(() => {
    try {
      for (const k of STORAGE_KEYS) {
        const val = localStorage.getItem(k);
        if (val !== null) return val === '1' || val === 'true';
      }
      return false;
    } catch {
      return false;
    }
  });

  const setHidden = useCallback((val: boolean) => {
    setHiddenState(val);
    try {
      localStorage.setItem('ledja:privacy', val ? '1' : '0');
      localStorage.setItem('ledger.hideBalances', val ? '1' : '0');
    } catch {
      // storage unavailable
    }
  }, []);

  const toggle = useCallback(() => {
    setHiddenState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ledja:privacy', next ? '1' : '0');
        localStorage.setItem('ledger.hideBalances', next ? '1' : '0');
      } catch {
        // storage unavailable
      }
      return next;
    });
  }, []);

  // Keyboard shortcut: Cmd/Ctrl + Shift + H
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === 'H' || e.key === 'h')) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggle]);

  return <Ctx.Provider value={{ hidden, toggle, setHidden }}>{children}</Ctx.Provider>;
}

export const usePrivacy = () => useContext(Ctx);

/** Compatibility Balance wrapper that renders the standardized Money component */
export function Balance({
  value,
  currency = 'NGN',
  decimals,
  compact,
  className,
}: {
  value: number;
  currency?: string;
  decimals?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Money
      amount={value}
      currency={currency}
      decimals={decimals}
      compact={compact}
      className={className}
    />
  );
}

/** Standard PrivacyToggle button matching §5.2 */
export function PrivacyToggle({ className }: { className?: string }) {
  const { hidden, toggle } = usePrivacy();

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={hidden ? 'Show amounts' : 'Hide amounts'}
      aria-pressed={hidden}
      title={hidden ? 'Show amounts (⌘⇧H)' : 'Hide amounts (⌘⇧H)'}
      className={`inline-flex size-9 items-center justify-center rounded-lg border border-line bg-surface text-ink-2 hover:bg-raised hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-focus cursor-pointer ${className ?? ''}`}
    >
      {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  );
}

export const BalanceToggle = PrivacyToggle;
