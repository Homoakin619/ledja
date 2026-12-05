import mongoose, { Schema, type InferSchemaType, type Types } from 'mongoose';

/**
 * Money convention: every amount is an integer number of minor units (kobo / cents)
 * stored as a plain Number. Integers are exact up to 2^53 (≈ ₦90 trillion), avoid
 * float drift, and aggregate natively with $sum.
 */

const { ObjectId } = Schema.Types;
const opts = { timestamps: true, versionKey: false } as const;

export const ACCOUNT_TYPES = ['CURRENT', 'SAVINGS', 'DOMICILIARY', 'WALLET', 'CREDIT_CARD', 'CASH', 'INVESTMENT'] as const;
/**
 * SAVINGS = money moved to savings/investments (leaves the account, isn't consumption).
 * TRANSFER = between own accounts.
 * LOAN = money you lend out and get back: neither income nor spending.
 */
export const CATEGORY_KINDS = ['INCOME', 'EXPENSE', 'SAVINGS', 'TRANSFER', 'LOAN'] as const;
/** 50/30/20 lens used by the insights engine. */
export const SPEND_BUCKETS = ['NEEDS', 'WANTS', 'SAVINGS', 'NONE'] as const;
export const DIRECTIONS = ['INFLOW', 'OUTFLOW'] as const;
export const MATCH_TYPES = ['CONTAINS', 'REGEX'] as const;

export type Direction = (typeof DIRECTIONS)[number];
export type MatchType = (typeof MATCH_TYPES)[number];
export type CategoryKind = (typeof CATEGORY_KINDS)[number];
export type SpendBucket = (typeof SPEND_BUCKETS)[number];

// ─── Identity ────────────────────────────────────────────────────────────────

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    passwordHash: { type: String, required: true },
    baseCurrency: { type: String, default: 'NGN' },
    /**
     * Opaque, rotatable reference external agent platforms use to identify this
     * user (sent as the conversation's customerRef). Never the database id.
     */
    agentRef: { type: String, default: undefined },
    /** Google OAuth 2.0 Integration tokens for reading bank alert emails */
    googleAccessToken: { type: String, default: null },
    googleRefreshToken: { type: String, default: null },
    googleTokenExpiresAt: { type: Date, default: null },
    googleConnectedEmail: { type: String, default: null },
    googleScope: { type: String, default: null },
    googleEmailFilters: { type: [String], default: [] },
    lastGoogleSyncAt: { type: Date, default: null },
  },
  opts,
);
userSchema.index({ agentRef: 1 }, { unique: true, partialFilterExpression: { agentRef: { $type: 'string' } } });

/**
 * One document per refresh token. Rotated on every refresh; presenting a revoked
 * token revokes its whole family (stolen-token detection).
 */
const sessionSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    familyId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    userAgent: String,
    ip: String,
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  opts,
);
// Mongo purges expired sessions on its own.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const resetTokenSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  opts,
);
resetTokenSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 86_400 });

// ─── Money ───────────────────────────────────────────────────────────────────

const accountSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    institution: { type: String, required: true },
    accountNumberLast4: { type: String, default: null },
    type: { type: String, enum: ACCOUNT_TYPES, default: 'CURRENT' },
    currency: { type: String, default: 'NGN' },
    openingBalanceMinor: { type: Number, default: 0 },
    color: { type: String, default: '#2a78d6' },
    archived: { type: Boolean, default: false },
  },
  opts,
);

const categorySchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    kind: { type: String, enum: CATEGORY_KINDS, required: true },
    bucket: { type: String, enum: SPEND_BUCKETS, default: 'NONE' },
    color: { type: String, default: '#8a8984' },
    icon: { type: String, default: 'circle' },
    archived: { type: Boolean, default: false },
  },
  opts,
);
categorySchema.index({ userId: 1, name: 1 }, { unique: true });

const transactionSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true },
    accountId: { type: ObjectId, ref: 'Account', required: true },
    categoryId: { type: ObjectId, ref: 'Category', default: null },
    direction: { type: String, enum: DIRECTIONS, required: true },
    /** Always positive. */
    amountMinor: { type: Number, required: true, min: 1 },
    /** Calendar date at UTC midnight. */
    date: { type: Date, required: true },
    narration: { type: String, required: true },
    /** Normalised merchant / counterparty extracted from the narration. */
    counterparty: { type: String, default: null },
    reference: { type: String, default: null },
    notes: { type: String, default: null },
    balanceAfterMinor: { type: Number, default: null },
    /** Links the two legs of a transfer between your own accounts. */
    transferGroupId: { type: String, default: null },
    importBatchId: { type: ObjectId, ref: 'ImportBatch', default: null },
    /** Stable fingerprint used to skip duplicate rows on re-import. */
    dedupeHash: { type: String },
    /** True when a rule (not the user) chose the category. */
    autoCategorized: { type: Boolean, default: false },
    /** True when this record is an automated internal investment sweep into Cowrywise. */
    isInternalInvestmentSweep: { type: Boolean, default: false },
    /** Linked proposal ID that triggered this internal sweep. */
    linkedProposalId: { type: ObjectId, ref: 'InvestmentProposal', default: null },
    /** External statement transaction linked/reconciled with this sweep. */
    externalStatementTxId: { type: ObjectId, ref: 'Transaction', default: null },
  },
  opts,
);
transactionSchema.index({ userId: 1, date: -1, _id: -1 });
transactionSchema.index({ accountId: 1, date: -1 });
transactionSchema.index({ userId: 1, categoryId: 1, date: -1 });
transactionSchema.index({ userId: 1, counterparty: 1 });
transactionSchema.index({ userId: 1, transferGroupId: 1 }, { partialFilterExpression: { transferGroupId: { $type: 'string' } } });
transactionSchema.index(
  { accountId: 1, dedupeHash: 1 },
  { unique: true, partialFilterExpression: { dedupeHash: { $type: 'string' } } },
);

const ruleSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true },
    categoryId: { type: ObjectId, ref: 'Category', required: true },
    pattern: { type: String, required: true },
    matchType: { type: String, enum: MATCH_TYPES, default: 'CONTAINS' },
    /** Optional: only match inflows or outflows. */
    direction: { type: String, enum: [...DIRECTIONS, null], default: null },
    /** Lower runs first. */
    priority: { type: Number, default: 100 },
  },
  opts,
);
ruleSchema.index({ userId: 1, priority: 1 });

const budgetSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true },
    categoryId: { type: ObjectId, ref: 'Category', required: true },
    /** Monthly limit in the user's base currency. */
    limitMinor: { type: Number, required: true, min: 1 },
  },
  opts,
);
budgetSchema.index({ userId: 1, categoryId: 1 }, { unique: true });

const importBatchSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    accountId: { type: ObjectId, ref: 'Account', required: true },
    fileName: { type: String, default: null },
    imported: { type: Number, default: 0 },
    duplicates: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
  },
  opts,
);

// ─── AI & agents ─────────────────────────────────────────────────────────────

/**
 * Personal access token for external agents (MCP clients, scripts). Only the
 * SHA-256 hash is stored; the token is shown to the user exactly once.
 */
const apiTokenSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    tokenHash: { type: String, required: true, unique: true },
    /** First characters, so users can tell tokens apart without the secret. */
    prefix: { type: String, required: true },
    scopes: { type: [String], default: ['read'] },
    lastUsedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  opts,
);

/**
 * An assistant chat. `messages` is the exact Claude message history (text,
 * tool_use, tool_result and thinking blocks), stored append-only so it can be
 * replayed verbatim on the next turn.
 */
const conversationSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true },
    title: { type: String, default: 'New conversation' },
    /** Engine that owns this conversation; pinned at creation so switching providers never breaks history. */
    provider: { type: String, enum: ['claude', 'bloopy'], default: 'claude' },
    /** The remote conversation id on an external platform (e.g. Bloopy). */
    externalId: { type: String, default: null },
    messages: { type: [Schema.Types.Mixed], default: [] },
    model: { type: String, default: null },
    usage: {
      inputTokens: { type: Number, default: 0 },
      outputTokens: { type: Number, default: 0 },
      cacheReadTokens: { type: Number, default: 0 },
    },
  },
  { ...opts, minimize: false },
);
conversationSchema.index({ userId: 1, updatedAt: -1 });

export const ApiToken = mongoose.model('ApiToken', apiTokenSchema);
export const Conversation = mongoose.model('Conversation', conversationSchema);
export const User = mongoose.model('User', userSchema);
export const Session = mongoose.model('Session', sessionSchema);
export const PasswordResetToken = mongoose.model('PasswordResetToken', resetTokenSchema);
export const Account = mongoose.model('Account', accountSchema);
export const Category = mongoose.model('Category', categorySchema);
export const Transaction = mongoose.model('Transaction', transactionSchema);
export const Rule = mongoose.model('Rule', ruleSchema);
export const Budget = mongoose.model('Budget', budgetSchema);
export const ImportBatch = mongoose.model('ImportBatch', importBatchSchema);

// ─── Investments & Wealth Orchestration ──────────────────────────────────────

export const KYC_STATUSES = ['UNVERIFIED', 'PENDING_BVN', 'PENDING', 'VERIFIED', 'REJECTED'] as const;
export const RISK_PROFILES = ['conservative', 'moderate', 'aggressive'] as const;
export const ASSET_TYPES = ['mutual_fund', 'tbills', 'savings'] as const;
export const PROPOSAL_STATUSES = [
  'PENDING',
  'APPROVED_AWAITING_FUNDS',
  'PARTIALLY_FUNDED',
  'EXECUTING',
  'EXECUTED',
  'REJECTED',
  'FAILED',
  'EXPIRED',
] as const;

export type KycStatus = (typeof KYC_STATUSES)[number];
export type RiskProfile = (typeof RISK_PROFILES)[number];
export type AssetType = (typeof ASSET_TYPES)[number];
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

const investmentProfileSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, unique: true, index: true },
    cowrywiseAccountId: { type: String, default: null, index: true },
    cowrywiseWalletIdNgn: { type: String, default: null, index: true },
    virtualNubanAccountNumber: { type: String, default: null, index: true },
    virtualNubanBankName: { type: String, default: null },
    virtualNubanAccountName: { type: String, default: null },
    cachedWalletBalanceNgn: { type: Number, default: 0 },
    kycStatus: { type: String, enum: KYC_STATUSES, default: 'UNVERIFIED' },
    /** NDPR Compliance: Never store raw 11-digit BVN. Store masked last-4 only. */
    bvnLast4: { type: String, default: null },
    riskProfile: { type: String, enum: RISK_PROFILES, default: 'conservative' },
    horizonMonths: { type: Number, default: 6 },
    hasEmergencyFund: { type: Boolean, default: false },
  },
  opts,
);

const investmentProposalSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    assetCode: { type: String, required: true },
    assetName: { type: String, required: true },
    assetType: { type: String, enum: ASSET_TYPES, required: true },
    proposedAmount: { type: Number, required: true, min: 0 },
    executedAmount: { type: Number, default: null },
    currency: { type: String, enum: ['NGN', 'USD'], default: 'NGN' },
    autoReinvest: { type: Boolean, default: true },
    projectedYieldPct: { type: Number, required: true },
    projectedReturnAmount: { type: Number, required: true },
    durationDays: { type: Number, required: true },
    fundingSourceCategory: { type: String, default: null },
    rationaleSummary: { type: String, required: true },
    status: { type: String, enum: PROPOSAL_STATUSES, default: 'PENDING' },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 72 * 60 * 60 * 1000) },
    cowrywiseInvestmentId: { type: String, default: null },
    cowrywiseProductCode: { type: String, default: null },
    executionRef: { type: String, default: null },
    executedAt: { type: Date, default: null },
    failureReason: { type: String, default: null },
  },
  opts,
);
investmentProposalSchema.index({ userId: 1, status: 1, createdAt: -1 });
investmentProposalSchema.index({ expiresAt: 1 });

const withdrawalIntentSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    cowrywiseAccountId: { type: String, required: true },
    reference: { type: String, required: true, unique: true, index: true },
    bankId: { type: String, required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'NGN' },
    status: { type: String, enum: ['PENDING', 'PROCESSING', 'SETTLED', 'CANCELLED', 'FAILED'], default: 'PENDING' },
    settledAt: { type: Date, default: null },
  },
  opts,
);

const webhookEventLogSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    eventType: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    processedAt: { type: Date, default: () => new Date() },
  },
  opts,
);

export const InvestmentProfile = mongoose.model('InvestmentProfile', investmentProfileSchema);
export const InvestmentProposal = mongoose.model('InvestmentProposal', investmentProposalSchema);
export const WithdrawalIntent = mongoose.model('WithdrawalIntent', withdrawalIntentSchema);
export const WebhookEventLog = mongoose.model('WebhookEventLog', webhookEventLogSchema);

type WithId<T> = T & { _id: Types.ObjectId; createdAt: Date; updatedAt: Date };
export type UserDoc = WithId<InferSchemaType<typeof userSchema>>;
export type AccountDoc = WithId<InferSchemaType<typeof accountSchema>>;
export type CategoryDoc = WithId<InferSchemaType<typeof categorySchema>>;
export type TransactionDoc = WithId<InferSchemaType<typeof transactionSchema>>;
export type RuleDoc = WithId<InferSchemaType<typeof ruleSchema>>;
export type InvestmentProfileDoc = WithId<InferSchemaType<typeof investmentProfileSchema>>;
export type InvestmentProposalDoc = WithId<InferSchemaType<typeof investmentProposalSchema>>;
export type WithdrawalIntentDoc = WithId<InferSchemaType<typeof withdrawalIntentSchema>>;
export type WebhookEventLogDoc = WithId<InferSchemaType<typeof webhookEventLogSchema>>;

export type InvestmentProfileHydratedDoc = import('mongoose').HydratedDocument<InferSchemaType<typeof investmentProfileSchema>>;
export type InvestmentProposalHydratedDoc = import('mongoose').HydratedDocument<InferSchemaType<typeof investmentProposalSchema>>;
export type WithdrawalIntentHydratedDoc = import('mongoose').HydratedDocument<InferSchemaType<typeof withdrawalIntentSchema>>;
