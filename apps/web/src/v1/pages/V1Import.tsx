import { useState, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Upload,
  FileSpreadsheet,
  FileText,
  AlertCircle,
  CheckCircle2,
  Undo2,
  ShieldCheck,
  Building,
  Lock,
} from 'lucide-react';
import { V1Card } from '../components/V1Card';
import { V1Button } from '../components/V1Button';
import { V1Badge } from '../components/V1Badge';
import { V1Money } from '../components/V1Money';
import { V1Modal } from '../components/V1Modal';
import { V1Input } from '../components/V1Input';
import {
  V1Table,
  V1TableHead,
  V1TableTh,
  V1TableBody,
  V1TableRow,
  V1TableTd,
} from '../components/V1Table';
import { formatV1Date } from '../format';
import { api } from '../../lib/api';
import { keys, useAccounts, useInvalidateMoney } from '../../lib/queries';

interface PreviewResponse {
  headerRow: number;
  headers: string[];
  totalRows: number;
  preview: {
    line: number;
    date: string;
    direction: 'INFLOW' | 'OUTFLOW';
    amount: number;
    narration: string;
    category?: string;
  }[];
  previewErrors: { line: number; message: string }[];
}

interface ImportHistoryRecord {
  id: string;
  accountName: string;
  fileName: string | null;
  imported: number;
  duplicates: number;
  createdAt: string;
}



export function V1Import() {
  const invalidate = useInvalidateMoney();
  const { data: accounts = [] } = useAccounts();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [parsingStep, setParsingStep] = useState<string | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [commitSuccess, setCommitSuccess] = useState<string | null>(null);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);

  const historyQuery = useQuery({
    queryKey: keys.imports,
    queryFn: () => api<{ imports: ImportHistoryRecord[] }>('/import/history').then((r) => r.imports),
  });

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processSelectedFile(e.target.files[0]);
    }
  };

  const processSelectedFile = async (file: File, password?: string) => {
    setSelectedFile(file);
    setErrorMsg(null);
    setCommitSuccess(null);
    setBusy(true);

    try {
      setParsingStep('Reading document structure...');
      const fd = new FormData();
      fd.append('file', file);
      if (selectedAccountId) {
        fd.append('accountId', selectedAccountId);
      }
      if (password) {
        fd.append('password', password);
      }

      setParsingStep('Extracting narrations & classifying line items...');
      const res = await api<PreviewResponse>('/import/preview', { method: 'POST', body: fd });
      setPreviewData(res);
      setParsingStep(null);
    } catch (err: any) {
      if (err?.status === 422 && err?.body?.needsPassword) {
        setShowPasswordModal(true);
        setParsingStep(null);
      } else {
        setErrorMsg(err?.message || 'Unable to parse this statement file. Please verify the format.');
        setParsingStep(null);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    if (!selectedFile) return;
    setBusy(true);
    setParsingStep('Committing transactions to ledger...');

    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      if (selectedAccountId) fd.append('accountId', selectedAccountId);
      if (pdfPassword) fd.append('password', pdfPassword);

      const result = await api<any>('/import/commit', { method: 'POST', body: fd });
      setCommitSuccess(`Successfully imported ${result.imported} transactions.`);
      setPreviewData(null);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await invalidate();
      await historyQuery.refetch();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to commit parsed transactions.');
    } finally {
      setBusy(false);
      setParsingStep(null);
    }
  };

  const handleRollback = async (importId: string) => {
    if (!confirm('Are you sure you want to rollback this import? All transactions from this upload will be removed.')) return;
    setRollingBackId(importId);
    try {
      await api(`/import/${encodeURIComponent(importId)}`, { method: 'DELETE' });
      await invalidate();
      await historyQuery.refetch();
    } catch (err: any) {
      alert(err?.message || 'Rollback failed.');
    } finally {
      setRollingBackId(null);
    }
  };

  return (
    <div className="space-y-8 text-left">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[#5B6779]">
            Statement Ingestion Pipeline
          </span>
          <span className="w-1 h-1 rounded-full bg-[#5B6779]" />
          <span className="text-[12px] font-medium text-[#0F7B5F]">
            NDPR Zero-Credential Architecture
          </span>
        </div>
        <h1 className="text-[24px] sm:text-[28px] font-bold text-[#0B1B33] tracking-tight">
          Bank Statement Ingestion
        </h1>
        <p className="text-[14px] text-[#5B6779] mt-0.5">
          Read-only PDF, CSV, and OFX parser with zero credential storage and 30-day instant rollback.
        </p>
      </div>

      {/* Target Account Selector */}
      {accounts.length > 0 && (
        <div className="max-w-[400px]">
          <label className="text-[13px] font-semibold text-[#0B1B33] block mb-1.5">
            Assign to Bank Account
          </label>
          <select
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
            className="w-full h-[44px] px-3.5 text-[14px] bg-[#FFFFFF] text-[#0B1B33] border border-[#C9D1DC] rounded-[6px] focus:outline-none focus:border-[#1B4DB1]"
          >
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} ({acc.institution || 'General Account'})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Success Notification */}
      {commitSuccess && (
        <div className="p-4 bg-[#E6F5F0] border border-[#0F7B5F]/30 rounded-[6px] text-[#0F7B5F] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 stroke-[1.5]" />
            <span className="text-[14px] font-semibold">{commitSuccess}</span>
          </div>
          <V1Button variant="secondary" size="sm" onClick={() => setCommitSuccess(null)}>
            Dismiss
          </V1Button>
        </div>
      )}

      {/* Error Notification */}
      {errorMsg && (
        <div className="p-4 bg-[#FCECEB] border border-[#B42318]/30 rounded-[6px] text-[#B42318] flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 stroke-[1.5]" />
          <span className="text-[14px] font-medium">{errorMsg}</span>
        </div>
      )}

      {/* Dropzone with Bank Compatibility Badges */}
      {!previewData && (
        <div className="space-y-4">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleFileDrop}
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-[#FFFFFF] border-2 border-dashed border-[#C9D1DC] rounded-[8px] p-12 text-center flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-[#1B4DB1] hover:bg-[#F5F7FA]/50 transition-colors"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.pdf,.ofx"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <div className="w-12 h-12 rounded-[6px] bg-[#EAF0FB] text-[#1B4DB1] flex items-center justify-center">
              <Upload className="w-6 h-6 stroke-[1.5]" />
            </div>

            <div>
              <span className="text-[16px] font-semibold text-[#0B1B33]">
                {busy ? parsingStep : 'Click to upload or drag bank statement here'}
              </span>
              <p className="text-[13px] text-[#5B6779] mt-1">
                Supports official PDF, CSV, and OFX exports from all Nigerian retail institutions.
              </p>
            </div>

            <div className="flex items-center gap-4 text-[12px] text-[#5B6779] mt-2 font-medium">
              <span className="flex items-center gap-1">
                <FileSpreadsheet className="w-4 h-4 text-[#1B4DB1] stroke-[1.5]" /> CSV
              </span>
              <span className="flex items-center gap-1">
                <FileText className="w-4 h-4 text-[#1B4DB1] stroke-[1.5]" /> Encrypted PDF
              </span>
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" /> Zero Credential Access
              </span>
            </div>
          </div>

          {/* Supported Format & Bank Footer Strip */}
          <div className="p-4 bg-[#FFFFFF] border border-[#E3E8EF] rounded-[8px] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[12px] text-[#5B6779]">
            <div className="flex items-center gap-2">
              <Building className="w-4 h-4 text-[#1B4DB1] stroke-[1.5]" />
              <span className="font-semibold text-[#0B1B33]">Supported E-Statements:</span>
              <span>GTBank, Zenith, Access, Stanbic, FirstBank, UBA, Kuda, Moniepoint, OPay</span>
            </div>
            <div className="flex items-center gap-1 font-medium text-[#0F7B5F]">
              <Lock className="w-3.5 h-3.5 stroke-[1.5]" />
              <span>TLS 1.3 Read-Only Ingestion</span>
            </div>
          </div>
        </div>
      )}

      {/* Parsed Preview Table & Confirmation */}
      {previewData && (
        <V1Card padding="normal" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E3E8EF]">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-semibold text-[#0B1B33]">
                  Statement Ingestion Preview
                </h2>
                <V1Badge variant="positive">
                  {previewData.totalRows} Records Parsed
                </V1Badge>
              </div>
              <p className="text-[13px] text-[#5B6779] mt-0.5">
                Review parsed transactions before committing to your permanent ledger.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <V1Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setPreviewData(null);
                  setSelectedFile(null);
                }}
              >
                Discard
              </V1Button>
              <V1Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={handleCommit}
              >
                {busy ? 'Committing...' : `Confirm & import ${previewData.totalRows} transactions`}
              </V1Button>
            </div>
          </div>

          {/* Preview Table */}
          <V1Table ariaLabel="Parsed Statement Rows">
            <V1TableHead>
              <tr>
                <V1TableTh>Line</V1TableTh>
                <V1TableTh>Date</V1TableTh>
                <V1TableTh>Narration</V1TableTh>
                <V1TableTh>Category</V1TableTh>
                <V1TableTh align="right">Amount</V1TableTh>
              </tr>
            </V1TableHead>
            <V1TableBody>
              {previewData.preview.map((row) => (
                <V1TableRow key={row.line}>
                  <V1TableTd className="text-[#5B6779] text-[12px]">{row.line}</V1TableTd>
                  <V1TableTd className="whitespace-nowrap text-[#5B6779]">
                    {formatV1Date(row.date, false)}
                  </V1TableTd>
                  <V1TableTd>
                    <span className="font-medium text-[#0B1B33]">{row.narration}</span>
                  </V1TableTd>
                  <V1TableTd>
                    <V1Badge variant="neutral">{row.category || 'Standard'}</V1Badge>
                  </V1TableTd>
                  <V1TableTd align="right" numeric>
                    <V1Money
                      amount={row.amount}
                      direction={row.direction}
                      colorize
                      decimals
                      className="font-semibold"
                    />
                  </V1TableTd>
                </V1TableRow>
              ))}
            </V1TableBody>
          </V1Table>
        </V1Card>
      )}

      {/* 30-Day Rollback History Table */}
      <div className="space-y-3 pt-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-semibold text-[#0B1B33]">
              30-Day Safe Rollback Ledger
            </h2>
            <p className="text-[13px] text-[#5B6779]">
              Every statement ingestion can be cleanly reverted within 30 days without data residue.
            </p>
          </div>
        </div>

        {historyQuery.data && historyQuery.data.length > 0 ? (
          <V1Table ariaLabel="Statement Ingestion History">
            <V1TableHead>
              <tr>
                <V1TableTh>Imported At</V1TableTh>
                <V1TableTh>File Name</V1TableTh>
                <V1TableTh>Account</V1TableTh>
                <V1TableTh align="right">Imported</V1TableTh>
                <V1TableTh align="right">Action</V1TableTh>
              </tr>
            </V1TableHead>
            <V1TableBody>
              {historyQuery.data.map((item) => (
                <V1TableRow key={item.id}>
                  <V1TableTd className="text-[#5B6779] whitespace-nowrap">
                    {formatV1Date(item.createdAt, true)}
                  </V1TableTd>
                  <V1TableTd className="font-medium text-[#0B1B33]">
                    {item.fileName || 'Online Statement'}
                  </V1TableTd>
                  <V1TableTd className="text-[#5B6779]">
                    {item.accountName}
                  </V1TableTd>
                  <V1TableTd align="right" numeric>
                    <span className="font-semibold text-[#0B1B33]">
                      {item.imported} entries
                    </span>
                  </V1TableTd>
                  <V1TableTd align="right">
                    <button
                      type="button"
                      disabled={rollingBackId === item.id}
                      onClick={() => handleRollback(item.id)}
                      className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#B42318] hover:underline cursor-pointer disabled:opacity-40"
                    >
                      <Undo2 className="w-3.5 h-3.5 stroke-[1.5]" />
                      <span>{rollingBackId === item.id ? 'Reverting...' : 'Rollback'}</span>
                    </button>
                  </V1TableTd>
                </V1TableRow>
              ))}
            </V1TableBody>
          </V1Table>
        ) : (
          <div className="bg-[#FFFFFF] border border-[#E3E8EF] rounded-[8px] p-6 text-center text-[#5B6779] text-[13px]">
            No previous imports recorded.
          </div>
        )}
      </div>

      {/* PDF Password Modal */}
      <V1Modal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
        title="Encrypted PDF Statement"
        description="Enter the password for your e-statement. For most Nigerian banks, this is your date of birth or last 6 digits of your debit card."
      >
        <div className="space-y-4">
          <V1Input
            label="Statement Password"
            type="password"
            placeholder="e.g. 24101990"
            value={pdfPassword}
            onChange={(e) => setPdfPassword(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <V1Button
              variant="secondary"
              onClick={() => {
                setShowPasswordModal(false);
                setSelectedFile(null);
              }}
            >
              Cancel
            </V1Button>
            <V1Button
              variant="primary"
              disabled={!pdfPassword.trim()}
              onClick={() => {
                setShowPasswordModal(false);
                if (selectedFile) processSelectedFile(selectedFile, pdfPassword);
              }}
            >
              Unlock & Parse
            </V1Button>
          </div>
        </div>
      </V1Modal>
    </div>
  );
}
