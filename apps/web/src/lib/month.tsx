import { createContext, useContext, useState, type ReactNode } from 'react';
import { currentMonth } from './format';

/** 'month' = one calendar month; 'all' = your whole history. */
export type Period = 'month' | 'all';

interface MonthState {
  month: string;
  setMonth: (m: string) => void;
  period: Period;
  setPeriod: (p: Period) => void;
}

const Ctx = createContext<MonthState>({ month: currentMonth(), setMonth: () => {}, period: 'month', setPeriod: () => {} });

export function MonthProvider({ children }: { children: ReactNode }) {
  const [month, setMonth] = useState(currentMonth);
  const [period, setPeriodState] = useState<Period>(() => {
    try {
      return localStorage.getItem('ledger.period') === 'all' ? 'all' : 'month';
    } catch {
      return 'month';
    }
  });
  const setPeriod = (p: Period) => {
    setPeriodState(p);
    try {
      localStorage.setItem('ledger.period', p);
    } catch {
      /* storage unavailable */
    }
  };
  return <Ctx.Provider value={{ month, setMonth, period, setPeriod }}>{children}</Ctx.Provider>;
}

export const useMonth = () => useContext(Ctx);
