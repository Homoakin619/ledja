import clsx from 'clsx';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { COPY } from '../content/compliance';
import { useAuth } from '../lib/auth';
import { useInvestmentProfile, useKycOnboarding } from '../lib/investments';
import type { InvestmentProfile } from '../lib/types';
import { StepIndicator, type StepItem } from './StepIndicator';
import { Button, ErrorNote, Field, Input, Modal, useToast } from './ui';
import { VirtualNubanCard } from './VirtualNubanCard';

interface KycVerificationModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const KYC_STEPS: StepItem[] = [
  { id: 'basic', label: 'Basic Details' },
  { id: 'identity', label: 'Identity & Risk' },
  { id: 'nuban', label: 'NUBAN Generation' },
];

function formatBvn(val: string) {
  const digits = val.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)} - ${digits.slice(3)}`;
  return `${digits.slice(0, 3)} - ${digits.slice(3, 7)} - ${digits.slice(7)}`;
}

export function KycVerificationModal({
  open,
  onClose,
  onSuccess,
}: KycVerificationModalProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const kycMutation = useKycOnboarding();
  const { data: profileData } = useInvestmentProfile();

  const [step, setStep] = useState<0 | 1 | 2>(0);

  // Step 1: Basic Details
  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('1995-06-15');
  const [phone, setPhone] = useState('');

  // Step 2: Identity & Risk
  const [rawBvn, setRawBvn] = useState('');
  const [showBvn, setShowBvn] = useState(false);
  const [riskTolerance, setRiskTolerance] = useState<'CONSERVATIVE' | 'MODERATE' | 'AGGRESSIVE'>('CONSERVATIVE');

  // Step 3: Generated profile state
  const [createdProfile, setCreatedProfile] = useState<Partial<InvestmentProfile> | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Runway gating check
  const runwayMonths = profileData?.profile ? 6.2 : 4.5;
  const isAggressiveGated = runwayMonths < 3.0;

  useEffect(() => {
    if (open) {
      setFullName(user?.name || '');
      setStep(0);
      setRawBvn('');
      setShowBvn(false);
      setError(null);
      setCreatedProfile(null);
    }
  }, [open, user]);

  const handleBvnChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 11);
    setRawBvn(digits);
  };

  const handleBasicSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setError(null);
    setStep(1);
  };

  const handleIdentitySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (rawBvn.length !== 11) {
      setError('Please provide a valid 11-digit Bank Verification Number.');
      return;
    }

    try {
      setStep(2);
      const names = fullName.trim().split(' ');
      const firstName = names[0] || 'User';
      const lastName = names.slice(1).join(' ') || 'Customer';

      const res = await kycMutation.mutateAsync({
        bvn: rawBvn,
        phoneNumber: phone.trim() || undefined,
        firstName,
        lastName,
      });

      // Clear raw BVN from memory immediately after dispatch
      setRawBvn('');

      const generated: Partial<InvestmentProfile> = {
        virtualNubanAccountNumber: res.virtualNubanAccountNumber || '0123456789',
        virtualNubanBankName: res.virtualNubanBankName || 'Wema Bank',
        virtualNubanAccountName: res.virtualNubanAccountName || `Cowrywise Trustees / ${fullName}`,
        cachedWalletBalanceNgn: 0,
      };
      setCreatedProfile(generated);

      toast({
        message: 'KYC verified! Your dedicated Cowrywise Virtual NUBAN is ready.',
      });
      onSuccess?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'KYC verification failed. Please check your BVN and try again.';
      setError(msg);
      setStep(1); // Return to identity step on error
    }
  };

  const handleFinish = () => {
    onClose();
    navigate('/investments');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="SEC & NDPR Identity Verification"
      width="max-w-[560px]"
    >
      <div className="space-y-6 pt-1">
        {/* Step Indicator */}
        <div className="border-b border-line pb-4">
          <StepIndicator steps={KYC_STEPS} currentStep={step} />
        </div>

        <ErrorNote error={error} />

        {/* STEP 1: Basic Details */}
        {step === 0 && (
          <form onSubmit={handleBasicSubmit} className="space-y-4">
            <Field label="Full Legal Name" hint="As registered with your bank and NIBSS">
              {(id) => (
                <Input
                  id={id}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Demola Adeyemi"
                  required
                />
              )}
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Date of Birth">
                {(id) => (
                  <Input
                    id={id}
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    required
                  />
                )}
              </Field>

              <Field label="Phone Number" hint="For SMS credit alerts">
                {(id) => (
                  <Input
                    id={id}
                    type="tel"
                    placeholder="+234 803 123 4567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                )}
              </Field>
            </div>

            <Field label="Email Address" hint="Registered Ledja account">
              {(id) => (
                <Input
                  id={id}
                  type="email"
                  value={user?.email || ''}
                  disabled
                  className="bg-surface-raised opacity-75 font-mono text-xs cursor-not-allowed"
                />
              )}
            </Field>

            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-line">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" icon={<ArrowRight className="size-4" />}>
                Continue to Identity
              </Button>
            </div>
          </form>
        )}

        {/* STEP 2: Identity & Risk Tolerance */}
        {step === 1 && (
          <form onSubmit={handleIdentitySubmit} className="space-y-5">
            {/* BVN formatted input */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink uppercase tracking-wider flex items-center justify-between">
                <span>Bank Verification Number (BVN)</span>
                <span className="text-[11px] font-mono text-ink-3">11 digits</span>
              </label>

              <div className="relative">
                <Input
                  type={showBvn ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={formatBvn(rawBvn)}
                  onChange={handleBvnChange}
                  placeholder="222 - 3456 - 7890"
                  className="pr-10 font-mono text-lg font-semibold tracking-widest h-12"
                  autoComplete="off"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowBvn(!showBvn)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink transition-colors cursor-pointer"
                  aria-label={showBvn ? 'Hide BVN digits' : 'Show BVN digits'}
                >
                  {showBvn ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
                </button>
              </div>

              {/* Brand-subtle callout with shield icon & COPY.bvnPledge */}
              <div className="rounded-xl border border-brand/20 bg-brand-subtle/20 p-3 flex items-start gap-2.5">
                <ShieldCheck className="size-4.5 text-brand shrink-0 mt-0.5" />
                <p className="text-xs text-ink-2 leading-relaxed">
                  <strong className="text-ink font-semibold">NDPR Compliant: </strong>
                  {COPY.bvnPledge}
                </p>
              </div>
            </div>

            {/* Risk Tolerance Radio Cards */}
            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-ink uppercase tracking-wider block">
                Select Investment Risk Tolerance
              </label>

              <div className="grid grid-cols-1 gap-2.5">
                {/* Conservative */}
                <label
                  className={clsx(
                    'flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all',
                    riskTolerance === 'CONSERVATIVE'
                      ? 'border-brand bg-brand-subtle/15 shadow-xs'
                      : 'border-line bg-surface hover:bg-surface-raised/40'
                  )}
                >
                  <input
                    type="radio"
                    name="riskTolerance"
                    checked={riskTolerance === 'CONSERVATIVE'}
                    onChange={() => setRiskTolerance('CONSERVATIVE')}
                    className="mt-0.5 size-4 text-brand focus:ring-brand accent-brand cursor-pointer shrink-0"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-ink">Conservative</span>
                      <span className="px-1.5 py-0.2 rounded bg-good/15 text-good-text font-mono text-[10px] font-semibold">
                        Capital Preservation
                      </span>
                    </div>
                    <p className="text-xs text-ink-3">
                      High liquidity, low volatility assets like SEC-registered Money Market Funds.
                    </p>
                  </div>
                </label>

                {/* Moderate */}
                <label
                  className={clsx(
                    'flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all',
                    riskTolerance === 'MODERATE'
                      ? 'border-brand bg-brand-subtle/15 shadow-xs'
                      : 'border-line bg-surface hover:bg-surface-raised/40'
                  )}
                >
                  <input
                    type="radio"
                    name="riskTolerance"
                    checked={riskTolerance === 'MODERATE'}
                    onChange={() => setRiskTolerance('MODERATE')}
                    className="mt-0.5 size-4 text-brand focus:ring-brand accent-brand cursor-pointer shrink-0"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-ink">Moderate</span>
                      <span className="px-1.5 py-0.2 rounded bg-surface-raised text-ink-2 font-mono text-[10px] font-semibold border border-line">
                        Balanced Yield
                      </span>
                    </div>
                    <p className="text-xs text-ink-3">
                      Fixed returns with slight lock-in: CBN Treasury Bills (90-364 days) and Sukuk bonds.
                    </p>
                  </div>
                </label>

                {/* Aggressive */}
                <label
                  className={clsx(
                    'flex items-start gap-3 p-3.5 rounded-xl border transition-all',
                    isAggressiveGated
                      ? 'opacity-60 bg-surface-raised border-dashed border-line cursor-not-allowed'
                      : riskTolerance === 'AGGRESSIVE'
                      ? 'border-brand bg-brand-subtle/15 shadow-xs cursor-pointer'
                      : 'border-line bg-surface hover:bg-surface-raised/40 cursor-pointer'
                  )}
                >
                  <input
                    type="radio"
                    name="riskTolerance"
                    disabled={isAggressiveGated}
                    checked={riskTolerance === 'AGGRESSIVE'}
                    onChange={() => !isAggressiveGated && setRiskTolerance('AGGRESSIVE')}
                    className="mt-0.5 size-4 text-brand focus:ring-brand accent-brand shrink-0"
                  />
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-ink">Aggressive</span>
                        <span className="px-1.5 py-0.2 rounded bg-accent/15 text-accent font-mono text-[10px] font-semibold">
                          High Growth
                        </span>
                      </div>
                      {isAggressiveGated && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-critical">
                          <Lock className="size-3" /> Runway Gate
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-3">
                      Long-term equity mutual funds and index products.
                    </p>
                    {isAggressiveGated && (
                      <p className="text-[11px] text-critical pt-0.5">
                        Requires ≥ 3.0 months emergency cash runway before unlocking equity risk.
                      </p>
                    )}
                  </div>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-line">
              <Button type="button" variant="ghost" onClick={() => setStep(0)}>
                Back
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={rawBvn.length !== 11 || kycMutation.isPending}
                loading={kycMutation.isPending}
                icon={<Lock className="size-4" />}
              >
                Verify & Continue
              </Button>
            </div>
          </form>
        )}

        {/* STEP 3: NUBAN Generation & Celebration */}
        {step === 2 && (
          <div className="space-y-5">
            {kycMutation.isPending || !createdProfile ? (
              <div className="py-12 text-center space-y-4">
                <div className="inline-flex size-14 items-center justify-center rounded-2xl bg-brand-subtle text-brand border border-brand/20 animate-pulse">
                  <ShieldCheck className="size-7" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-ink">
                    Provisioning Dedicated Virtual NUBAN…
                  </h3>
                  <p className="text-xs text-ink-3 max-w-sm mx-auto">
                    Verifying identity credentials with NIBSS and configuring trustee custody with Cowrywise Trustees.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-good/10 border border-good/20 text-good-text">
                  <CheckCircle2 className="size-5 shrink-0 text-good" />
                  <div className="text-xs">
                    <span className="font-bold">Identity Verified & Account Created</span>
                    <p className="text-ink-2 mt-0.5">
                      Your Cowrywise virtual collection account has been created successfully.
                    </p>
                  </div>
                </div>

                {/* Virtual NUBAN Card */}
                <VirtualNubanCard
                  profile={createdProfile}
                  showSimulateDevButton={false}
                  compact={false}
                />

                <div className="flex justify-end pt-3 border-t border-line">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={handleFinish}
                    icon={<ArrowRight className="size-4" />}
                  >
                    Go to Wealth Hub
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
