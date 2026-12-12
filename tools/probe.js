// Estado del panel de mensajes y del overlay ANSI en cada pestaña de Thunderbird.
const win = Services.wm.getMostRecentWindow('mail:3pane');
const tabmail = win.document.getElementById('tabmail');
const out = [];
for (const t of tabmail.tabInfo) {
  const b = t.browser;
  const info = { mode: t.mode.name, selected: t === tabmail.currentTabInfo };
  if (!b) { out.push(info); continue; }
  const doc = b.contentDocument;
  Object.assign(info, {
    url: doc && doc.URL.slice(0, 90),
    browserHidden: b.hidden, browserSize: [b.clientWidth, b.clientHeight],
    isRemote: b.isRemoteBrowser
  });
  if (doc) {
    const w = doc.defaultView;
    info.htmlChildren = [...doc.documentElement.children].map(e => e.localName + (e.shadowRoot ? '(shadow)' : ''));
    info.overlays = [...doc.documentElement.children].filter(e => e.shadowRoot).map(h => {
      const r = h.getBoundingClientRect(), cs = w.getComputedStyle(h);
      const sr = h.shadowRoot, root = sr.querySelector('.av-root'), cv = sr.querySelector('canvas');
      return {
        rect: [r.x, r.y, r.width, r.height].map(Math.round),
        display: cs.display, visibility: cs.visibility, position: cs.position, z: cs.zIndex,
        bg: cs.backgroundColor, opacity: cs.opacity,
        rootStyled: root ? w.getComputedStyle(root).display : null,
        canvas: cv ? { w: cv.width, h: cv.height, css: [cv.clientWidth, cv.clientHeight] } : null
      };
    });
  }
  out.push(info);
}
return out;
