# ELEVANTA — UP FSDA Compliance Website
## Production Implementation Guide & Pitching Playbook

**Version:** 1.0  
**Date:** 29 December 2026  
**Compliance Reference:** UP FSDA Circular FSDA/OC/2026-27/3208

---

## 1. WHAT YOU HAVE (File Inventory)

| File | Purpose |
|------|---------|
| `index.html` | Main compliance portal (bilingual EN/HI, CSP-safe, responsive) |
| `app.js` | All client-side JS (data loading, search, pagination, export, QR generation) |
| `_headers` | Cloudflare Pages security headers (auto-read during deploy) |
| `sample_stock.json` | Demo stock data — rename per client as `data/stock.json` |
| `n8n_stock_validator.js` | n8n Code Node script for CSV sanitization & validation |
| `up_hospital_pharmacy_leads_batch1.csv` | 25 verified leads with personalized outreach angles |
| `IMPLEMENTATION_GUIDE.md` | This file |

---

## 2. ARCHITECTURE OVERVIEW

```
Pharmacist (Marg/Busy/Tally/GoFrugal CSV or XLSX)
    │ uploads weekly file via Telegram
    ▼
@ElevantaFSDA_Bot ──► Self-Hosted n8n (Flow 1: Ingest & Validate)
                       │
                       ├─► Google Sheets (Client Registry)
                       ├─► Code Node (n8n_stock_validator.js)
                       ├─► If REJECTED ──► Telegram error reply
                       └─► If APPROVED ──► GitHub Contents API (PUT data/stock.json)
                                              │
                                              ▼ auto-deploy (~30-60s)
                                      Cloudflare Pages (+ _headers)
                                              │
                                              ▼ scanned via counter A4 QR
                                Public Zero-Login Disclosure Site
```

**Operating cost:** Near zero. Cloudflare Pages is free for hobby tiers. n8n is self-hosted (free). Telegram bot is free.

---

## 3. EXACT STEPS TO START PITCHING TODAY

### Step 1: Host Your Live Demo (15 minutes)

1. Create a free GitHub account (if you don't have one)
2. Create a new **public** repo named `elevanta-fsda-demo`
3. Upload these 4 files:
   - `index.html`
   - `app.js`
   - `_headers`
   - `sample_stock.json` → rename to `data/stock.json` (create `data/` folder)
4. Go to [Cloudflare Pages](https://pages.cloudflare.com/) → Create → Pages → Connect to Git
5. Select your repo → Build settings: **Framework preset = None**, **Build command = none**, **Build output directory = .**
6. Click Deploy. In ~2 minutes you'll have a live HTTPS link like `https://elevanta-fsda-demo.pages.dev`

**This is your demo link.** Open it on your phone. Use the language toggle. Search for "Paracetamol". Scroll through pages. This is what you'll show prospects.

### Step 2: Set Up Your Outreach Identity (20 minutes)

1. **WhatsApp Business Profile:**
   - Install WhatsApp Business
   - Profile name: `ELEVANTA — UP FSDA Compliance`
   - Add your live demo link in the profile bio
   - Set a clean logo (your company logo)

2. **Lock Your Pricing:**
   
   **Recommended Tier 1 Hospital Pricing:**
   - **Setup Fee:** ₹4,999 one-time (bilingual portal + PTR/PTC module + A4 QR standee)
   - **Monthly:** ₹1,500/mo (automated weekly Telegram/Sheets stock updates + hosting + staleness alerts)
   - **Annual Discount:** ₹15,000/year (≈ ₹1,250/mo)
   
   **Retail Pharmacy Pricing:**
   - **Setup Fee:** ₹2,999 one-time
   - **Monthly:** ₹999/mo

3. **Prepare your Lead Tracker:**
   - Open the `up_hospital_pharmacy_leads_batch1.csv` file
   - Import into Google Sheets
   - Add these columns:
     - `Status` (Not Contacted / Sent / Replied / Demo Booked / Closed)
     - `Notes`
     - `Next Follow-Up Date`

### Step 3: Run Your First Outreach Wave — Top 10 Leads (60 minutes)

**Target:** Leads L001-L010 (Criticare, Bhardwaj, Jagmohan, Pratha, Prayag, Navin, AMMC, Shekhar, OP Chaudhary, Madhuraj)

**For each lead:**

1. Open your live demo → these values are placeholder, not editable by visitors
2. Take a clean mobile screenshot showing:
   - The pharmacy name (customize in your demo copy)
   - PTR/PTC table
   - QR code
3. Send the tailored opener from the CSV + screenshot via WhatsApp

**Sample WhatsApp message (for Criticare Hospital):**
```
Namaste Criticare Hospital team,

I saw your page on criticarehospital.co.in. Since UP FSDA Lucknow is actively checking Circular 3208 compliance, we noticed your Form 20/21 licence, UPPC pharmacist details, and hospital PTR/PTC stock table aren't live yet.

ELEVANTA sets up a bilingual compliance page + counter QR with 1-click weekly stock updates in 24 hours.

Can I share a quick 1-minute demo link?
```

**Cold Call Script (for landlines/mobiles):**
> "Namaste, I'm calling regarding the mandatory UP FSDA Circular 3208 hospital pharmacy website & PTR/PTC compliance. Could you connect me to the Pharmacy Head or Hospital Administrator?"

If they say "what is this?":
> "Under UP FSDA Circular 3208, all hospital pharmacies in Uttar Pradesh must now publish their medicine stock, prices (PTR/PTC), drug licence, and pharmacist registration on a public webpage with a counter QR code. Failure to comply has resulted in show-cause notices and licence suspensions in Lucknow and NCR."

### Step 4: Follow-Up & Close (Days 2–4)

1. **Follow up on WhatsApp** with a 30-second screen recording showing how you upload a sample Marg/Excel stock sheet and the website updates automatically.

2. **Send a final nudge** mentioning active UP FSDA Lucknow/NCR inspections where non-compliant hospital pharmacies have faced licence suspension notices.

3. **Offer a 24-hour turnkey launch.**

4. **When they say YES:**
   - Collect 50% advance via UPI
   - Send onboarding checklist:
     - Form 20/21 copy (scanned)
     - UPPC pharmacist name + reg no. + photo
     - Exact premises address
     - One sample stock export (from Marg/Busy/Tally/GoFrugal)
   - Deploy their live URL + A4 QR poster within 24 hours
   - Collect remaining 50%

---

## 4. SECURITY AUDIT (4 Layers — Implemented)

### Layer 1: Cloudflare Pages Security Headers (`_headers`)
- `X-Frame-Options: DENY` — prevents clickjacking
- `X-Content-Type-Options: nosniff` — prevents MIME sniffing
- `Strict-Transport-Security` — forces HTTPS for 1 year
- `Content-Security-Policy` — no inline scripts, no external APIs, no form actions
- `Permissions-Policy` — blocks geolocation, microphone, camera, payment

### Layer 2: n8n Pre-Commit Validator (`n8n_stock_validator.js`)
- Strips HTML tags, control characters, formula triggers (`=`, `-`, `+`, `@`)
- Hospital mode validates PTR + PTC fields are present
- Rejects rows where PTC > PTR + 100% markup (regulation breach)
- Atomic rollback: if >5% error rate, entire batch rejected, live page unchanged
- Telegram error alerts for failed uploads

### Layer 3: XSS-Safe Frontend (`app.js`)
- All data rendered via `textContent` (never `innerHTML`)
- No inline event handlers in HTML
- CSP prohibits inline scripts — all JS in external `app.js`
- Debounced search (200ms) prevents DoS-style spam
- Pagination (50 rows/page) prevents browser freeze on 5,000+ SKUs

### Layer 4: Zero-Login Accessibility
- No authentication required to view stock/prices
- No PDF download required
- No JavaScript errors in console
- Clean Hindi font rendering on low-end Android devices
- No horizontal overflow on 360px-width screens

---

## 5. PER-CLIENT PROVISIONING (24-Hour Turnkey)

When a hospital says yes:

1. **Collect** (via WhatsApp):
   - Form 20/21 licence image
   - UPPC pharmacist name + reg no. + photo
   - Exact premises address
   - One sample stock export

2. **Edit** `index.html` with their details:
   - Replace `Pharmacy Name` with hospital name
   - Fill drug licence, pharmacist name, reg no., address
   - Upload `data/stock.json` with their actual stock data

3. **Deploy:**
   - Push to their private GitHub repo
   - Connect to Cloudflare Pages
   - Verify headers, search, pagination, QR code
   - Generate A4 QR standee PDF
   - Send go-live pack

---

## 6. COMPLIANCE REQUIREMENTS CHECKLIST

Per UP FSDA Circular FSDA/OC/2026-27/3208, each pharmacy page MUST display:

- [x] Drug Licence Number (Form 20 for retail / Form 21 for hospital)
- [x] Licence Holder Name
- [x] Premises Address
- [x] UPPC Registered Pharmacist Name + Registration Number + Photo
- [x] Weekly Available Medicine Stock List (updated every 7 days minimum)
- [x] For Hospital Pharmacies: Manufacturer, Brand Name, Generic/Salt Name, PTR, PTC, MRP
- [x] Counter QR code (printable A4/A5)
- [x] Bilingual (English + Hindi) — recommended
- [x] Zero-login accessibility (no password required)

**Note on quantity display:** Exact live unit count (e.g., "14 strips") is NOT explicitly mandated as a separate requirement. However, compliance portals typically show either weekly closing quantities OR an "In Stock / Out of Stock" status. **Recommendation:** Support both — let each pharmacy choose what their District Drug Inspector prefers.

---

## 7. SUGGESTED COMPETITIVE DIFFERENTIATORS

These features make ELEVANTA stand out from competitors (InstaMG, Aushadhi Darpan, MediFlux StoreFront):

1. **Bilingual by default** — English AND Hindi (competitors are English-only)
2. **PTR/PTC transparency modal** — patients understand pricing (competitors don't explain)
3. **Inspector Audit Mode** — annotations matching Drug Inspector checklist
4. **Weekly Sync Audit Log** — transparency on update history
5. **Counter QR Standee Studio** — print-ready A4/A5 directly from browser
6. **Telegram-based weekly updates** — pharmacist drops file in chat, system handles the rest
7. **Staleness alerts** — auto-alerts 24 hours before the 7-day window expires
8. **CSV export** — pharmacists can download their own stock data
9. **Column visibility toggles** — customise which columns patients see
10. **Zero-dependency** — no React, no bundler, no build step. Pure HTML/CSS/JS.

---

## 8. BATCH 2 (Varanasi, Agra, Prayagraj)

After exhausting Batch 1 leads, execute the same process for Varanasi, Agra, and Prayagraj. The search methodology is identical:
- Google Maps / Google Business Profiles
- Justdial, Practo, IndiaMART
- Hospital websites
- Public directories

Priority for Batch 2:
1. **T1:** Private hospital pharmacies in Varanasi and Agra
2. **T2:** Multi-branch local retail pharmacy chains
3. **T3:** Diagnostic-centre attached pharmacies

---

## 9. TECHNICAL NOTES FOR THE SOFTWARE ENGINEER

### CSP Fix Applied
The original demo had inline `<script>` blocks. The `_headers` file's CSP (`script-src 'self'`) would block them. Fix: all JS is in external `app.js`, loaded with `<script src="./app.js" defer></script>`. The Sales Demo Customizer panel has been removed from the production template (public visitors should not rename a live pharmacy's page).

### XSS Prevention
The `document.write()` in the print function has been replaced with DOM-safe `createElement`/`textContent` pattern. All table rendering uses `document.createElement("td")` + `textContent` — never `innerHTML`.

### Production Template Structure
```
fsda-<client-slug>-<city>/
├── index.html
├── app.js
├── _headers
├── data/
│   └── stock.json          (auto-updated by n8n)
└── README.md
```

### Pre-Launch Verification Commands
```bash
# 1. Verify HTTPS + Security Headers
curl -sI https://<client-domain>/ | grep -iE 'http/|strict-transport|x-frame|x-content|content-security|referrer|permissions'

# 2. Verify stock.json bypasses stale CDN caching
curl -sI https://<client-domain>/data/stock.json | grep -iE 'http/|cache-control|x-robots'
```

---

**END OF IMPLEMENTATION GUIDE**

Next action: Start Step 1 (Host your live demo) immediately. You have everything you need in this folder.
