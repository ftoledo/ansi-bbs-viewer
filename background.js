/* global AnsiMime */
'use strict';

const LOG = 'ANSI BBS Viewer:';
const CONTENT_FILES = ['lib/mime.js', 'lib/ansi.js', 'lib/ui.js', 'content.js'];

async function getPrefs() {
  try { return (await browser.storage.local.get('prefs')).prefs || {}; } catch (e) { return {}; }
}

async function getDisplayedMessage(tabId) {
  if (browser.messageDisplay.getDisplayedMessages) {
    const r = await browser.messageDisplay.getDisplayedMessages(tabId);
    const list = Array.isArray(r) ? r : (r && r.messages) || [];
    if (list.length) return list[0];
  }
  if (browser.messageDisplay.getDisplayedMessage) return browser.messageDisplay.getDisplayedMessage(tabId);
  return null;
}

async function getRawBytes(messageId) {
  const raw = await browser.messages.getRaw(messageId);
  if (typeof raw === 'string') return AnsiMime.binToBytes(raw);
  return new Uint8Array(await raw.arrayBuffer()); // MV3 returns a File
}

function openViewerTab(messageId) {
  return browser.tabs.create({ url: browser.runtime.getURL('viewer/viewer.html?id=' + messageId) });
}

async function toggleInPane(tab) {
  let msg = await getDisplayedMessage(tab.id);
  if (!msg && browser.mailTabs && tab.type === 'mail') {
    const sel = await browser.mailTabs.getSelectedMessages(tab.id);
    msg = (sel && sel.messages && sel.messages[0]) || null;
  }
  if (!msg) { console.warn(LOG, 'no hay mensaje mostrado en esta pestaña'); return; }
  const raw = await getRawBytes(msg.id);
  const { body, hints } = AnsiMime.extractBody(raw);
  const payload = {
    messageId: msg.id,
    body,
    hints,
    prefs: await getPrefs(),
    fileName: (msg.subject || 'ansi').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80)
  };
  const ok = (r) => r === 'on' || r === 'off';

  // 1) Registered message display script already living in the pane.
  try {
    const r = await Promise.race([
      browser.tabs.sendMessage(tab.id, { type: 'ansi-toggle', payload }),
      new Promise((resolve) => setTimeout(() => resolve('timeout'), 2000))
    ]);
    if (ok(r)) return;
    console.warn(LOG, 'tabs.sendMessage respondió:', r);
  } catch (e) {
    console.warn(LOG, 'tabs.sendMessage falló:', e && e.message);
  }

  // 2) Inject on demand (e.g. message was already open before the add-on loaded).
  //    scripting.executeScript does NOT reject on failure: it returns [] when no
  //    frame matched, or [{error}] when the script threw, so check explicitly.
  try {
    const files = await browser.scripting.executeScript({ target: { tabId: tab.id }, files: CONTENT_FILES });
    const res = await browser.scripting.executeScript({
      target: { tabId: tab.id },
      func: (p) => globalThis.__ansiBBSToggle(p),
      args: [payload]
    });
    if (res && res[0] && ok(res[0].result)) return;
  } catch (e) {
    console.warn(LOG, 'executeScript falló:', e && e.message);
  }

  // 3) Last resort: viewer tab.
  console.warn(LOG, 'no se pudo mostrar en el panel; abriendo pestaña');
  await openViewerTab(msg.id);
}

async function registerPaneScripts() {
  try {
    const existing = await browser.scripting.messageDisplay.getRegisteredScripts();
    if (existing && existing.some((x) => x.id === 'ansi-pane')) return;
    await browser.scripting.messageDisplay.registerScripts([
      { id: 'ansi-pane', js: CONTENT_FILES, runAt: 'document_idle' }
    ]);
  } catch (e) {
    console.warn(LOG, 'registerScripts falló:', e && e.message);
  }
}
registerPaneScripts();

browser.messageDisplayAction.onClicked.addListener((tab) => {
  toggleInPane(tab).catch((e) => console.error('ANSI BBS Viewer:', e));
});

browser.runtime.onMessage.addListener((m) => {
  if (m && m.type === 'openTab') return openViewerTab(m.messageId).then(() => true);
  if (m && m.type === 'savePrefs') return browser.storage.local.set({ prefs: m.prefs }).then(() => true);
  return undefined;
});

// Context menu on the message list: open in a viewer tab.
browser.menus.create({
  id: 'ansi-open-tab',
  title: 'Ver en modo ANSI (pestaña nueva)',
  contexts: ['message_list']
}, () => void browser.runtime.lastError);

browser.menus.onClicked.addListener((info) => {
  if (info.menuItemId !== 'ansi-open-tab') return;
  const list = info.selectedMessages && info.selectedMessages.messages;
  if (list && list.length) openViewerTab(list[0].id);
});
