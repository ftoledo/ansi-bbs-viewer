/* Loaded in the message pane (registered message display script, or injected
 * on demand). Does nothing until the "Modo ANSI" button asks for it. */
(function () {
  'use strict';
  if (globalThis.__ansiBBSToggle) return;

  let host = null;
  let prevOverflow = '';

  function onKey(e) {
    if (e.key === 'Escape' && host) close();
  }

  function close() {
    if (!host) return;
    host.remove();
    host = null;
    document.documentElement.style.overflow = prevOverflow;
    document.removeEventListener('keydown', onKey, true);
  }

  function toggle(payload) {
    if (host) { close(); return 'off'; }

    host = document.createElement('div');
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:block;background:#000;';
    const shadow = host.attachShadow({ mode: 'open' });

    AnsiViewerUI.mount(shadow, {
      bytes: AnsiMime.binToBytes(payload.body),
      hints: payload.hints,
      prefs: payload.prefs,
      fileName: payload.fileName,
      onPrefs: (p) => browser.runtime.sendMessage({ type: 'savePrefs', prefs: p }).catch(() => {}),
      onClose: close,
      onOpenTab: () => browser.runtime.sendMessage({ type: 'openTab', messageId: payload.messageId })
    });

    prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.documentElement.append(host);
    document.addEventListener('keydown', onKey, true);
    return 'on';
  }

  globalThis.__ansiBBSToggle = toggle;

  browser.runtime.onMessage.addListener((m) => {
    if (m && m.type === 'ansi-toggle') {
      try { return Promise.resolve(toggle(m.payload)); }
      catch (e) { console.error('ANSI BBS Viewer [panel]:', e); return Promise.resolve('error: ' + (e && e.message)); }
    }
    return undefined;
  });
})();
