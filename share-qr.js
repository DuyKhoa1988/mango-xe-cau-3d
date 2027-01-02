/* Self-contained Share Link + Offline QR Code Modal for DuyKhoa1988 web games.
 * Zero external dependencies — generates crisp ISO/IEC 18004 QR SVG locally.
 */
(function () {
  'use strict';

  const currentScript = document.currentScript;
  const fallbackUrl = (currentScript && currentScript.getAttribute('data-share-url')) || '';

  // ---------------------------------------------------------------------------
  // Minimal ISO/IEC 18004 QR Code Generator (Byte mode, ECC Level M, Ver 1-10)
  // ---------------------------------------------------------------------------
  const ECC_M_SPEC = [
    null,
    // [totalDataCodewords, eccPerBlock, numBlocksGroup1, dataPerBlockG1, numBlocksG2, dataPerBlockG2]
    [16, 10, 1, 16, 0, 0],   // V1 (21x21)
    [28, 16, 1, 28, 0, 0],   // V2 (25x25)
    [44, 26, 1, 44, 0, 0],   // V3 (29x29)
    [64, 18, 2, 32, 0, 0],   // V4 (33x33)
    [86, 24, 2, 43, 0, 0],   // V5 (37x37)
    [108, 16, 4, 27, 0, 0],  // V6 (41x41)
    [124, 18, 4, 31, 0, 0],  // V7 (45x45)
    [154, 22, 2, 38, 2, 39], // V8 (49x49)
    [182, 22, 3, 36, 2, 37], // V9 (53x53)
    [216, 26, 4, 43, 1, 44], // V10 (57x57)
  ];

  const ALIGN_POS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
  ];

  const VERSION_INFO = {
    7: 0x07c94,
    8: 0x085bc,
    9: 0x09a99,
    10: 0x0a4d3,
  };

  function gfMul(a, b) {
    let r = 0;
    for (let i = 7; i >= 0; i--) {
      r = (r << 1) ^ ((r >>> 7) * 0x11d);
      if ((b >>> i) & 1) r ^= a;
    }
    return r & 0xff;
  }

  function rsGenerator(degree) {
    let poly = new Uint8Array(degree);
    poly[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        poly[j] = gfMul(poly[j], root);
        if (j + 1 < degree) poly[j] ^= poly[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return poly;
  }

  function rsRemainder(data, eccLen) {
    const gen = rsGenerator(eccLen);
    const rem = new Uint8Array(eccLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      for (let j = 0; j < eccLen - 1; j++) rem[j] = rem[j + 1];
      rem[eccLen - 1] = 0;
      for (let j = 0; j < eccLen; j++) rem[j] ^= gfMul(gen[j], factor);
    }
    return rem;
  }

  function encodeQrMatrix(text) {
    const bytes = new TextEncoder().encode(text);
    let version = 1;
    while (version < ECC_M_SPEC.length) {
      const cap = ECC_M_SPEC[version][0];
      const headerBytes = version <= 9 ? 2 : 3; // 4-bit mode + (8 or 16)-bit count
      if (bytes.length + headerBytes <= cap) break;
      version++;
    }
    if (version >= ECC_M_SPEC.length) {
      throw new Error('URL quá dài để tạo mã QR');
    }

    const [totalData, eccLen, b1, d1, b2, d2] = ECC_M_SPEC[version];
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    // Byte mode indicator (0100) + byte count + payload
    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    // Terminator + byte alignment + pad codewords
    const capacityBits = totalData * 8;
    const term = Math.min(4, capacityBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);
    let padToggle = 0;
    while (bits.length < capacityBits) {
      pushBits(padToggle ? 0x11 : 0xec, 8);
      padToggle ^= 1;
    }

    const dataCodewords = new Uint8Array(totalData);
    for (let i = 0; i < totalData; i++) {
      let b = 0;
      for (let k = 0; k < 8; k++) b = (b << 1) | bits[i * 8 + k];
      dataCodewords[i] = b;
    }

    // Split into RS blocks & interleave
    const dataBlocks = [];
    const eccBlocks = [];
    let offset = 0;
    for (let i = 0; i < b1; i++) {
      const slice = dataCodewords.slice(offset, offset + d1);
      offset += d1;
      dataBlocks.push(slice);
      eccBlocks.push(rsRemainder(slice, eccLen));
    }
    for (let i = 0; i < b2; i++) {
      const slice = dataCodewords.slice(offset, offset + d2);
      offset += d2;
      dataBlocks.push(slice);
      eccBlocks.push(rsRemainder(slice, eccLen));
    }

    const finalBytes = [];
    const maxDataLen = Math.max(d1, d2);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) finalBytes.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < eccLen; i++) {
      for (let b = 0; b < eccBlocks.length; b++) {
        finalBytes.push(eccBlocks[b][i]);
      }
    }

    const size = version * 4 + 17;
    const mod = Array.from({ length: size }, () => new Uint8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mod[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    };

    // Finder patterns + separators
    const drawFinder = (cr, cc) => {
      for (let dr = -4; dr <= 4; dr++) {
        for (let dc = -4; dc <= 4; dc++) {
          const d = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, d !== 2 && d !== 4);
        }
      }
    };
    drawFinder(3, 3);
    drawFinder(3, size - 4);
    drawFinder(size - 4, 3);

    // Timing patterns
    for (let i = 0; i < size; i++) {
      if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
      if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
    }

    // Alignment patterns
    const aligns = ALIGN_POS[version];
    for (let i = 0; i < aligns.length; i++) {
      for (let j = 0; j < aligns.length; j++) {
        const isCorner =
          (i === 0 && j === 0) ||
          (i === 0 && j === aligns.length - 1) ||
          (i === aligns.length - 1 && j === 0);
        if (isCorner) continue;
        const ar = aligns[i];
        const ac = aligns[j];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const d = Math.max(Math.abs(dr), Math.abs(dc));
            setFunc(ar + dr, ac + dc, d !== 1);
          }
        }
      }
    }

    // Reserve format information areas + dark module
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        setFunc(8, i, false);
        setFunc(i, 8, false);
      }
    }
    for (let i = 0; i < 8; i++) {
      setFunc(8, size - 1 - i, false);
      setFunc(size - 1 - i, 8, false);
    }
    setFunc(size - 8, 8, true); // Dark module

    // Version info for V7+
    if (version >= 7) {
      const vbits = VERSION_INFO[version];
      for (let i = 0; i < 18; i++) {
        const bit = ((vbits >>> i) & 1) === 1;
        const a = Math.floor(i / 3);
        const b = size - 11 + (i % 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    // Place data bits in upward/downward zig-zag columns
    let bitIdx = 0;
    const totalBits = finalBytes.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const upward = ((right + 1) & 2) === 0;
      for (let vert = 0; vert < size; vert++) {
        const r = upward ? size - 1 - vert : vert;
        for (let k = 0; k < 2; k++) {
          const c = right - k;
          if (!isFunc[r][c]) {
            let dark = false;
            if (bitIdx < totalBits) {
              dark = ((finalBytes[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
              bitIdx++;
            }
            mod[r][c] = dark ? 1 : 0;
          }
        }
      }
    }

    // Mask evaluation (choose lowest penalty among masks 0..7)
    const maskCond = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (_r, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
    ];

    const writeFormat = (grid, maskId) => {
      // ECC Level M = 00
      const data = (0b00 << 3) | maskId;
      let rem = data;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const fmt = ((data << 10) | rem) ^ 0x5412;
      for (let i = 0; i <= 5; i++) grid[8][i] = (fmt >>> (14 - i)) & 1;
      grid[8][7] = (fmt >>> 8) & 1;
      grid[8][8] = (fmt >>> 7) & 1;
      grid[7][8] = (fmt >>> 6) & 1;
      for (let i = 9; i < 15; i++) grid[14 - i][8] = (fmt >>> (14 - i)) & 1;
      for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = (fmt >>> i) & 1;
      for (let i = 0; i < 7; i++) grid[size - 1 - i][8] = (fmt >>> (14 - i)) & 1;
      grid[size - 8][8] = 1;
    };

    const scoreGrid = (grid) => {
      let penalty = 0;
      for (let r = 0; r < size; r++) {
        let run = 1;
        for (let c = 1; c < size; c++) {
          if (grid[r][c] === grid[r][c - 1]) {
            run++;
            if (run === 5) penalty += 3;
            else if (run > 5) penalty += 1;
          } else run = 1;
        }
      }
      for (let c = 0; c < size; c++) {
        let run = 1;
        for (let r = 1; r < size; r++) {
          if (grid[r][c] === grid[r - 1][c]) {
            run++;
            if (run === 5) penalty += 3;
            else if (run > 5) penalty += 1;
          } else run = 1;
        }
      }
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const v = grid[r][c];
          if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
            penalty += 3;
          }
        }
      }
      let dark = 0;
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark += grid[r][c];
      const k = Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size));
      penalty += k * 10;
      return penalty;
    };

    let bestMask = 0;
    let bestScore = Infinity;
    let bestGrid = null;

    for (let m = 0; m < 8; m++) {
      const g = mod.map((row) => row.slice());
      const fn = maskCond[m];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && fn(r, c)) g[r][c] ^= 1;
        }
      }
      writeFormat(g, m);
      const sc = scoreGrid(g);
      if (sc < bestScore) {
        bestScore = sc;
        bestMask = m;
        bestGrid = g;
      }
    }

    return { size, grid: bestGrid, version, mask: bestMask };
  }

  function buildQrSvg(url) {
    const { size, grid } = encodeQrMatrix(url);
    const border = 4;
    const total = size + border * 2;
    const parts = [];
    for (let r = 0; r < size; r++) {
      let c = 0;
      while (c < size) {
        if (grid[r][c]) {
          const start = c;
          while (c < size && grid[r][c]) c++;
          parts.push(`M${start + border},${r + border}h${c - start}v1h-${c - start}z`);
        } else {
          c++;
        }
      }
    }
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" ` +
      `shape-rendering="crispEdges" role="img" aria-label="Mã QR chia sẻ game">` +
      `<rect width="100%" height="100%" fill="#ffffff"/>` +
      `<path d="${parts.join('')}" fill="#0f172a"/>` +
      `</svg>`
    );
  }

  // Expose generator for quick unit verification if needed
  window.__MangoShareQR = { encodeQrMatrix, buildQrSvg };

  function getShareUrl() {
    const loc = window.location;
    const isLocal =
      loc.protocol === 'file:' ||
      loc.hostname === 'localhost' ||
      loc.hostname === '127.0.0.1' ||
      loc.hostname === '';
    if (isLocal && fallbackUrl) return fallbackUrl;
    return `${loc.origin}${loc.pathname}`;
  }

  function injectStyles() {
    if (document.getElementById('mango-share-qr-styles')) return;
    const style = document.createElement('style');
    style.id = 'mango-share-qr-styles';
    style.textContent = `
      .mango-share-overlay {
        position: fixed;
        inset: 0;
        z-index: 99999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
          max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
        background: rgba(15, 23, 42, 0.62);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        font-family: 'Nunito', system-ui, -apple-system, sans-serif;
        touch-action: manipulation;
      }
      .mango-share-overlay[hidden] {
        display: none !important;
      }
      .mango-share-card {
        position: relative;
        width: min(360px, 94vw);
        max-height: 92vh;
        overflow-y: auto;
        background: #ffffff;
        color: #0f172a;
        border-radius: 26px;
        padding: 20px 20px 18px;
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.35), 0 0 0 3px rgba(251, 191, 36, 0.45);
        text-align: center;
        box-sizing: border-box;
      }
      .mango-share-close {
        position: absolute;
        top: 12px;
        right: 12px;
        width: 36px;
        height: 36px;
        border: none;
        border-radius: 50%;
        background: #f1f5f9;
        color: #334155;
        font-size: 18px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .mango-share-close:active {
        transform: scale(0.92);
      }
      .mango-share-title {
        margin: 0 30px 4px;
        font-size: 19px;
        font-weight: 900;
        color: #0f172a;
      }
      .mango-share-sub {
        margin: 0 0 12px;
        font-size: 13px;
        font-weight: 700;
        color: #64748b;
      }
      .mango-share-qr-box {
        width: min(220px, 58vw);
        height: min(220px, 58vw);
        margin: 0 auto 12px;
        padding: 10px;
        background: #ffffff;
        border-radius: 18px;
        border: 2px solid #e2e8f0;
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.08);
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
      }
      .mango-share-qr-box svg {
        width: 100%;
        height: 100%;
        display: block;
      }
      .mango-share-url {
        width: 100%;
        padding: 9px 12px;
        margin-bottom: 12px;
        border-radius: 12px;
        border: 1.5px solid #cbd5e1;
        background: #f8fafc;
        color: #0369a1;
        font-size: 12.5px;
        font-weight: 800;
        text-align: center;
        box-sizing: border-box;
        user-select: all;
        -webkit-user-select: all;
      }
      .mango-share-actions {
        display: flex;
        gap: 10px;
        justify-content: center;
      }
      .mango-share-btn {
        flex: 1;
        padding: 11px 14px;
        border: none;
        border-radius: 14px;
        font-family: inherit;
        font-size: 14px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        transition: transform 0.12s ease, background 0.15s ease;
      }
      .mango-share-btn:active {
        transform: scale(0.96);
      }
      .mango-share-btn-copy {
        background: linear-gradient(135deg, #f59e0b, #ea580c);
        color: #ffffff;
        box-shadow: 0 4px 12px rgba(234, 88, 12, 0.3);
      }
      .mango-share-btn-copy.is-copied {
        background: linear-gradient(135deg, #10b981, #059669);
        box-shadow: 0 4px 12px rgba(5, 150, 105, 0.3);
      }
      .mango-share-btn-native {
        background: linear-gradient(135deg, #0ea5e9, #2563eb);
        color: #ffffff;
        box-shadow: 0 4px 12px rgba(37, 99, 235, 0.28);
      }
    `;
    document.head.appendChild(style);
  }

  function initShareModal() {
    injectStyles();

    const overlay = document.createElement('div');
    overlay.id = 'mango-share-modal';
    overlay.className = 'mango-share-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Chia sẻ link game và mã QR');
    overlay.hidden = true;

    overlay.innerHTML = `
      <div class="mango-share-card">
        <button type="button" class="mango-share-close" aria-label="Đóng">✕</button>
        <h2 class="mango-share-title">📱 Chia sẻ game</h2>
        <p class="mango-share-sub">Dùng camera máy khác quét mã QR để chơi ngay!</p>
        <div class="mango-share-qr-box" id="mango-share-qr"></div>
        <input type="text" class="mango-share-url" id="mango-share-url" readonly aria-label="Đường dẫn game" />
        <div class="mango-share-actions">
          <button type="button" class="mango-share-btn mango-share-btn-copy" id="mango-share-copy">
            <span>📋</span><span>Sao chép link</span>
          </button>
          <button type="button" class="mango-share-btn mango-share-btn-native" id="mango-share-native" hidden>
            <span>📤</span><span>Gửi ngay</span>
          </button>
        </div>
      </div>
    `;

    // Prevent clicks/touches inside modal from leaking to underlying game canvas
    ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => {
      overlay.addEventListener(ev, (e) => e.stopPropagation());
    });

    document.body.appendChild(overlay);

    const qrBox = overlay.querySelector('#mango-share-qr');
    const urlInput = overlay.querySelector('#mango-share-url');
    const btnCopy = overlay.querySelector('#mango-share-copy');
    const btnNative = overlay.querySelector('#mango-share-native');
    const btnClose = overlay.querySelector('.mango-share-close');

    if (navigator.share) {
      btnNative.hidden = false;
    }

    let copyTimer = null;

    function openModal() {
      const url = getShareUrl();
      urlInput.value = url;
      try {
        qrBox.innerHTML = buildQrSvg(url);
      } catch (_err) {
        qrBox.textContent = 'Không thể tạo mã QR';
      }
      btnCopy.classList.remove('is-copied');
      btnCopy.innerHTML = '<span>📋</span><span>Sao chép link</span>';
      overlay.hidden = false;
    }

    function closeModal() {
      overlay.hidden = true;
    }

    btnClose.addEventListener('click', closeModal);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !overlay.hidden) closeModal();
    });

    urlInput.addEventListener('click', () => {
      urlInput.select();
    });

    btnCopy.addEventListener('click', async () => {
      const url = urlInput.value;
      let ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(url);
          ok = true;
        }
      } catch (_e) {
        ok = false;
      }
      if (!ok) {
        urlInput.focus();
        urlInput.select();
        try {
          ok = document.execCommand('copy');
        } catch (_e) {
          ok = false;
        }
      }
      btnCopy.classList.add('is-copied');
      btnCopy.innerHTML = ok
        ? '<span>✅</span><span>Đã sao chép!</span>'
        : '<span>👆</span><span>Bấm giữ để chép</span>';
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        btnCopy.classList.remove('is-copied');
        btnCopy.innerHTML = '<span>📋</span><span>Sao chép link</span>';
      }, 2200);
    });

    btnNative.addEventListener('click', async () => {
      if (!navigator.share) return;
      try {
        await navigator.share({
          title: document.title || 'Game Bé Mango',
          text: `Chơi ${document.title || 'Game Bé Mango'} nè!`,
          url: urlInput.value,
        });
      } catch (_e) {
        // User cancelled share sheet
      }
    });

    // Bind to any #btn-share or [data-share-trigger] in the page
    const triggers = document.querySelectorAll('#btn-share, [data-share-trigger]');
    triggers.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openModal();
      });
    });

    window.__MangoShareQR.open = openModal;
    window.__MangoShareQR.close = closeModal;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initShareModal);
  } else {
    initShareModal();
  }
})();
