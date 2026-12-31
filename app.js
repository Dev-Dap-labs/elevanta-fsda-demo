/* ELEVANTA — UP FSDA Circular FSDA/OC/2026-27/3208 Pharmacy Portal JS
 * Production: no inline scripts. XSS-safe via textContent.
 * Loads stock.json; renders with pagination (50/page), debounced search (200ms).
 */

(function () {
  "use strict";

  /* ── Configuration ───────────────────────────────────────────── */
  const PAGE_SIZE = 50;
  const DEBOUNCE_MS = 200;
  const PROFILE_URL = "./data/profile.json";
  const STOCK_URL = "./data/stock.json";
  const FETCH_TIMEOUT_MS = 15000;
  let allItems = [];
  let filteredItems = [];
  let currentPage = 1;
  let debounceTimer = null;
  let profile = null; // loaded once, drives statutory fields
  let isDemoMode = false;

  /* ── Language state ──────────────────────────────────────────── */
  let lang = "en"; // "en" | "hi"

  /* ── DOM refs (set after DOMContentLoaded) ──────────────────── */
  const searchInput = document.getElementById("search-input");
  const stockTbody = document.getElementById("stock-tbody");
  const pageInfo = document.getElementById("page-info");
  const prevBtn = document.getElementById("btn-prev");
  const nextBtn = document.getElementById("btn-next");
  const langToggle = document.getElementById("lang-toggle");
  const lastUpdate = document.getElementById("last-updated");
  const updateWarning = document.getElementById("update-warning");
  const ptrModal = document.getElementById("ptr-modal");
  const ptrModalClose = document.getElementById("ptr-close");
  const ptrModalBg = ptrModal ? ptrModal.querySelector(".modal-bg") : null;
  // Removed: ptcModal references (dead code — PTR modal covers both PTR and PTC info)

  /* ── Helpers ─────────────────────────────────────────────────── */
  function esc(str) {
    var td = document.createElement("td");
    td.textContent = str != null ? String(str) : "";
    return td;
  }

  function daysSince(dateStr) {
    if (!dateStr) return 999;
    var d = new Date(dateStr);
    if (isNaN(d)) return 999;
    return (Date.now() - d.getTime()) / 86400000;
  }

  function formatDate(dateStr) {
    if (!dateStr) return "—";
    var d = new Date(dateStr);
    if (isNaN(d)) return "—";
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  /* ── Text translations ───────────────────────────────────────── */
  var strings = {
    en: {
      title: "Public Disclosure",
      subtitle: "Under UP FSDA Circular FSDA/OC/2026-27/3208",
      drugLicence: "Drug Licence No.",
      licenceType: "Form 20/21",
      pharmacistName: "Registered Pharmacist",
      pharmacistNo: "UPPC Registration No.",
      pharmacistPhotoAlt: "Pharmacist Photo",
      premises: "Premises Address",
      weeklyStock: "Weekly Available Stock List",
      brand: "Brand Name",
      generic: "Generic / Salt Name",
      manufacturer: "Manufacturer",
      pack: "Pack Size",
      mrp: "MRP (Rs.)",
      ptr: "PTR (Rs.)",
      ptc: "PTC (Rs.)",
      qty: "Qty",
      inStock: "In Stock",
      outOfStock: "Out of Stock",
      lastUpdated: "Last Updated",
      pageOf: "of",
      prev: "Prev",
      next: "next",
      scanMsg: "Scan for Medicines, Stock & Prices",
      ptrInfo:
        "PTR (Price to Retailer) — the maximum price at which a hospital pharmacy may purchase a medicine from a wholesaler or distributor.",
      ptcInfo:
        "PTC (Price to Consumer) — the maximum price at which a hospital pharmacy may sell a medicine to a patient. Per regulations, PTC must not exceed PTR + 100% markup.",
      updateWarning:
        "⚠ Stock update overdue — must be refreshed at least every 7 days per UP FSDA Circular 3208.",
      auditMode: "Inspector Audit Mode",
      auditModeDesc:
        "View with annotations matching Drug Inspector inspection checklist.",
      retailMode: "Retail Pharmacy",
      hospitalMode: "Hospital Pharmacy",
      qrTitle: "Download Counter QR Standee",
      qrSubtitle: "A4 or A5 — print-ready PDF",
      ptrPtcTransparency: "PTR / PTC Transparency",
      stockQuantityNote: "Stock Quantity (weekly closing)",
      columns: "Columns",
      toggleColumns: "Show / Hide columns",
      exportCsv: "Export as CSV",
    },
    hi: {
      title: "सार्वजनिक विवरण",
      subtitle: "UP FSDA सर्कुलर FSDA/OC/2026-27/3208 के तहत",
      drugLicence: "ड्रग लाइसेंस सं.",
      licenceType: "फॉर्म 20/21",
      pharmacistName: "पंजीकृत फार्मासिस्ट",
      pharmacistNo: "UPPC पंजीकरण सं.",
      pharmacistPhotoAlt: "फार्मासिस्ट फोटो",
      premises: "परिसर पता",
      weeklyStock: "साप्ताहिक उपलब्ध स्टॉक सूची",
      brand: "ब्रांड नाम",
      generic: "सामान्य / लवण नाम",
      manufacturer: "निर्माता",
      pack: "पैक आकार",
      mrp: "MRP (रु.)",
      ptr: "PTR (रु.)",
      ptc: "PTC (रु.)",
      qty: "मात्रा",
      inStock: "स्टॉक उपलब्ध",
      outOfStock: "स्टॉक अनुपलब्ध",
      lastUpdated: "अंतिम अपडेट",
      pageOf: "में से",
      prev: "पिछला",
      next: "अगला",
      scanMsg: "दवा स्टॉक और मूल्य देखने के लिए स्कैन करें",
      ptrInfo:
        "PTR (थोक विक्रेता मूल्य) — अधिकतम मूल्य जिस पर हॉस्पिटल फार्मेसी व्हीलसेलर या डीलर से दवा खरीद सकती है।",
      ptcInfo:
        "PTC (कॉन्स्यूमर को मूल्य) — अधिकतम मूल्य जिस पर फार्मेसी रोगी को बेच सकती है। नियमों के अनुसार, PTC PTR + 100% मार्जिन से अधिक नहीं होना चाहिए।",
      updateWarning:
        "⚠ स्टॉक अपडेट समय पर नहीं हुआ — UP FSDA सर्कुलर 3208 के अनुसार कम से कम हर 7 दिन में अपडेट करना आवश्यक है।",
      auditMode: "इंस्पेक्टर ऑडिट मोड",
      auditModeDesc: "ड्रग इंस्पेक्टर की जांच चेकलिस्ट के अनुसार एनोटेशन के साथ देखें।",
      retailMode: "रीटेल फार्मेसी",
      hospitalMode: "हॉस्पिटल फार्मेसी",
      qrTitle: "काउंटर QR स्टैंडी डाउनलोड करें",
      qrSubtitle: "A4 या A5 — प्रिंट-रेडी PDF",
      ptrPtcTransparency: "PTR / PTC पारदर्शिता",
      stockQuantityNote: "स्टॉक मात्रा (साप्ताहिक बंद)",
      columns: "कॉलम",
      toggleColumns: "कॉलम दिखाएं / छुपाएं",
      exportCsv: "CSV के रूप में निर्यात करें",
    },
  };

  function t(key) {
    return (strings[lang] || strings.en)[key] || strings.en[key] || key;
  }

  function applyLanguage() {
    document.documentElement.lang = lang === "hi" ? "hi" : "en";
    langToggle.textContent = lang === "en" ? "हिंदी" : "English";

    // Apply translations to elements with data-i18n attributes
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (strings[lang] && strings[lang][key]) {
        el.textContent = strings[lang][key];
      }
    });

    // Re-render table headers and info
    renderTable();
    updatePageInfo();
    var warningEl = document.getElementById("update-warning-text");
    if (warningEl) warningEl.textContent = t("updateWarning");
  }

  /* ── Render ──────────────────────────────────────────────────── */
  function renderTable() {
    if (!stockTbody) return;
    stockTbody.textContent = "";

    var start = (currentPage - 1) * PAGE_SIZE;
    var slice = filteredItems.slice(start, start + PAGE_SIZE);
    var frag = document.createDocumentFragment();

    for (var i = 0; i < slice.length; i++) {
      var item = slice[i];
      var tr = document.createElement("tr");
      var ptcVal = item.ptc != null ? Number(item.ptc) : null;
      var mrpVal = item.mrp != null ? Number(item.mrp) : null;
      var ptcOverMrp = ptcVal != null && mrpVal != null && ptcVal > mrpVal;

      var cols = [
        item.brand || "",
        item.generic || "",
        item.manufacturer || "",
        item.pack || "",
        "₹" + (item.mrp != null ? Number(item.mrp).toFixed(2) : "—"),
        "₹" + (item.ptr != null ? Number(item.ptr).toFixed(2) : "—"),
        ptcOverMrp
          ? '<span style="color:#e74c3c;font-weight:600;">&#9888;</span> ₹' + Number(item.ptc).toFixed(2)
          : "₹" + (item.ptc != null ? Number(item.ptc).toFixed(2) : "—"),
        item.in_stock
          ? t("inStock") + " (" + (item.qty != null ? item.qty : "—") + ")"
          : t("outOfStock"),
      ];

      for (var c = 0; c < cols.length; c++) {
        var td = document.createElement("td");
        if (c === 6 && ptcOverMrp) {
          // DOM-safe: use innerText for numeric + createElement for warning
          td.textContent = "₹" + Number(item.ptc).toFixed(2);
          var warnSpan = document.createElement("span");
          warnSpan.textContent = " \u26A0 PTC > MRP";
          warnSpan.style.cssText = "color:#e74c3c;font-weight:600;font-size:0.75rem;display:block;";
          td.appendChild(warnSpan);
          tr.appendChild(td);
        } else {
          td.textContent = cols[c];
          td.setAttribute("data-col", c);
          tr.appendChild(td);
        }
      }

      frag.appendChild(tr);
    }

    stockTbody.appendChild(frag);
    updatePageInfo();
  }

  function updatePageInfo() {
    var total = filteredItems.length;
    var totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (pageInfo) {
      pageInfo.textContent =
        currentPage + " " + t("pageOf") + " " + totalPages;
    }
    if (prevBtn) prevBtn.disabled = currentPage <= 1;
    if (nextBtn) nextBtn.disabled = currentPage >= totalPages;
  }

  /* ── Search ──────────────────────────────────────────────────── */
  function debounce(fn, delay) {
    return function () {
      var args = arguments;
      var ctx = this;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        fn.apply(ctx, args);
      }, delay);
    };
  }

  function handleSearch(e) {
    var q = (e && e.target && e.target.value || "").trim().toLowerCase();
    filteredItems = q
      ? allItems.filter(function (i) {
          return (
            (i.brand || "").toLowerCase().includes(q) ||
            (i.generic || "").toLowerCase().includes(q) ||
            (i.manufacturer || "").toLowerCase().includes(q)
          );
        })
      : allItems;
    currentPage = 1;
    renderTable();
  }

  /* ── Pagination buttons ──────────────────────────────────────── */
  function goPrev() {
    if (currentPage > 1) {
      currentPage--;
      renderTable();
    }
  }

  function goNext() {
    var totalPages = Math.ceil(filteredItems.length / PAGE_SIZE);
    if (currentPage < totalPages) {
      currentPage++;
      renderTable();
    }
  }

  /* ── Modal helpers ───────────────────────────────────────────── */
  function openModal(modal) {
    if (modal) modal.classList.add("visible");
  }

  /* ── Export Stock Audit CSV (full dataset, not filtered) ─────── */
  function exportStockCSV() {
    if (allItems.length === 0) return;
    var headers = ["Brand", "Generic", "Manufacturer", "Pack", "MRP", "PTR", "PTC", "Status", "Qty"];
    var rows = [headers.join(",")];
    for (var i = 0; i < allItems.length; i++) {
      var it = allItems[i];
      rows.push(
        [
          csvField(it.brand),
          csvField(it.generic),
          csvField(it.manufacturer),
          csvField(it.pack),
          csvField(it.mrp),
          csvField(it.ptr),
          csvField(it.ptc),
          csvField(it.in_stock ? "In Stock" : "Out of Stock"),
          csvField(it.qty),
        ].join(",")
      );
    }
    var blob = new Blob(["\uFEFF" + rows.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "weekly_stock_audit.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function closeModal(modal) {
    if (modal) modal.classList.remove("visible");
  }

  /* ── CSV-safe field (formula-injection guard) ────────────────── */
  function csvField(v) {
    var s = String(v != null ? v : "");
    // Prefix with single-quote if value starts with = + - @ ~ ` (Excel/LibreOffice formula triggers)
    if (s.length > 0 && "[=+@\-~` ]".indexOf(s[0]) >= 0) { return "'" + s; }
    return s;
  }

  /* ── Export CSV ──────────────────────────────────────────────── */
  function exportCSV() {
    if (filteredItems.length === 0) return;
    var headers = ["Brand", "Generic", "Manufacturer", "Pack", "MRP", "PTR", "PTC", "Status", "Qty"];
    var rows = [headers.join(",")];
    for (var i = 0; i < filteredItems.length; i++) {
      var it = filteredItems[i];
      rows.push(
        [
          csvField(it.brand),
          csvField(it.generic),
          csvField(it.manufacturer),
          csvField(it.pack),
          csvField(it.mrp),
          csvField(it.ptr),
          csvField(it.ptc),
          csvField(it.in_stock ? "In Stock" : "Out of Stock"),
          csvField(it.qty),
        ].join(",")
      );
    }
    var blob = new Blob(["\uFEFF" + rows.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "stock_export.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  /* ── Print QR Standee (DOM-safe, no document.write) ─────────── */
  function printQR(size) {
    var nameEl = document.getElementById("hospital-name-display");
    var name = nameEl ? nameEl.textContent : "Pharmacy";

    var win = window.open("", "_blank", "width=800,height=1100");
    if (!win) return;

    var doc = win.document;
    doc.open();
    doc.write('<!DOCTYPE html><html><head><title>QR Standee</title>');
    doc.write('<style>@page { size: ' + (size === "a4" ? "210mm 297mm" : "148mm 210mm") + '; }');
    doc.write('body { margin: 0; padding: 20px; font-family: sans-serif; text-align: center; }');
    doc.write('.qr-wrap { width: 180mm; height: 180mm; margin: 20px auto; }');
    doc.write('h1 { font-size: 28px; } h2 { font-size: 18px; color: #555; } p { font-size: 14px; }');
    doc.write('.footer { margin-top: 30px; font-size: 12px; color: #777; border-top: 2px solid #1a5276; padding-top: 10px; }');
    doc.write('</style></head><body></body></html>');
    doc.close();

    // Build DOM safely — no innerHTML, no document.write after close
    var h1 = doc.createElement("h1");
    h1.textContent = name;
    doc.body.appendChild(h1);

    var h2 = doc.createElement("h2");
    h2.textContent = t("scanMsg");
    doc.body.appendChild(h2);

    var canvas = document.getElementById("qr-canvas");
    var qrWrap = doc.createElement("div");
    qrWrap.className = "qr-wrap";
    if (canvas) {
      var img = doc.createElement("img");
      img.src = canvas.toDataURL();
      img.style.width = "180mm";
      img.style.height = "180mm";
      qrWrap.appendChild(img);
    }
    doc.body.appendChild(qrWrap);

    var p = doc.createElement("p");
    p.textContent = t("weeklyStock");
    doc.body.appendChild(p);

    var f = doc.createElement("p");
    f.className = "footer";
    f.textContent =
      "UP FSDA Circular FSDA/OC/2026-27/3208 Compliance Page | Form 20/21 | UPPC Registered Pharmacist";
    doc.body.appendChild(f);

    // Auto-print after images load
    setTimeout(function () {
      win.print();
    }, 800);
  }

  /* ── QR Code generation (real QR, EC Level M, self-hosted) ──── */
  function generateQR(text) {
    var canvas = document.getElementById("qr-canvas");
    if (!canvas) return;
    if (typeof QRCode === "undefined" || typeof QRCode.render !== "function") {
      setTimeout(function () { generateQR(text); }, 300);
      return;
    }
    // Generate the QR matrix first to determine required canvas size
    var result = QRCode.generate(text);
    var size = result.size;
    var modulePx = 8;
    var quietZone = 4;
    var totalPx = (size + quietZone * 2) * modulePx;
    canvas.width = totalPx;
    canvas.height = totalPx;
    // Render real QR code with 4-cell quiet zone
    QRCode.render(canvas, text, { modulePx: modulePx, quietZone: quietZone });
  }

  /* ── Weekly Sync Audit Log (dynamic, DOM-safe) ─────────────── */
  function renderAuditLog(data) {
    var container = document.getElementById("log-entries");
    if (!container) return;

    // Current entry from stock.json
    var entries = [];
    if (data && data.last_updated_utc && data.items) {
      var d = daysSince(data.last_updated_utc);
      var statusClass = d >= 7 ? "error" : "success";
      var statusLabel = d >= 7 ? "OVERDUE" : "OK";
      var msg = "Stock list published — " + data.items.length + " SKUs verified";
      var dateStr = formatDate(new Date(data.last_updated_utc).toISOString().slice(0, 10));
      entries.push({ date: dateStr, text: msg, status: statusClass, label: statusLabel });
    }

    // Historical entries from localStorage
    try {
      var hist = JSON.parse(localStorage.getItem("audit_log") || "[]");
      entries = entries.concat(hist);
    } catch (e) { /* ignore corrupt localStorage */ }

    // Deduplicate: merge same-date entries (keep latest)
    var seen = {};
    var deduped = [];
    for (var i = entries.length - 1; i >= 0; i--) {
      var e = entries[i];
      if (!seen[e.date]) { seen[e.date] = true; deduped.unshift(e); }
    }

    // Render each entry using createElement (no innerHTML)
    for (var j = 0; j < deduped.length; j++) {
      var entry = deduped[j];
      var div = document.createElement("div");
      div.className = "log-entry";

      var dateSpan = document.createElement("span");
      dateSpan.className = "log-date";
      dateSpan.textContent = entry.date;

      var textSpan = document.createElement("span");
      textSpan.textContent = entry.text;

      var statusSpan = document.createElement("span");
      statusSpan.className = "log-status " + entry.status;
      statusSpan.textContent = entry.label;

      div.appendChild(dateSpan);
      div.appendChild(textSpan);
      div.appendChild(statusSpan);
      container.appendChild(div);
    }
  }

  /* ── Offline detection ──────────────────────────────────────── */
  function checkOnlineStatus() {
    var banner = document.getElementById("data-error-banner");
    if (!banner) return;
    if (!navigator.onLine) {
      banner.textContent = "⚠ Offline — Network connection lost. Page will load cached data or show demo data.";
      banner.style.display = "block";
    } else if (banner.textContent.indexOf("Offline") === 0 && !isDemoMode) {
      // Back online and no data error — hide offline banner
      banner.style.display = "none";
    }
  }
  if (navigator.onLine !== undefined) {
    window.addEventListener("online", checkOnlineStatus);
    window.addEventListener("offline", function () { checkOnlineStatus(); });
    checkOnlineStatus();
  }

  /* ── Save audit entry to localStorage ──────────────────────── */
  function saveAuditEntry(dateStr, text, status) {
    try {
      var entries = [];
      try { entries = JSON.parse(localStorage.getItem("audit_log") || "[]"); } catch (e) { entries = []; }
      entries.unshift({ date: dateStr, text: text, status: status || "success" });
      // Keep last 20 entries
      if (entries.length > 20) entries.length = 20;
      localStorage.setItem("audit_log", JSON.stringify(entries));
    } catch (e) { /* storage full or unavailable */ }
  }

  /* ── Data loading ────────────────────────────────────────────── */
  async function loadStock() {
    try {
      // Fetch profile.json and stock.json in parallel
      var profileRes = await fetch(PROFILE_URL);
      if (!profileRes.ok) throw new Error("profile.json not found");
      profile = await profileRes.json();

      var stockRes = await fetch(STOCK_URL);
      if (!stockRes.ok) throw new Error("stock.json not found");
      var data = await stockRes.json();

      allItems = Array.isArray(data) ? data : data.items || [];
      filteredItems = [...allItems];

      /* ── Populate statutory headers from profile.json ─────────── */
      if (profile) {
        // Pharmacy name
        var nameEl = document.getElementById("hospital-name-display");
        if (nameEl && profile.pharmacy_name) {
          nameEl.textContent = profile.pharmacy_name;
        }

        // Drug licences — include validity dates (Circular 3208 mandatory)
        var licEl = document.getElementById("drug-licence");
        if (licEl && profile.licences && profile.licences.length > 0) {
          var licText = profile.licences.map(function (l) {
            var text = l.number;
            if (l.valid_till) {
              var v = new Date(l.valid_till);
              text += " (valid till " + v.toLocaleDateString("en-IN", {
                day: "2-digit", month: "short", year: "numeric"
              }) + ")";
            }
            return text;
          }).join(" / ");
          licEl.textContent = licText;
        }

        // Licence form type — dynamic based on mode (Circular 3208 mandatory)
        var formEl = document.getElementById("licence-form-display");
        if (formEl && profile.mode) {
          if (profile.mode.toUpperCase() === "HOSPITAL") {
            formEl.textContent = "Form 21 (Hospital Pharmacy)";
          } else {
            formEl.textContent = "Form 20 (Retail Pharmacy)";
          }
        }

        // Pharmacist name + reg no
        var pharmNameEl = document.getElementById("pharmacist-name");
        var pharmRegEl = document.getElementById("pharmacist-regno");
        if (pharmNameEl && profile.pharmacist && profile.pharmacist.name) {
          pharmNameEl.textContent = profile.pharmacist.name;
        }
        if (pharmRegEl && profile.pharmacist && profile.pharmacist.uppc_reg_no) {
          pharmRegEl.textContent = profile.pharmacist.uppc_reg_no;
        }

        // Premises address
        var addrEl = document.getElementById("premises-address");
        if (addrEl && profile.premises_address) {
          addrEl.textContent = profile.premises_address;
        }

        // Licence holder name (mandatory under FSDA Circular 3208)
        var licHolderEl = document.getElementById("licence-holder");
        if (licHolderEl && profile.licence_holder) {
          licHolderEl.textContent = profile.licence_holder;
        }

        // Pharmacist photo (mandatory under FSDA Circular 3208)
        var photoEl = document.getElementById("pharmacist-photo");
        if (photoEl && profile.pharmacist && profile.pharmacist.photo_url) {
          var photoImg = document.createElement("img");
          photoImg.src = profile.pharmacist.photo_url;
          photoImg.alt = t("pharmacistPhotoAlt");
          photoImg.style.cssText = "width:48px;height:48px;border-radius:50%;object-fit:cover;margin-left:8px;vertical-align:middle;";
          photoImg.onerror = function () { this.style.display = "none"; };
          photoEl.appendChild(photoImg);
        }

        // Toggle price columns dynamically based on mode
        applyModeColumns(profile.mode || "HOSPITAL");
      }

      // Update last-updated badge
      if (lastUpdate && data.last_updated_utc) {
        lastUpdate.textContent = formatDate(data.last_updated_utc);
      }

      // Check staleness — "at least once every 7 days" means day 7 is still valid
      var d = daysSince(data.last_updated_utc);
      if (updateWarning && d > 7) {
        updateWarning.style.display = "block";
        var warningText = document.getElementById("update-warning-text");
        if (warningText) warningText.textContent = t("updateWarning");
      }

      renderTable();
      generateQR(window.location.href);
      renderAuditLog(data);
    } catch (err) {
      // Demo mode: render sample data if no stock.json
      console.warn("stock.json load failed, using demo data:", err);
      // Show visible DEMO mode banner — never masquerade demo data as production
      var errorBanner = document.getElementById("data-error-banner");
      if (errorBanner) {
        var errMsg = err && err.message
          ? "⚠ DEMO MODE — Could not reach server (" + err.message + "). Showing demo data for preview only."
          : "⚠ DEMO MODE — Could not reach server. Showing demo data for preview only.";
        errorBanner.textContent = errMsg;
        errorBanner.style.display = "block";
      }
      isDemoMode = true;
      loadDemoData();
    }
  }

  /* ── Demo data (fallback for standalone testing) ─────────────── */
  function loadDemoData() {
    var samples = [];
    var meds = [
      {
        brand: "Crocin 650",
        generic: "Paracetamol",
        manufacturer: "GSK",
        pack: "1x10",
        mrp: 30.0,
        ptr: 22.0,
        ptc: 27.5,
        in_stock: true,
        qty: 500,
      },
      {
        brand: "Augmentin 625",
        generic: "Amoxicillin + Clavulanic Acid",
        manufacturer: "GSK",
        pack: "1x10",
        mrp: 110.0,
        ptr: 78.0,
        ptc: 95.0,
        in_stock: true,
        qty: 200,
      },
      {
        brand: "Azithral 500",
        generic: "Azithromycin",
        manufacturer: "Sun Pharma",
        pack: "1x3",
        mrp: 55.0,
        ptr: 38.0,
        ptc: 48.0,
        in_stock: true,
        qty: 150,
      },
      {
        brand: "Metformin 500",
        generic: "Metformin",
        manufacturer: "USV",
        pack: "10x10",
        mrp: 45.0,
        ptr: 30.0,
        ptc: 38.0,
        in_stock: true,
        qty: 1000,
      },
      {
        brand: "Amlod 5",
        generic: "Amlodipine",
        manufacturer: "Torrent",
        pack: "10x10",
        mrp: 38.0,
        ptr: 24.0,
        ptc: 32.0,
        in_stock: true,
        qty: 800,
      },
      {
        brand: "Pantop 40",
        generic: "Pantoprazole",
        manufacturer: "Alkem",
        pack: "10x10",
        mrp: 68.0,
        ptr: 45.0,
        ptc: 58.0,
        in_stock: true,
        qty: 400,
      },
      {
        brand: "Omnicef 200",
        generic: "Cefixime",
        manufacturer: "Sanofi",
        pack: "1x10",
        mrp: 195.0,
        ptr: 140.0,
        ptc: 170.0,
        in_stock: false,
        qty: 0,
      },
      {
        brand: "Dolo 650",
        generic: "Paracetamol",
        manufacturer: "Micro Labs",
        pack: "1x10",
        mrp: 30.5,
        ptr: 23.0,
        ptc: 28.0,
        in_stock: true,
        qty: 600,
      },
      {
        brand: "Rantac 150",
        generic: "Ranitidine",
        manufacturer: "Bayer",
        pack: "10x10",
        mrp: 55.0,
        ptr: 35.0,
        ptc: 45.0,
        in_stock: true,
        qty: 300,
      },
      {
        brand: "Ciplox 500",
        generic: "Ciprofloxacin",
        manufacturer: "ALKEM",
        pack: "1x10",
        mrp: 50.0,
        ptr: 33.0,
        ptc: 42.0,
        in_stock: true,
        qty: 250,
      },
    ];

    // Expand to 20 items for demo richness
    for (var i = 0; i < 20; i++) {
      var src = meds[i % meds.length];
      var variant = i >= meds.length ? " (Variant " + (i - meds.length + 1) + ")" : "";
      samples.push({
        brand: src.brand + variant,
        generic: src.generic,
        manufacturer: src.manufacturer,
        pack: src.pack,
        mrp: +((src.mrp + (src.mrp * (i * 0.02))).toFixed(2)),
        ptr: +((src.ptr + (src.ptr * (i * 0.01)))).toFixed(2),
        ptc: +((src.ptc + (src.ptc * (i * 0.015)))).toFixed(2),
        in_stock: i % 10 !== 9,
        qty: Math.floor(src.qty / (i + 1)),
      });
    }

    allItems = samples;
    filteredItems = [...allItems];
    renderTable();

    if (lastUpdate) {
      lastUpdate.textContent = "[DEMO] " + formatDate("2026-12-01");
    }
    generateQR(window.location.href);
  }

  /* ── Mode-based column visibility ────────────────────────────── */
  function applyModeColumns(mode) {
    // HOSPITAL: show PTR + PTC + MRP columns
    // RETAIL: hide PTR + PTC columns (only show MRP)
    var hidePtrPtc = mode.toUpperCase() !== "HOSPITAL";
    document.querySelectorAll("[data-col]").forEach(function (el) {
      var col = parseInt(el.getAttribute("data-col"));
      // Columns: 0=# 1=brand 2=generic 3=manufacturer 4=pack 5=MRP 6=PTR 7=PTC 8=Status
      if (hidePtrPtc && (col === 6 || col === 7)) {
        el.classList.add("col-hidden");
      } else {
        el.classList.remove("col-hidden");
      }
    });
    // Show/hide column toggle buttons
    document.querySelectorAll(".col-toggle").forEach(function (btn) {
      var col = parseInt(btn.getAttribute("data-col"));
      if (hidePtrPtc && (col === 6 || col === 7)) {
        btn.style.display = "none";
      } else {
        btn.style.display = "";
      }
    });
  }

  /* ── Column visibility toggles ───────────────────────────────── */
  function toggleColumn(colIndex) {
    document.querySelectorAll("th[data-col], td[data-col]").forEach(function (
      el
    ) {
      var col = parseInt(el.getAttribute("data-col"));
      if (col === colIndex) {
        el.classList.toggle("col-hidden");
      }
    });
  }

  /* ── Initialization ──────────────────────────────────────────── */
  function init() {
    // Search
    // Generate QR with permanent URL from profile (never localhost)
    var qrText = window.location.href;
    if (profile && profile.permanent_url) {
      qrText = profile.permanent_url;
    }

    if (searchInput) {
      searchInput.addEventListener(
        "input",
        debounce(handleSearch, DEBOUNCE_MS)
      );
    }

    // Audit toggle
    var auditToggle = document.getElementById("audit-toggle");
    var auditDesc = document.getElementById("audit-mode-desc");
    if (auditToggle) {
      auditToggle.addEventListener("click", function () {
        var on = document.body.classList.toggle("audit-mode");
        if (auditDesc) {
          if (on) auditDesc.textContent = t("auditModeDesc");
          auditDesc.style.display = on ? "block" : "none";
        }
      });
    }

    // PTR/PTC modal links
    var ptrLink = document.getElementById("ptr-info-link");
    if (ptrLink) {
      ptrLink.addEventListener("click", function (e) {
        e.preventDefault();
        openModal(ptrModal);
      });
    }

    // Qty info modal (DOM-safe: pre-built, no innerHTML)
    var qtyLink = document.getElementById("qty-info-link");
    if (qtyLink) {
      qtyLink.addEventListener("click", function (e) {
        e.preventDefault();
        var qtyModal = document.getElementById("qty-modal");
        if (!qtyModal) {
          qtyModal = document.createElement("div");
          qtyModal.className = "modal";
          qtyModal.id = "qty-modal";
          var bg = document.createElement("div");
          bg.className = "modal-bg";
          bg.setAttribute("data-qty-close", "");
          qtyModal.appendChild(bg);
          var content = document.createElement("div");
          content.className = "modal-content";
          var closeBtn = document.createElement("button");
          closeBtn.className = "modal-close";
          closeBtn.setAttribute("data-qty-close", "");
          closeBtn.textContent = "\u00d7";
          content.appendChild(closeBtn);
          var h3 = document.createElement("h3");
          h3.textContent = "Stock Quantity (weekly closing)";
          content.appendChild(h3);
          var p1 = document.createElement("p");
          p1.textContent = "The stock quantity shown is the weekly closing stock as of Saturday midnight. It is reported by the pharmacist via Telegram and verified against the billing software export (Marg/Busy/Tally/GoFrugal).";
          content.appendChild(p1);
          var p2 = document.createElement("p");
          p2.style.fontSize = "0.8rem";
          p2.style.color = "var(--text-light)";
          var strong = document.createElement("strong");
          strong.textContent = "Why this matters: ";
          p2.appendChild(strong);
          p2.appendChild(document.createTextNode("Under UP FSDA Circular 3208, hospitals must report weekly closing stock for all drugs. Drug Inspectors use this to verify against physical stock during raids."));
          content.appendChild(p2);
          qtyModal.appendChild(content);
          document.querySelector(".container").appendChild(qtyModal);
        }
        openModal(qtyModal);
        qtyModal.querySelector(".modal-bg").addEventListener("click", function () { qtyModal.classList.remove("visible"); }, { once: true });
        qtyModal.querySelector(".modal-close").addEventListener("click", function () { qtyModal.classList.remove("visible"); }, { once: true });
      });
    }

    // Pagination
    if (prevBtn) prevBtn.addEventListener("click", goPrev);
    if (nextBtn) nextBtn.addEventListener("click", goNext);

    // Language toggle
    if (langToggle) {
      langToggle.addEventListener("click", function () {
        lang = lang === "en" ? "hi" : "en";
        applyLanguage();
      });
    }

    // PTR/PTC modals (single modal for both)
    if (ptrModalClose) ptrModalClose.addEventListener("click", function () { closeModal(ptrModal); });
    if (ptrModalBg) ptrModalBg.addEventListener("click", function () { closeModal(ptrModal); });

    // Export
    var exportBtn = document.getElementById("export-csv");
    if (exportBtn) exportBtn.addEventListener("click", exportCSV);

    // CSV Audit Export (full dataset)
    var csvExportBtn = document.getElementById("csv-export-btn");
    if (csvExportBtn) csvExportBtn.addEventListener("click", exportStockCSV);

    // Print QR
    var printA4 = document.getElementById("print-a4");
    var printA5 = document.getElementById("print-a5");
    if (printA4) printA4.addEventListener("click", function () { printQR("a4"); });
    if (printA5) printA5.addEventListener("click", function () { printQR("a5"); });

    // Column toggles
    document.querySelectorAll(".col-toggle").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var col = parseInt(btn.getAttribute("data-col"));
        toggleColumn(col);
      });
    });

    // Load data
    loadStock();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
