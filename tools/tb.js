#!/usr/bin/env node
/* Minimal Marionette client for Thunderbird (dev only).
 * Thunderbird must be started with:  thunderbird --marionette
 * Usage: node tools/tb.js <file.js | -e "code">
 * The code runs in the chrome (privileged) context of the main window, as the
 * body of a function; use `return` to send back a value (JSON-serializable). */
'use strict';
const net = require('net');
const fs = require('fs');

const args = process.argv.slice(2);
const path = require('path');
const REPO = path.resolve(__dirname, '..');
const code = (args[0] === '-e' ? args[1] : fs.readFileSync(args[0], 'utf8')).split('__REPO__').join(REPO);
const port = parseInt(process.env.MARIONETTE_PORT || '2828', 10);

const sock = net.connect(port, '127.0.0.1');
let buf = '';
let id = 0;
const pending = new Map();
let greeted = false;

function send(name, params) {
  return new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    const data = JSON.stringify([0, msgId, name, params || {}]);
    sock.write(Buffer.byteLength(data) + ':' + data);
  });
}

sock.on('data', async (chunk) => {
  buf += chunk.toString('utf8');
  for (;;) {
    const colon = buf.indexOf(':');
    if (colon < 0) return;
    const len = parseInt(buf.slice(0, colon), 10);
    const bytes = Buffer.from(buf.slice(colon + 1), 'utf8');
    if (bytes.length < len) return;
    const body = bytes.subarray(0, len).toString('utf8');
    buf = bytes.subarray(len).toString('utf8');
    const msg = JSON.parse(body);
    if (!greeted) { greeted = true; run().catch(fail); continue; }
    const [, msgId, err, result] = msg;
    const p = pending.get(msgId);
    pending.delete(msgId);
    if (err) p.reject(new Error(err.error + ': ' + err.message + '\n' + (err.stacktrace || '')));
    else p.resolve(result);
  }
});
sock.on('error', fail);

function fail(e) { console.error(e.message || e); process.exit(1); }

async function run() {
  await send('WebDriver:NewSession', { capabilities: {} });
  await send('Marionette:SetContext', { value: 'chrome' });
  const r = await send('WebDriver:ExecuteScript', { script: code, args: [], sandbox: 'system', newSandbox: true });
  console.log(typeof r.value === 'string' ? r.value : JSON.stringify(r.value, null, 2));
  await send('WebDriver:DeleteSession').catch(() => {});
  sock.end();
  process.exit(0);
}
