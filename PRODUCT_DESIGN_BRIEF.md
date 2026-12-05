# Product & UI/UX Design Brief: Ledja Wealth (Ledger)

> **Document Type:** Product Design Brief & UI/UX Specification  
> **Target Audience:** Lead Product Designer, UI/UX Designer, Design System Architect  
> **Project Code:** Ledja Wealth / Ledger  
> **Output Goal:** Production-ready Figma Design System, High-Fidelity UI Mockups (Desktop & Mobile), and Interactive Prototypes for engineering handoff.

---

## 1. Project Background & Vision

**Ledja Wealth** is an intelligent personal finance tracker and non-custodial wealth orchestration platform. It is engineered to solve a fundamental problem in modern banking (with special depth for emerging markets like Nigeria): 
*People have chaotic, fragmented bank accounts (GTBank, Access, Zenith, Kuda, OPay, USD domiciliary accounts) where narrations are unintelligible, bank fees bleed balances, and surplus cash sits idle being eroded by double-digit inflation.*

### The Core Design Mission
Create a **premium, trustworthy, institutional-grade yet radically simple fintech interface** that transforms messy financial data into confident wealth creation.

The experience should feel as fast and sharp as **Linear**, as clear and credible as **Stripe / Mercury**, and as encouraging and approachable as **Wealthfront / Cowrywise**.

---

## 2. Brand Identity & Visual Language Guidelines

### 2.1 Aesthetic Archetype: *"Institutional Precision & Clean Luminescence"*
- **Tone:** Credible, confident, mathematically precise, calm, and private.
- **Lighting & Depth:** Dark-mode first design canvas with glassmorphic cards (`backdrop-blur-md`), hairline borders (`1px solid rgba(255, 255, 255, 0.08)`), and soft atmospheric ambient glows (subtle emerald & cyan radial blurs in the background).
- **Density:** High information density without visual clutter. Use clean typography hierarchies, clear dividers, and micro-cards rather than endless empty whitespace.

### 2.2 Color System (Tailwind 4 & Hex Specification)

| Token Name | Hex Code | Visual Role |
|---|---|---|
| **Canvas Background** | `#090D16` | Deep obsidian canvas; foundation for all dark surfaces. |
| **Card / Surface Default** | `#0F172A` | Elevated surface with `border: 1px solid rgba(148, 163, 184, 0.1)`. |
| **Surface Elevated / Hover** | `#1E293B` | Floating dropdowns, hover states, modals. |
| **Brand Primary (Emerald)** | `#10B981` / `#059669` | Wealth, surplus, CTA buttons, positive cash flow, high yields. |
| **Brand Accent (Teal / Cyan)** | `#06B6D4` | AI Copilot, automated insights, real-time sync indicators. |
| **Text Primary** | `#F8FAFC` | Headings, amounts, primary values. |
| **Text Secondary** | `#94A3B8` | Body copy, table headers, subtitles. |
| **Text Muted / Terse** | `#64748B` | Timestamp, metadata, unverified tags. |
| **Alert / Risk (Rose)** | `#F43F5E` | Outflows, overspending alerts, budget breaches, critical circuit breakers. |
| **Warning / Staging (Amber)** | `#F59E0B` | Pending approvals, partially funded proposals, stale statement warnings. |

### 2.3 Typography Hierarchy
- **Display & Headings:** `Plus Jakarta Sans` or `Geist Sans` (Bold/Extrabold, tight tracking `-0.02em`).
- **Body & Controls:** `Inter` or `Geist Sans` (Regular/Medium, 14px base, line-height 1.5).
- **Financial Numbers & Tickers:** `JetBrains Mono` or `Geist Mono` with tabular numbers (`font-variant-numeric: tabular-nums;`). Currency symbols (₦, $, £) must always align consistently.

---

## 3. User Personas & Emotional Journey

### Persona A: "The High-Earning Builder" (Demola, 31)
- **Profile:** Software engineer / corporate consultant earning in both NGN and foreign currencies. Has 4 bank accounts plus fintech wallets.
- **Pain Point:** Never knows his real monthly burn rate; keeps ₦2m–₦4m in a checking account making 0% interest because he's afraid of locking it away.
- **Emotional Need:** Needs mathematical certainty: *"Show me exactly what I can invest today without leaving me stranded before payday."*

### Persona B: "The Growing Business Founder" (Amina, 28)
- **Profile:** Runs a boutique agency. Mixes business disbursements with personal living expenses.
- **Pain Point:** Drowning in bank transaction alerts, bank charges, and POS agent withdrawal slips.
- **Emotional Need:** Immediate clarity on where money is leaking, accompanied by one-tap remedies.

---

## 4. Key UX Principles & Compliance Guardrails (Must Reflect in UI)

1. **Zero LLM Math Visual Cue:** Whenever the AI proposes an investment, show a clear badge:  
   `[✓ Deterministic Math: 90-Day Moving Average]` so the user knows calculations are mathematical, not hallucinations.
2. **Zero Corporate Custody Callout:** Virtual NUBAN screens must clearly display:  
   `[CBN & SEC Regulated • Funds held directly with Cowrywise Trustees]`.
3. **NDPR Privacy Pledge:** On KYC and BVN input screens, highlight in bold:  
   `[🔒 NDPR Zero-BVN Storage: 11-digit BVN is verified in-memory and never stored on our servers]`.
4. **Instant Balance Masking ("Peek & Conceal"):** A persistent global eye icon (`Eye` / `EyeOff`) that masks all account totals (`₦••••••••`) with one tap, designed for users opening the app in public spaces or coffee shops.
5. **Strict Circuit Breaker Banners:** When statements are older than 21 days or emergency runway is below 3 months, display prominent warning badges that explain why certain actions are gated.

---

## 5. Detailed Screen-by-Screen Specifications

```mermaid
flowchart LR
    A[1. Landing Page & Yield Simulator] --> B[2. App Dashboard & Health Score]
    B --> C[3. Statement Ingestion Hub]
    B --> D[4. Transactions & Rules Center]
    B --> E[5. Cowrywise Wealth Hub]
    E --> F[6. Proposal Approval & Virtual NUBAN Modal]
    B --> G[7. AI Financial Copilot Chat]
    E --> H[8. KYC & NDPR Identity Verification]
```

---

### Screen 1: Public Landing Page & Interactive Yield Simulator
* **Purpose:** Educate prospective users, build immediate institutional trust, and allow non-authenticated visitors to simulate their wealth growth.
* **Key Components:**
  * **Hero Section:** High-contrast 2-column layout. Left: Value proposition headline, trust badges (NDPR compliant, CBN Virtual NUBAN, SEC-regulated custodian), CTA buttons. Right: Layered UI preview card showing statement parsing leading into an investment proposal.
  * **Interactive Cash Yield Simulator:**
    * *Surplus Slider:* Sliders for monthly surplus (e.g., ₦50,000 to ₦2,000,000) and investment horizon (30, 90, 180, 365 days).
    * *Asset Selector Tabs:* Stanbic IBTC Money Market Fund (18.65% APY), CBN Treasury Bills (19.4% APY), Lotus Halal Fixed Income (16.8% APY).
    * *Comparative Display:* "Commercial Bank (0%–2%): ₦X" vs. "Ledja Wealth Compounded: ₦Y (+₦Z additional profit)".
  * **Security & Transparency Bento Grid:** Explanations of Non-Custodial architecture, Zero-BVN storage, and 3-Month Emergency Fund circuit breakers.

---

### Screen 2: Executive Financial Dashboard
* **Purpose:** The user's daily home base for financial health and cash positioning.
* **Key Components:**
  * **Top Summary Banner:**
    * Combined Net Worth & Liquid Cash with privacy masking toggle (`••••••`).
    * Monthly Inflow, Outflow, and Safe Surplus pill tags.
  * **0–100 Financial Health Gauge:**
    * Circular radial progress indicator or segmented speedometer.
    * Category breakdown tags: Savings Rate (25%), Emergency Runway (6.2 months), Cash Flow (+₦340k), 50/30/20 Lifestyle adherence.
  * **Ranked Priority Action Cards:**
    * Carousel or stack of high-impact recommendations (e.g., *"Subscription creep: Netflix increased by 22%"*, *"Unusual spike: Dining out 3.2x above 3-month median"*).
  * **Live Bank Accounts Grid:**
    * Cards for GTBank, Zenith, OPay, and Cash wallets with balance, institution logo, and last-updated timestamp.

---

### Screen 3: Bank Statement Ingestion Hub
* **Purpose:** Seamless, error-tolerant ingestion of financial history.
* **Key Components:**
  * **Multi-Format Dropzone:**
    * Drag-and-drop zone accepting `.csv`, `.xlsx`, and `.pdf`.
    * Dedicated alert: *"Uploading a password-protected PDF? A secure prompt will ask for your statement password."*
  * **Gmail Auto-Sync Integration Card:**
    * Status toggle for connected Google account.
    * Live badge: `[Active • Last synced 14 mins ago • 12 banks supported]`.
  * **Import Review & Parsing Table:**
    * Table preview before committing to the database.
    * Columns: Date, Extracted Counterparty, Raw Narration (hover/expand), Type (Debit/Credit), Amount, Auto-Category badge.
    * Global **"Undo Last Import"** prominent action button with a 30-day history window.

---

### Screen 4: Transactions & Rules Studio
* **Purpose:** Complete control over classification and counterparty mapping.
* **Key Components:**
  * **Filter Bar:** Search query input, account selector, category dropdown, direction pills (`All`, `Inflow`, `Outflow`), and date picker.
  * **Transaction Row Layout:**
    * Merchant avatar / brand icon.
    * Cleaned counterparty name as primary title (e.g., **Chowdeck**).
    * Sub-row showing raw bank narration in muted monospace font.
    * Category badge with color dot.
    * Linked badge for internal transfers (`[⇄ Transfer to GTBank Savings]`).
  * **"Recategorize & Create Rule" Popover:**
    * Triggered when changing a category.
    * Checkbox: *"Apply to all 24 past transactions from 'CHOWDECK LAGOS' and save rule for future imports."*

---

### Screen 5: The Cowrywise Wealth Hub (The Crown Jewel)
* **Purpose:** The central command for surplus allocation, fund browsing, and portfolio tracking.
* **Key Components:**
  * **Safe Surplus Hero Card:**
    * Large numeric display of calculated `Safe Investable Surplus`.
    * Expandable calculation breakdown drawer: `Inflows - Fixed Expenses - (Discretionary Burn + StdDev Buffer)`.
    * Circuit Breaker status badge: `[✓ Fresh Data: Updated 2 days ago]` or `[⚠️ Stale Ledger: Upload statement to unlock]`.
  * **Dedicated Virtual NUBAN Card:**
    * Bank Name (e.g., *Wema Bank / Cowrywise Trustees*).
    * 10-Digit Virtual Account Number with one-click copy button.
    * Beneficiary Name: *Cowrywise / [User Full Name]*.
    * Current Available Wallet Balance (ready for auto-investment).
  * **Curated Asset Catalog:**
    * Cards for SEC Mutual Funds and CBN Treasury Bills.
    * Badges for Risk Tier: `Conservative (Low Risk)`, `Moderate`, `Aggressive`.
    * Metrics: Historic APY, minimum holding period, payout frequency, lock-in terms.
  * **Active Portfolio Holdings Table:**
    * Current Value, Principal Invested, Accrued Returns, and real-time interest counter.
    * Action button: **"Liquidate / Withdraw"** triggering the 24-hour settlement modal.

---

### Screen 6: Human-in-the-Loop Investment Proposal Modal
* **Purpose:** Clear confirmation flow when user or AI drafts an investment.
* **Key Components:**
  * **State 1: Staged Proposal (`PENDING`):**
    * Asset Name & Logo (e.g., *Stanbic IBTC Money Market Fund*).
    * Proposed Allocation Amount: (e.g., `₦150,000`).
    * Source: Derived from Safe Monthly Surplus.
    * Projected Maturity & Returns: `₦163,980 at 18.65% APY over 180 days`.
    * Primary CTA: **"Approve & Fund Proposal"**.
    * Secondary CTA: **"Decline / Dismiss"**.
  * **State 2: Awaiting Deposit (`APPROVED_AWAITING_FUNDS`):**
    * Visual stepper indicating Step 1 (Approved) $\to$ Step 2 (Transfer Funds to Virtual NUBAN) $\to$ Step 3 (Auto-Execution).
    * Display of user's Virtual NUBAN with quick transfer instructions.
    * Live polling indicator: *"Waiting for transfer confirmation from Cowrywise webhook..."*
  * **State 3: Execution Complete (`EXECUTED`):**
    * Confetti celebration graphic.
    * Official transaction reference and certificate link.

---

### Screen 7: AI Copilot / Conversational Assistant
* **Purpose:** An interactive financial advisor capable of executing read tools and drafting proposals.
* **Key Components:**
  * **Split Screen or Slide-over Drawer:** Accessible from any page via shortcut (`⌘K` or bottom-right floating trigger).
  * **Streaming Chat Interface:** Clean speech bubbles supporting markdown tables and callouts.
  * **Tool Execution Cards:**
    * Expandable accordion cards displaying live tool runs:
      * `🔍 Querying 90-day cash flow surplus... [Done: ₦220,000]`
      * `🛡️ Verifying emergency fund runway... [Passed: 4.1 months]`
      * `📊 Fetching Cowrywise MMF yield history... [Done: 18.65% APY]`
  * **Interactive Proposal Message Block:**
    * When the AI creates a proposal, it renders Screen 6's interactive card inside the chat stream.
    * The user can click **Approve** directly within the conversation.

---

### Screen 8: KYC Verification & NDPR Identity Modal
* **Purpose:** Frictionless, secure onboarding to provision Cowrywise Virtual NUBANs.
* **Key Components:**
  * **Step Indicator:** Basic Details $\to$ Identity Verification $\to$ NUBAN Generation.
  * **BVN Entry Input:**
    * 11-digit input with formatted spacing (`XXX - XXXX - XXXX`).
    * Prominent green security badge:
      `[🛡️ NDPR Compliant: BVN is verified in-memory directly with NIBSS. We only store your last 4 digits.]`
  * **Risk Tolerance Questionnaire:**
    * 3 intuitive selector cards:
      * *Conservative:* Capital preservation & high liquidity (Money Market).
      * *Moderate:* Balanced growth with slight duration lock (Sukuk & T-Bills).
      * *Aggressive:* Long-term high-yield exposure (Equity Funds).

---

## 6. Key User Flow Diagrams for Prototyping

### Flow 1: Ingest Statement $\to$ View Surplus $\to$ Fund Investment
```
[User Uploads GTBank.csv] 
       │
       ▼
[System Deduplicates & Normalizes Counterparties] 
       │
       ▼
[Dashboard Highlights "Safe Surplus: ₦180,000"] 
       │
       ▼
[User Clicks "Invest Surplus"] 
       │
       ▼
[Interactive Proposal Modal Displays Stanbic MMF @ 18.65%] 
       │
       ▼
[User Clicks "Approve Proposal"] 
       │
       ▼
[Modal Reveals User's Dedicated Virtual NUBAN] 
       │
       ▼
[User Transfers ₦180,000 via Mobile Banking App] 
       │
       ▼
[Webhook Fires -> Card Transitions to "EXECUTED" Celebration]
```

### Flow 2: Emergency Runway Circuit Breaker Trip
```
[User Attempts to Invest ₦200,000 in Aggressive Fund] 
       │
       ▼
[System Calculates Liquid Runway = 1.4 Months (Requirement: ≥3.0 Months)] 
       │
       ▼
[UI Enforces Circuit Breaker Gate: Locks Aggressive Option] 
       │
       ▼
[UI Educates User: "Your emergency fund is below 3 months. Let's first route this into a liquid Money Market Fund."]
```

---

## 7. Deliverables Expected from the Design Team

1. **Design System & UI Kit (Figma):**
   - Typography scales, color styles, spacing tokens (4px/8px grid).
   - Core primitives: Buttons, Inputs, Segmented Controls, Modals, Drawers, Badges, Tooltips.
   - Financial components: Currency Display, Narration Row, Health Dial, Asset Card, Virtual NUBAN widget.
2. **High-Fidelity Mockups (Desktop 1440px & Mobile 375px):**
   - All 8 screens detailed in Section 5 with light & dark theme states.
   - Empty states (no transactions yet, zero surplus, stale ledger alert).
   - Error states (corrupted CSV, incorrect PDF password, BVN validation failure).
3. **Interactive Prototypes:**
   - Clickable prototype showing **Flow 1** from statement upload to Virtual NUBAN funding confirmation.
   - Interactive Yield Simulator with responsive sliders and asset tabs.
4. **Developer Handoff Specification:**
   - Variable tokens mapped to Tailwind CSS classes.
   - Asset export bundle (SVG icons, merchant logos, empty-state illustrations).
