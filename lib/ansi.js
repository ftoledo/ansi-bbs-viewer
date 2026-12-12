/* ANSI/BBS interpreter (ANSI.SYS-style subset) + canvas renderer. */
(function (root) {
  'use strict';

  const CP437_LOW = '\u0000☺☻♥♦♣♠•◘○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼';
  const CP437_HIGH =
    'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»' +
    '░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀' +
    'αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';

  // VGA palette in ANSI order (black, red, green, brown, blue, magenta, cyan, gray, + bright)
  const PALETTE = [
    '#000000', '#aa0000', '#00aa00', '#aa5500', '#0000aa', '#aa00aa', '#00aaaa', '#aaaaaa',
    '#555555', '#ff5555', '#55ff55', '#ffff55', '#5555ff', '#ff55ff', '#55ffff', '#ffffff'
  ];
  (function build256() {
    const lv = [0, 95, 135, 175, 215, 255];
    for (let r = 0; r < 6; r++) for (let g = 0; g < 6; g++) for (let b = 0; b < 6; b++) PALETTE.push(rgb(lv[r], lv[g], lv[b]));
    for (let i = 0; i < 24; i++) { const v = 8 + i * 10; PALETTE.push(rgb(v, v, v)); }
  })();

  function rgb(r, g, b) {
    const h = (v) => ('0' + ((v | 0) & 255).toString(16)).slice(-2);
    return '#' + h(r) + h(g) + h(b);
  }
  const color = (c) => (typeof c === 'string' ? c : PALETTE[c] || '#aaaaaa');

  /* ---------------- decoding ---------------- */

  function cp437(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      s += b >= 0x80 ? CP437_HIGH[b - 0x80] : String.fromCharCode(b);
    }
    return s;
  }

  /** mode: 'auto' | 'utf-8' | 'cp437'. Returns { text, charset } */
  function decodeText(bytes, mode, hints) {
    hints = hints || {};
    if (mode === 'utf-8') return { text: new TextDecoder('utf-8').decode(bytes), charset: 'UTF-8' };
    if (mode === 'cp437') return { text: cp437(bytes), charset: 'CP437' };
    const declared = (hints.charset || '').toLowerCase();
    if (/^(x-)?(ibm|cp)-?437$/.test(declared)) return { text: cp437(bytes), charset: 'CP437' };
    let high = false;
    for (let i = 0; i < bytes.length; i++) if (bytes[i] >= 0x80) { high = true; break; }
    if (!high) return { text: cp437(bytes), charset: 'ASCII' };
    try {
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), charset: 'UTF-8' };
    } catch (e) {
      // Not valid UTF-8: on BBS material, 8-bit text is almost always CP437.
      return { text: cp437(bytes), charset: 'CP437' };
    }
  }

  /** Some gateways drop ESC or turn it into '←' (CP437 glyph of 0x1B). */
  function repairEscapes(text) {
    if (text.indexOf('\x1b') >= 0) return text;
    if ((text.match(/←\[/g) || []).length >= 3) return text.replace(/←\[/g, '\x1b[');
    if ((text.match(/\[[0-9;]*m/g) || []).length >= 3) {
      return text.replace(/\[((?:\d[0-9;]*)?[ABCDHJKfmsu])/g, '\x1b[$1');
    }
    return text;
  }

  /* ---------------- interpreter ---------------- */

  function parse(text, opts) {
    opts = opts || {};
    const cols = opts.cols || 80;
    const ice = !!opts.iceColors;
    text = repairEscapes(text);

    const rows = [];
    let x = 0, y = 0, originY = 0, maxY = -1;
    let fg = 7, bg = 0, bold = false, blink = false, inverse = false;
    let savedX = 0, savedY = 0;

    const row = (yy) => { while (rows.length <= yy) rows.push(new Array(cols).fill(null)); return rows[yy]; };
    const effFg = () => (bold && typeof fg === 'number' && fg < 8 ? fg + 8 : fg);
    const effBg = () => (blink && ice && typeof bg === 'number' && bg < 8 ? bg + 8 : bg);

    function put(ch) {
      if (x >= cols) { x = 0; y++; } // deferred wrap
      let f = effFg(), b = effBg();
      if (inverse) { const t = f; f = b; b = t; }
      row(y)[x] = { ch, fg: f, bg: b, blink: blink && !ice };
      if (y > maxY) maxY = y;
      x++;
    }
    function erase(yy, x0, x1) {
      const b = inverse ? effFg() : effBg();
      const cell = b === 0 ? null : { ch: ' ', fg: 7, bg: b };
      const r = row(yy);
      for (let k = Math.max(0, x0); k < Math.min(cols, x1); k++) r[k] = cell;
      if (cell && yy > maxY) maxY = yy;
    }

    function sgr(ps) {
      if (ps.length === 0) ps = [0];
      for (let k = 0; k < ps.length; k++) {
        const p = isNaN(ps[k]) ? 0 : ps[k];
        if (p === 0) { fg = 7; bg = 0; bold = blink = inverse = false; }
        else if (p === 1) bold = true;
        else if (p === 2 || p === 22) bold = false;
        else if (p === 5 || p === 6) blink = true;
        else if (p === 25) blink = false;
        else if (p === 7) inverse = true;
        else if (p === 27) inverse = false;
        else if (p >= 30 && p <= 37) fg = p - 30;
        else if (p === 39) fg = 7;
        else if (p >= 40 && p <= 47) bg = p - 40;
        else if (p === 49) bg = 0;
        else if (p >= 90 && p <= 97) fg = p - 90 + 8;
        else if (p >= 100 && p <= 107) bg = p - 100 + 8;
        else if (p === 38 || p === 48) {
          let c = null;
          if (ps[k + 1] === 5) { c = ps[k + 2] | 0; k += 2; }
          else if (ps[k + 1] === 2) { c = rgb(ps[k + 2], ps[k + 3], ps[k + 4]); k += 4; }
          if (c !== null) { if (p === 38) fg = c; else bg = c; }
        }
      }
    }

    function csi(f, params) {
      const ps = params === '' ? [] : params.split(';').map((s) => (s === '' ? NaN : parseInt(s, 10)));
      const n1 = (ps.length && ps[0] > 0) ? ps[0] : 1;
      const m0 = (ps.length && !isNaN(ps[0])) ? ps[0] : 0;
      switch (f) {
        case 'm': sgr(ps); break;
        case 'A': y = Math.max(originY, y - n1); break;
        case 'B': y += n1; break;
        case 'C': x = Math.min(cols - 1, x + n1); break;
        case 'D': x = Math.max(0, Math.min(x, cols - 1) - n1); break;
        case 'E': y += n1; x = 0; break;
        case 'F': y = Math.max(originY, y - n1); x = 0; break;
        case 'G': x = Math.min(cols - 1, n1 - 1); break;
        case 'd': y = originY + n1 - 1; break;
        case 'H': case 'f': {
          const r = (ps.length > 0 && ps[0] > 0) ? ps[0] : 1;
          const c = (ps.length > 1 && ps[1] > 0) ? ps[1] : 1;
          y = originY + r - 1; x = Math.min(cols - 1, c - 1);
          break;
        }
        case 'J':
          if (m0 === 2 || m0 === 3) {
            // Instead of wiping earlier screens, start a fresh "page" below them.
            originY = maxY + 1; x = 0; y = originY;
          } else if (m0 === 0) {
            erase(y, x, cols);
            for (let yy = y + 1; yy < rows.length; yy++) erase(yy, 0, cols);
          } else if (m0 === 1) {
            for (let yy = originY; yy < y; yy++) erase(yy, 0, cols);
            erase(y, 0, x + 1);
          }
          break;
        case 'K':
          if (m0 === 0) erase(y, x, cols);
          else if (m0 === 1) erase(y, 0, x + 1);
          else erase(y, 0, cols);
          break;
        case 's': savedX = x; savedY = y; break;
        case 'u': x = savedX; y = savedY; break;
        case 't': // PabloDraw 24-bit: ESC[0;R;G;Bt (bg) / ESC[1;R;G;Bt (fg)
          if (ps.length === 4) { const c = rgb(ps[1], ps[2], ps[3]); if (ps[0] === 1) fg = c; else bg = c; }
          break;
        default: break; // unsupported: ignore
      }
    }

    const n = text.length;
    let i = 0;
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 0x1b) {
        if (text.charCodeAt(i + 1) === 0x5b) {
          let j = i + 2, priv = false;
          const pc = text.charCodeAt(j);
          if (pc >= 0x3c && pc <= 0x3f) { priv = true; j++; }
          const start = j;
          while (j < n) { const cc = text.charCodeAt(j); if (cc >= 0x40 && cc <= 0x7e) break; j++; }
          if (j >= n) break;
          if (!priv) csi(text[j], text.slice(start, j));
          i = j + 1;
          continue;
        }
        const nx = text[i + 1];
        if (nx === '7') { savedX = x; savedY = y; } else if (nx === '8') { x = savedX; y = savedY; }
        i += 2;
        continue;
      }
      if (c === 0x1a) break; // EOF / SAUCE record follows
      if (c === 0x0d) { x = 0; i++; continue; }
      if (c === 0x0a) { x = 0; y++; i++; continue; }
      if (c === 0x09) { x = Math.min(cols, (Math.floor(Math.min(x, cols - 1) / 8) + 1) * 8); i++; continue; }
      if (c === 0x08) { if (x > 0) x = Math.min(x, cols) - 1; i++; continue; }
      if (c === 0x00 || c === 0x07) { i++; continue; }
      if (c === 0x01 && x === 0) { // FidoNet kludge line (^A...)
        const e = text.indexOf('\n', i);
        i = e < 0 ? n : e + 1;
        continue;
      }
      if (c < 0x20) { put(CP437_LOW[c]); i++; continue; }
      const cp = text.codePointAt(i);
      put(String.fromCodePoint(cp));
      i += cp > 0xffff ? 2 : 1;
    }
    return { cols, rows: rows.slice(0, maxY + 1) };
  }

  function toText(screen) {
    return screen.rows.map((r) => r.map((cell) => (cell ? cell.ch : ' ')).join('').replace(/\s+$/, '')).join('\n');
  }

  /* ---------------- renderer ---------------- */

  const FONT = '"Px437 IBM VGA 8x16", "Px437 IBM VGA_8x16", "DejaVu Sans Mono", "Liberation Mono", "Consolas", monospace';
  const SHADE = { 0x2591: [0x11, 0x44], 0x2592: [0x55, 0xaa], 0x2593: [0xdd, 0x77] };
  // [up, right, down, left]: 1 = single, 2 = double
  const BOX = {
    '─': [0, 1, 0, 1], '│': [1, 0, 1, 0], '┌': [0, 1, 1, 0], '┐': [0, 0, 1, 1], '└': [1, 1, 0, 0], '┘': [1, 0, 0, 1],
    '├': [1, 1, 1, 0], '┤': [1, 0, 1, 1], '┬': [0, 1, 1, 1], '┴': [1, 1, 0, 1], '┼': [1, 1, 1, 1],
    '═': [0, 2, 0, 2], '║': [2, 0, 2, 0], '╒': [0, 2, 1, 0], '╓': [0, 1, 2, 0], '╔': [0, 2, 2, 0],
    '╕': [0, 0, 1, 2], '╖': [0, 0, 2, 1], '╗': [0, 0, 2, 2], '╘': [1, 2, 0, 0], '╙': [2, 1, 0, 0], '╚': [2, 2, 0, 0],
    '╛': [1, 0, 0, 2], '╜': [2, 0, 0, 1], '╝': [2, 0, 0, 2], '╞': [1, 2, 1, 0], '╟': [2, 1, 2, 0], '╠': [2, 2, 2, 0],
    '╡': [1, 0, 1, 2], '╢': [2, 0, 2, 1], '╣': [2, 0, 2, 2], '╤': [0, 2, 1, 2], '╥': [0, 1, 2, 1], '╦': [0, 2, 2, 2],
    '╧': [1, 2, 0, 2], '╨': [2, 1, 0, 1], '╩': [2, 2, 0, 2], '╪': [1, 2, 1, 2], '╫': [2, 1, 2, 1], '╬': [2, 2, 2, 2]
  };
  // quadrants: bits TL=1 TR=2 BL=4 BR=8
  const QUAD = { 0x2596: 4, 0x2597: 8, 0x2598: 1, 0x2599: 13, 0x259a: 9, 0x259b: 7, 0x259c: 11, 0x259d: 2, 0x259e: 6, 0x259f: 14 };

  // Draws box-drawing glyphs geometrically on an 8x16 unit grid so lines join seamlessly.
  function drawBox(R, w) {
    const U = w[0], Rt = w[1], D = w[2], L = w[3];
    const cx = 3, cy = 8;
    const vDbl = U === 2 || D === 2, hDbl = L === 2 || Rt === 2;
    const reach = (o, same, other, perpDbl) => {
      if (o === 0) return perpDbl ? 1 : 0;
      if (same) return same === 2 ? -1 : 0;
      if (other) return other === 2 ? 1 : 0;
      return 0;
    };
    const offs = (wt) => (wt === 2 ? [-1, 1] : [0]);
    if (Rt) for (const o of offs(Rt)) { const x0 = cx - reach(o, o < 0 ? U : D, o < 0 ? D : U, vDbl); R(x0, cy + o, 8 - x0, 1); }
    if (L) for (const o of offs(L)) { const x1 = cx + reach(o, o < 0 ? U : D, o < 0 ? D : U, vDbl); R(0, cy + o, x1 + 1, 1); }
    if (D) for (const o of offs(D)) { const y0 = cy - reach(o, o < 0 ? L : Rt, o < 0 ? Rt : L, hDbl); R(cx + o, y0, 1, 16 - y0); }
    if (U) for (const o of offs(U)) { const y1 = cy + reach(o, o < 0 ? L : Rt, o < 0 ? Rt : L, hDbl); R(cx + o, 0, 1, y1 + 1); }
  }

  function drawGlyph(ctx, ch, px, py, s, fg) {
    const cp = ch.codePointAt(0);
    if (cp === 0x20 || cp === 0xa0) return;
    ctx.fillStyle = fg;
    const R = (x, y, w, h) => ctx.fillRect(px + x * s, py + y * s, w * s, h * s);
    if (cp >= 0x2580 && cp <= 0x259f) {
      if (cp === 0x2580) return R(0, 0, 8, 8);
      if (cp >= 0x2581 && cp <= 0x2588) { const h = (cp - 0x2580) * 2; return R(0, 16 - h, 8, h); }
      if (cp >= 0x2589 && cp <= 0x258f) return R(0, 0, 8 - (cp - 0x2588), 16);
      if (cp === 0x2590) return R(4, 0, 4, 16);
      if (cp === 0x2594) return R(0, 0, 8, 2);
      if (cp === 0x2595) return R(7, 0, 1, 16);
      if (SHADE[cp]) {
        const pat = SHADE[cp];
        for (let yy = 0; yy < 16; yy++) {
          const m = pat[yy & 1];
          let xx = 0;
          while (xx < 8) {
            if (m & (0x80 >> xx)) { let e = xx; while (e < 8 && (m & (0x80 >> e))) e++; R(xx, yy, e - xx, 1); xx = e; } else xx++;
          }
        }
        return;
      }
      const q = QUAD[cp];
      if (q) { if (q & 1) R(0, 0, 4, 8); if (q & 2) R(4, 0, 4, 8); if (q & 4) R(0, 8, 4, 8); if (q & 8) R(4, 8, 4, 8); return; }
    }
    if (cp === 0x25a0) return R(1, 4, 6, 7); // ■
    const box = BOX[ch];
    if (box) return drawBox(R, box);
    ctx.fillText(ch, px + 4 * s, py + 8.5 * s, 8 * s);
  }

  /** Renders screen into canvas. opts.scale = device pixels per VGA pixel. */
  function render(canvas, screen, opts) {
    opts = opts || {};
    const s = opts.scale || 2;
    const cw = 8 * s, chh = 16 * s;
    const nrows = Math.max(1, screen.rows.length);
    canvas.width = screen.cols * cw;
    canvas.height = nrows * chh;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = Math.round(15 * s) + 'px ' + FONT;
    for (let yy = 0; yy < screen.rows.length; yy++) {
      const r = screen.rows[yy];
      for (let xx = 0; xx < r.length; xx++) {
        const cell = r[xx];
        if (!cell) continue;
        const px = xx * cw, py = yy * chh;
        if (cell.bg !== 0) { ctx.fillStyle = color(cell.bg); ctx.fillRect(px, py, cw, chh); }
        if (cell.fg !== cell.bg) drawGlyph(ctx, cell.ch, px, py, s, color(cell.fg));
      }
    }
  }

  root.AnsiBBS = { parse, render, decodeText, toText, cp437, PALETTE };
})(typeof globalThis !== 'undefined' ? globalThis : this);
