/* Viewer UI (toolbar + canvas). Used by the in-message overlay and the viewer tab. */
(function (root) {
  'use strict';

  const CSS = `
  .av-root { display:flex; flex-direction:column; height:100%; width:100%; background:#000; color:#ccc;
             font:13px system-ui, sans-serif; box-sizing:border-box; }
  .av-bar { display:flex; flex-wrap:wrap; gap:10px; align-items:center; padding:5px 10px;
            background:#1c1c28; border-bottom:1px solid #333; }
  .av-bar label { display:flex; gap:4px; align-items:center; cursor:pointer; }
  .av-bar select, .av-bar button { font:inherit; background:#2b2b3b; color:#ddd; border:1px solid #484858;
            border-radius:4px; padding:2px 8px; cursor:pointer; }
  .av-bar button:hover { background:#3a3a50; }
  .av-title { font-weight:bold; color:#55ffff; }
  .av-status { margin-left:auto; opacity:.65; font-size:12px; }
  .av-scroll { flex:1; overflow:auto; padding:10px; }
  .av-scroll img { display:block; margin:0 auto; }
  `;

  const ZOOMS = [['fit', 'Ajustar'], ['1', '1x'], ['1.5', '1.5x'], ['2', '2x']];

  function el(doc, tag, props, children) {
    const e = doc.createElement(tag);
    Object.assign(e, props || {});
    for (const c of children || []) e.append(c);
    return e;
  }
  function select(doc, options, value) {
    const s = el(doc, 'select');
    for (const [v, t] of options) s.append(el(doc, 'option', { value: v, textContent: t, selected: v === value }));
    return s;
  }

  /**
   * opts: { bytes: Uint8Array, hints, onClose?, onOpenTab?, prefs?, onPrefs? }
   */
  function mount(rootNode, opts) {
    const doc = rootNode.ownerDocument || rootNode;
    const state = Object.assign({ zoom: 'fit', ice: false, charset: 'auto', cols: '80' }, opts.prefs || {});
    let screen = null;

    const style = el(doc, 'style', { textContent: CSS });
    // The canvas is never inserted in the page: Thunderbird shows messages with
    // scripting disabled, and there a <canvas> only renders its (empty) fallback
    // content. The drawing is shown through an <img> with a PNG data URL instead.
    const canvas = el(doc, 'canvas');
    const img = el(doc, 'img', { alt: 'ANSI' });
    const status = el(doc, 'span', { className: 'av-status' });
    const zoomSel = select(doc, ZOOMS, state.zoom);
    const csSel = select(doc, [['auto', 'Auto'], ['utf-8', 'UTF-8'], ['cp437', 'CP437']], state.charset);
    const colsSel = select(doc, [['80', '80'], ['132', '132'], ['160', '160']], state.cols);
    const iceChk = el(doc, 'input', { type: 'checkbox', checked: state.ice });
    const copyBtn = el(doc, 'button', { textContent: 'Copiar texto', title: 'Copiar el texto sin códigos ANSI' });
    const pngBtn = el(doc, 'button', { textContent: 'PNG', title: 'Guardar como imagen PNG' });

    const bar = el(doc, 'div', { className: 'av-bar' }, [
      el(doc, 'span', { className: 'av-title', textContent: 'ANSI' }),
      el(doc, 'label', { title: 'Zoom' }, ['Zoom', zoomSel]),
      el(doc, 'label', { title: 'Codificación del texto' }, ['Charset', csSel]),
      el(doc, 'label', { title: 'Ancho de pantalla' }, ['Columnas', colsSel]),
      el(doc, 'label', { title: 'Parpadeo = fondo brillante (iCE colors)' }, [iceChk, 'iCE colors']),
      copyBtn, pngBtn
    ]);
    if (opts.onOpenTab) {
      const b = el(doc, 'button', { textContent: 'Abrir en pestaña' });
      b.addEventListener('click', opts.onOpenTab);
      bar.append(b);
    }
    if (opts.onClose) {
      const b = el(doc, 'button', { textContent: '✕ Texto normal', title: 'Volver a la vista normal (Esc)' });
      b.addEventListener('click', opts.onClose);
      bar.append(b);
    }
    bar.append(status);

    const wrap = el(doc, 'div', { className: 'av-root' }, [bar, el(doc, 'div', { className: 'av-scroll' }, [img])]);
    rootNode.append(style, wrap);

    function applyZoom() {
      const baseW = screen.cols * 8;
      if (state.zoom === 'fit') {
        img.style.width = '100%';
        img.style.maxWidth = baseW * 2 + 'px';
      } else {
        img.style.width = baseW * parseFloat(state.zoom) + 'px';
        img.style.maxWidth = 'none';
      }
      img.style.height = 'auto';
    }

    function rerender() {
      const dec = root.AnsiBBS.decodeText(opts.bytes, state.charset, opts.hints);
      screen = root.AnsiBBS.parse(dec.text, { cols: parseInt(state.cols, 10), iceColors: state.ice });
      const dpr = (doc.defaultView && doc.defaultView.devicePixelRatio) || 1;
      root.AnsiBBS.render(canvas, screen, { scale: Math.min(4, Math.max(2, Math.ceil(dpr * 2))) });
      img.src = canvas.toDataURL('image/png');
      applyZoom();
      status.textContent = dec.charset + ' · ' + screen.cols + '×' + screen.rows.length;
      if (opts.onPrefs) opts.onPrefs(Object.assign({}, state));
    }

    zoomSel.addEventListener('change', () => { state.zoom = zoomSel.value; applyZoom(); if (opts.onPrefs) opts.onPrefs(Object.assign({}, state)); });
    csSel.addEventListener('change', () => { state.charset = csSel.value; rerender(); });
    colsSel.addEventListener('change', () => { state.cols = colsSel.value; rerender(); });
    iceChk.addEventListener('change', () => { state.ice = iceChk.checked; rerender(); });

    copyBtn.addEventListener('click', async () => {
      const text = root.AnsiBBS.toText(screen);
      try { await navigator.clipboard.writeText(text); }
      catch (e) {
        const ta = el(doc, 'textarea', { value: text });
        wrap.append(ta); ta.select(); doc.execCommand('copy'); ta.remove();
      }
      copyBtn.textContent = 'Copiado ✓';
      setTimeout(() => { copyBtn.textContent = 'Copiar texto'; }, 1200);
    });
    pngBtn.addEventListener('click', () => {
      canvas.toBlob((blob) => {
        const a = el(doc, 'a', { href: URL.createObjectURL(blob), download: (opts.fileName || 'ansi') + '.png' });
        wrap.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      });
    });

    rerender();
    return { rerender, getScreen: () => screen };
  }

  root.AnsiViewerUI = { mount, CSS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
