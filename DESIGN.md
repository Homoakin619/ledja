# Ledja Design System v1.1

Audience: everyday adults who import bank statements and want clear insight and guidance. Tone: calm, precise, trustworthy. Think established fintech, not startup hype.

## Principles
1. Clarity over decoration. Numbers are the hero.
2. Restraint: one primary colour, flat surfaces, thin borders, minimal shadow.
3. Trust: show security, sources and disclosures plainly.
4. Consistency: use only the tokens below. Never invent colours, sizes or radii.

## Anti-patterns (do NOT use)
Gradient backgrounds or text, glassmorphism, glowing effects, purple/neon palettes, emoji as icons, decorative blobs, stock-photo handshakes, excessive rounded corners, card-with-coloured-left-border, centred everything, lorem ipsum, fabricated stats or testimonials (use [PLACEHOLDER]).

## Colour tokens
| Token | Hex | Use |
|---|---|---|
| ink | #0B1B33 | Body text, headings, dark sections, footer |
| primary | #1B4DB1 | Buttons, links, focus, active nav |
| primary-hover | #143A85 | Hover/pressed |
| primary-tint | #EAF0FB | Selected rows, subtle highlights |
| positive | #0F7B5F | Gains, income, success |
| negative | #B42318 | Losses, errors |
| caution | #B54708 | Warnings, risk notes |
| canvas | #F5F7FA | App/page background |
| surface | #FFFFFF | Cards, inputs, tables |
| border | #E3E8EF | Dividers, card borders |
| border-strong | #C9D1DC | Input borders |
| muted | #5B6779 | Secondary text (4.5:1 on white) |

Rules: primary only for the main action per view. Always pair gain/loss colour with a sign (+/−) or arrow, never colour alone. Charts: primary, #7A9BDB, #0F7B5F, #B54708, #5B6779 in that order.

## Typography
Font: Inter (fallback Helvetica, Arial, sans-serif). Use `font-variant-numeric: tabular-nums` on every monetary value and table.
| Style | Size/Line | Weight | Tracking |
|---|---|---|---|
| Display | 48/1.1 | 700 | −0.025em |
| H1 | 32/1.2 | 600 | −0.02em |
| H2 | 24/1.3 | 600 | 0 |
| H3 | 18/1.4 | 600 | 0 |
| Body lg | 18/1.6 | 400 | 0 |
| Body | 15/1.6 | 400 | 0 |
| Caption | 13/1.5 | 400 | 0 |
| Label | 12/1.4 | 600 uppercase | +0.08em |
Mobile: Display 34, H1 26. Max line length 70 characters.

## Spacing, radius, elevation
- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64, 96. Section padding: 96 desktop / 56 mobile.
- Radius: 6 (buttons, inputs), 8 (cards), 999 (pills only).
- Elevation: none by default; border 1px border. Overlays only: 0 8px 24px rgba(11,27,51,.12).
- Layout: max content width 1120, 12-col grid, 24 gutter. App shell: 240 sidebar + fluid content.

## Components
- **Button**: height 44, padding 0 20, radius 6, 14/600. Primary (primary bg, white text), Secondary (white, border-strong, ink text), Ghost (text only, primary). Disabled 40% opacity. Focus: 2px primary outline, 2px offset.
- **Input**: height 44, radius 6, 1px border-strong, 15px text, visible label above (never placeholder-only), helper text 13 muted, error text negative with message.
- **Card**: surface, 1px border, radius 8, padding 24.
- **Stat card**: label (13 muted), value (32/700 tabular), delta (14/500 positive/negative with sign).
- **Table**: header row canvas bg, 12/600 muted; rows 14px, padding 14×16, 1px bottom border; amounts right-aligned. Scroll horizontally on mobile.
- **Insight card**: icon (line, 20px), title, one-sentence finding with figure, action link. Advice shows a "Why this?" disclosure and a confidence/assumption note.
- **Import dropzone**: dashed 1px border-strong, supports CSV/PDF/OFX, shows progress, parsed-row preview and error list before confirm.
- **Charts**: thin lines (2px), light gridlines (border), no 3D, direct labels, tooltips with exact values.
- **Badges**: 12/600, radius 999, tint background with matching dark text.
- **Icons**: line style, 1.5px stroke, 20/24px (Lucide or Heroicons outline).

## App screens
Dashboard (net worth, cash flow, top categories, insights), Transactions, Insights, Investments/Advice, Imports, Settings. Empty states: one sentence plus single CTA ("Import your first statement").

## Landing page
1. Sticky nav: logo, 4 links, Log in (ghost), Get started (primary).
2. Hero (ink or canvas): H-Display headline stating the outcome, 1 sentence subline, primary CTA + secondary "See how it works", real product screenshot on the right (no mock gradients).
3. Trust strip: bank-grade encryption, read-only, data never sold, regulatory/licensing note.
4. How it works: 3 numbered steps (Import statement, Get insights, Act on advice).
5. Feature rows alternating text/UI screenshot, max 4.
6. Pricing: 2–3 plans, one highlighted by border only.
7. FAQ accordion (security, supported banks, how advice works).
8. Closing CTA band (ink background).
9. Footer: links, **required disclosures** ("Not a substitute for licensed financial advice; past performance does not guarantee future results").
Conversion rules: one primary CTA wording repeated; no more than 7 words per button; above-the-fold CTA; social proof only if real.

## Content voice
Plain, specific, calm. Use "you". Lead with the number: "You spent ₦41,200 more on dining than last month." Avoid hype ("revolutionary", "AI-powered magic"). Currency is Nigerian naira: symbol ₦ before the amount, no space (₦185,000), thousands separators, 2 decimals only when kobo matter, minus sign U+2212 for negatives, dates as "24 Oct 2026". Never use $. Use Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN"}) and ensure the chosen font renders ₦ (Inter does).

## Accessibility & responsiveness
WCAG AA contrast, 44px touch targets, visible focus, semantic HTML (real buttons/links/labels), prefers-reduced-motion respected. Breakpoints: 640, 1024, 1280. Motion: 150ms ease-out opacity/colour only.

## Brand & approved hero copy (Ledja)
Wordmark: "Ledja" in Inter 700, −0.02em, ink. Market: Nigeria; currency NGN (₦).

Hero (use verbatim):
- H1: **Know how much you can invest today.**
- Sub: Ledja reads your bank statements, works out your surplus with transparent calculations, and helps you put idle naira to work.
- Buttons: [Import your statement] (primary) · [See how it works] (secondary)
- Trust line under buttons: Read-only access · Bank-grade encryption · We never hold your money
- Hero visual: "Available to invest" card showing income, fixed and regular spending, safety buffer and surplus; label sample figures "Sample figures for illustration".

Copy rules: never promise "safe" or guaranteed investing; say "surplus", "afford to invest", "transparent calculations". Every investment suggestion carries a risk note, and the footer carries the advice disclosure and any SEC Nigeria / CBN registration wording once confirmed: [LEGAL REVIEW REQUIRED].
