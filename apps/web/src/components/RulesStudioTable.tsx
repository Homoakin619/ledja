import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Check, Layers, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api';
import { keys, useCategories, useInvalidateMoney, useRules } from '../lib/queries';
import type { Direction, Rule } from '../lib/types';
import { CategoryOptions } from './forms';
import { Button, Card, ConfirmDialog, Empty, Input, Modal, Select, useToast } from './ui';

export function RulesStudioTable() {
  const { data: rules = [], isLoading } = useRules();
  const { data: categories = [] } = useCategories();
  const invalidate = useInvalidateMoney();
  const qc = useQueryClient();
  const toast = useToast();

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [ruleToDelete, setRuleToDelete] = useState<Rule | null>(null);
  const [applyingRules, setApplyingRules] = useState(false);

  // Form state for creating a rule
  const [pattern, setPattern] = useState('');
  const [matchType, setMatchType] = useState<'CONTAINS' | 'REGEX'>('CONTAINS');
  const [direction, setDirection] = useState<Direction | ''>('');
  const [categoryId, setCategoryId] = useState('');
  const [testResult, setTestResult] = useState<{ count: number; sample: string[] } | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setPattern('');
    setMatchType('CONTAINS');
    setDirection('');
    setCategoryId('');
    setTestResult(null);
  };

  const handleTestPattern = async () => {
    if (!pattern.trim()) return;
    setTesting(true);
    try {
      const res = await api<{ count: number; sample: string[] }>('/rules/test', {
        method: 'POST',
        body: {
          pattern: pattern.trim(),
          matchType,
          direction: direction || null,
        },
      });
      setTestResult(res);
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : 'Invalid pattern or test failed',
        tone: 'error',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pattern.trim() || !categoryId) return;
    setSaving(true);
    try {
      await api('/rules', {
        method: 'POST',
        body: {
          pattern: pattern.trim(),
          matchType,
          direction: direction || null,
          categoryId,
          priority: 50,
        },
      });
      await qc.invalidateQueries({ queryKey: keys.rules });
      await invalidate();
      toast({ message: 'Rule created and applied to ledger.' });
      resetForm();
      setCreateModalOpen(false);
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : 'Failed to create rule',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRule = async () => {
    if (!ruleToDelete) return;
    try {
      await api(`/rules/${ruleToDelete.id}`, { method: 'DELETE' });
      await qc.invalidateQueries({ queryKey: keys.rules });
      toast({ message: 'Rule deleted' });
      setRuleToDelete(null);
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : 'Failed to delete rule',
        tone: 'error',
      });
    }
  };

  const handleReapplyAll = async () => {
    setApplyingRules(true);
    try {
      const res = await api<{ updated: number }>('/rules/apply', {
        method: 'POST',
        body: { includeManual: false },
      });
      await invalidate();
      toast({
        message: `Rules re-applied. ${res.updated} transaction${res.updated === 1 ? '' : 's'} updated.`,
      });
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : 'Failed to apply rules',
        tone: 'error',
      });
    } finally {
      setApplyingRules(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top action header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-surface border border-line rounded-xl p-4">
        <div>
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
            <Layers className="size-4 text-brand" />
            <span>Categorisation Engine Rules</span>
          </h3>
          <p className="text-xs text-ink-3 mt-0.5">
            Rules automatically assign categories to new transactions based on narration patterns.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="ghost"
            onClick={handleReapplyAll}
            disabled={applyingRules || rules.length === 0}
            icon={<Play className="size-3.5 text-accent" />}
          >
            {applyingRules ? 'Applying…' : 'Re-run Rules'}
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              resetForm();
              setCreateModalOpen(true);
            }}
            icon={<Plus className="size-3.5" />}
          >
            Add Rule
          </Button>
        </div>
      </div>

      {/* Rules list */}
      {isLoading ? (
        <div className="p-8 text-center text-xs text-ink-3">Loading rules…</div>
      ) : rules.length === 0 ? (
        <Card className="p-8 text-center">
          <Empty
            icon={<Sparkles className="size-8 text-ink-3" />}
            title="No auto-categorisation rules yet"
            body="Create a rule to automatically categorise recurring transactions like subscriptions, food delivery, or utility bills."
          />
        </Card>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-line bg-surface-raised/40 text-ink-3 font-medium">
                <th className="py-2.5 px-4 font-semibold">Pattern</th>
                <th className="py-2.5 px-4 font-semibold">Match Type</th>
                <th className="py-2.5 px-4 font-semibold">Direction</th>
                <th className="py-2.5 px-4 font-semibold">Target Category</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rules.map((rule) => (
                <tr key={rule.id} className="hover:bg-surface-raised/30 transition-colors">
                  <td className="py-3 px-4">
                    <span className="font-mono font-semibold text-ink bg-surface-raised/80 px-2 py-0.5 rounded border border-line">
                      "{rule.pattern}"
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-mono text-[10px] uppercase font-semibold text-ink-2 bg-surface-raised px-1.5 py-0.5 rounded border border-line">
                      {rule.matchType}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={clsx(
                        'text-[11px] font-medium px-2 py-0.5 rounded-full',
                        rule.direction === 'INFLOW'
                          ? 'bg-good/15 text-good-text'
                          : rule.direction === 'OUTFLOW'
                          ? 'bg-surface-raised text-ink-2'
                          : 'text-ink-3'
                      )}
                    >
                      {rule.direction || 'Any'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-line bg-surface-raised/50">
                      <span
                        className="size-1.5 rounded-full shrink-0"
                        style={{ background: rule.category?.color || 'var(--c-accent)' }}
                      />
                      <span className="font-medium text-ink">
                        {rule.category?.name || 'Uncategorised'}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setRuleToDelete(rule)}
                      title="Delete rule"
                      className="p-1 rounded text-ink-3 hover:text-danger hover:bg-surface-raised transition-colors cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Rule Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Create Auto-Categorisation Rule"
        width="max-w-lg"
      >
        <form onSubmit={handleCreateRule} className="space-y-4 pt-1">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-ink-2 uppercase tracking-wider">
              Pattern to Match
            </label>
            <div className="flex gap-2">
              <Input
                value={pattern}
                onChange={(e) => {
                  setPattern(e.target.value);
                  setTestResult(null);
                }}
                placeholder="e.g. CHOWDECK, NETFLIX, UBER"
                className="flex-1 font-mono text-sm"
                required
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleTestPattern}
                disabled={!pattern.trim() || testing}
              >
                {testing ? 'Testing…' : 'Test Match'}
              </Button>
            </div>
            <p className="text-[11px] text-ink-3">
              Matched against transaction narrations. Case-insensitive.
            </p>
          </div>

          {testResult && (
            <div className="rounded-lg bg-surface-raised/70 border border-line p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between font-semibold text-ink">
                <span>Test Result:</span>
                <span className="text-brand">
                  {testResult.count} matching transaction{testResult.count === 1 ? '' : 's'} in history
                </span>
              </div>
              {testResult.sample.length > 0 && (
                <div className="space-y-1 pt-1 font-mono text-[10px] text-ink-3">
                  {testResult.sample.slice(0, 3).map((s, idx) => (
                    <div key={idx} className="truncate">• {s}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-ink-2 uppercase tracking-wider">
                Match Type
              </label>
              <Select
                value={matchType}
                onChange={(e) => setMatchType(e.target.value as 'CONTAINS' | 'REGEX')}
                className="w-full h-9 text-xs font-medium"
              >
                <option value="CONTAINS">Contains Substring</option>
                <option value="REGEX">Regular Expression</option>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-ink-2 uppercase tracking-wider">
                Direction (Optional)
              </label>
              <Select
                value={direction}
                onChange={(e) => setDirection(e.target.value as Direction | '')}
                className="w-full h-9 text-xs font-medium"
              >
                <option value="">Any Direction</option>
                <option value="OUTFLOW">Outflow (Spend)</option>
                <option value="INFLOW">Inflow (Income)</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-ink-2 uppercase tracking-wider">
              Assign to Category
            </label>
            <Select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-9 text-xs font-medium"
              required
            >
              <option value="">Select Category…</option>
              <CategoryOptions categories={categories} direction={direction || undefined} />
            </Select>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-line">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCreateModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!pattern.trim() || !categoryId || saving}
              icon={<Check className="size-4" />}
            >
              {saving ? 'Creating…' : 'Create & Apply'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Rule Confirmation Dialog */}
      <ConfirmDialog
        open={!!ruleToDelete}
        onClose={() => setRuleToDelete(null)}
        title="Delete rule?"
        body={`Future transactions containing "${ruleToDelete?.pattern}" will no longer be auto-categorised by this rule.`}
        onConfirm={handleDeleteRule}
      />
    </div>
  );
}
