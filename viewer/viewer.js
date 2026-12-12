/* global AnsiMime, AnsiViewerUI */
'use strict';

(async function () {
  const app = document.getElementById('app');
  const api = typeof browser !== 'undefined' ? browser : null;
  const prefs = api ? ((await api.storage.local.get('prefs')).prefs || {}) : {};
  const onPrefs = api ? (p) => api.storage.local.set({ prefs: p }) : null;

  function show(rawBytes, name, isMessage) {
    const { body, hints } = isMessage ? AnsiMime.extractBody(rawBytes) : { body: AnsiMime.bytesToBin(rawBytes), hints: {} };
    app.textContent = '';
    AnsiViewerUI.mount(app, { bytes: AnsiMime.binToBytes(body), hints, prefs, onPrefs, fileName: name });
  }

  const id = parseInt(new URLSearchParams(location.search).get('id'), 10);
  if (api && !isNaN(id)) {
    const msg = await api.messages.get(id);
    document.title = 'ANSI: ' + (msg.subject || '');
    const raw = await api.messages.getRaw(id);
    const bytes = typeof raw === 'string' ? AnsiMime.binToBytes(raw) : new Uint8Array(await raw.arrayBuffer());
    show(bytes, msg.subject || 'ansi', true);
    return;
  }

  // No message: allow opening a local .ans / .eml / .txt file.
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.ans,.asc,.eml,.txt,.diz,.nfo,*/*' });
  const p = Object.assign(document.createElement('div'), { className: 'empty' });
  p.append('Abrir archivo ANSI o .eml: ', input);
  app.append(p);
  input.addEventListener('change', async () => {
    const f = input.files[0];
    if (!f) return;
    show(new Uint8Array(await f.arrayBuffer()), f.name.replace(/\.[^.]*$/, ''), /\.eml$/i.test(f.name));
  });
})();
