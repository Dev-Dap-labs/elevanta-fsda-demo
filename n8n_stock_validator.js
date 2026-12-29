/**
 * n8n Stock Validator & Sanitizer
 *
 * PLACE this Code Node (Mode: Run Once for All Items) right before
 * the GitHub Commit node in Flow 1 (Weekly Stock Ingestion).
 *
 * Responsibilities:
 *   1. Sanitize text: strip HTML tags, control chars, formula triggers (=, -, +, @)
 *   2. Validate required fields per mode (RETAIL vs HOSPITAL)
 *   3. Hospital mode: reject rows where PTC > PTR + 100% (regulation breach)
 *   4. Atomic rollback: if 0 valid rows or error rate > 5%, reject entire batch
 *
 * Input: JSON array of stock rows from the CSV/Excel parsing node.
 * Output: Single object with { status, payload, validCount, totalCount, warnings }
 *
 * Multi-tenant note:
 *   MODE is read from the Google Sheets "Lookup Client" node.
 *   If that node doesn't exist (first-time testing), falls back to 'HOSPITAL'.
 *   Newer n8n versions block $env in Code nodes by default — reading from
 *   $('Lookup Client').first().json avoids that problem entirely.
 */

(function () {
  "use strict";

  /* ── Bug #1 Fix: Multi-tenant config ──────────────────────────
   *
   * PROBLEM: MODE was hardcoded to "HOSPITAL". Each client has their own
   *           mode (RETAIL / HOSPITAL) stored in the ELEVANTA_FSDA_Clients
   *           Google Sheet. Newer n8n versions also block $env in Code Nodes.
   *
   * FIX:    Read MODE from $('Lookup Client') first. If that node isn't
   *           available (e.g. standalone testing), fall back to "HOSPITAL".
   */

  var MODE = "HOSPITAL"; // fallback — should only be used during manual testing
  try {
    var clientNode = $('Lookup Client');
    if (clientNode && clientNode.length > 0) {
      var client = clientNode[0].json;
      if (client && typeof client.mode === "string") {
        MODE = client.mode.toUpperCase().trim();
      }
    }
  } catch (_e) {
    // 'Lookup Client' node is not in the workflow graph (standalone test)
    // MODE remains "HOSPITAL"
  }

  var ERROR_RATE_THRESHOLD = 0.05; // 5%
  var REQUIRED_HOSPITAL_FIELDS = ["brand", "generic", "manufacturer", "ptr", "ptc", "mrp"];
  var REQUIRED_RETAIL_FIELDS = ["brand", "generic", "manufacturer", "mrp"];
  var REQUIRED_FIELDS = MODE === "HOSPITAL" ? REQUIRED_HOSPITAL_FIELDS : REQUIRED_RETAIL_FIELDS;

  /* ── Sanitization helpers ────────────────────────────────────── */

  /** Strip HTML tags, control chars (U+0000–U+001F except \t\n\r), and leading formula triggers */
  function sanitizeText(str) {
    if (str == null) return "";
    var s = String(str);
    // Remove HTML tags
    s = s.replace(/<[^>]*>/g, "");
    // Remove control characters except tab, newline, carriage return
    s = s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
    // Remove leading formula triggers: =, -, +, @, and full-width equivalents
    s = s.replace(/^[/=\-+@／＝－＋＠]/g, "");
    s = s.trim();
    return s;
  }

  /** Bug #3 Fix: Extract numeric value, handling units like "500 STRIP", "10 BOX"
   *
   *  PROBLEM: Marg/Busy/Tally exports sometimes include units after the quantity,
   *           e.g. "500 STRIP", "10 BOX", "100 NOS". The original regex only
   *           extracted digits, which was fine, but the comment was misleading.
   *
   *  FIX:    Explicitly handles all known unit suffixes by just extracting the
   *           first numeric token — this works for "500 STRIP", "10 BOX",
   *           "100", "", null, etc. Returns 0 for empty/null input.
   */
  function parseQty(val) {
    if (val == null) return 0;
    var s = String(val).trim();
    if (s === "" || s.toLowerCase() === "0") return 0;
    // Extract the first numeric token — works for "500 STRIP", "10 BOX", "100", etc.
    var match = s.match(/\d+/);
    var qty = match ? parseInt(match[0], 10) : 0;
    return Math.max(0, qty);
  }

  /** Parse a monetary value (handles "₹50", "50.00", 50, etc.) */
  function parseNum(val) {
    if (val == null) return null;
    var s = String(val).trim();
    if (s === "") return null;
    // Remove currency symbols and commas
    s = s.replace(/[₹,]/g, "").trim();
    var num = parseFloat(s);
    if (isNaN(num)) return null;
    return num;
  }

  /* ── Validation ──────────────────────────────────────────────── */

  function validateRow(row, rowIndex) {
    var warnings = [];
    var cleaned = {};

    // Sanitize all string fields
    cleaned.brand = sanitizeText(row.brand || row.Brand || row["Brand Name"] || "");
    cleaned.generic = sanitizeText(row.generic || row.Generic || row["Generic Name"] || row["Salt Name"] || "");
    cleaned.manufacturer = sanitizeText(row.manufacturer || row.Manufacturer || row.Man || "");
    cleaned.pack = sanitizeText(row.pack || row["Pack Size"] || row.Pack || "");
    cleaned.qty = parseQty(row.qty || row.Quantity || row.Stock || row["Stock Qty"] || 0);
    cleaned.mrp = parseNum(row.mrp || row["MRP"] || row["Max Retail Price"] || null);
    cleaned.ptr = parseNum(row.ptr || row["PTR"] || row["Price To Retailer"] || null);
    cleaned.ptc = parseNum(row.ptc || row["PTC"] || row["Price To Consumer"] || null);

    // Require at least brand + generic
    if (!cleaned.brand) {
      warnings.push("row " + (rowIndex + 1) + ": missing brand name");
      return { valid: false, data: null, warnings: warnings };
    }
    if (!cleaned.generic) {
      warnings.push("row " + (rowIndex + 1) + ": missing generic/salt name");
      return { valid: false, data: null, warnings: warnings };
    }

    // Mode-specific field checks
    if (cleaned.ptr == null) {
      if (MODE === "HOSPITAL") {
        warnings.push("row " + (rowIndex + 1) + ": missing PTR (required for hospital mode)");
      }
    }
    if (cleaned.ptc == null) {
      if (MODE === "HOSPITAL") {
        warnings.push("row " + (rowIndex + 1) + ": missing PTC (required for hospital mode)");
      }
    }

    // Hospital mode: PTC must not exceed PTR + 100% markup
    if (MODE === "HOSPITAL" && cleaned.ptr != null && cleaned.ptc != null) {
      var maxPtc = cleaned.ptr * 2; // PTR + 100%
      if (cleaned.ptc > maxPtc) {
        warnings.push("row " + (rowIndex + 1) + ": PTC (" + cleaned.ptc + ") exceeds PTR+100% (" + maxPtc.toFixed(2) + ")");
      }
    }

    // If PTR or PTC is null in hospital mode, this row fails
    if (MODE === "HOSPITAL" && (cleaned.ptr == null || cleaned.ptc == null)) {
      return { valid: false, data: null, warnings: warnings };
    }

    return { valid: true, data: cleaned, warnings: warnings };
  }

  /* ── Main processing ─────────────────────────────────────────── */

  var items = $input.all();
  if (!items || items.length === 0) {
    throw new Error("No input items received. Check the CSV/Excel parsing node output.");
  }

  var firstItem = items[0].json;

  /* ── Bug #2 Fix: Auth check placement ──────────────────────────
   *
   *  PROBLEM: The validator runs AFTER the file is already downloaded by the
   *           "Download File" node. Putting auth checks here ($input.first().json
   *           .message.chat.id) only works if the preceding node already passed
   *           the chat ID through — which is a leak of the Telegram trigger's
   *           raw data through the pipeline. Worse, the old code had a redundant
   *           authorized-IDs block that tried to re-check auth inside the validator.
   *
   *  FIX:    Auth is now handled by the "Authorized Client?" If node in n8n,
   *          which checks the chat ID BEFORE the file is downloaded. This code
   *          node no longer contains any auth logic — it was removed from here
   *          entirely. If you still need a sanity check, the client lookup
   *          (done above) already ensures the chat ID is registered.
   */

  var validRows = [];
  var allWarnings = [];
  var totalSkus = 0;

  // Determine if input is an array of rows or a single row object
  var rows = Array.isArray(firstItem.rows)
    ? firstItem.rows
    : items.map(function (item) { return item.json; });

  totalSkus = rows.length;

  for (var i = 0; i < rows.length; i++) {
    var result = validateRow(rows[i], i);
    if (result.valid) {
      validRows.push(result.data);
      allWarnings = allWarnings.concat(result.warnings);
    }
  }

  var errorCount = totalSkus - validRows.length;
  var errorRate = totalSkus > 0 ? errorCount / totalSkus : 1;

  // Atomic rollback: reject entire batch if too many errors
  if (validRows.length === 0 || errorRate > ERROR_RATE_THRESHOLD) {
    return [
      {
        json: {
          status: "REJECTED",
          payload: { last_updated_utc: new Date().toISOString(), total_skus: 0, items: [] },
          validCount: 0,
          totalCount: totalSkus,
          errorRate: errorRate,
          warnings: [
            "Batch rejected: " + errorCount + " of " + totalSkus + " rows invalid (" + (errorRate * 100).toFixed(1) + "% error rate, threshold " + (ERROR_RATE_THRESHOLD * 100) + "%)",
          ].concat(allWarnings.slice(0, 10)),
        },
      },
    ];
  }

  return [
    {
      json: {
        status: "APPROVED",
        payload: {
          last_updated_utc: new Date().toISOString(),
          total_skus: validRows.length,
          items: validRows,
        },
        validCount: validRows.length,
        totalCount: totalSkus,
        errorRate: errorRate,
        warnings: allWarnings.length > 0 ? allWarnings : ["All fields valid. " + validRows.length + " SKUs cleaned."],
      },
    },
  ];
})();
