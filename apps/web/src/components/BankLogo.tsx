import clsx from 'clsx';
import { useState } from 'react';

export interface BankConfig {
  domain: string;
  code: string;
  color: string;
  name: string;
}

const BANK_MAP: { pattern: RegExp; config: BankConfig }[] = [
  { pattern: /gtb|guaranty|gt bank/i, config: { domain: 'gtbank.com', code: 'GTB', color: '#ea580c', name: 'GTBank' } },
  { pattern: /zenith/i, config: { domain: 'zenithbank.com', code: 'ZNB', color: '#e11d48', name: 'Zenith Bank' } },
  { pattern: /access/i, config: { domain: 'accessbankplc.com', code: 'ACC', color: '#f97316', name: 'Access Bank' } },
  { pattern: /first|fbn/i, config: { domain: 'firstbanknigeria.com', code: 'FBN', color: '#1e3a8a', name: 'FirstBank' } },
  { pattern: /uba|united bank/i, config: { domain: 'ubagroup.com', code: 'UBA', color: '#dc2626', name: 'UBA' } },
  { pattern: /opay/i, config: { domain: 'opayweb.com', code: 'OPY', color: '#16a34a', name: 'OPay' } },
  { pattern: /palmpay/i, config: { domain: 'palmpay.com', code: 'PLM', color: '#7c3aed', name: 'PalmPay' } },
  { pattern: /kuda/i, config: { domain: 'kuda.com', code: 'KDA', color: '#4f46e5', name: 'Kuda Bank' } },
  { pattern: /moniepoint/i, config: { domain: 'moniepoint.com', code: 'MNP', color: '#2563eb', name: 'Moniepoint' } },
  { pattern: /stanbic/i, config: { domain: 'stanbicibtcbank.com', code: 'STB', color: '#0284c7', name: 'Stanbic IBTC' } },
  { pattern: /fcmb/i, config: { domain: 'fcmb.com', code: 'FCM', color: '#9333ea', name: 'FCMB' } },
  { pattern: /wema|alat/i, config: { domain: 'wemabank.com', code: 'WMA', color: '#a855f7', name: 'Wema Bank' } },
  { pattern: /fidelity/i, config: { domain: 'fidelitybank.ng', code: 'FDL', color: '#0369a1', name: 'Fidelity Bank' } },
  { pattern: /standard chartered|scb/i, config: { domain: 'sc.com', code: 'SCB', color: '#0d9488', name: 'Standard Chartered' } },
  { pattern: /sterling/i, config: { domain: 'sterling.ng', code: 'STR', color: '#e11d48', name: 'Sterling Bank' } },
  { pattern: /union bank|ubn/i, config: { domain: 'unionbankng.com', code: 'UBN', color: '#0284c7', name: 'Union Bank' } },
  { pattern: /providus/i, config: { domain: 'providusbank.com', code: 'PVB', color: '#0f766e', name: 'Providus Bank' } },
  { pattern: /vbank|vfd/i, config: { domain: 'vbank.ng', code: 'VFD', color: '#c026d3', name: 'VBank' } },
  { pattern: /piggyvest/i, config: { domain: 'piggyvest.com', code: 'PGV', color: '#0284c7', name: 'PiggyVest' } },
  { pattern: /cowrywise/i, config: { domain: 'cowrywise.com', code: 'CWY', color: '#2563eb', name: 'Cowrywise' } },
];

export function getBankConfig(nameOrInstitution?: string): BankConfig {
  if (!nameOrInstitution) {
    return { domain: 'ledger.app', code: 'ACC', color: '#64748b', name: 'Account' };
  }
  const match = BANK_MAP.find((b) => b.pattern.test(nameOrInstitution));
  if (match) return match.config;

  const code = nameOrInstitution
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 3) || 'ACC';

  return {
    domain: `${nameOrInstitution.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`,
    code,
    color: '#64748b',
    name: nameOrInstitution,
  };
}

interface BankLogoProps {
  nameOrInstitution?: string;
  domain?: string;
  code?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  customColor?: string;
}

const SIZE_CLASSES = {
  xs: 'size-5 text-[9px]',
  sm: 'size-6 text-[10px]',
  md: 'size-8 text-xs',
  lg: 'size-10 text-sm',
  xl: 'size-12 text-base',
};

export function BankLogo({ nameOrInstitution, domain: customDomain, code: customCode, size = 'md', className, customColor }: BankLogoProps) {
  const [hasError, setHasError] = useState(false);
  const config = getBankConfig(nameOrInstitution);
  const domain = customDomain || config.domain;
  const code = customCode || config.code;
  const color = customColor || config.color;

  const sizeClass = SIZE_CLASSES[size];

  if (hasError || !domain) {
    return (
      <div
        className={clsx(
          'inline-flex shrink-0 items-center justify-center rounded-xl font-mono font-bold tracking-tight text-white shadow-xs select-none transition-transform hover:scale-105',
          sizeClass,
          className,
        )}
        style={{ backgroundColor: color }}
        title={nameOrInstitution || config.name}
      >
        {code}
      </div>
    );
  }

  return (
    <div
      className={clsx(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-2xs border border-line/60 transition-all hover:scale-105 hover:shadow-xs',
        sizeClass,
        className,
      )}
      title={nameOrInstitution || config.name}
    >
      <img
        src={`https://www.google.com/s2/favicons?domain=${domain}&sz=128`}
        alt={`${nameOrInstitution || config.name} logo`}
        className="size-full object-contain"
        onError={() => setHasError(true)}
        loading="lazy"
      />
    </div>
  );
}
