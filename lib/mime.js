/* Minimal MIME helper: extracts the first text/plain body from a raw RFC822
 * message, keeping the bytes intact (ESC chars, CP437, etc.). */
(function (root) {
  'use strict';

  function bytesToBin(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return out;
  }

  function binToBytes(str) {
    const b = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) b[i] = str.charCodeAt(i) & 0xff;
    return b;
  }

  function splitHeaderBody(s) {
    const m = /\r?\n\r?\n/.exec(s);
    if (!m) return { head: s, body: '' };
    return { head: s.slice(0, m.index), body: s.slice(m.index + m[0].length) };
  }

  function parseHeaders(head) {
    const h = {};
    const unfolded = head.replace(/\r?\n[ \t]+/g, ' ');
    for (const line of unfolded.split(/\r?\n/)) {
      const k = line.indexOf(':');
      if (k <= 0) continue;
      const name = line.slice(0, k).trim().toLowerCase();
      (h[name] = h[name] || []).push(line.slice(k + 1).trim());
    }
    return h;
  }

  function param(value, name) {
    const re = new RegExp(';\\s*' + name + '\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))', 'i');
    const m = re.exec(value || '');
    return m ? (m[1] !== undefined ? m[1] : m[2]) : null;
  }

  function decodeCTE(body, cte) {
    cte = (cte || '').toLowerCase();
    if (cte === 'base64') {
      try { return atob(body.replace(/[^A-Za-z0-9+/=]/g, '')); } catch (e) { return body; }
    }
    if (cte === 'quoted-printable') {
      return body.replace(/=\r?\n/g, '')
        .replace(/=([0-9A-Fa-f]{2})/g, (m, hx) => String.fromCharCode(parseInt(hx, 16)));
    }
    return body;
  }

  function findPart(s, depth) {
    const { head, body } = splitHeaderBody(s);
    const h = parseHeaders(head);
    const ct = (h['content-type'] || ['text/plain'])[0];
    const type = ct.split(';')[0].trim().toLowerCase();
    if (type.startsWith('multipart/') && depth < 8) {
      const b = param(ct, 'boundary');
      if (b) {
        const parts = body.split('--' + b);
        let fallback = null;
        for (let k = 1; k < parts.length; k++) {
          let p = parts[k];
          if (p.startsWith('--')) break;
          p = p.replace(/^[ \t]*\r?\n/, '').replace(/\r?\n$/, '');
          const r = findPart(p, depth + 1);
          if (!r) continue;
          if (r.type === 'text/plain') return r;
          if (!fallback && r.type.startsWith('text/')) fallback = r;
        }
        return fallback;
      }
    }
    return {
      type,
      headers: h,
      charset: param(ct, 'charset'),
      body: decodeCTE(body, (h['content-transfer-encoding'] || [''])[0])
    };
  }

  /** raw: binary string or Uint8Array of the whole message.
   *  Returns { body: binary string, hints: { charset, ftnChrs } } */
  function extractBody(raw) {
    const s = typeof raw === 'string' ? raw : bytesToBin(raw);
    const top = parseHeaders(splitHeaderBody(s).head);
    const part = findPart(s, 0) || { body: splitHeaderBody(s).body, charset: null };
    return {
      body: part.body,
      hints: {
        charset: part.charset,
        ftnChrs: (top['x-ftn-chrs'] || [null])[0]
      }
    };
  }

  root.AnsiMime = { extractBody, bytesToBin, binToBytes };
})(typeof globalThis !== 'undefined' ? globalThis : this);
