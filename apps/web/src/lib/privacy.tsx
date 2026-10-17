import { Eye, EyeOff } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { IconButton } from '../components/ui';
import { money } from './format';

/**
 * "Hide balances": a per-device privacy switch, e.g. for checking the app in public.
 * It masks account balances only; transaction amounts stay visible so the app is still usable.
 */
const KEY = 'ledger.hideBalances';
const Ctx = createContext<{ hidden: boolean; toggle: () => void }>({ hidden: false, toggle: () => {} });

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggle = useCallback(
    () =>
      setHidden((h) => {
        try {
          localStorage.setItem(KEY, h ? '0' : '1');
        } catch {
          /* storage unavailable: still toggles for this session */
        }
        return !h;
      }),
    [],
  );
  return <Ctx.Provider value={{ hidden, toggle }}>{children}</Ctx.Provider>;
}

export const usePrivacy = () => useContext(Ctx);

/** A balance that respects the privacy switch. Masked values keep the currency symbol so the layout doesn't jump. */
export function Balance({ value, currency = 'NGN', decimals, compact, className }: { value: number; currency?: string; decimals?: boolean; compact?: boolean; className?: string }) {
  const { hidden } = usePrivacy();
  if (hidden) {
    const symbol = money(0, currency).replace(/[\d.,\s]/g, '') || currency;
    return (
      <span className={className} aria-label="Balance hidden">
        {symbol} ••••••
      </span>
    );
  }
  return <span className={className}>{money(value, currency, { decimals, compact })}</span>;
}

export function BalanceToggle({ className }: { className?: string }) {
  const { hidden, toggle } = usePrivacy();
  return (
    <IconButton label={hidden ? 'Show balances' : 'Hide balances'} aria-pressed={hidden} onClick={toggle} className={className}>
      {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </IconButton>
  );
}
