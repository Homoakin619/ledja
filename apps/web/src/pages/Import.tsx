import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { CheckCircle2, FileSpreadsheet, FileUp, Undo2, Upload, Zap } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router';
import { BankLogo, Button, Card, ConfirmDialog, ErrorNote, Field, PageHeader, Select, useToast } from '../components/ui';
import { api } from '../lib/api';
import { dateLabel, money } from '../lib/format';
import { keys, useAccounts, useInvalidateMoney } from '../lib/queries';

type Role = 'date' | 'narration' | 'debit' | 'credit' | 'amount' | 'type' | 'balance' | 'reference';
type Mapping = Partial<Record<Role, number | null>>;

interface Preview {
  headerRow: number;
  headers: string[];
  mapping: Mapping;
  dateOrder: 'DMY' | 'MDY' | 'YMD';
  totalRows: number;
  preview: { line: number; date: string; direction: 'INFLOW' | 'OUTFLOW'; amount: number; amountMinor: number; narration: string; balanceAfterMinor: number | null }[];
  previewErrors: { line: number; message: string }[];
  extractedData?: any[];
}

interface Result {
  batchId: string;
  imported: number;
  duplicates: number;
  failed: number;
  errors: { line: number; message: string }[];
  autoCategorized: number;
  uncategorized: number;
  range: { from: string; to: string } | null;
}

interface ImportRecord {
  id: string;
  accountName: string;
  fileName: string | null;
  imported: number;
  duplicates: number;
  createdAt: string;
}

const ROLES: { role: Role; label: string; required?: boolean; hint?: string }[] = [
  { role: 'date', label: 'Date', required: true },
  { role: 'narration', label: 'Narration', required: true },
  { role: 'debit', label: 'Debit (money out)', hint: 'Map debit and credit…' },
  { role: 'credit', label: 'Credit (money in)' },
  { role: 'amount', label: 'Signed amount', hint: '…or one signed amount column' },
  { role: 'type', label: 'DR/CR type' },
  { role: 'balance', label: 'Running balance' },
  { role: 'reference', label: 'Reference' },
];

const MAX_BYTES = 8 * 1024 * 1024;

export function Import() {
  const { data: accounts = [] } = useAccounts();
  const active = accounts.filter((a) => !a.archived);
  const invalidate = useInvalidateMoney();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [accountId, setAccountId] = useState('');
  const [file, setFile] = useState<{ name: string; text?: string; isPdf?: boolean; buffer?: File } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [dateOrder, setDateOrder] = useState<Preview['dateOrder']>('DMY');
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [undoing, setUndoing] = useState<string | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [requiresPassword, setRequiresPassword] = useState(false);

  const history = useQuery({ queryKey: keys.imports, queryFn: () => api<{ imports: ImportRecord[] }>('/imports').then((r) => r.imports) });
  const account = active.find((a) => a.id === (accountId || active[0]?.id));

  const reset = () => {
    setPreview(null);
    setFile(null);
    setResult(null);
    setError(null);
    setPdfPassword('');
    setRequiresPassword(false);
    if (fileInput.current) fileInput.current.value = '';
  };

  const loadFile = async (f: File, password?: string) => {
    setError(null);
    setResult(null);
    if (f.size > MAX_BYTES) return setError(new Error('That file is larger than 8 MB. Export a shorter date range.'));
    
    const isPdf = f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf';
    if (!isPdf && !/\.(csv|txt|tsv)$/i.test(f.name)) {
      return setError(new Error('Export your statement as CSV or PDF.'));
    }

    setFile(isPdf ? { name: f.name, isPdf: true, buffer: f } : { name: f.name, text: await f.text(), isPdf: false });
    setBusy(true);
    setRequiresPassword(false);

    try {
      let p: Preview;
      if (isPdf) {
        const formData = new FormData();
        formData.append('file', f);
        if (password) formData.append('password', password);
        
        p = await api<Preview>('/imports/preview-pdf', { 
            method: 'POST', 
            body: formData as any,
            // Skip default JSON headers since we are sending FormData
            headers: {} 
        });
      } else {
        const text = await f.text();
        p = await api<Preview>('/imports/preview', { method: 'POST', body: { csv: text } });
      }
      setPreview(p);
      setMapping(p.mapping);
      setDateOrder(p.dateOrder);
    } catch (e: any) {
      if (e.message?.includes('ENCRYPTED') || e.code === 'ENCRYPTED_FILE_REQUIRES_PASSWORD' || e.error === 'ENCRYPTED_FILE_REQUIRES_PASSWORD') {
         setRequiresPassword(true);
      } else {
         setError(e);
      }
      setPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) void loadFile(f);
  };

  const commit = async () => {
    if (!file || !preview || !account) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<Result>('/imports', {
        method: 'POST',
        body: { 
            accountId: account.id, 
            csv: file.text, 
            headerRow: preview.headerRow, 
            mapping, 
            dateOrder, 
            fileName: file.name,
            extractedData: preview.extractedData
        },
      });
      setResult(r);
      setPreview(null);
      setFile(null);
      await invalidate();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const undo = async (id: string) => {
    const r = await api<{ deleted: number }>(`/imports/${id}`, { method: 'DELETE' });
    await invalidate();
    setUndoing(null);
    if (result?.batchId === id) setResult(null);
    toast({ message: `Import undone. ${r.deleted} transactions removed.` });
  };

  const hasAmount = mapping.amount != null || mapping.debit != null || mapping.credit != null;
  const canImport = !!preview && !!account && mapping.date != null && mapping.narration != null && hasAmount;

  return (
    <div>
      <PageHeader
        title="Import a statement"
        subtitle="Upload a CSV or PDF statement from your bank. Ledja detects headers, skips duplicates, and categorises every line."
        actions={
          <Link to="/settings?tab=autosync">
            <Button icon={<Zap className="size-4 text-primary" />}>
              Try 1-Tap Real-Time Auto-Sync
            </Button>
          </Link>
        }
      />

      {active.length === 0 ? (
        <Card>
          <p className="text-sm text-ink-2">
            First, <Link to="/accounts" className="font-medium text-ink underline">add the account</Link> this statement belongs to.
          </p>
        </Card>
      ) : result ? (
        <Card>
          <div className="flex flex-col items-center py-6 text-center">
            <CheckCircle2 className="size-10 text-good" />
            <h2 className="mt-3 text-xl font-semibold">{result.imported} transactions imported</h2>
            <p className="mt-1 max-w-xl text-sm text-ink-2">
              {result.range && `${dateLabel(result.range.from, true)} to ${dateLabel(result.range.to, true)} · `}
              {result.autoCategorized} categorised automatically
              {result.duplicates > 0 && ` · ${result.duplicates} already imported, skipped`}
              {result.failed > 0 && ` · ${result.failed} rows couldn't be read`}
            </p>
            {result.errors.length > 0 && (
              <details className="mt-3 max-w-lg text-left text-xs text-ink-2">
                <summary className="cursor-pointer">Show unreadable rows</summary>
                <ul className="mt-2 space-y-1">
                  {result.errors.map((e) => (
                    <li key={e.line}>
                      Line {e.line}: {e.message}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {result.uncategorized > 0 && (
                <Link to="/transactions?categoryId=uncategorized">
                  <Button variant="primary">Categorise the other {result.uncategorized}</Button>
                </Link>
              )}
              <Link to="/insights">
                <Button>See insights</Button>
              </Link>
              <Button variant="ghost" onClick={reset}>
                Import another
              </Button>
              <Button variant="ghost" icon={<Undo2 className="size-4" />} onClick={() => setUndoing(result.batchId)}>
                Undo
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          <Card>
            <div className="grid gap-4 md:grid-cols-[300px_1fr]">
              <div className="space-y-3">
                <Field label="Target Account" hint={account ? `${account.institution} · ${account.currency}` : undefined}>
                  {(id) => (
                    <Select id={id} value={account?.id ?? ''} onChange={(e) => setAccountId(e.target.value)}>
                      {active.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.institution})
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                {account && (
                  <div className="flex items-center gap-3 rounded-xl bg-surface-2/60 p-3 ring-1 ring-ring">
                    <BankLogo nameOrInstitution={account.institution} size="md" customColor={account.color} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-ink">{account.name}</p>
                      <p className="truncate text-[11px] text-muted">{account.institution} · {account.currency}</p>
                    </div>
                  </div>
                )}
              </div>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={clsx('flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-all', dragging ? 'border-primary bg-primary/5 scale-[1.01]' : 'border-line hover:border-muted')}
              >
                {file && requiresPassword ? (
                  <div className="flex flex-col items-center max-w-sm mx-auto">
                     <p className="mt-2 text-sm font-semibold text-ink">Encrypted PDF Statement</p>
                     <p className="text-xs text-muted mb-4">Please enter your bank PDF password to unlock.</p>
                     <input type="password" value={pdfPassword} onChange={(e) => setPdfPassword(e.target.value)} placeholder="Password (e.g. phone number or DOB)" className="border border-line rounded-xl px-3 py-2 text-sm w-full mb-3 focus:outline-none focus:ring-2 focus:ring-primary" />
                     <div className="flex gap-2">
                       <Button size="sm" variant="ghost" onClick={reset}>Cancel</Button>
                       <Button size="sm" variant="primary" onClick={() => file.buffer && void loadFile(file.buffer, pdfPassword)} loading={busy}>Unlock & Parse</Button>
                     </div>
                  </div>
                ) : file ? (
                  <>
                    <FileSpreadsheet className="size-8 text-primary animate-bounce" />
                    <p className="mt-2 text-sm font-semibold text-ink">{file.name}</p>
                    <p className="text-xs text-muted">{preview ? `${preview.totalRows} transactions detected` : busy ? 'Parsing statement headers…' : ''}</p>
                    <Button size="sm" variant="ghost" className="mt-3" onClick={reset}>
                      Choose a different file
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="flex size-12 items-center justify-center rounded-2xl bg-surface-2 text-ink-2 shadow-2xs">
                      <Upload className="size-6 text-primary" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-ink">Drop a CSV or PDF statement here</p>
                    <p className="text-xs text-muted">Supports GTBank, Zenith, Access, Kuda, OPay, Moniepoint & all Nigerian banks</p>
                    <Button size="sm" variant="secondary" className="mt-4" icon={<FileUp className="size-4" />} onClick={() => fileInput.current?.click()} loading={busy}>
                      Browse Files
                    </Button>
                  </>
                )}
                <input ref={fileInput} type="file" accept=".csv,.tsv,.txt,text/csv,application/pdf,.pdf" className="hidden" onChange={(e) => e.target.files?.[0] && void loadFile(e.target.files[0])} />
              </div>
            </div>
            <div className="mt-4">
              <ErrorNote error={error} />
            </div>
          </Card>

          {preview && (
            <>
              <Card title="Check the columns" subtitle="Guessed from your file's headers. Change anything that looks wrong.">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {ROLES.map(({ role, label, required, hint }) => (
                    <Field key={role} label={`${label}${required ? ' *' : ''}`} hint={hint}>
                      {(id) => (
                        <Select id={id} value={mapping[role] ?? ''} onChange={(e) => setMapping((m) => ({ ...m, [role]: e.target.value === '' ? null : Number(e.target.value) }))}>
                          <option value="">—</option>
                          {preview.headers.map((h, i) => (
                            <option key={i} value={i}>
                              {h || `Column ${i + 1}`}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  ))}
                  <Field label="Date format">
                    {(id) => (
                      <Select id={id} value={dateOrder} onChange={(e) => setDateOrder(e.target.value as Preview['dateOrder'])}>
                        <option value="DMY">Day / Month / Year</option>
                        <option value="MDY">Month / Day / Year</option>
                        <option value="YMD">Year-Month-Day</option>
                      </Select>
                    )}
                  </Field>
                </div>
              </Card>

              <Card title="Preview" subtitle={`The first rows as Ledger reads them, using the detected columns. ${preview.totalRows} rows in total.`}>
                {preview.previewErrors.length > 0 && (
                  <p className="mb-3 text-[13px] text-ink-2">
                    {preview.previewErrors.length} of the first 200 rows couldn't be read (for example, line {preview.previewErrors[0]!.line}: {preview.previewErrors[0]!.message}). Summary and footer rows are skipped automatically.
                  </p>
                )}
                <div className="-mx-5 overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-line text-left text-xs text-muted">
                        <th className="px-5 pb-2 font-medium">Date</th>
                        <th className="px-3 pb-2 font-medium">Narration</th>
                        <th className="px-5 pb-2 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {preview.preview.map((r) => (
                        <tr key={r.line}>
                          <td className="px-5 py-2 whitespace-nowrap text-ink-2">{dateLabel(r.date, true)}</td>
                          <td className="max-w-md truncate px-3 py-2">{r.narration}</td>
                          <td className={clsx('tnum px-5 py-2 text-right font-medium', r.direction === 'INFLOW' && 'text-good-text')}>
                            {r.direction === 'INFLOW' ? '+' : '−'}
                            {money(r.amount, account?.currency, { decimals: true })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {preview.preview.length === 0 && <p className="py-4 text-center text-sm text-muted">No rows can be read with this mapping yet. Check the date and amount columns.</p>}
                <div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row">
                  <Button onClick={reset}>Cancel</Button>
                  <Button variant="primary" onClick={() => void commit()} loading={busy} disabled={!canImport}>
                    Import into {account?.name}
                  </Button>
                </div>
              </Card>
            </>
          )}
        </div>
      )}

      {(history.data?.length ?? 0) > 0 && (
        <Card title="Import history" className="mt-6">
          <ul className="-my-2 divide-y divide-line">
            {history.data!.map((h) => (
              <li key={h.id} className="flex items-center gap-3 py-2.5 text-sm">
                <FileSpreadsheet className="size-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{h.fileName ?? 'Statement'}</p>
                  <p className="text-xs text-muted">
                    {h.accountName} · {new Date(h.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {h.imported} imported
                    {h.duplicates > 0 && `, ${h.duplicates} skipped`}
                  </p>
                </div>
                <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} onClick={() => setUndoing(h.id)}>
                  Undo
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ConfirmDialog
        open={!!undoing}
        onClose={() => setUndoing(null)}
        title="Undo this import?"
        body="Every transaction this import created will be removed, including any category changes you've made to them since."
        confirmLabel="Undo import"
        onConfirm={() => undoing && void undo(undoing)}
      />
    </div>
  );
}
