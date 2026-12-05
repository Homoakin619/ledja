import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { isoDate, parseBankDate } from '../../lib/dates.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { oid } from '../../lib/ids.js';
import { toMajor } from '../../lib/money.js';
import { Account, ImportBatch, Transaction, type AccountDoc } from '../../models/index.js';
import { assertOwnsAccount } from '../accounts/service.js';
import { categorize, extractCounterparty } from '../rules/engine.js';
import { loadCompiledRules } from '../rules/routes.js';
import { findHeaderRow, guessDateOrder, guessMapping, normalizeRows, parseCsvText, type ColumnMapping, type NormalizedRow, type RowError } from './csv.js';
import axios from 'axios';
import FormData from 'form-data';
import { InvestmentReconciliationService } from '../investments/reconciliation.service.js';

const MAX_ROWS = 20_000;
const col = z.number().int().min(0).max(200).nullish();
const mappingSchema = z
  .object({ date: z.number().int().min(0), narration: z.number().int().min(0), debit: col, credit: col, amount: col, type: col, balance: col, reference: col })
  .refine((m) => (m.amount ?? null) !== null || (m.debit ?? null) !== null || (m.credit ?? null) !== null, 'Map an amount column, or debit/credit columns');

function parseOrThrow(csv: string) {
  let rows: string[][];
  try {
    rows = parseCsvText(csv);
  } catch (e) {
    throw badRequest(`Could not read CSV: ${(e as Error).message}`, 'INVALID_CSV');
  }
  if (rows.length < 2) throw badRequest('The file has no transaction rows', 'INVALID_CSV');
  if (rows.length > MAX_ROWS) throw badRequest(`Statements are limited to ${MAX_ROWS.toLocaleString()} rows per import`, 'TOO_MANY_ROWS');
  return rows;
}

export async function importRoutes(app: FastifyInstance) {
  /** Detects the header row and column mapping, and shows how the first rows will be read. */
  app.post('/preview', async (req) => {
    const body = z.object({ csv: z.string().min(1), headerRow: z.number().int().min(0).optional() }).parse(req.body);
    const rows = parseOrThrow(body.csv);
    const headerRow = body.headerRow ?? findHeaderRow(rows);
    const headers = rows[headerRow] ?? [];
    const dataRows = rows.slice(headerRow + 1);
    const mapping = guessMapping(headers);
    const dateOrder = guessDateOrder(dataRows.slice(0, 200).map((r) => (mapping.date !== undefined ? (r[mapping.date] ?? '') : '')));

    const parsed = mappingSchema.safeParse(mapping);
    const sample = parsed.success ? normalizeRows(dataRows.slice(0, 200), parsed.data, { dateOrder, firstLine: headerRow + 2 }) : null;
    return {
      headerRow,
      headers,
      mapping,
      dateOrder,
      totalRows: dataRows.length,
      rawSample: dataRows.slice(0, 8),
      preview: sample?.rows.slice(0, 8).map((r) => ({ ...r, date: isoDate(r.date), amount: toMajor(r.amountMinor), dedupeHash: undefined })) ?? [],
      previewErrors: sample?.errors.slice(0, 5) ?? [],
    };
  });

  app.post('/preview-pdf', async (req, reply) => {
    const data = await req.file();
    if (!data) throw badRequest('No file uploaded', 'NO_FILE');
    
    // We can also receive fields like 'password' in the multipart form.
    // In Fastify multipart, if we use `req.file()`, fields are attached to `data.fields`.
    let password = '';
    if (data.fields.password) {
        password = 'value' in data.fields.password ? String(data.fields.password.value) : '';
    }

    const fileBuffer = await data.toBuffer();
    const form = new FormData();
    form.append('file', fileBuffer, { filename: data.filename, contentType: data.mimetype });
    if (password) {
        form.append('password', password);
    }

    try {
        const response = await axios.post('http://127.0.0.1:8000/parse', form, {
            headers: form.getHeaders(),
            validateStatus: () => true // Handle statuses manually
        });

        if (response.status === 401) {
            return reply.code(401).send({ error: 'ENCRYPTED_FILE_REQUIRES_PASSWORD' });
        }

        if (response.status !== 200) {
            req.log.error({ status: response.status, data: response.data }, 'PDF Parser failed');
            throw badRequest('Failed to parse PDF', 'PDF_PARSE_FAILED');
        }

        // The python worker returns { transactions: [...] }
        const txs = response.data.transactions || [];
        
        // We map it to the structure the frontend expects, which is like the CSV preview output
        // Create an automated mapping since we already extracted structured data
        const mapping = {
            date: 0,
            narration: 1,
            debit: 2,
            credit: 3,
            balance: 4
        };
        
        // Convert the python format to the frontend's expected preview format
        const preview = txs.map((tx: any, index: number) => {
            const rawAmt = tx.credit > 0 ? tx.credit : -tx.debit;
            const absMajor = Math.abs(rawAmt);
            const minorAmt = Math.round(absMajor * 100);
            return {
                line: index + 1,
                date: tx.trans_date || tx.value_date,
                direction: rawAmt >= 0 ? 'INFLOW' : 'OUTFLOW',
                amount: absMajor,
                amountMinor: minorAmt,
                narration: tx.narration,
                balanceAfterMinor: tx.balance ? Math.round(tx.balance * 100) : null
            };
        });

        return {
            headerRow: 0,
            headers: ['Date', 'Narration', 'Debit', 'Credit', 'Balance'],
            mapping,
            dateOrder: 'DMY',
            totalRows: txs.length,
            rawSample: [],
            preview: preview.slice(0, 8).map((r: any) => ({ ...r, date: isoDate(parseBankDate(r.date) || new Date()) })),
            previewErrors: [],
            // Pass the generated txs so the frontend can keep it in memory
            extractedData: txs
        };

    } catch (e) {
        req.log.error(e, 'Error calling PDF worker');
        throw badRequest('Failed to communicate with PDF parser', 'PDF_WORKER_ERROR');
    }
  });

  app.post('/', async (req, reply) => {
    const body = z
      .object({
        accountId: z.string(),
        csv: z.string().optional(),
        headerRow: z.number().int().min(0).optional(),
        mapping: mappingSchema.optional(),
        dateOrder: z.enum(['DMY', 'MDY', 'YMD']).default('DMY'),
        fileName: z.string().max(200).nullish(),
        extractedData: z.array(z.any()).optional()
      })
      .parse(req.body);
    const account = await assertOwnsAccount(req.userId, body.accountId);
    
    let normalized: NormalizedRow[] = [];
    let errors: RowError[] = [];

    // If we have extractedData (from PDF), we bypass CSV parsing
    if (body.extractedData) {
        const txs = body.extractedData;
        normalized = txs.map((tx: any, idx: number) => {
             const amt = tx.credit > 0 ? tx.credit : -tx.debit;
             const direction: 'INFLOW' | 'OUTFLOW' = amt >= 0 ? 'INFLOW' : 'OUTFLOW';
             const amountMinor = Math.round(Math.abs(amt) * 100);
             return {
                 line: idx + 1,
                 date: parseBankDate(tx.trans_date || tx.value_date) || new Date(),
                 narration: tx.narration,
                 direction,
                 amountMinor,
                 reference: null,
                 balanceAfterMinor: tx.balance ? Math.round(tx.balance * 100) : null,
                 dedupeHash: `${tx.trans_date}-${tx.narration}-${amountMinor}`
             };
        });
    } else if (body.csv !== undefined && body.headerRow !== undefined && body.mapping !== undefined) {
        const rows = parseOrThrow(body.csv);
        const csvRes = normalizeRows(rows.slice(body.headerRow + 1), body.mapping as ColumnMapping, {
          dateOrder: body.dateOrder,
          firstLine: body.headerRow + 2,
        });
        normalized = csvRes.rows;
        errors = csvRes.errors;
    } else {
        throw badRequest('Missing CSV or extractedData', 'INVALID_PAYLOAD');
    }

    if (normalized.length === 0) throw badRequest(errors[0]?.message ?? 'No valid transactions found', 'NO_VALID_ROWS');

    // Skip anything already imported into this account.
    const existing = new Set(
      (await Transaction.find({ accountId: account._id, dedupeHash: { $in: normalized.map((r) => r.dedupeHash) } }).select('dedupeHash').lean()).map(
        (t) => t.dedupeHash,
      ),
    );
    const fresh = normalized.filter((r) => !existing.has(r.dedupeHash));

    // Reconcile incoming debit rows against internal Cowrywise investment sweeps (NDPR & double-counting prevention)
    const { filteredRows: rowsToImport, reconciledCount } =
      await InvestmentReconciliationService.reconcileIncomingRows(req.userId, fresh);

    const batch = await ImportBatch.create({ userId: req.userId, accountId: account._id, fileName: body.fileName ?? null });
    const rules = await loadCompiledRules(req.userId);
    const docs = rowsToImport.map((r) => {
      const categoryId = categorize(rules, r.narration, r.direction);
      return {
        userId: new Types.ObjectId(req.userId),
        accountId: account._id,
        importBatchId: batch._id,
        direction: r.direction,
        amountMinor: r.amountMinor,
        date: r.date,
        narration: r.narration,
        reference: r.reference,
        balanceAfterMinor: r.balanceAfterMinor,
        dedupeHash: r.dedupeHash,
        counterparty: extractCounterparty(r.narration),
        categoryId: categoryId ? new Types.ObjectId(categoryId) : null,
        autoCategorized: categoryId !== null,
      };
    });

    let imported = 0;
    if (docs.length) {
      try {
        imported = (await Transaction.insertMany(docs, { ordered: false, lean: true })).length;
      } catch (e) {
        // A concurrent import can still race us on the unique index; count what landed.
        const err = e as { code?: number; insertedDocs?: unknown[]; result?: { insertedCount?: number } };
        if (err.code !== 11000) throw e;
        imported = err.insertedDocs?.length ?? err.result?.insertedCount ?? 0;
      }
    }
    const duplicates = normalized.length - imported - reconciledCount;
    const categorized = docs.filter((d) => d.categoryId).length;
    await ImportBatch.updateOne({ _id: batch._id }, { imported, duplicates, failed: errors.length });

    const dates = rowsToImport.map((r) => r.date.getTime());
    reply.code(201);
    return {
      batchId: String(batch._id),
      imported,
      reconciledSweeps: reconciledCount,
      duplicates,
      failed: errors.length,
      errors: errors.slice(0, 20),
      autoCategorized: categorized,
      uncategorized: imported - categorized,
      range: dates.length ? { from: isoDate(new Date(Math.min(...dates))), to: isoDate(new Date(Math.max(...dates))) } : null,
    };
  });

  app.get('/', async (req) => {
    const [batches, accounts] = await Promise.all([
      ImportBatch.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(50).lean(),
      Account.find({ userId: req.userId }).select('name institution').lean<AccountDoc[]>(),
    ]);
    const acc = new Map(accounts.map((a) => [String(a._id), a]));
    return {
      imports: batches.map((b) => ({
        id: String(b._id),
        accountId: String(b.accountId),
        accountName: acc.get(String(b.accountId))?.name ?? 'Deleted account',
        fileName: b.fileName,
        imported: b.imported,
        duplicates: b.duplicates,
        failed: b.failed,
        createdAt: b.createdAt,
      })),
    };
  });

  /** Undo an import: removes every transaction it created. */
  app.delete('/:id', async (req) => {
    const { id } = req.params as { id: string };
    const batch = await ImportBatch.findOne({ _id: oid(id, 'Import'), userId: req.userId });
    if (!batch) throw notFound('Import');
    const r = await Transaction.deleteMany({ userId: req.userId, importBatchId: batch._id });
    await batch.deleteOne();
    return { deleted: r.deletedCount };
  });
}
