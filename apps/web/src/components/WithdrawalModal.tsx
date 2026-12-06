import clsx from 'clsx';
import { ArrowUpRight, CheckCircle2, Clock, Landmark, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { money } from '../lib/format';
import { useInitiateWithdrawal } from '../lib/investments';
import { useAccounts } from '../lib/queries';
import { Button, Field, Input, Modal, Select, useToast } from './ui';

interface WithdrawalModalProps {
  open: boolean;
  onClose: () => void;
  walletBalance: number;
  onSuccess?: () => void;
}

export function WithdrawalModal({
  open,
  onClose,
  walletBalance,
  onSuccess,
}: WithdrawalModalProps) {
  const toast = useToast();
  const accountsQuery = useAccounts();
  const initiateMutation = useInitiateWithdrawal();

  const accounts = (accountsQuery.data ?? []).filter(
    (a) => !a.archived && a.type !== 'INVESTMENT' && a.currency === 'NGN',
  );

  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    accounts[0]?.id ?? 'custom',
  );
  const [customBankName, setCustomBankName] = useState('');
  const [customAccountNumber, setCustomAccountNumber] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successReference, setSuccessReference] = useState<string | null>(null);

  const amount = Number(amountStr);

  const handleSetPercent = (pctVal: number) => {
    const val = Math.floor((walletBalance * pctVal) / 100);
    setAmountStr(val > 0 ? String(val) : '');
    setError(null);
  };

  const handleWithdraw = async () => {
    if (!amount || amount <= 0) {
      setError('Please enter a valid amount.');
      return;
    }
    if (amount > walletBalance) {
      setError(`Amount cannot exceed available wallet balance (${money(walletBalance, 'NGN')}).`);
      return;
    }

    let bankIdentifier = selectedAccountId;
    if (selectedAccountId === 'custom') {
      if (!customAccountNumber || customAccountNumber.length < 10) {
        setError('Please enter a valid 10-digit NUBAN account number.');
        return;
      }
      bankIdentifier = `${customBankName || 'External Bank'}-${customAccountNumber}`;
    }

    try {
      setError(null);
      const res = await initiateMutation.mutateAsync({
        bankId: bankIdentifier,
        amount,
      });

      setSuccessReference(res.reference);
      toast({
        message: `Withdrawal initiated! Reference: ${res.reference}`,
      });
      onSuccess?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Withdrawal failed. Please try again.');
    }
  };

  const handleClose = () => {
    setAmountStr('');
    setError(null);
    setSuccessReference(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Withdraw to Nigerian Bank"
      width="max-w-md"
      footer={
        successReference ? (
          <Button variant="primary" className="w-full" onClick={handleClose}>
            Done
          </Button>
        ) : (
          <div className="flex w-full items-center justify-end gap-2">
            <Button variant="ghost" onClick={handleClose} disabled={initiateMutation.isPending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleWithdraw()}
              loading={initiateMutation.isPending}
              disabled={walletBalance <= 0 || !amount || amount > walletBalance}
              icon={<ArrowUpRight className="size-4" />}
            >
              Initiate Withdrawal
            </Button>
          </div>
        )
      }
    >
      {successReference ? (
        <div className="space-y-4 py-3 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-good/15 text-good-text">
            <CheckCircle2 className="size-8" />
          </div>
          <div>
            <h4 className="text-base font-bold text-ink">Withdrawal Intent Queued</h4>
            <p className="mt-1 text-xs text-muted leading-relaxed">
              Your withdrawal of <span className="font-financial font-bold text-ink">{money(amount, 'NGN')}</span> has been submitted to Cowrywise Embed custody.
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface-2/40 p-4 text-xs text-left space-y-2">
            <div className="flex justify-between">
              <span className="text-muted">Payout Reference:</span>
              <span className="font-financial font-semibold text-ink">{successReference}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Clearing Window:</span>
              <span className="font-medium text-amber-500 flex items-center gap-1">
                <Clock className="size-3" /> Within 24 Business Hours
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Transfer Rail:</span>
              <span className="font-medium text-ink">NIBSS Instant Payment (NIP)</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4 text-sm">
          {/* Available Balance Box */}
          <div className="flex items-center justify-between rounded-2xl border border-line bg-surface-2/40 p-3.5">
            <div>
              <span className="text-xs text-muted">Available Cowrywise Balance</span>
              <p className="font-financial text-xl font-bold text-ink">
                {money(walletBalance, 'NGN')}
              </p>
            </div>
            <div className="rounded-xl bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
              0% Fee
            </div>
          </div>

          {/* Destination Account */}
          <Field label="Destination Bank Account">
            {() => (
              <div className="space-y-2">
                <Select
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.institution} {acc.accountNumberLast4 ? `(•••• ${acc.accountNumberLast4})` : ''} - {acc.name}
                    </option>
                  ))}
                  <option value="custom">Other Nigerian Bank Account...</option>
                </Select>

                {selectedAccountId === 'custom' && (
                  <div className="space-y-2 pt-1">
                    <Input
                      placeholder="Bank Name (e.g. GTBank, Zenith, Access)"
                      value={customBankName}
                      onChange={(e) => setCustomBankName(e.target.value)}
                    />
                    <Input
                      placeholder="10-digit NUBAN Account Number"
                      maxLength={10}
                      value={customAccountNumber}
                      onChange={(e) => setCustomAccountNumber(e.target.value.replace(/\D/g, ''))}
                      className="font-financial"
                    />
                  </div>
                )}
              </div>
            )}
          </Field>

          {/* Amount to Withdraw */}
          <Field label="Withdrawal Amount (₦)">
            {() => (
              <div className="space-y-2">
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 font-financial font-bold text-muted">
                    ₦
                  </span>
                  <Input
                    type="number"
                    min={100}
                    max={walletBalance}
                    placeholder="0.00"
                    value={amountStr}
                    onChange={(e) => {
                      setAmountStr(e.target.value);
                      setError(null);
                    }}
                    className="font-financial pl-8 text-base font-bold"
                  />
                </div>

                {/* Quick Percentage Chips */}
                <div className="flex gap-1.5">
                  {[25, 50, 75, 100].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleSetPercent(p)}
                      className={clsx(
                        'flex-1 rounded-lg border border-line py-1 text-xs font-semibold transition-all',
                        amount === Math.floor((walletBalance * p) / 100) && walletBalance > 0
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'bg-surface text-muted hover:bg-surface-2 hover:text-ink',
                      )}
                    >
                      {p === 100 ? 'Max' : `${p}%`}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Field>

          {error && (
            <p className="rounded-xl bg-critical/10 p-2.5 text-xs font-medium text-critical">
              {error}
            </p>
          )}

          {/* Compliance & Settlement Note */}
          <div className="rounded-2xl border border-line bg-surface-2/40 p-3.5 text-xs text-muted space-y-2">
            <div className="flex items-center gap-2 text-ink font-semibold">
              <Landmark className="size-3.5 text-primary" />
              <span>24-Hour NIP Commercial Clearing</span>
            </div>
            <p className="leading-relaxed">
              In compliance with CBN & SEC regulations, withdrawals from your investment wallet are cleared via NIP directly to your verified commercial account within 24 business hours.
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-good-text pt-0.5">
              <ShieldCheck className="size-3" />
              <span>Zero card gateway fees • SEC-licensed trustee protection</span>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
