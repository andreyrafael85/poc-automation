#!/usr/bin/env node
/**
 * Deck Screen Auto, Fase 1 — does the app's connection to the lens survive a slow consent? (2026-12-05)
 *
 * Chrome stops an extension's service worker after 30 s with no event nor extension API call, and the app's connection
 * goes with it. A person may take a minute to read the consent window. The lens keeps its worker awake two ways: the tab
 * sends a keepalive on the connection every 15 s (a message on a long-lived connection counts, Chrome 114+), and the worker
 * makes a light API call every 20 s while it waits (Chrome 110+).
 *
 * Playwright attaches DevTools to an extension's worker, and an attached worker is never stopped — so this test drives
 * Chromium over its own DevTools endpoint, attached to the app page and the consent window only, never to the worker.
 * Four lens copies, one browser each, run side by side, the consent answered after HOLD seconds:
 *   shipped      both keepalives (what ships)
 *   none         neither — the control: it must lose the connection, or this setup cannot see the problem
 *   page-only    only the tab's keepalive
 *   worker-only  only the worker's heartbeat
 *
 *   node scripts/deck-screen-auto/lens-lifetime.mjs [holdSeconds=90]
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PVS_PLAYWRIGHT_CORE ?? 'playwright-core');
const LENS_ID = 'pfidcejiodhpeifbonamklocakehgeob';
const HOLD_S = Number(process.argv[2] ?? 90);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'pvs-lens-life-'));

// ------------------------------------------------------------------ a fake tenant over http (the lens's test copy allows it)
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  res.setHeader('content-type', 'text/html; charset=utf-8');
  if (url.pathname === '/app') {
    const keepalive = url.searchParams.get('keepalive') === '1';
    res.end(`<!doctype html><html lang="en"><body><p>app</p><script>
      window.__log = [];
      window.start = (plan) => {
        const t0 = Date.now();
        const note = (type, extra = {}) => window.__log.push({ s: Math.round((Date.now() - t0) / 100) / 10, type, ...extra });
        const port = chrome.runtime.connect(${JSON.stringify(LENS_ID)}, { name: 'pvs-lens' });
        ${keepalive ? "setInterval(() => { try { port.postMessage({ type: 'pvs-lens:keepalive' }); } catch {} }, 15000);" : ''}
        port.onMessage.addListener((m) => note(m.type, m.reason ? { reason: m.reason } : {}));
        port.onDisconnect.addListener(() => note('disconnected'));
        port.postMessage({ type: 'pvs-lens:capture', shotList: plan });
        note('sent');
      };
    </script></body></html>`);
    return;
  }
  res.end(`<!doctype html><html lang="en"><body style="margin:0;font:16px sans-serif">
    <nav style="position:fixed;left:0;top:0;width:229px;height:100vh;background:#223"></nav>
    <main style="position:fixed;left:229px;top:0;right:0;bottom:0;background:#fff"><h1 style="margin:40px">Overview 123</h1></main>
  </body></html>`);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const tenantHost = `127.0.0.1:${server.address().port}`;
const plan = {
  schema: 'pvs.shotlist.v1',
  tenantHost,
  generatedAt: new Date().toISOString(),
  planId: 'lifetime0001',
  purpose: 'capture',
  shots: [{ id: 'overview', title: 'Overview', url: `http://${tenantHost}/ui/apps/test/overview`, settleMs: 800, kind: 'custom' }],
};

// ------------------------------------------------------------------ a lens copy per variant
const HEARTBEAT = 'const heartbeat = setInterval(() => void chrome.runtime.getPlatformInfo().catch(() => undefined), 20_000);';
const lensCopy = (name, heartbeat) => {
  const dir = path.join(work, `lens-${name}`);
  fs.cpSync(path.join(here, 'lens'), dir, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  manifest.externally_connectable.matches.push('http://127.0.0.1/*');
  manifest.pvs_test_fixture = true;
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  if (!heartbeat) {
    const worker = fs.readFileSync(path.join(dir, 'background.js'), 'utf8');
    if (!worker.includes(HEARTBEAT)) throw new Error('the heartbeat line changed: update this test');
    fs.writeFileSync(path.join(dir, 'background.js'), worker.replace(HEARTBEAT, 'const heartbeat = undefined;'));
  }
  return dir;
};

// ------------------------------------------------------------------ the browser, over its own DevTools endpoint
class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.next = 1;
    this.waiting = new Map();
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data));
      const pending = this.waiting.get(message.id);
      if (pending === undefined) return;
      this.waiting.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
    });
  }
  static async open(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    return new Cdp(ws);
  }
  send(method, params = {}, sessionId) {
    const id = this.next++;
    this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject }));
  }
  async evaluate(sessionId, expression) {
    const answer = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
    return answer.result?.value;
  }
}

async function runVariant(name, { heartbeat, keepalive }) {
  const profile = path.join(work, `profile-${name}`);
  fs.mkdirSync(profile);
  const dir = lensCopy(name, heartbeat);
  const browser = spawn(chromium.executablePath(), ['--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-port=0', `--disable-extensions-except=${dir}`, `--load-extension=${dir}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  const result = { name, heartbeat, keepalive, outcome: 'none', log: [], workerGoneAt: null };
  try {
    let port = null;
    for (let i = 0; i < 100 && port === null; i += 1) {
      await sleep(150);
      const file = path.join(profile, 'DevToolsActivePort');
      if (fs.existsSync(file)) port = fs.readFileSync(file, 'utf8').split('\n')[0];
    }
    const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    const cdp = await Cdp.open(version.webSocketDebuggerUrl);
    const targets = async () => (await cdp.send('Target.getTargets')).targetInfos;
    const lensWorker = async () => (await targets()).some((t) => t.type === 'service_worker' && t.url.startsWith(`chrome-extension://${LENS_ID}/`));
    for (let i = 0; i < 60 && !(await lensWorker()); i += 1) await sleep(250);
    const { targetId } = await cdp.send('Target.createTarget', { url: `http://${tenantHost}/app?keepalive=${keepalive ? 1 : 0}` });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    for (let i = 0; i < 40 && (await cdp.evaluate(sessionId, "typeof window.start === 'function' && typeof chrome?.runtime?.connect === 'function'")) !== true; i += 1) await sleep(250);
    await cdp.evaluate(sessionId, `window.start(${JSON.stringify(plan)})`);
    const log = async () => cdp.evaluate(sessionId, 'JSON.stringify(window.__log)').then((text) => JSON.parse(text ?? '[]'));
    for (let i = 0; i < 40 && !(await log()).some((e) => e.type === 'pvs-lens:consent-wait'); i += 1) await sleep(250);
    // The person reads the window for HOLD seconds; nothing else happens. Is the worker still there?
    const holdStart = Date.now();
    while (Date.now() - holdStart < HOLD_S * 1000) {
      await sleep(5000);
      if (result.workerGoneAt === null && !(await lensWorker())) result.workerGoneAt = Math.round((Date.now() - holdStart) / 1000);
      if ((await log()).some((e) => e.type === 'disconnected')) break;
    }
    const consent = (await targets()).find((t) => t.url.includes('/consent.html'));
    if (consent !== undefined && !(await log()).some((e) => e.type === 'disconnected')) {
      const attached = await cdp.send('Target.attachToTarget', { targetId: consent.targetId, flatten: true });
      await cdp.evaluate(attached.sessionId, "document.getElementById('once').click(); true");
    }
    const until = Date.now() + 90_000;
    while (Date.now() < until && !(await log()).some((e) => ['pvs-lens:package', 'pvs-lens:error', 'disconnected'].includes(e.type))) await sleep(1000);
    result.log = await log();
    const end = result.log.find((e) => ['pvs-lens:package', 'pvs-lens:error', 'disconnected'].includes(e.type));
    result.outcome = end === undefined ? 'nothing' : end.type.replace('pvs-lens:', '');
    cdp.ws.close();
  } catch (error) {
    result.outcome = `crashed: ${String(error?.message ?? error).slice(0, 120)}`;
  } finally {
    browser.kill('SIGKILL');
  }
  return result;
}

const variants = [
  ['shipped', { heartbeat: true, keepalive: true }],
  ['none', { heartbeat: false, keepalive: false }],
  ['page-only', { heartbeat: false, keepalive: true }],
  ['worker-only', { heartbeat: true, keepalive: false }],
];
console.log(`holding the consent window ${HOLD_S} s in four browsers side by side…`);
const results = await Promise.all(variants.map(([name, options]) => runVariant(name, options)));
server.close();
fs.rmSync(work, { recursive: true, force: true });

for (const r of results) {
  const disconnected = r.log.find((e) => e.type === 'disconnected');
  console.log(`${r.name.padEnd(12)} outcome=${r.outcome.padEnd(12)} worker gone during the hold: ${r.workerGoneAt === null ? 'no' : `after ~${r.workerGoneAt} s`}${disconnected ? ` · connection lost at ${disconnected.s} s` : ''}`);
}
const by = Object.fromEntries(results.map((r) => [r.name, r]));
const controlLost = by.none.outcome === 'disconnected' || by.none.workerGoneAt !== null;
const ok = by.shipped.outcome === 'package';
console.log(controlLost ? 'control: without any keepalive the worker was stopped — this setup sees the problem' : 'control: the worker was NOT stopped without keepalives — this run proves nothing about the fix');
console.log(ok && controlLost ? 'PASS: the shipped lens kept the connection through the slow consent' : ok ? 'INCONCLUSIVE: the shipped lens finished, but the control did not lose the connection' : 'FAIL: the shipped lens lost the connection');
process.exitCode = ok && controlLost ? 0 : 1;
