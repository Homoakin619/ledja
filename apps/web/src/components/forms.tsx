import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { todayISO } from '../lib/format';
import { useAccounts, useCategories, useMoneyMutation } from '../lib/queries';
import type { Account, AccountType, Category, Direction, Transaction } from '../lib/types';
import { Button, ErrorNote, Field, Input, Modal, Segmented, Select, useToast } from './ui';

export function CategoryOptions({ categories, direction }: { categories: Category[]; direction?: Direction }) {
  const groups: [string, Category['kind'][]][] =
    direction === 'INFLOW'
      ? [['Income', ['INCOME']], ['Loans', ['LOAN']], ['Other', ['EXPENSE', 'SAVINGS', 'TRANSFER']]]
      : direction === 'OUTFLOW'
        ? [['Spending', ['EXPENSE']], ['Loans', ['LOAN']], ['Savings & transfers', ['SAVINGS', 'TRANSFER']], ['Income', ['INCOME']]]
        : [['Spending', ['EXPENSE']], ['Income', ['INCOME']], ['Loans', ['LOAN']], ['Savings & transfers', ['SAVINGS', 'TRANSFER']]];
  return (
    <>
      {groups.map(([label, kinds]) => (
        <optgroup key={label} label={label}>
          {categories
            .filter((c) => kinds.includes(c.kind) && !c.archived)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </optgroup>
      ))}
    </>
  );
}

export function TransactionModal({ open, onClose, transaction }: { open: boolean; onClose: () => void; transaction?: Transaction | null }) {
  const { data: accounts = [] } = useAccounts();
  const { data: categories = [] } = useCategories();
  const toast = useToast();
  const editing = !!transaction;
  const active = accounts.filter((a) => !a.archived);
  const [form, setForm] = useState(() => ({
    accountId: transaction?.accountId ?? active[0]?.id ?? '',
    direction: transaction?.direction ?? ('OUTFLOW' as Direction),
    amount: transaction ? String(transaction.amount) : '',
    date: transaction?.date ?? todayISO(),
    narration: transaction?.narration ?? '',
    categoryId: transaction?.categoryId ?? '',
    notes: transaction?.notes ?? '',
  }));
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMoneyMutation(async () => {
    const body = { ...form, categoryId: form.categoryId || null, notes: form.notes || null, amount: form.amount.replace(/,/g, '') };
    if (editing) {
      const { accountId, direction, amount, ...rest } = body;
      return api(`/transactions/${transaction!.id}`, { method: 'PATCH', body: transaction!.transferGroupId ? rest : { accountId, direction, amount, ...rest } });
    }
    return api('/transactions', { method: 'POST', body });
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(undefined, {
      onSuccess: () => {
        toast({ message: editing ? 'Transaction updated' : 'Transaction added' });
        onClose();
      },
    });
  };

  const isTransfer = !!transaction?.transferGroupId;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit transaction' : 'Add transaction'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="txn-form" loading={save.isPending}>
            {editing ? 'Save changes' : 'Add transaction'}
          </Button>
        </>
      }
    >
      {active.length === 0 ? (
        <p className="text-sm text-ink-2">Add an account first, then record transactions against it.</p>
      ) : (
        <form id="txn-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <ErrorNote error={save.error} />
          </div>
          {!isTransfer && (
            <div className="sm:col-span-2">
              <Segmented
                value={form.direction}
                onChange={(v) => set('direction', v)}
                options={[
                  { value: 'OUTFLOW', label: 'Money out' },
                  { value: 'INFLOW', label: 'Money in' },
                ]}
              />
            </div>
          )}
          <Field label="Amount">{(id) => <Input id={id} inputMode="decimal" placeholder="0.00" value={form.amount} onChange={(e) => set('amount', e.target.value)} required disabled={isTransfer} className="tnum text-base font-medium" />}</Field>
          <Field label="Date">{(id) => <Input id={id} type="date" value={form.date} onChange={(e) => set('date', e.target.value)} required max={todayISO()} />}</Field>
          <Field label="Narration" className="sm:col-span-2" hint="As it appears on your statement. Ledger uses it to auto-categorise.">
            {(id) => <Input id={id} value={form.narration} onChange={(e) => set('narration', e.target.value)} placeholder="e.g. POS PURCHASE SHOPRITE LEKKI" required maxLength={500} />}
          </Field>
          <Field label="Account">
            {(id) => (
              <Select id={id} value={form.accountId} onChange={(e) => set('accountId', e.target.value)} disabled={isTransfer}>
                {active.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.institution}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Category">
            {(id) => (
              <Select id={id} value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
                <option value="">{editing ? 'Uncategorised' : 'Auto-detect'}</option>
                <CategoryOptions categories={categories} direction={form.direction} />
              </Select>
            )}
          </Field>
          <Field label="Notes (optional)" className="sm:col-span-2">{(id) => <Input id={id} value={form.notes} onChange={(e) => set('notes', e.target.value)} maxLength={1000} />}</Field>
        </form>
      )}
    </Modal>
  );
}

export function TransferModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: accounts = [] } = useAccounts();
  const active = accounts.filter((a) => !a.archived);
  const toast = useToast();
  const [form, setForm] = useState({ fromAccountId: active[0]?.id ?? '', toAccountId: active[1]?.id ?? '', amount: '', date: todayISO(), narration: '' });
  const set = <K extends keyof typeof form>(k: K, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const save = useMoneyMutation(() => api('/transactions/transfer', { method: 'POST', body: { ...form, amount: form.amount.replace(/,/g, ''), narration: form.narration || undefined } }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Move money between your accounts"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="transfer-form" loading={save.isPending}>Record transfer</Button>
        </>
      }
    >
      <form
        id="transfer-form"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined, { onSuccess: () => (toast({ message: 'Transfer recorded' }), onClose()) });
        }}
        className="grid gap-4 sm:grid-cols-2"
      >
        <p className="text-sm text-ink-2 sm:col-span-2">Transfers between your own accounts don't count as income or spending.</p>
        <div className="sm:col-span-2"><ErrorNote error={save.error} /></div>
        <Field label="From">{(id) => <Select id={id} value={form.fromAccountId} onChange={(e) => set('fromAccountId', e.target.value)}>{active.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.institution}</option>)}</Select>}</Field>
        <Field label="To">{(id) => <Select id={id} value={form.toAccountId} onChange={(e) => set('toAccountId', e.target.value)}>{active.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.institution}</option>)}</Select>}</Field>
        <Field label="Amount">{(id) => <Input id={id} inputMode="decimal" value={form.amount} onChange={(e) => set('amount', e.target.value)} required className="tnum" />}</Field>
        <Field label="Date">{(id) => <Input id={id} type="date" value={form.date} onChange={(e) => set('date', e.target.value)} required max={todayISO()} />}</Field>
        <Field label="Note (optional)" className="sm:col-span-2">{(id) => <Input id={id} value={form.narration} onChange={(e) => set('narration', e.target.value)} placeholder="Transfer between my accounts" />}</Field>
      </form>
    </Modal>
  );
}

const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: 'CURRENT', label: 'Current' },
  { value: 'SAVINGS', label: 'Savings' },
  { value: 'DOMICILIARY', label: 'Domiciliary' },
  { value: 'WALLET', label: 'Wallet / fintech' },
  { value: 'CREDIT_CARD', label: 'Credit card' },
  { value: 'CASH', label: 'Cash' },
  { value: 'INVESTMENT', label: 'Investment' },
];
export const accountTypeLabel = (t: AccountType) => ACCOUNT_TYPES.find((x) => x.value === t)?.label ?? t;

const SWATCHES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#4a3aa7', '#e34948', '#52514e'];
const BANKS = ['Access Bank', 'Ecobank', 'FCMB', 'Fidelity', 'First Bank', 'GTBank', 'Kuda', 'Moniepoint', 'OPay', 'PalmPay', 'Providus', 'Stanbic IBTC', 'Sterling', 'UBA', 'Union Bank', 'Wema / ALAT', 'Zenith'];

export function AccountModal({ open, onClose, account }: { open: boolean; onClose: () => void; account?: Account | null }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: account?.name ?? '',
    institution: account?.institution ?? '',
    accountNumberLast4: account?.accountNumberLast4 ?? '',
    type: account?.type ?? ('CURRENT' as AccountType),
    currency: account?.currency ?? 'NGN',
    openingBalance: account ? String(account.openingBalance) : '0',
    color: account?.color ?? SWATCHES[0]!,
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const save = useMoneyMutation(() => {
    const body = { ...form, accountNumberLast4: form.accountNumberLast4 || null, openingBalance: form.openingBalance.replace(/,/g, '') || '0' };
    return account ? api(`/accounts/${account.id}`, { method: 'PATCH', body }) : api('/accounts', { method: 'POST', body });
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={account ? 'Edit account' : 'Add a bank account'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="account-form" loading={save.isPending}>{account ? 'Save' : 'Add account'}</Button>
        </>
      }
    >
      <form
        id="account-form"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined, { onSuccess: () => (toast({ message: account ? 'Account updated' : 'Account added' }), onClose()) });
        }}
        className="grid gap-4 sm:grid-cols-2"
      >
        <div className="sm:col-span-2"><ErrorNote error={save.error} /></div>
        <Field label="Bank or provider">
          {(id) => (
            <>
              <Input id={id} list="banks" value={form.institution} onChange={(e) => set('institution', e.target.value)} required placeholder="GTBank" />
              <datalist id="banks">{BANKS.map((b) => <option key={b} value={b} />)}</datalist>
            </>
          )}
        </Field>
        <Field label="Nickname">{(id) => <Input id={id} value={form.name} onChange={(e) => set('name', e.target.value)} required placeholder="Salary account" />}</Field>
        <Field label="Type">{(id) => <Select id={id} value={form.type} onChange={(e) => set('type', e.target.value as AccountType)}>{ACCOUNT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select>}</Field>
        <Field label="Last 4 digits (optional)">{(id) => <Input id={id} inputMode="numeric" maxLength={4} pattern="\d{4}" value={form.accountNumberLast4} onChange={(e) => set('accountNumberLast4', e.target.value.replace(/\D/g, ''))} placeholder="1234" />}</Field>
        <Field label="Currency">{(id) => <Select id={id} value={form.currency} onChange={(e) => set('currency', e.target.value)}>{['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD'].map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
        <Field label="Opening balance" hint="The balance before your first recorded transaction.">
          {(id) => <Input id={id} inputMode="decimal" value={form.openingBalance} onChange={(e) => set('openingBalance', e.target.value)} className="tnum" />}
        </Field>
        <div className="sm:col-span-2">
          <p className="mb-1.5 text-[13px] font-medium text-ink-2">Colour</p>
          <div className="flex gap-2">
            {SWATCHES.map((c) => (
              <button key={c} type="button" onClick={() => set('color', c)} aria-label={`Colour ${c}`} aria-pressed={form.color === c} className="size-7 rounded-full ring-offset-2 ring-offset-surface aria-pressed:ring-2 aria-pressed:ring-ink" style={{ background: c }} />
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}
