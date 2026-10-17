# Ledger: personal finance tracker

Track the inflows and outflows of every bank account you have, including the original narrations. Ledger then tells you plainly what is consuming your money and what to change first.

```
apps/
  api/   Fastify 5 · TypeScript · MongoDB (Mongoose) · Zod · Argon2id · JWT
  web/   React 19 · Vite · Tailwind 4 · TanStack Query · Recharts
```

## Quick start

Requirements: Node 22+, and a MongoDB **replica set** (MongoDB Atlas works as is; locally, `docker compose up -d` starts one).

```bash
npm install
cp apps/api/.env.example apps/api/.env      # then set MONGODB_URI and JWT_SECRET
npm run db:indexes                          # create indexes (once per deploy)
npm run db:seed                             # optional demo data: demo@ledger.app / DemoLedger2026
npm run db:migrate                          # after pulling updates: adds new default categories to existing users (safe to re-run)
npm run dev                                 # API on :4000, web on :5173
```

Using Atlas: set `MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/ledger?retryWrites=true&w=majority`.

Email: with `SMTP_HOST` empty, password-reset emails are printed to the API log. `docker compose up -d` also starts Mailpit, which catches outgoing mail at http://localhost:8025 (set `SMTP_HOST=localhost`, `SMTP_PORT=1025`). In production, point the SMTP settings at any provider (Resend, Postmark, SES and so on).

## What it does

**Accounts and transactions**
- Multiple accounts per user: current, savings, domiciliary, wallets (OPay, PalmPay), cash, cards. Each account has its own currency.
- Every transaction keeps the raw bank narration. Ledger also extracts a clean counterparty from it, so `NIP/TRF FROM JOHN DOE/GTB/0987…` becomes **John Doe** and `POS WEB PURCHASE NETFLIX.COM LOS GATOS` becomes **Netflix**.
- Transfers between your own accounts are stored as a linked pair and excluded from income and spending.
- Filters (account, category, direction, dates, full-text), numbered pagination (25/50/100 per page, kept in the URL), bulk actions, and CSV export with spreadsheet formula-injection protection.

**Statement import**
- Accepts any bank's CSV. The importer skips bank preamble rows, detects the delimiter, the header row, the columns (debit/credit, a signed amount, or a DR/CR type column) and the date format (`31/01/2026`, `31-Jan-26`, ISO and others).
- Re-importing the same statement never creates duplicates. Each row gets a stable fingerprint, and genuinely identical same-day rows (two SMS charges, say) stay distinct.
- You get a preview before committing, per-row error reporting, and a one-click **undo** of any import.

**Auto-categorisation that learns**
- Categories include **Loan Received** (under income; insights still show how much of a month's income was borrowed), **Money Lent Out** and **Loan Repaid to Me** (neither income nor spending), and **Cash Withdrawal** (POS-agent and ATM withdrawals, flagged when a large share of spending leaves as untracked cash).
- New users start with 30+ categories and ~20 rules tuned for Nigerian narrations (SMS alerts, stamp duty, EMTL, NIP charges, MTN/Airtel, IKEDC, DSTV, Bolt/Uber, Chowdeck, PiggyVest, betting sites…).
- When you recategorise a transaction, Ledger offers to apply the change to every transaction from that counterparty and to save a rule for future imports.
- You can write your own rules (plain text or regex), dry-run them against your history before saving, and re-apply them.

**Insights for decisions** (`GET /api/insights?month=YYYY-MM`, or `?period=all` for your whole history)
- **This month or Overall:** Overall shows lifetime totals, your average month, the full cash-flow history, and categories that have risen lately compared with your long-run average.
- **Hide balances:** an eye icon masks account balances on the dashboard, accounts and insights (remembered per device; transaction amounts stay visible).
- **Health score (0–100):** savings rate, emergency-fund runway, cash flow, lifestyle share, and budgets kept.
- **Ranked recommendations**, each with an estimated monthly impact: overspending, low savings rate, thin emergency fund, lifestyle spending over 30%, category spikes against your 3-month average, budgets at risk, subscriptions (with price-rise detection), bank charges and levies, betting, debt load, many small purchases adding up, and uncategorised spending.
- **50/30/20 check:** needs, wants and savings as a share of income.
- **Recurring-payment detection:** weekly, biweekly, monthly and quarterly cadences with a stable amount, plus the next expected date.
- **Anomaly detection:** transactions at 3× or more the category's median.
- Top merchants, a breakdown of bank charges by type, and cumulative spending pace against last month.
- **Budgets:** limits come pre-suggested from your 3-month averages, and Ledger projects where each one will land by month end.

## AI assistant and agent tools

Ledger separates **what the AI can do** (tools) from **which engine does the thinking** (providers), so either side can change without touching the other.

```
             ┌────────────────── one tool registry: apps/api/src/modules/agent/tools.ts ──────────────────┐
Chat UI ──► Assistant ──► provider: bloopy ──► Bloopy runtime API ──► Bloopy agent ──┐                    │
             │           provider: claude ──► built-in Claude loop ──────────┐       │                    │
             │                                                                ▼       ▼                    │
             │   /api/tools + /mcp (user tokens)          /agent/v1/tools/:name + x-ledger-user (platform key)│
             └──────────────────────────────────────────────────────────────────────────────────────────┘
```

**Tools** are defined once (name, description, Zod schema, handler) and exposed four ways:

| Surface | Endpoint | Auth | For |
|---|---|---|---|
| Built-in assistant | in-process | web session | The Claude provider |
| Agent-platform routes | `POST /agent/v1/tools/:name` + `x-ledger-user` header | `x-api-key: AGENT_TOOLS_API_KEY` | Bloopy and other platforms that call HTTP tools |
| Function-calling API | `GET /api/tools`, `POST /api/tools/:name` | session or personal token | Any agent framework |
| MCP server | `POST /mcp` + stdio bridge | personal token | Claude Code, Claude Desktop, MCP clients |

All ten tools are read-only. Platforms identify the user by their **sign-in email** (`AGENT_USER_REF=email`, the default) or an opaque, rotatable reference (`AGENT_USER_REF=opaque`); never the database id. Bloopy injects it from the conversation's `customerRef` into the `x-ledger-user` header, so the model can't set or override it.

**Providers** answer turns in the chat UI. Select one with `ASSISTANT_PROVIDER`:

| Value | Engine |
|---|---|
| `auto` (default) | Bloopy if configured, else Claude if `ANTHROPIC_API_KEY` is set, else off |
| `bloopy` | Your Bloopy agent: its model, instructions, policies, knowledge and traces |
| `claude` | Built-in streaming Claude tool loop (`claude-opus-5` by default, refusal fallback on) |
| `off` | Assistant hidden; tools, MCP and agent-platform routes still work |

Each conversation is pinned to the provider that started it, so changing providers never corrupts history. Adding another engine means implementing the `AssistantProvider` interface in `apps/api/src/modules/assistant/providers/`.

### Connect Bloopy

1. **In Bloopy:** create or pick the agent, and issue a tenant API key (`POST /admin/tenants/:id/api-keys`) with `agents:runtime:send` (plus `agents:traces:read` to show tool activity in Ledger's chat).
2. **In `apps/api/.env`:**
   ```
   BLOOPY_BASE_URL=https://bloopy.example.com
   BLOOPY_API_KEY=<tenant API key>
   BLOOPY_AGENT_ID=<agent id>
   AGENT_TOOLS_API_KEY=<openssl rand -base64 36>
   PUBLIC_API_URL=<where Bloopy can reach this API>
   ```
3. **Provision the tools** (dry run first; nothing changes until `--apply`):
   ```bash
   BLOOPY_ADMIN_TOKEN=<staff JWT> npm run bloopy:sync --workspace=@ledger/api
   BLOOPY_ADMIN_TOKEN=<staff JWT> npm run bloopy:sync --workspace=@ledger/api -- --apply
   # optional: also set + publish Ledger's agent instructions
   BLOOPY_ADMIN_TOKEN=<staff JWT> npm run bloopy:sync --workspace=@ledger/api -- --apply --instructions
   ```
   The sync creates or updates the ten tools with their full JSON Schemas (optional parameters stay optional), stores `LEDGER_TOOLS_API_KEY` as a tenant secret (merged, so other secrets are untouched), adds `ledger_user_ref` to the tenant's `customerRefFields` (a union, so Carepak's `mobile_number` is kept), and enables freeform tool calling. It only touches Ledger's own tools, and it's safe to re-run after every deploy. `-- --export ledger_toolkit.json` writes an admin-UI import file instead.
4. Restart the API. The assistant header shows **Powered by Bloopy**.

**Prefer the admin UI?** Import [`integrations/bloopy/ledger_toolkit.json`](integrations/bloopy/ledger_toolkit.json) on the agent's Tools tab. It's generated from the tool registry with `npm run bloopy:sync -- --export <file>`; regenerate it with your real `PUBLIC_API_URL`, or replace `https://ledger-api.example.com` in it. Then paste the sections of [`integrations/bloopy/ledger-agent-instructions.md`](integrations/bloopy/ledger-agent-instructions.md) into the agent's instruction fields. That document is also what `--instructions` applies.

Bloopy replies aren't streamed, so the chat shows "Thinking…" until the answer arrives, then lists the tools the agent used.

### Built-in Claude, MCP and tokens

- **Claude engine:** set `ANTHROPIC_API_KEY` (and optionally `ASSISTANT_MODEL`, `ASSISTANT_EFFORT`, and `ASSISTANT_FALLBACKS=off` to disable refusal fallback). It runs a streaming tool loop with schema-validated inputs, at most 8 tool rounds per answer, and prompt caching; conversations are stored append-only.
- **Personal tokens:** created in **Settings → API & AI access**. They are read-only, shown once, hashed at rest, revocable, and valid only on `/api/tools` and `/mcp`.

```bash
claude mcp add --transport http ledger https://your-ledger-host/mcp --header "Authorization: Bearer ldg_pat_…"
# Claude Desktop / stdio clients: node apps/api/dist/mcp/stdio.js with LEDGER_URL + LEDGER_TOKEN
curl https://your-ledger-host/api/tools -H "Authorization: Bearer ldg_pat_…"
```

## Security

| Concern | Implementation |
|---|---|
| Passwords | Argon2id; minimum 10 characters with a letter and a number, and must not contain your email; login takes the same time whether or not the email exists |
| Sessions | 15-minute JWT access token held in memory only. 30-day refresh token in an `httpOnly`, `SameSite=Strict` cookie scoped to `/api/auth`; only its SHA-256 hash is stored |
| Token theft | Refresh tokens rotate on every use. Replaying an old token revokes the whole session family. A 30-second grace window stops two tabs refreshing at once from logging you out |
| Password reset | Single-use token (stored hashed) that expires after 30 minutes. It is claimed atomically, so it cannot be used twice. The endpoint never reveals whether an email exists, and a completed reset signs out every device |
| Abuse | Rate limits: login 10/min, register 5/min, forgot-password 5/15 min, 300/min globally |
| Isolation | Every query is scoped by `userId`; integration tests assert that users cannot read or change each other's data |
| Agent access | Personal access tokens are read-only, hashed at rest, rate-limited per token, valid only on `/api/tools` and `/mcp`, and revoked when you delete your account. Agent platforms use a separate shared key (constant-time compare) and identify users by email or an opaque reference, sent in a header |
| Other | Helmet headers, CORS allow-list, Zod validation on every input, log redaction of auth headers and cookies, account deletion that requires your password |

**Mobile clients:** send `X-Client-Type: mobile`. The refresh token then comes back in the response body (store it in the Keychain or Keystore), and `/auth/refresh` and `/auth/logout` accept it as `{ refreshToken }`.

## Scaling notes

- The API is stateless, so you can run as many instances as you need. The one thing to change is the rate-limit store: switch `@fastify/rate-limit` to Redis once you run more than one instance.
- Money is stored as integer minor units (kobo), so there is no floating-point drift, and `$sum` aggregates exactly.
- Monthly and per-category totals are Mongo aggregation pipelines, and the heavier analysis only reads the last six months of outflows. Rule re-application streams through a cursor and writes with `bulkWrite`.
- Compound indexes cover the hot paths: `(userId, date, _id)` for pagination, `(accountId, dedupeHash)` unique and partial for de-duplication, plus category and counterparty lookups. TTL indexes clean up expired sessions and reset tokens.
- The analytics engine (`apps/api/src/modules/insights/analytics.ts`) is pure functions, so it can move into a worker or a scheduled job (monthly email digests, for example) unchanged.

## Testing

```bash
npm test     # 131 tests: money/date parsing, rule engine, CSV importer, analytics, and HTTP integration against a real Mongo
```

The integration suite uses `mongodb://localhost:27017/ledger_test?replicaSet=rs0` by default. Set `TEST_MONGODB_URI` to use a different database.

## API overview

All routes are under `/api`. Everything except `/auth/*` and `/health` requires `Authorization: Bearer <accessToken>`.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register` · `login` · `refresh` · `logout` · `forgot-password` · `reset-password` · `change-password` · `GET /auth/sessions` · `POST /auth/sessions/revoke-all` |
| Profile | `GET/PATCH/DELETE /me` |
| Accounts | `GET/POST /accounts` · `PATCH/DELETE /accounts/:id` |
| Transactions | `GET /transactions` (filters + `page`/`pageSize` with totals, or `cursor`/`limit` for infinite scroll) · `POST` · `PATCH/DELETE /:id` · `POST /transfer` · `POST /:id/categorize-similar` · `POST /bulk` · `GET /export` · `GET /counterparties` |
| Import | `POST /imports/preview` · `POST /imports` · `GET /imports` · `DELETE /imports/:id` (undo) |
| Categories and rules | `GET/POST/PATCH/DELETE /categories` · `GET/POST/PATCH/DELETE /rules` · `POST /rules/test` · `POST /rules/apply` |
| Budgets | `GET /budgets?month=` · `PUT/DELETE /budgets/:categoryId` |
| Insights | `GET /insights?month=&currency=` · `GET /insights?period=all` |
| Assistant | `POST /assistant/chat` (SSE) · `GET /assistant/status` · `GET/PATCH/DELETE /assistant/conversations[/:id]` |
| Agent access | `GET/POST/DELETE /tokens` · `GET /tools` · `POST /tools/:name` · `POST /mcp` · `POST /agent/v1/tools/:name` (platform key + `x-ledger-user`) |

## Roadmap

- **Mobile app** (Expo / React Native) on the same API, which already supports body-based refresh tokens.
- **Open-banking sync** (Mono, Okra or Stitch) as another source feeding the same import pipeline.
- **PDF statement parsing**, since many Nigerian banks email PDF statements.
- **Multi-currency net worth** with daily FX rates.
- **Monthly email digest and push alerts** (budget at risk, unusual transaction, subscription price rise).
- **Assistant actions with confirmation**, e.g. "set a ₦80k Eating Out budget" or "categorise these as Transport", as write tools gated behind a user approval step.
