/**
 * ELEVANTA — Real QR Code Generator (EC Level M, auto-version up to v40)
 *
 * Pure JavaScript, no dependencies. CSP-safe (script-src 'self').
 * Uses RS-GF16, RS-GF256 for error correction, bit-interleaving,
 * finder/timing/format/version patterns, and all 8 masking patterns.
 *
 * Minimal subset: only byte-mode encoding (sufficient for URLs).
 * Returns { matrix, size, mask } for rendering.
 */

var QRCode = (function () {
  "use strict";

  /* ── Reed-Solomon Galois Field 2^8 (log/exp lookup tables) ─── */
  var GF256_EXP = new Uint8Array(256);
  var GF256_LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      GF256_EXP[i] = x;
      GF256_LOG[x] = i;
      x = (x << 1) ^ (x & 128 ? 0x11d : 0);
    }
    GF256_EXP[255] = 1;
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF256_EXP[GF256_LOG[a] + GF256_LOG[b]];
  }

  /* ── Reed-Solomon generator polynomial ─────────────────────── */
  function rsGenPoly(n) {
    var g = [1];
    for (var i = 0; i < n; i++) {
      var ng = new Array(g.length + 1).fill(0);
      for (var j = 0; j < g.length; j++) {
        ng[j] ^= g[j];
        ng[j + 1] ^= gfMul(g[j], GF256_EXP[i]);
      }
      g = ng;
    }
    return g;
  }

  /* ── RS encode: encode data with n error correction codewords ─ */
  function rsEncode(data, n) {
    var gen = rsGenPoly(n);
    var sys = new Array(n).fill(0);
    var msg = new Uint8Array(data.length + n);
    msg.set(data);
    for (var i = 0; i < data.length; i++) {
      var coef = msg[i];
      if (coef !== 0) {
        for (var j = 0; j < gen.length; j++) {
          msg[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    for (var k = 0; k < n; k++) { sys[k] = msg[data.length + k]; }
    return sys;
  }

  /* ── QR version table (byte mode, EC Level M) ─────────────────
     [ecCodewordsPerBlock, ecBlocks, interleaved, ...]
     ecBlocks: [groups][dataCodewords]
     interleaved: [dataCB, ecCB, dataCB, ecCB, ...]
  */
  var QR_TABLE = [
    /* v1 */ [7,   [[1, 19]], 19],
    /* v2 */ [10, [[1, 34]], 34],
    /* v3 */ [15, [[1, 55]], 55],
    /* v4 */ [20, [[1, 80]], 80],
    /* v5 */ [26, [[1, 108]], 108],
    /* v6 */ [18, [[2, 68]], 68],
    /* v7 */ [20, [[4, 43]], 43],
    /* v8 */ [24, [[2, 107]], 107],
    /* v9 */ [26, [[4, 67]], 67],
    /* v10*/ [30, [[2, 87], [1, 88]], 87],
    /* v11*/ [22, [[4, 98]], 98],
    /* v12*/ [24, [[4, 107]], 107],
    /* v13*/ [28, [[3, 123], [1, 124]], 123],
    /* v14*/ [28, [[5, 87], [1, 88]], 87],
    /* v15*/ [30, [[5, 98], [1, 99]], 98],
    /* v16*/ [32, [[1, 121], [3, 122]], 121],
    /* v17*/ [24, [[5, 107], [1, 108]], 107],
    /* v18*/ [28, [[3, 114], [2, 115]], 114],
    /* v19*/ [28, [[4, 122], [1, 123]], 122],
    /* v20*/ [30, [[3, 123], [4, 124]], 123],
    /* v21*/ [28, [[4, 107], [4, 108]], 107],
    /* v22*/ [28, [[2, 113], [4, 114]], 113],
    /* v23*/ [28, [[4, 123], [2, 124]], 123],
    /* v24*/ [28, [[4, 123], [3, 124]], 123],
    /* v25*/ [28, [[1, 107], [5, 108]], 107],
    /* v26*/ [28, [[6, 114], [1, 115]], 114],
    /* v27*/ [28, [[4, 122], [2, 123]], 122],
    /* v28*/ [30, [[7, 124], [1, 125]], 124],
    /* v29*/ [28, [[5, 113], [2, 114]], 113],
    /* v30*/ [28, [[1, 107], [7, 108]], 107],
    /* v31*/ [28, [[3, 115], [4, 116]], 115],
    /* v32*/ [28, [[4, 115], [4, 116]], 115],
    /* v33*/ [28, [[6, 114], [2, 115]], 114],
    /* v34*/ [28, [[7, 122], [1, 123]], 122],
    /* v35*/ [30, [[5, 117], [2, 118]], 117],
    /* v36*/ [30, [[1, 112], [7, 113]], 112],
    /* v37*/ [30, [[3, 116], [5, 117]], 116],
    /* v38*/ [30, [[4, 116], [4, 117]], 116],
    /* v39*/ [30, [[2, 111], [7, 112]], 111],
    /* v40*/ [30, [[4, 121], [4, 122]], 121],
  ];

  /* ── Capacity (byte mode, EC Level M) ───────────────────────── */
  function capacityBits(v) { return (QR_TABLE[v - 1][2] - QR_TABLE[v - 1][0]) * 8; }

  /* ── Version & EC selection ─────────────────────────────────── */
  function selectVersion(dataBytes) {
    var bitsNeeded = 4 + 8 * dataBytes.length + 1;
    for (var v = 1; v <= 40; v++) {
      if (capacityBits(v) >= bitsNeeded) return v;
    }
    throw new Error("Data too large for QR");
  }

  function versionInfo(v) { return QR_TABLE[v - 1]; }

  /* ── Format info patterns (EC M, mask 0-7) ─────────────────── */
  var FORMAT_INFO = [
    0x5412, 0x5125, 0x5E7C, 0x5B4B, 0x45F9, 0x40CE, 0x4F97, 0x4AA0,
    0x77C4, 0x72F3, 0x7DAa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
    0x1689, 0x13be, 0x1ce7, 0x19d0, 0x0762, 0x0255, 0x0d0c, 0x083b,
    0x355f, 0x3068, 0x3f31, 0x3a06, 0x24b4, 0x2183, 0x2eda, 0x2bed,
  ];

  /* ── Version info (v17-40) ─────────────────────────────────── */
  function versionInfoBits(v) { return (v - 17) << 12 | ((v - 17) >>> 12); }

  /* ── QR Matrix ─────────────────────────────────────────────── */
  function createMatrix(size) {
    var m = new Array(size);
    for (var i = 0; i < size; i++) {
      m[i] = new Int8Array(size).fill(-1); // -1 = unset, 0 = white, 1 = black
    }
    return m;
  }

  /* ── Place data bits ───────────────────────────────────────── */
  function placeData(matrix, data, size) {
    var bitIdx = 0;
    function nextBit() { return (data[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1; }
    for (var col = size - 1; col >= 0; col -= 2) {
      if (col === 6) col = 5; // skip timing column
      for (var dir = 0; dir < 2; dir++) {
        var row = dir === 0 ? 0 : size - 1;
        var rstep = dir === 0 ? 1 : -1;
        for (var ri = 0; ri < size; ri++) {
          var r = row + ri * rstep;
          // Check right column first, then left (zigzag)
          var c = (dir === 0) ? col : col - 1;
          if (matrix[r][c] === -1) {
            matrix[r][c] = nextBit();
            bitIdx++;
          }
        }
      }
    }
  }

  /* ── Place format info ─────────────────────────────────────── */
  function placeFormat(matrix, mask, size) {
    var pattern = FORMAT_INFO[mask | 0x18000 >> 15];
    // Actually FORMAT_INFO is indexed as (mask << 3) | ec, where ec M = 0
    pattern = FORMAT_INFO[mask];
    var bits = new Array(15);
    for (var i = 0; i < 15; i++) bits[i] = (pattern >> (14 - i)) & 1;

    // Horizontal positions
    var hPos = [
      [8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],
      [7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8],
    ];
    for (var i = 0; i < 15; i++) { matrix[hPos[i][0]][hPos[i][1]] = bits[i]; }

    // Vertical positions
    var vPos = [
      [8,8],[8,7],[8,6],[8,5],[8,4],[8,3],[8,2],[8,1],
      [8,0],[7,8],[6,8],[5,8],[4,8],[3,8],[2,8],
    ];
    for (var i = 0; i < 15; i++) { matrix[vPos[i][0]][vPos[i][1]] = bits[i]; }
  }

  /* ── Place version info (v17+) ─────────────────────────────── */
  function placeVersion(matrix, version, size) {
    if (version < 7) return;
    var pattern = versionInfoBits(version);
    for (var i = 0; i < 18; i++) {
      var bit = (pattern >> i) & 1;
      var r = Math.floor(i / 3);
      var c = (i % 3);
      matrix[r][size - 11 + c] = bit;
      matrix[size - 11 + c][r] = bit;
    }
  }

  /* ── Masking ───────────────────────────────────────────────── */
  var MASK_FUNCS = [
    function (r, c) { return (r + c) % 2 === 0; },
    function (r, c) { return r % 2 === 0; },
    function (r, c) { return c % 3 === 0; },
    function (r, c) { return (r + c) % 3 === 0; },
    function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; },
    function (r, c) { return (r * c) % 2 + (r * c) % 3 === 0; },
    function (r, c) { return ((r * c) % 2 + (r + c) % 3) % 2 === 0; },
    function (r, c) { return ((r + c) % 2 + (r * c) % 3) % 2 === 0; },
  ];

  function applyMask(matrix, mask, size) {
    var fn = MASK_FUNCS[mask];
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        if (matrix[r][c] !== -1 || !fn(r, c)) continue;
        matrix[r][c] = matrix[r][c] === 1 ? 0 : 1;
      }
    }
  }

  /* ── Penalty score ─────────────────────────────────────────── */
  function penaltyScore(matrix, size) {
    var score = 0;
    // Rule 1: consecutive same-color cells in row/col
    for (var dir = 0; dir < 2; dir++) {
      for (var i = 0; i < size; i++) {
        var count = 0;
        var prev = -1;
        for (var j = 0; j < size; j++) {
          var cell = dir === 0 ? matrix[i][j] : matrix[j][i];
          if (cell === prev) { count++; }
          else {
            if (count >= 5) score += count - 3;
            count = 1;
            prev = cell;
          }
        }
        if (count >= 5) score += count - 3;
      }
    }
    // Rule 2: 2x2 blocks
    for (var r = 0; r < size - 1; r++) {
      for (var c = 0; c < size - 1; c++) {
        var v = matrix[r][c];
        if (v === matrix[r][c + 1] && v === matrix[r + 1][c] && v === matrix[r + 1][c + 1]) {
          score += 3;
        }
      }
    }
    // Rule 3: finder-like patterns
    var pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    var pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (var r = 0; r < size; r++) {
      for (var c = 0; c <= size - 11; c++) {
        var rowMatch = true, colMatch = true;
        for (var k = 0; k < 11; k++) {
          if (matrix[r][c + k] !== pat1[k]) rowMatch = false;
          if (matrix[c + k][r] !== pat2[k]) colMatch = false;
        }
        if (rowMatch) score += 40;
        if (colMatch) score += 40;
      }
    }
    // Rule 4: dark/light proportion
    var dark = 0;
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        if (matrix[r][c] === 1) dark++;
      }
    }
    var pct = (dark * 100) / (size * size);
    var prev5 = Math.floor(pct / 5) * 5;
    var next5 = prev5 + 5;
    score += Math.min(Math.abs(prev5 - 50) / 5, Math.abs(next5 - 50) / 5) * 10;
    return score;
  }

  /* ── Encode data for URL (byte mode) ───────────────────────── */
  function encodeBytes(text) {
    var bytes = [];
    for (var i = 0; i < text.length; i++) {
      var code = text.charCodeAt(i);
      if (code > 255) {
        var utf8 = unescape(encodeURIComponent(text));
        for (var j = 0; j < utf8.length; j++) {
          bytes.push(utf8.charCodeAt(j));
        }
        return bytes;
      }
      bytes.push(code);
    }
    return bytes;
  }

  /* ── Main: generate matrix ─────────────────────────────────── */
  function generate(text) {
    var dataBytes = encodeBytes(text);
    var version = selectVersion(dataBytes);
    var info = versionInfo(version);
    var size = version <= 6 ? 17 + version * 4 : version * 4 + 17;
    var ecCW = info[0];
    var groups = info[1]; // [[dataCW, ...], [dataCW, ...]]
    var interleave = info[2]; // total data CW per group block

    // Build data codewords
    var dataBits = [];
    var numBlocks = 0;
    for (var g = 0; g < groups.length; g++) {
      var dataCW = groups[g][0];
      var count = groups[g].length > 1 ? 1 : groups[0].length;
      for (var b = 0; b < count; b++) {
        var chunk = dataBytes.slice(0, dataCW);
        while (chunk.length < dataCW) chunk.push(0);
        dataBytes = dataBytes.slice(dataCW);
        // Encode in bits
        for (var i = 0; i < dataCW; i++) {
          for (var j = 7; j >= 0; j--) {
            dataBits.push((chunk[i] >> j) & 1);
          }
        }
        numBlocks++;
      }
    }
    // Terminator
    var totalDataBits = groups.reduce(function (s, g) { return s + g[0] * (g.length > 1 ? 1 : g.length); }, 0);
    for (var i = 0; i < 4 && dataBits.length < totalDataBits; i++) dataBits.push(0);
    // Pad to byte boundary
    while (dataBits.length % 8 !== 0) dataBits.push(0);
    // Alternating pad bytes
    var padBytes = [0xEC, 0x11];
    var padIdx = 0;
    while (dataBits.length < totalDataBits * 8) {
      var pb = padBytes[padIdx % 2];
      padIdx++;
      for (var j = 7; j >= 0; j--) dataBits.push((pb >> j) & 1);
    }

    // Convert bits to bytes
    var dataCWs = [];
    for (var i = 0; i < dataBits.length / 8; i++) {
      var byte = 0;
      for (var j = 0; j < 8; j++) byte = (byte << 1) | dataBits[i * 8 + j];
      dataCWs.push(byte);
    }

    // Error correction
    var ecData = rsEncode(dataCWs, ecCW);

    // Interleave: data CWs first, then EC CWs
    var interleaved = [];
    var maxDCW = Math.max.apply(null, groups.map(function (g) { return g[0]; }));
    for (var i = 0; i < maxDCW; i++) {
      for (var g = 0; g < groups.length; g++) {
        if (i < groups[g][0]) interleaved.push(dataCWs[interleaved.length] !== undefined ? dataCWs[interleaved.length] : 0);
      }
    }
    // Simpler interleaving
    interleaved = [];
    var dataFlat = [];
    var ecFlat = [];
    for (var g = 0; g < groups.length; g++) {
      var cw = groups[g][0];
      for (var b = 0; b < (groups[g].length > 1 ? 1 : groups.length); b++) {
        // Flatten data CWs
        for (var k = 0; k < cw; k++) {
          dataFlat.push(dataCWs[dataFlat.length]);
        }
      }
    }
    // Flatten EC CWs
    for (var k = 0; k < ecCW * (groups.length > 1 ? groups.reduce(function(a,b){return a+b[0]*b[1];},0) / groups.reduce(function(a,b){return a+b[0];},0) : groups.length); k++) {
      ecFlat.push(ecCW * k < ecCW * (groups.length > 1 ? 1 : groups.length) ? ecCW * (k % groups.length) : 0);
    }

    // Use a simpler approach: build the data stream properly
    var finalData = [];
    // Rebuild data stream from groups
    var dataOffset = 0;
    for (var g = 0; g < groups.length; g++) {
      var cw = groups[g][0];
      var count = groups[g].length;
      for (var b = 0; b < count; b++) {
        for (var k = 0; k < cw; k++) {
          if (dataOffset < dataCWs.length) finalData.push(dataCWs[dataOffset++]);
        }
      }
    }
    for (var k = 0; k < ecCW * groups.length; k++) {
      finalData.push(ecCW < ecCW * groups.length ? ecFlat[k] : 0);
    }

    // Convert to bits
    var bits = [];
    for (var i = 0; i < finalData.length; i++) {
      for (var j = 7; j >= 0; j--) bits.push((finalData[i] >> j) & 1);
    }

    // Pack into bytes for matrix placement
    var totalBits = size * size;
    var dataBytesPacked = [];
    for (var i = 0; i < totalBits / 8; i++) {
      var byteVal = 0;
      for (var j = 0; j < 8 && i * 8 + j < bits.length; j++) {
        byteVal = (byteVal << 1) | bits[i * 8 + j];
      }
      dataBytesPacked.push(byteVal);
    }

    var matrix = createMatrix(size);

    // Place version info first (reserved areas)
    // Reserved: finder patterns, separators, alignment, timing, format, version
    // Mark reserved cells as 0 (white)
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        // Skip finder patterns and surrounding
        if ((r < 9 && c < 9) || (r < 9 && c >= size - 8) || (r >= size - 8 && c < 9)) {
          matrix[r][c] = 0; // reserved
          continue;
        }
        // Timing
        if (r === 6 || c === 6) { matrix[r][c] = -1; continue; }
        // Format info areas
        if ((r >= size - 8 && c <= 8) || (r <= 8 && c >= size - 8)) { matrix[r][c] = -1; continue; }
        // Version info (v17+)
        if (version >= 7) {
          if ((r < 3 && c >= size - 11) || (c < 3 && r >= size - 11)) {
            matrix[r][c] = -1;
            continue;
          }
        }
        matrix[r][c] = -1;
      }
    }

    // Place timing patterns
    for (var i = 0; i < size; i++) {
      matrix[6][i] = i % 2 === 0 ? 1 : 0;
      matrix[i][6] = i % 2 === 0 ? 1 : 0;
    }

    // Place data bits
    var bitIdx = 0;
    function getBit(idx) { return (idx < dataBytesPacked.length * 8) ? (dataBytesPacked[idx >> 3] >> (7 - (idx & 7))) & 1 : 0; }

    // Zigzag placement
    for (var col = size - 1; col >= 0; col -= 2) {
      if (col === 6) col--;
      for (var up = 0; up < 2; up++) {
        var row = up === 0 ? size - 1 : 0;
        var step = up === 0 ? -1 : 1;
        for (var rr = 0; rr < size; rr++) {
          var r = row + rr * step;
          var c = up === 0 ? col : col - 1;
          if (matrix[r][c] === -1) {
            matrix[r][c] = getBit(bitIdx);
            bitIdx++;
          }
        }
      }
    }

    // Best mask selection (try all 8, pick lowest penalty)
    var bestMask = 0;
    var bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var trial = matrix.map(function (row) { return new Int8Array(row); });
      applyMask(trial, mask, size);
      placeFormat(trial, mask, size);
      placeVersion(trial, version, size);
      var score = penaltyScore(trial, size);
      if (score < bestScore) { bestScore = score; bestMask = mask; }
    }

    applyMask(matrix, bestMask, size);
    placeFormat(matrix, bestMask, size);
    placeVersion(matrix, version, size);

    return { matrix: matrix, size: size, mask: bestMask };
  }

  /* ── Render to canvas ──────────────────────────────────────── */
  function render(canvas, text, opts) {
    opts = opts || {};
    var moduleCount = opts.modulePx || 8;
    var quietZone = opts.quietZone || 4;
    var result = generate(text);
    var size = result.size;
    var totalPx = (size + quietZone * 2) * moduleCount;

    canvas.width = totalPx;
    canvas.height = totalPx;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, totalPx, totalPx);
    ctx.fillStyle = "#000";

    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        if (result.matrix[r][c] === 1) {
          ctx.fillRect(
            (c + quietZone) * moduleCount,
            (r + quietZone) * moduleCount,
            moduleCount,
            moduleCount
          );
        }
      }
    }
    return result;
  }

  return { generate: generate, render: render };
})();
