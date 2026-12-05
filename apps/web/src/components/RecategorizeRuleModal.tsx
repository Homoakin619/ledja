import { ArrowRight, Check, Sparkles, Tag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useCategories, useInvalidateMoney } from '../lib/queries';
import type { Transaction } from '../lib/types';
import { CategoryOptions } from './forms';
import { Button, Modal, Select, useToast } from './ui';

interface RecategorizeRuleModalProps {
  open: boolean;
  onClose: () => void;
  transaction: Transaction | null;
  onSuccess?: () => void;
}

export function RecategorizeRuleModal({
  open,
  onClose,
  transaction,
  onSuccess,
}: RecategorizeRuleModalProps) {
  const { data: categories = [] } = useCategories();
  const invalidate = useInvalidateMoney();
  const toast = useToast();

  const [categoryId, setCategoryId] = useState('');
  const [createRule, setCreateRule] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (transaction) {
      setCategoryId(transaction.categoryId || '');
      setCreateRule(!!transaction.counterparty);
    }
  }, [transaction]);

  if (!transaction) return null;

  const pattern = transaction.counterparty || transaction.narration;
  const selectedCategory = categories.find((c) => c.id === categoryId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId) return;
    setBusy(true);

    try {
      if (createRule && transaction.id) {
        const res = await api<{ updated: number; ruleCreated: boolean }>(
          `/transactions/${transaction.id}/categorize-similar`,
          {
            method: 'POST',
            body: { categoryId, createRule: true },
          }
        );
        await invalidate();
        toast({
          message: `Rule saved. ${res.updated} transaction${res.updated === 1 ? '' : 's'} updated to ${selectedCategory?.name}.`,
        });
      } else {
        await api(`/transactions/${transaction.id}`, {
          method: 'PATCH',
          body: { categoryId },
        });
        await invalidate();
        toast({
          message: `Updated to ${selectedCategory?.name}.`,
        });
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : 'Failed to update transaction category',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Recategorise Transaction"
      width="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-1">
        {/* Transaction Summary Card */}
        <div className="rounded-xl border border-line bg-surface-raised/40 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-ink-3">
            <span>Counterparty / Narration</span>
            <span className="font-mono">{transaction.direction}</span>
          </div>
          <div className="text-sm font-semibold text-ink break-words">
            {transaction.counterparty || transaction.narration}
          </div>
          {transaction.counterparty && (
            <div className="text-xs text-ink-3 truncate font-mono">
              {transaction.narration}
            </div>
          )}
        </div>

        {/* Category Picker */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ink-2 uppercase tracking-wider flex items-center gap-1.5">
            <Tag className="size-3.5 text-brand" />
            <span>Target Category</span>
          </label>
          <Select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full h-10 text-sm font-medium"
            required
          >
            <option value="">Select a category…</option>
            <CategoryOptions categories={categories} direction={transaction.direction} />
          </Select>
        </div>

        {/* Rule Checkbox & Rule Preview */}
        <div className="rounded-xl border border-line bg-surface p-3.5 space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={createRule}
              onChange={(e) => setCreateRule(e.target.checked)}
              className="mt-0.5 size-4 rounded border-line bg-surface text-brand focus:ring-brand accent-brand cursor-pointer shrink-0"
            />
            <div className="space-y-1">
              <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-accent" />
                <span>Save rule for future transactions</span>
              </span>
              <p className="text-xs text-ink-3 leading-relaxed">
                Automatically categorise matching transactions from{' '}
                <strong className="text-ink font-semibold">"{pattern}"</strong> during future imports.
              </p>
            </div>
          </label>

          {createRule && selectedCategory && (
            <div className="rounded-lg bg-surface-raised/80 border border-line px-3 py-2 text-xs font-mono flex items-center gap-2 text-ink-2 overflow-x-auto">
              <span className="text-ink-3">If narration contains:</span>
              <span className="font-bold text-ink">"{pattern}"</span>
              <ArrowRight className="size-3 text-brand shrink-0" />
              <span
                className="font-semibold px-2 py-0.5 rounded text-[11px] shrink-0"
                style={{
                  backgroundColor: `${selectedCategory.color}20`,
                  color: selectedCategory.color,
                }}
              >
                {selectedCategory.name}
              </span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-line">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!categoryId || busy}
            icon={<Check className="size-4" />}
          >
            {busy ? 'Saving…' : createRule ? 'Save & Apply Rule' : 'Update Category'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
