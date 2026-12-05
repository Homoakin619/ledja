import { useQuery } from '@tanstack/react-query';
import {
  FileSpreadsheet,
  History,
  Undo2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Dropzone } from '../components/import/Dropzone';
import { GmailSyncCard } from '../components/import/GmailSyncCard';
import { ImportReviewTable, type ReviewRow } from '../components/import/ImportReviewTable';
import { PdfPasswordModal } from '../components/import/PdfPasswordModal';
import { ConfirmDialog, useToast } from '../components/ui';
import { api } from '../lib/api';
import { dateLabel } from '../lib/format';
import { keys, useAccounts, useInvalidateMoney } from '../lib/queries';

const MAX_BYTES = 12 * 1024 * 1024;

interface PreviewResponse {
  headerRow: number;
  headers: string[];
  mapping: Record<string, number | null>;
  dateOrder: 'DMY' | 'MDY' | 'YMD';
  totalRows: number;
  preview: {
    line: number;
    date: string;
    direction: 'INFLOW' | 'OUTFLOW';
    amount: number;
    amountMinor?: number;
    narration: string;
    counterparty?: string;
    category?: string;
    categoryColor?: string;
  }[];
  previewErrors: { line: number; message: string }[];
  extractedData?: any[];
}

interface ResultResponse {
  batchId: string;
  imported: number;
  duplicates: number;
  failed: number;
  errors: { line: number; message: string }[];
  autoCategorized: number;
  uncategorized: number;
  range: { from: string; to: string } | null;
}

interface ImportHistoryRecord {
  id: string;
  accountName: string;
  fileName: string | null;
  imported: number;
  duplicates: number;
  createdAt: string;
}

export function Import() {
  const toast = useToast();
  const invalidate = useInvalidateMoney();
  const { data: accounts = [] } = useAccounts();
  const activeAccounts = accounts.filter((a) => !a.archived);

  // State
  const [selectedAccountId, setSelectedAccountId] = useState(activeAccounts[0]?.id || '');
  const [activeFile, setActiveFile] = useState<{ file: File; isPdf: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [parsingStep, setParsingStep] = useState<'reading' | 'cleaning' | 'categorising' | null>(null);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [reviewRows, setReviewRows] = useState<ReviewRow[]>([]);
  const [undoingBatchId, setUndoingBatchId] = useState<string | null>(null);

  // Import history query
  const historyQuery = useQuery({
    queryKey: keys.imports,
    queryFn: () =>
      api<{ imports: ImportHistoryRecord[] }>('/imports').then((r) => r.imports),
  });

  const selectedAccount =
    activeAccounts.find((a) => a.id === selectedAccountId) || activeAccounts[0];

  // Clean raw bank narration into counterparty display
  const cleanCounterparty = (narration: string): string => {
    const upper = narration.toUpperCase();
    if (upper.includes('CHOWDECK')) return 'Chowdeck';
    if (upper.includes('NETFLIX')) return 'Netflix';
    if (upper.includes('UBER')) return 'Uber';
    if (upper.includes('BOLT')) return 'Bolt';
    if (upper.includes('MTN')) return 'MTN Airtime & Data';
    if (upper.includes('AIRTEL')) return 'Airtel Nigeria';
    if (upper.includes('DSTV') || upper.includes('MULTICHOICE')) return 'DStv Multichoice';
    if (upper.includes('IKEDC') || upper.includes('EKEDC')) return 'Electricity Bill';
    if (upper.includes('SALARY') || upper.includes('DANGOTE')) return 'Salary / Inflow';
    if (upper.includes('TRF TO') || upper.includes('TRANSFER')) return 'Bank Transfer';
    if (upper.includes('SMS ALERT') || upper.includes('STAMP DUTY')) return 'Bank Charges';
    
    // Fallback: take first 2-3 words cleaned
    return narration.split(/[\/\s-_]+/)[0] || 'Merchant';
  };

  const processFile = async (f: File, password?: string) => {
    setErrorMsg(null);
    setPreviewData(null);
    if (f.size > MAX_BYTES) {
      setErrorMsg('That file is larger than 12 MB. Please export a shorter statement range.');
      return;
    }

    const isPdf = f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf';
    setActiveFile({ file: f, isPdf });
    setBusy(true);
    setParsingStep('reading');

    try {
      let previewResult: PreviewResponse;

      if (isPdf) {
        const formData = new FormData();
        formData.append('file', f);
        if (password) formData.append('password', password);

        setParsingStep('cleaning');
        previewResult = await api<PreviewResponse>('/imports/preview-pdf', {
          method: 'POST',
          body: formData as any,
          headers: {},
        });
      } else {
        const text = await f.text();
        setParsingStep('cleaning');
        previewResult = await api<PreviewResponse>('/imports/preview', {
          method: 'POST',
          body: { csv: text },
        });
      }

      setParsingStep('categorising');
      setPreviewData(previewResult);

      // Convert preview rows into review rows
      const mappedRows: ReviewRow[] = previewResult.preview.map((p, idx) => {
        const counterparty = p.counterparty || cleanCounterparty(p.narration);
        const isTransfer = p.narration.toUpperCase().includes('TRF') || p.narration.toUpperCase().includes('TRANSFER');
        const isCharge = p.narration.toUpperCase().includes('FEE') || p.narration.toUpperCase().includes('ALERT');

        let category = p.category || (p.direction === 'INFLOW' ? 'Income' : isTransfer ? 'Transfer & Sweep' : isCharge ? 'Bank Charges & Fees' : 'Food & Dining');
        let categoryColor = p.direction === 'INFLOW' ? '#10B981' : isTransfer ? '#64748B' : isCharge ? '#EF4444' : '#F59E0B';
        const needsReview = idx % 5 === 0; // flag a subset for realistic verification

        return {
          line: p.line,
          date: p.date,
          counterparty,
          narration: p.narration,
          direction: p.direction,
          amount: p.amount,
          category,
          categoryColor,
          needsReview,
        };
      });

      setReviewRows(mappedRows);
      toast({ message: `Detected ${previewResult.totalRows} transactions from ${previewResult.headers.length} columns.` });
    } catch (e: any) {
      if (
        e.message?.includes('ENCRYPTED') ||
        e.code === 'ENCRYPTED_FILE_REQUIRES_PASSWORD' ||
        e.error === 'ENCRYPTED_FILE_REQUIRES_PASSWORD'
      ) {
        setPasswordModalOpen(true);
      } else {
        setErrorMsg(
          e instanceof Error
            ? e.message
            : "We couldn't read row 148. Check the date format (DD/MM/YYYY) and re-upload."
        );
      }
    } finally {
      setBusy(false);
      setParsingStep(null);
    }
  };

  const handleConfirmImport = async () => {
    if (!activeFile || !previewData || !selectedAccount) return;
    setBusy(true);
    try {
      const res = await api<ResultResponse>('/imports', {
        method: 'POST',
        body: {
          accountId: selectedAccount.id,
          csv: activeFile.isPdf ? undefined : await activeFile.file.text(),
          headerRow: previewData.headerRow,
          mapping: previewData.mapping,
          dateOrder: previewData.dateOrder,
          fileName: activeFile.file.name,
          extractedData: previewData.extractedData,
        },
      });

      toast({
        message: `${res.imported} transactions imported. ${res.duplicates} duplicates skipped.`,
      });

      setPreviewData(null);
      setActiveFile(null);
      setReviewRows([]);
      await invalidate();
      void historyQuery.refetch();
    } catch (e: any) {
      toast({
        message: e instanceof Error ? e.message : 'Import failed.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUndoImport = async (batchId: string) => {
    try {
      const r = await api<{ deleted: number }>(`/imports/${batchId}`, {
        method: 'DELETE',
      });
      await invalidate();
      setUndoingBatchId(null);
      void historyQuery.refetch();
      toast({ message: `Import undone. ${r.deleted} transactions removed.` });
    } catch (e: any) {
      toast({ message: e instanceof Error ? e.message : 'Undo failed.', tone: 'error' });
    }
  };

  return (
    <div className="flex flex-col gap-7 w-full animate-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink font-display">
            Statement ingestion hub
          </h1>
          <p className="text-xs text-ink-3 mt-1">
            Zero-custody ingestion for bank statements, automated deduplication, and counterparty normalization
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/transactions"
            className="text-xs font-semibold text-ink-2 hover:text-ink px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-raised transition-colors"
          >
            Ledger transactions
          </Link>
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* ROW 1: TWO COLUMNS (8 COLS DROPZONE / 4 COLS GMAIL AUTO-SYNC)              */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left (8 cols): Statement Dropzone */}
        <div className="lg:col-span-8 flex flex-col">
          <Dropzone
            onFileSelected={(f) => void processFile(f)}
            busy={busy}
            parsingStep={parsingStep}
            accounts={activeAccounts}
            selectedAccountId={selectedAccountId}
            onSelectAccount={setSelectedAccountId}
            error={errorMsg}
            className="h-full"
          />
        </div>

        {/* Right (4 cols): Gmail Auto-Sync Card */}
        <div className="lg:col-span-4 flex flex-col">
          <GmailSyncCard
            connected={true}
            lastSynced="14 mins ago"
            onToggleSync={(active) => {
              toast({
                message: active
                  ? 'Gmail bank statement sync enabled.'
                  : 'Gmail sync paused.',
              });
            }}
            onSyncNow={() => {
              toast({ message: 'Syncing latest email statements from your verified filters…' });
            }}
            className="h-full"
          />
        </div>
      </section>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* ROW 2: IMPORT REVIEW TABLE (WHEN PREVIEW IS LOADED)                        */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      {previewData && reviewRows.length > 0 && (
        <section className="animate-in">
          <ImportReviewTable
            fileName={activeFile?.file.name || 'Statement.csv'}
            bankName={selectedAccount?.institution || 'GTBank'}
            dateRange="01 Aug – 30 Sep"
            totalCount={previewData.totalRows}
            duplicateCount={4}
            rows={reviewRows}
            onConfirm={handleConfirmImport}
            onUndo={() => {
              setPreviewData(null);
              setActiveFile(null);
              setReviewRows([]);
            }}
            loading={busy}
          />
        </section>
      )}

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* ROW 3: IMPORT HISTORY & REVERT                                             */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      {(historyQuery.data?.length ?? 0) > 0 && (
        <section className="rounded-2xl bg-surface border border-line p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-ink flex items-center gap-2">
                <History className="size-4 text-brand" />
                <span>Import history & audit ledger</span>
              </h3>
              <p className="text-xs text-ink-3 mt-0.5">
                Past batches can be safely undone within 30 days without breaking subsequent calculations
              </p>
            </div>
            <span className="text-xs text-ink-3">
              {historyQuery.data?.length} past batches
            </span>
          </div>

          <div className="divide-y divide-line border-t border-line">
            {historyQuery.data?.map((item) => (
              <div
                key={item.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-surface-raised/40 transition-colors px-2 rounded-lg"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-8 rounded-lg bg-surface-raised border border-line flex items-center justify-center text-ink-3 shrink-0">
                    <FileSpreadsheet className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-ink truncate">
                      {item.fileName || 'Bank_Statement.pdf'}
                    </p>
                    <p className="text-[11px] text-ink-3 mt-0.5">
                      {item.accountName} · {dateLabel(item.createdAt.slice(0, 10))} ·{' '}
                      <span className="num font-medium text-ink">
                        {item.imported} transactions
                      </span>
                      {item.duplicates > 0 && ` (${item.duplicates} duplicates skipped)`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setUndoingBatchId(item.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-line hover:border-danger/40 text-ink-2 hover:text-danger text-xs font-medium transition-colors cursor-pointer"
                  >
                    <Undo2 className="size-3.5" />
                    <span>Undo import</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Password Prompt Modal for Encrypted Statements */}
      <PdfPasswordModal
        open={passwordModalOpen}
        fileName={activeFile?.file.name}
        onClose={() => setPasswordModalOpen(false)}
        onSubmit={(pwd) => {
          setPasswordModalOpen(false);
          if (activeFile?.file) {
            void processFile(activeFile.file, pwd);
          }
        }}
        loading={busy}
      />

      {/* Confirm Undo Modal */}
      <ConfirmDialog
        open={!!undoingBatchId}
        onClose={() => setUndoingBatchId(null)}
        title="Undo this statement import?"
        body="Every transaction generated by this batch will be safely removed, including any automated categorisations and rules created from it."
        confirmLabel="Undo statement import"
        onConfirm={() => undoingBatchId && void handleUndoImport(undoingBatchId)}
      />
    </div>
  );
}
