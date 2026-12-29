# ELEVANTA — UP FSDA Compliance Portal

**UP FSDA Circular FSDA/OC/2026-27/3208** — Pharmacy Public Disclosure Website System

Built by [ELEVANTA](https://elevanta.in) — UP FSDA Compliance Automation

---

## Quick Start

1. **Review** `IMPLEMENTATION_GUIDE.md` for the complete execution playbook
2. **Host demo** — push `index.html`, `app.js`, `_headers`, and `data/stock.json` to GitHub → connect to Cloudflare Pages
3. **Pitch** — use `up_hospital_pharmacy_leads_batch1.csv` for lead outreach
4. **Onboard** — use `client-template/` as the per-client skeleton

## Project Structure

```
up-fsda-compliance/
├── index.html              # Production compliance portal (demo instance)
├── app.js                  # All client-side JS (XSS-safe, CSP-compatible)
├── _headers                # Cloudflare Pages security headers
├── data/
│   └── stock.json          # Live stock data (auto-updated per client)
├── sample_stock.json       # Standalone demo data
├── n8n_stock_validator.js  # n8n Code Node: CSV sanitization & validation
├── n8n-workflows/
│   ├── 01_weekly_stock_ingestion.json   # Flow 1: Telegram → n8n → GitHub
│   ├── 02_staleness_reminder.json       # Flow 2: Daily 6-day alert
│   └── 03_error_handler.json            # Flow 3: Global error notification
├── client-template/        # Per-client deploy skeleton (customize [CUSTOMIZE] fields)
│   ├── index.html
│   ├── app.js
│   └── _headers
├── up_hospital_pharmacy_leads_batch1.csv  # 25 verified Tier 1 leads
├── IMPLEMENTATION_GUIDE.md # 9-section playbook: architecture, pitching, audit, provisioning
└── README.md               # This file
```

## Architecture

```
Pharmacist (Marg/Busy/Tally CSV/XLSX)
    │ uploads via Telegram
    ▼
@ElevantaFSDA_Bot ──► n8n Flow 1 (Ingest & Validate)
                       │
                       ├─► Google Sheets (Client Registry)
                       ├─► n8n_stock_validator.js (sanitize + validate)
                       ├─► If REJECTED → Telegram error reply
                       └─► If APPROVED → GitHub Contents API → Cloudflare Pages
                                              │
                                              ▼
                                Public Zero-Login Disclosure Site (HTTPS)
```

## Key Features

- **Bilingual** (English + Hindi) — language toggle
- **PTR/PTC/MRP Stock Ledger** — with 200ms debounced search, 50-row pagination
- **Inspector Audit Mode** — highlights REQ-01 through REQ-04 compliance annotations
- **PTR/PTC Transparency Modal** — explains pricing to patients
- **Weekly Sync Audit Log** — tracks update history with status indicators
- **Counter QR Standee Studio** — print-ready A4/A5 (DOM-safe, no XSS)
- **CSV Export** — pharmacists can download their own stock data
- **Column Visibility Toggles** — customise which columns patients see
- **Staleness Detection** — warns when stock hasn't been updated in 7+ days
- **Zero-Login Accessibility** — no authentication, no PDF download required
- **Mobile-First Responsive** — works on 360px screens, clean Hindi font rendering

## Security (4 Layers)

### Layer 1: Cloudflare Pages Headers (`_headers`)
- `X-Frame-Options: DENY` — prevents clickjacking
- `X-Content-Type-Options: nosniff` — prevents MIME sniffing
- `Strict-Transport-Security` — enforces HTTPS
- `Content-Security-Policy` — no inline scripts, no external APIs
- `Permissions-Policy` — blocks geolocation, mic, camera, payment

### Layer 2: n8n Pre-Commit Validator (`n8n_stock_validator.js`)
- Strips HTML, control chars, formula triggers
- Hospital mode validates PTR + PTC fields present
- Rejects PTC > PTR + 100% (regulation breach)
- Atomic rollback on >5% error rate

### Layer 3: XSS-Safe Frontend (`app.js`)
- All data rendered via `textContent` (never `innerHTML`)
- No inline event handlers
- CSP prohibits inline scripts
- Debounced search (200ms), pagination (50 rows/page)

### Layer 4: Zero-Login Accessibility
- No authentication required
- No JavaScript errors in console
- Clean Hindi font rendering on low-end Android
- No horizontal overflow on 360px screens

## Compliance Requirements (UP FSDA Circular 3208)

Each pharmacy page MUST display:
- Drug Licence Number (Form 20/21)
- Licence Holder Name
- Premises Address
- UPPC Registered Pharmacist Name + Registration Number + Photo
- Weekly Available Medicine Stock List (updated every 7 days minimum)
- For Hospital Pharmacies: Manufacturer, Brand Name, Generic/Salt Name, PTR, PTC, MRP
- Counter QR code (printable A4/A5)
- Zero-login accessibility

**Note on quantity display:** Exact live unit count is NOT explicitly mandated. Support both "In Stock (qty)" and "Out of Stock" badges per District Drug Inspector preference.

## Pricing (Recommended)

### Hospital Pharmacies (Tier 1)
- Setup: ₹4,999 one-time
- Monthly: ₹1,500/mo (weekly automated updates + hosting + staleness alerts)
- Annual: ₹15,000/yr (≈ ₹1,250/mo)

### Retail Pharmacies
- Setup: ₹2,999 one-time
- Monthly: ₹999/mo

## Deployment Checklist (Per Client)

- [ ] Edit `index.html` — customize [CUSTOMIZE] fields with client data
- [ ] Upload `data/stock.json` with initial stock data
- [ ] Push to private GitHub repo (`fsda-<client-slug>-<city>`)
- [ ] Connect to Cloudflare Pages
- [ ] Verify `_headers` applied (`curl -sI <url> | grep -i strict-transport`)
- [ ] Verify stock.json cache-busting (`Cache-Control: public, max-age=0, must-revalidate`)
- [ ] Test search, pagination, language toggle, QR code
- [ ] Test on mobile (Android + iOS)
- [ ] Generate and print A4 counter QR standee
- [ ] Add client to Google Sheets registry + whitelist Telegram chat ID
- [ ] Collect 50% UPI advance, deploy, collect remaining 50%

## n8n Setup

1. Import `n8n-workflows/*.json` into your self-hosted n8n instance
2. Configure credentials:
   - Telegram Bot API (from @BotFather)
   - Google Sheets OAuth (ELEVANTA_FSDA_Clients spreadsheet)
   - GitHub PAT (Fine-Grained, read/write to client repos)
3. Activate workflows in order: Flow 3 → Flow 2 → Flow 1
4. Set `active: true` on each workflow after testing

## Lead Database

`up_hospital_pharmacy_leads_batch1.csv` contains 25 verified leads:
- **Batch 1:** Lucknow, Noida, Ghaziabad, Kanpur, Prayagraj, Agra, Varanasi
- **Scores:** 80-100 = High Priority, 60-79 = Good Prospect, below 60 = Discard
- **Top 10:** L001-L010 (Criticare, Bhardwaj, Jagmohan, Pratha, Prayag, Navin, AMMC, Shekhar, OP Chaudhary, Madhuraj)

## Competitive Differentiators

1. Bilingual EN/Hindi by default (competitors: English-only)
2. PTR/PTC transparency modal
3. Inspector Audit Mode with checklist annotations
4. Weekly Sync Audit Log
5. Telegram-based weekly updates
6. Staleness alerts (24h before 7-day window expires)
7. Zero-dependency (pure HTML/CSS/JS, no React/bundler)
8. Print-ready QR standee studio

---

**For the complete execution playbook, see:** `IMPLEMENTATION_GUIDE.md`
