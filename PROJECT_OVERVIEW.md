# Ledger (Ledja Wealth): Project Overview & Architecture Guide

> **An AI-powered personal finance tracker and non-custodial wealth orchestration engine built to transform chaotic bank statements into verified financial clarity and automated, SEC-regulated wealth generation.**

---

## 1. Executive Summary

Most personal finance apps suffer from two major flaws:
1. **They are passive and high-friction:** Users must manually log transactions or fight with broken bank feeds where merchant names look like `NIP/TRF FROM JOHN DOE/GTB/0987...` or `POS WEB PURCHASE NETFLIX.COM LOS GATOS`.
2. **They end at reporting:** Even if a user sees that they have ₦150,000 left over at month-end, that cash sits idle in low- or zero-interest bank accounts, eroding against inflation. Traditional automated investing either demands blind trust in unregulated custodians or uses risky "AI math" that might overdraw a user's working capital.

**Ledger (branded in the UI as Ledja Wealth)** bridges this gap. It ingests messy bank statements (CSV, PDF, or live bank alert emails from Gmail), normalizes transactions into clean counterparties, computes a 5-pillar **Financial Health Score (0–100)**, and employs a **deterministic safe surplus algorithm** to draft high-yield, SEC-regulated investment proposals into Money Market Funds and Treasury Bills via **Cowrywise Embed**.

All of this is achieved with **Zero Corporate Custody**, **Zero Raw BVN Storage (NDPR-compliant)**, **Zero LLM Math**, and a mandatory **Human-in-the-Loop** approval state machine.

---

## 2. High-Level Architecture & End-to-End Flow

```mermaid
flowchart TD
    subgraph Ingestion["1. Multi-Source Ingestion Engine"]
        CSV["Bank CSV Importer\n(Auto-detects format & delimiter)"]
        PDF["PDF Worker Service\n(FastAPI + pdfplumber)"]
        Gmail["Gmail Bank Alerts\n(Google OAuth 2.0 Webhook)"]
    end

    subgraph LedgerCore["2. Ledger Processing & Analytics"]
        Dedupe["Deduplication Engine\n(SHA-256 dedupeHash)"]
        Clean["Narration Cleaner\n(Merchant & Counterparty Regex)"]
        Rules["Category & Rule Engine\n(30+ Nigerian & Global Rules)"]
        Health["0-100 Health Score\n(Savings, Runway, Cash Flow, Budgets)"]
    end

    subgraph WealthEngine["3. Cowrywise Wealth Engine"]
        Surplus["Deterministic Surplus Calculator\n(90-Day Rolling Window · Zero LLM Math)"]
        CircuitBreakers["Safety Circuit Breakers\n(Stale Ledger >21d · Emergency Fund Runway)"]
        Proposals["Human-in-the-Loop Proposal Engine\n(PENDING -> APPROVED_AWAITING_FUNDS)"]
    end

    subgraph Execution["4. Non-Custodial Execution (Cowrywise Embed)"]
        VNUBAN["Dedicated CBN Virtual NUBAN\n(Zero Corporate Custody)"]
        Webhook["Deposit Webhook Listener\n(POST /webhooks/cowrywise)"]
        Portfolio["SEC Mutual Funds & T-Bills\n(Stanbic MMF, Lotus Halal, CBN T-Bills)"]
    end

    Ingestion --> Dedupe --> Clean --> Rules --> Health
    Health --> Surplus --> CircuitBreakers --> Proposals
    Proposals -->|User 1-Click Approval| VNUBAN
    VNUBAN -->|Direct Bank Transfer| Webhook
    Webhook -->|Automated Sweep| Portfolio
```

---

## 3. Core Feature Pillars

### A. Intelligent Ingestion & Normalization
* **Universal CSV Importer:** Dynamically identifies delimiters, skips bank headers, detects debit/credit columns, and handles erratic date formats (`DD/MM/YYYY`, `DD-Mon-YY`, ISO). Includes instant row error reporting and a one-click rollback/undo mechanism.
* **Microservice PDF Statement Worker (`apps/pdf-worker`):** A dedicated Python service leveraging `FastAPI`, `pdfplumber`, and `pdfminer` designed specifically to parse password-protected and tabulated PDF statements from major commercial banks.
* **Live Gmail Alert Sync:** Securely hooks into Google OAuth 2.0 to stream live transaction alert emails (GTBank, Zenith, Access, FirstBank, UBA, Kuda, OPay, Moniepoint, etc.) directly into the ledger, discarding promotional/marketing emails with smart filters.
* **Intelligent Narration Parsing:** Raw narrations are automatically parsed into human counterparties (e.g., `POS / 1029384 / NETFLIX LOS GATOS` becomes **Netflix**).
* **Double-Entry Internal Transfer Pairing:** Transfers between a user's own accounts are linked as paired transactions and automatically excluded from income and spending analytics.

### B. Financial Intelligence & 0–100 Health Score
* **Financial Health Score (0–100):** Synthesizes five objective dimensions:
  1. *Savings Rate:* Net savings as a percentage of monthly income.
  2. *Emergency Fund Runway:* Months of living expenses covered by liquid assets.
  3. *Cash Flow Sustainability:* Ratio of operational inflows to outflows.
  4. *Lifestyle Ratio:* Needs vs. Wants vs. Savings (50/30/20 benchmark).
  5. *Budget Adherence:* Real-time tracking against category limits.
* **Ranked Recommendations with Financial Impact:** Proactively identifies spending leaks, such as subscription price increases, excessive bank maintenance fees/EMTL taxes, unusual category spikes against 3-month moving averages, and gambling/betting drains.
* **Privacy Mode:** A single-click eye toggle instantly masks sensitive account balances across all dashboards and reports.

### C. The Cowrywise Wealth Engine
* **Deterministic Safe Surplus Formula (Zero-LLM Math):**
  Financial math is strictly prohibited from being performed by probabilistic Large Language Models. Safe surplus is calculated using pure, deterministic TypeScript functions over a 90-day lookback window:
  $$\text{Safe Monthly Surplus} = \text{Avg Monthly Inflow} - \text{Fixed Essential Burn} - (\text{Discretionary Burn} + 1.0 \times \text{StdDev})$$
* **Strict SEC Suitability & Circuit Breakers:**
  * **Stale Ledger Gate:** If the user's latest statement transaction is older than 21 days, investment proposals are blocked until fresh data is uploaded.
  * **Emergency Runway Gate:** If the user lacks at least 3 months of liquid emergency reserves, higher-risk instruments are blocked; recommendations are strictly limited to conservative, liquid instruments (Money Market Funds).
* **Non-Custodial Virtual NUBAN Funding:**
  Ledger never touches user funds. Each user receives a dedicated Nigerian Virtual NUBAN issued directly under Cowrywise’s CBN-licensed infrastructure. Users transfer money directly from their commercial bank to their own dedicated account.
* **Automated Webhook Sweep:**
  Once a user approves an investment proposal (`PENDING` $\to$ `APPROVED_AWAITING_FUNDS`) and transfers the money, Cowrywise's deposit webhook fires, triggering automated settlement into the selected SEC-regulated fund (`EXECUTED`).

### D. Multi-Surface AI Assistant & Agent Infrastructure
Ledger decouples **what the agent can do** (tools) from **the engine that executes them** (providers):

| Integration Surface | Endpoint / Protocol | Authentication | Primary Use Case |
|---|---|---|---|
| **In-App Assistant** | Server-Sent Events (SSE) | Session JWT | Web dashboard streaming chat loop with Claude |
| **Agent Platforms** | `POST /agent/v1/tools/:name` | Platform API Key + `x-ledger-user` | Bloopy runtime integration and enterprise bots |
| **Function-Calling API** | `GET /api/tools`, `POST /api/tools/:name` | Personal Token | Custom external agent scripts & automation |
| **Model Context Protocol (MCP)** | `/mcp` & stdio bridge | Personal Access Token | Claude Desktop, Claude Code, and Cursor IDE |

All 15 agent tools are read-only or strictly staged (proposals can be created as `PENDING`, but money can never be moved without user confirmation).

---

## 4. Security, Compliance & Data Governance

| Concern | Implementation Standard |
|---|---|
| **NDPR Compliance** | **Zero Raw BVN Storage.** 11-digit BVNs are passed in-memory directly to Cowrywise identity verification APIs. Only masked last-4 digits (`*******1234`) are retained in the database. |
| **Fund Custody** | **Zero Corporate Custody.** User funds are never deposited into company accounts; money moves solely between the user's commercial bank, their dedicated Cowrywise Virtual NUBAN, and licensed custodians. |
| **Authentication & Sessions** | Passwords hashed with **Argon2id**. 15-minute in-memory JWTs paired with 30-day `httpOnly`, `SameSite=Strict` rotating refresh cookies. Stolen token family revocation is triggered if a reused token is detected. |
| **Numeric Integrity** | All financial amounts are stored as **integer minor units (kobo/cents)** to eliminate floating-point precision drift. Database aggregations run via native `$sum`. |
| **Tenant & Data Isolation** | Every transaction, category, and insight query is strictly scoped by authenticated `userId`. |

---

## 5. Technology Stack

```
finance-tracker/
├── apps/
│   ├── api/          # Backend Server (Fastify 5 · TypeScript · Mongoose · Zod · Argon2id)
│   ├── web/          # Frontend Web App (React 19 · Vite · Tailwind CSS 4 · TanStack Query · Recharts)
│   └── pdf-worker/   # Statement Parser (Python 3.12 · FastAPI · pdfplumber · pdfminer)
├── integrations/     # External Agent Toolkits (Bloopy sync & instruction prompts)
└── docker-compose.yml# Local MongoDB Replica Set & Mailpit email sink
```

* **Backend:** Node.js 22+, Fastify 5, MongoDB Replica Set (Mongoose), Zod schema validation, Argon2id, `@cowrywise/embed-node`.
* **Frontend:** React 19, Vite, Tailwind CSS 4, TanStack Query, Recharts, Lucide React icons.
* **Worker:** Python 3.12, FastAPI, `pdfplumber`, Uvicorn.
* **Database:** MongoDB 7+ Replica Set (supports multi-document transactions and change streams).

---

## 6. Getting Started Locally

### Prerequisites
- Node.js 22+
- Python 3.11+
- Docker & Docker Compose (for local MongoDB replica set)

### Quick Run
```bash
# 1. Clone & install dependencies
git clone https://github.com/your-username/finance-tracker.git
cd finance-tracker
npm install

# 2. Start local infrastructure (MongoDB Replica Set & Mailpit)
docker compose up -d

# 3. Configure environment
cp apps/api/.env.example apps/api/.env
# Set MONGODB_URI=mongodb://localhost:27017/ledger?replicaSet=rs0
# Set JWT_SECRET, COWRYWISE credentials, and ANTHROPIC_API_KEY (optional)

# 4. Initialize database
npm run db:indexes --workspace=@ledger/api
npm run db:seed --workspace=@ledger/api       # Demo user: demo@ledger.app / DemoLedger2026

# 5. Launch services
npm run dev                                  # API on :4000, Web on :5173
npm run dev:worker                           # PDF Worker on :8000
```

---

## 7. Roadmap & Future Direction

1. **Mobile App:** Dedicated React Native / Expo client consuming the existing token rotation and biometric authentication APIs.
2. **Open Banking Integration:** Direct open-banking sync (via Mono or Stitch) to supplement manual CSV/PDF uploads.
3. **Multi-Currency Wealth Portfolios:** Daily FX rates and real-time USD asset tracking alongside NGN holdings.
4. **Autonomous Rebalancing Alerts:** Push alerts when bank balances exceed working capital thresholds, prompting users with one-tap transfer proposals.
