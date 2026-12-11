#!/usr/bin/env node
/**
 * Deck Screen Auto, Fase 1 — the local end-to-end test (2026-12-05). No tenant, no deploy:
 *   - the real app (the harness build of `ui/main.tsx`, harness data), whose environment is a fake tenant over https on
 *     127.0.0.1 (self-signed), its app frames served from `localhost` (another site, as the platform's apps are);
 *   - a test copy of the real lens (its manifest also lets `http://127.0.0.1` pages reach it and carries the test flag;
 *     same key, so the same id the app looks for).
 * One click in the tab must give: the plan to the lens over the bridge, the person's consent, the capture, the package
 * back, the import with Real proof's guards, the checks, the SE's bulk approval and the SE and customer decks. And it must
 * refuse: a plan for another tenant, a second capture while one runs, a refused consent.
 *
 *   node scripts/deck-screen-auto/lens-e2e.mjs
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build, createServer, preview } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const require = createRequire(import.meta.url);
const JSZip = require(path.join(repo, 'node_modules', 'jszip'));
const { chromium } = require(process.env.PVS_PLAYWRIGHT_CORE ?? 'playwright-core');
const LENS_ID = 'pfidcejiodhpeifbonamklocakehgeob';

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'pvs-lens-e2e-'));
const out = path.join(repo, '.visual-qa', 'screen-auto-e2e');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const checks = [];
const check = (name, ok, detail = '') => {
  checks.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

// ------------------------------------------------------------------ a fake tenant over https
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(work, 'key.pem'), '-out', path.join(work, 'cert.pem'), '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], { stdio: 'ignore' });
const tls = { key: fs.readFileSync(path.join(work, 'key.pem')), cert: fs.readFileSync(path.join(work, 'cert.pem')) };
/** The labels each planned address must show, by path + search (the hash never reaches a server). */
const labelsByAddress = new Map();
const listen = (handler, host) =>
  new Promise((resolve) => {
    const server = https.createServer(tls, handler);
    server.listen(0, host, () => resolve(server));
  });
const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Screens served in another state: Logs whose query did not run, Transactions whose list came back empty (no rows). */
const fakeState = { logsNotRun: false, txEmpty: false, noPatterns: false, noChart: false, loader: null, rail: null, noData: null, notFound: null };
/**
 * Words the real screens show besides the labels, before them in the page (the lab tenant, 2026-12-05): on Transactions the app's
 * own tab, the migration banner and the facets repeat "Transactions", "Requests", "Endpoint", "Failure" — the lens keeps
 * the first 3 hits of a label, so a layout must not ask for words these hold.
 */
const DISTRACTORS = {
  'tracing.transactions': [
    { text: 'Transactions', x: 0.06, y: 0.067 },
    { text: 'Requests are now Transactions. This app now uses the unified Transaction model. Transactions now cover Endpoint requests, Message processing and FaaS invocations.', x: 0.5, y: 0.17 },
    { text: 'Transactions', x: 0.06, y: 0.27 },
    { text: 'Transaction name', x: 0.05, y: 0.463 },
    { text: 'Failure', x: 0.04, y: 0.658 },
    // The filter's own "Failure" and its echo (the lab tenant, 16:02Z): with the facet, 3 hits before the rows' "Failure".
    { text: 'Failure', x: 0.33, y: 0.075 },
    { text: 'Failure', x: 0.24, y: 0.105 },
  ],
  // Logs in Patterns (the owner's screenshot, the lab tenant, 2026-12-05): the toolbar's "Patterns" button, the facets' "status" and
  // "ERROR", the chart legend's "ERROR" — before the table — and, in the rows' content, words to mask and words to keep.
  'logs.patterns': [
    { text: 'Patterns Preview', x: 0.83, y: 0.07 },
    { text: 'status', x: 0.03, y: 0.133 },
    { text: 'ERROR', x: 0.04, y: 0.234 },
    { text: '<*> [ds:prometheus] [severe] LibErr= <*> http://localhost:9090/api/v1/query', x: 0.68, y: 0.48 },
    { text: '<*> Going to EasyTrade frontend <*> [http://easytrade-frontendreverseproxy:8080/]', x: 0.66, y: 0.53 },
    { text: 'dial tcp 10.0.12.7:6379 refused by redis-cache:6379', x: 0.62, y: 0.58 },
    { text: '[[072cdb753a6d93de9f846ed9a823b0d5]] Http error: 429', x: 0.6, y: 0.63 },
    { text: 'W1205 <*> 1 configmap.go:106] Key file <*> not found in ConfigMap', x: 0.62, y: 0.68 },
    { text: '<*> Logging in as user <*>', x: 0.55, y: 0.73 },
  ],
};
/** Where a Patterns label sits on the real screen (not at its zone's centre: three of them share a zone). */
const REAL_AT = { 'logs.patterns': { filter: [0.3, 0.071], patterns: [0.43, 0.383], occurrences: [0.3, 0.413], content: [0.41, 0.413], identity: [0.205, 0.45], chart: [0.937, 0.164] } };
/** A Logs app without Patterns answers the Patterns intent with its records view: ERROR chips and none of Patterns' labels. */
const RECORDS_VIEW = [
  { text: 'Patterns Preview', x: 0.83, y: 0.07 },
  { text: '1K records', x: 0.25, y: 0.3 },
  { text: 'Log message', x: 0.18, y: 0.33 },
  { text: 'ERROR', x: 0.12, y: 0.355 },
  { text: 'ERROR', x: 0.12, y: 0.378 },
];
/** Rows-level labels: absent when the result is empty (or the query did not run). */
const ROW_KEYS = { 'logs.query': ['identity'], 'logs.patterns': ['identity'], 'tracing.transactions': ['identity', 'list', 'endpoint'] };
/** A made-up trace id on every screen: the lens suggests masking it, and the tab applies the suggestion before approving. */
const SAMPLE_ID = 'trace 3f2a9c1e-7b4d-4e2a-9c1f-0a1b2c3d4e5f';
const frameServer = await listen((req, res) => {
  const url = new URL(req.url, 'https://localhost');
  const entry = labelsByAddress.get(url.searchParams.get('k') ?? '') ?? { layout: 'free', labels: [{ key: 'title', text: 'Overview', x: 0.1, y: 0.1 }] };
  const empty = (fakeState.logsNotRun && /^logs\./.test(entry.layout)) || (fakeState.txEmpty && entry.layout === 'tracing.transactions');
  // 3.9.8: a chart still empty — the table is there, the chart's legend is not.
  const noChart = fakeState.noChart && entry.layout === 'logs.patterns';
  const labels =
    fakeState.noPatterns && entry.layout === 'logs.patterns'
      ? [...RECORDS_VIEW, { text: SAMPLE_ID, x: 0.62, y: 0.96 }]
      : [...(DISTRACTORS[entry.layout] ?? []), ...entry.labels.filter((label) => !(empty && (ROW_KEYS[entry.layout] ?? []).includes(label.key)) && !(noChart && label.key === 'chart')), { text: SAMPLE_ID, x: 0.62, y: 0.96 }];
  res.setHeader('content-type', 'text/html; charset=utf-8');
  // Each label where its layout expects it (the centre of its zone), as the platform draws it — a number beside it.
  // A header bar as every platform app has (a page of a few words is otherwise a blank frame, which the lens refuses).
  const labelHtml = labels.map((label, i) => `<div style="position:absolute;left:${(label.x * 100).toFixed(2)}%;top:${(label.y * 100).toFixed(2)}%;transform:translate(-50%,-50%);white-space:nowrap"><span>${escape(label.text)}</span> <span>${120 + i}</span></div>`).join('');
  // 0.2.8 (the owner's Windows run of 0.2.7): a screen quiet and empty for a moment, then a Strato skeleton — "late": the
  // skeleton leaves at 7 s and the screen fills in; "stuck": the labels show at once (the panels' titles) and the skeleton
  // never leaves.
  const loader = fakeState.loader !== null && fakeState.loader.key === (url.searchParams.get('k') ?? '') ? fakeState.loader.mode : null;
  if (loader !== null) {
    res.end(`<!doctype html><html lang="en"><body style="margin:0;font:16px sans-serif;background:#fff">
      <div style="position:absolute;left:0;right:0;top:0;height:48px;background:#dfe5ec"></div>
      <div id="sk" data-dt-component="Skeleton" style="display:none;position:absolute;left:20%;top:25%;width:60%;height:40%;background:#e6e9ee"></div>
      <div id="late" style="display:none">${labelHtml}</div>
      <script>
        setTimeout(() => { document.getElementById('sk').style.display = 'block';${loader === 'stuck' ? " document.getElementById('late').style.display = 'block';" : ''} }, 1300);
        ${loader === 'late' ? "setTimeout(() => { document.getElementById('sk').remove(); document.getElementById('late').style.display = 'block'; }, 7000);" : ''}
      </script>
    </body></html>`);
    return;
  }
  // 0.3.2: a platform panel with nothing to draw ("No data available") beside every label the plan asked for.
  const noData = fakeState.noData !== null && fakeState.noData === (url.searchParams.get('k') ?? '') ? '<div style="position:absolute;left:55%;top:62%">No data available</div>' : '';
  // 0.3.3: the platform's not-found page (the owner's run of 2026-12-11: "Dashboard not found" arrived as ok).
  const notFound = fakeState.notFound !== null && fakeState.notFound === (url.searchParams.get('k') ?? '') ? '<div style="position:absolute;left:45%;top:52%"><h2>Dashboard not found</h2></div>' : '';
  res.end(`<!doctype html><html lang="en"><body style="margin:0;font:16px sans-serif;background:#fff">
    <div style="position:absolute;left:0;right:0;top:0;height:48px;background:#dfe5ec"></div>
    ${labelHtml}${noData}${notFound}
  </body></html>`);
}, 'localhost');
const served = { intents: 0, intentLandings: 0 };
const tenant = await listen((req, res) => {
  const url = new URL(req.url, 'https://127.0.0.1');
  res.setHeader('content-type', 'text/html; charset=utf-8');
  // As the platform does: an intent address opens its app under /ui/apps/<app>/ (in the browser, the hash kept).
  if (url.pathname.startsWith('/ui/intent/')) {
    served.intents += 1;
    const app = url.pathname.split('/')[3] ?? '';
    const back = `${url.pathname}${url.search}`;
    res.end(`<!doctype html><html lang="en"><body><script>location.replace('/ui/apps/' + ${JSON.stringify(app)} + '/view?intent=' + encodeURIComponent(${JSON.stringify(back)}) + location.hash);</script></body></html>`);
    return;
  }
  if (url.searchParams.has('intent')) served.intentLandings += 1;
  const key = url.searchParams.get('intent') ?? `${url.pathname}${url.search}`;
  // 0.3.2: the platform's navigation collapsed to its 48 px rail (the owner's run of 2026-12-11) for the screen the test names.
  const nav = fakeState.rail !== null && fakeState.rail === key ? 48 : 229;
  res.end(`<!doctype html><html lang="en"><body style="margin:0;font:16px sans-serif">
    <nav style="position:fixed;left:0;top:0;width:${nav}px;height:100vh;background:#223"></nav>
    <main style="position:fixed;left:${nav}px;top:0;right:0;bottom:0">
      <iframe src="https://localhost:${frameServer.address().port}/frame?k=${encodeURIComponent(key)}" style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe>
    </main>
  </body></html>`);
}, '127.0.0.1');
const tenantHost = `127.0.0.1:${tenant.address().port}`;

// ------------------------------------------------------------------ the app (harness build) and the lens (test copy)
process.env.PVS_HARNESS_DIST = path.join(repo, '.visual-qa', '.dist-screen-auto-e2e');
const configFile = path.join(repo, 'scripts', 'visual', 'vite.config.mjs');
// The layouts themselves (pin zones, identity zones), so the fake screens draw each label where the real one sits.
const layoutServer = await createServer({ configFile, logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
const { LAYOUTS } = await layoutServer.ssrLoadModule(path.join(repo, 'ui', 'app', 'features', 'wrapup', 'prints', 'plan', 'pinTemplates.ts'));
await layoutServer.close();
const centre = (zone) => ({ x: (zone.x0 + zone.x1) / 2, y: (zone.y0 + zone.y1) / 2 });
const labelsFor = (layoutKey, anchors) => {
  const layout = LAYOUTS[layoutKey] ?? LAYOUTS.free;
  return (anchors ?? []).flatMap((anchor) => {
    const text = anchor.match?.[0];
    if (!text) return [];
    const zone = anchor.key === 'identity' && layout.identity !== null ? layout.identity.zone : layout.pins.find((pin) => pin.anchor?.key === anchor.key)?.anchor.zone;
    const real = REAL_AT[layoutKey]?.[anchor.key];
    return zone === undefined ? [] : [{ key: anchor.key, text, ...(real === undefined ? centre(zone) : { x: real[0], y: real[1] }) }];
  });
};
/** A layout's own labels (its pins' anchors and its identity), for a screen the plan file does not carry. */
const anchorsOf = (layoutKey) => {
  const layout = LAYOUTS[layoutKey];
  const pins = layout.pins.flatMap((pin) => (pin.anchor === null ? [] : [{ key: pin.anchor.key, match: pin.anchor.match.filter((item) => typeof item === 'string') }]));
  return layout.identity === null ? pins : [...pins, { key: 'identity', match: [layout.identity.literal] }];
};
await build({ configFile, logLevel: 'warn' });
const server = await preview({ configFile, preview: { port: 5195, host: '127.0.0.1' } });
const base = server.resolvedUrls.local[0];

const lensCopy = path.join(work, 'lens');
// PVS_LENS_DIR: run against another build of the lens (e.g. an older one, to see a guard fail).
fs.cpSync(process.env.PVS_LENS_DIR ?? path.join(here, 'lens'), lensCopy, { recursive: true });
const testManifest = JSON.parse(fs.readFileSync(path.join(lensCopy, 'manifest.json'), 'utf8'));
testManifest.externally_connectable.matches.push('http://127.0.0.1/*', 'https://127.0.0.1/*', 'https://localhost/*');
testManifest.pvs_test_fixture = true;
// 0.2.6: in the discreet capture, one screen's background picture is taken as empty, to walk the fallback; 0.2.7: a later
// one as timed out, so the rest of the run is taken in front (the failed-requests screen comes before smartscape, which comes
// before the vulnerabilities).
testManifest.pvs_test_force = { 'failed-requests': 'blank', smartscape: 'timeout' };
fs.writeFileSync(path.join(lensCopy, 'manifest.json'), JSON.stringify(testManifest, null, 2));

const context = await chromium.launchPersistentContext(path.join(work, 'profile'), {
  channel: 'chromium',
  headless: true,
  acceptDownloads: true,
  ignoreHTTPSErrors: true,
  viewport: { width: 1440, height: 1000 },
  args: [`--disable-extensions-except=${lensCopy}`, `--load-extension=${lensCopy}`, '--ignore-certificate-errors'],
});
await context.addInitScript((environmentUrl) => {
  window.__PVS_LIVE__ = { environmentUrl, allow: [] };
}, `https://${tenantHost}/`);

const consentPage = () => context.waitForEvent('page', { predicate: (p) => p.url().includes('/consent.html'), timeout: 30_000 });
// The person's answer in the consent window. The lens closes that window as soon as it has the answer, sometimes before
// the click call itself returns: a window closed under the click is the answer taken, not a failure.
const answer = async (consentWindow, button) => {
  await consentWindow.click(button).catch((error) => {
    if (!/has been closed/.test(String(error?.message ?? error))) throw error;
  });
};
// PVS_E2E_TRACE=1: every window the lens opens and closes, with the moment — to read a run that stopped.
if (process.env.PVS_E2E_TRACE === '1') {
  const t0 = Date.now();
  context.on('page', (p) => {
    const at = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
    console.log(`trace ${at()} open  ${p.url().slice(0, 90)}`);
    p.on('close', () => console.log(`trace ${at()} close ${p.url().slice(0, 90)}`));
  });
  context.on('serviceworker', (w) => console.log(`trace ${((Date.now() - t0) / 1000).toFixed(1)}s worker ${w.url().slice(0, 60)}`));
}
const sendFromApp = (page, shotList, locale) =>
  page.evaluate(
    ([id, list, lang]) =>
      new Promise((resolve) => {
        const port = chrome.runtime.connect(id, { name: 'pvs-lens' });
        const timer = setTimeout(() => resolve('timeout'), 20_000);
        port.onMessage.addListener((message) => {
          if (message.type === 'pvs-lens:error' || message.type === 'pvs-lens:package') {
            clearTimeout(timer);
            resolve(message.type === 'pvs-lens:error' ? `error: ${message.reason}` : 'package');
            port.disconnect();
          }
        });
        port.postMessage({ type: 'pvs-lens:capture', shotList: list, ...(lang === undefined ? {} : { locale: lang }) });
      }),
    [LENS_ID, shotList, locale],
  );

try {
  let [worker] = context.serviceWorkers();
  worker ??= await context.waitForEvent('serviceworker', { timeout: 15_000 });
  check('the test lens has the id the app looks for', new URL(worker.url()).host === LENS_ID, new URL(worker.url()).host);

  const page = await context.newPage();
  await page.goto(`${base}ui/wrapup/screen-auto?scenario=rich&locale=en&exec=0&state=seeded&as=se`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="sa-plan"][data-ready="true"]', { timeout: 120_000 });
  // The export profile is a toggle group: its items are found by their text.
  await page.getByText('SE (internal)', { exact: true }).first().click({ timeout: 10_000 });
  await page.waitForSelector('[data-testid="sa-plan"][data-ready="true"]', { timeout: 60_000 });
  await page.waitForSelector('[data-testid="sa-lens"][data-lens="ready"]', { timeout: 20_000 });
  check('the tab found the lens in this browser', true);
  // 3.9.8: for a lens that waits for each screen (0.2.8 or later) the tab starts on the discreet capture; the blocks below
  // choose "live" themselves, as they always ran, and the discreet block chooses it back.
  check('the tab starts on the discreet capture for this lens, and the person may choose live', await page.isChecked('[data-testid="sa-mode-discreet"]'));
  await page.check('[data-testid="sa-mode-live"]');

  // The plan, as the tab gives it: its labels feed the fake tenant's pages.
  await page.click('.pvs-sa__manual summary');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-testid="sa-shotlist"]')]);
  const planFile = path.join(out, 'plan.json');
  await download.saveAs(planFile);
  const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
  const layoutOf = Object.fromEntries(await page.$$eval('[data-testid="sa-plan"] li[data-slot]', (items) => items.map((item) => [item.getAttribute('data-slot'), item.getAttribute('data-layout')])));
  for (const shot of plan.shots) {
    const url = new URL(shot.url);
    labelsByAddress.set(`${url.pathname}${url.search}`, { layout: layoutOf[shot.id] ?? 'free', labels: labelsFor(layoutOf[shot.id], shot.anchors) });
  }
  // The screen used instead (Logs' query screen), which the plan carries only once the tab falls back to it.
  labelsByAddress.set('/ui/intent/dynatrace.logs/view_query', { layout: 'logs.query', labels: labelsFor('logs.query', anchorsOf('logs.query')) });
  check(
    'the tab reads Logs (in Patterns) and failed requests with their own layouts',
    plan.shots.some((shot) => layoutOf[shot.id] === 'logs.patterns') && plan.shots.some((shot) => layoutOf[shot.id] === 'tracing.transactions'),
    Object.values(layoutOf).join(', '),
  );
  check('the plan is on the fake tenant', plan.tenantHost === tenantHost && plan.shots.length >= 5, `${plan.shots.length} screens on ${plan.tenantHost}`);
  check('the Logs screen goes through the Patterns intent, filtered to ERROR', plan.shots.some((shot) => shot.kind === 'logs-errors' && shot.url.includes('/ui/intent/dynatrace.logs/view_log_patterns#') && decodeURIComponent(shot.url.split('#')[1] ?? '').includes('"filterFieldQuery":"status = ERROR"')));

  // Refused: a plan for another tenant than the app that asks.
  const foreign = { ...plan, tenantHost: 'abc12345.apps.dynatrace.com', shots: plan.shots.map((shot) => ({ ...shot, url: shot.url.replace(tenantHost, 'abc12345.apps.dynatrace.com') })) };
  const foreignAnswer = await sendFromApp(page, foreign);
  check('a plan for another tenant is refused', /another tenant/.test(foreignAnswer), foreignAnswer);

  // Refused: the person says no.
  let consent = consentPage();
  await page.click('[data-testid="sa-lens-capture"]');
  await answer(await consent, '#refuse');
  await page.waitForFunction(() => /refused/.test(document.querySelector('[data-testid="sa-lens-status"]')?.textContent ?? ''), null, { timeout: 20_000 });
  check('a refused consent captures nothing', (await page.getAttribute('[data-testid="sa-capture"]', 'data-phase')) === 'waiting');

  // 0.2.3: the consent window speaks the language of the app that asks (one of the three; anything else is ignored).
  const langOf = (p) =>
    p.waitForFunction(() => !document.documentElement.classList.contains('i18n-pending'), null, { timeout: 10_000 }).then(() =>
      p.evaluate(() => ({ lang: document.documentElement.lang, title: document.title, h1: document.querySelector('h1')?.textContent ?? '', once: document.getElementById('once')?.textContent ?? '', menu: document.getElementById('lang')?.value ?? '' })),
    );
  consent = consentPage();
  const spanishAnswer = sendFromApp(page, plan, 'es');
  const spanishWindow = await consent;
  const spanish = await langOf(spanishWindow);
  await spanishWindow.screenshot({ path: path.join(out, 'lens-consent-es.png') });
  await answer(spanishWindow, '#refuse');
  check('an app in Spanish gets the consent window in Spanish', spanish.lang === 'es' && spanish.h1 === '¿Permitir la captura?' && spanish.once === 'Permitir esta vez' && spanish.menu === 'es' && (await spanishAnswer) === 'error: refused', JSON.stringify(spanish));
  consent = consentPage();
  const junkAnswer = sendFromApp(page, plan, '"><img src=x>');
  const junkWindow = await consent;
  const junk = await langOf(junkWindow);
  await answer(junkWindow, '#refuse');
  check('a language that is not one of the three is ignored (the lens’s own choice, English here)', junk.lang === 'en' && junk.h1 === 'Allow the capture?' && (await junkAnswer) === 'error: refused', JSON.stringify(junk));

  // Busy: a second capture while the first waits for consent; then the first goes ahead.
  consent = consentPage();
  await page.click('[data-testid="sa-lens-capture"]');
  const consentWindow = await consent;
  await consentWindow.waitForLoadState('load');
  const appLanguage = await langOf(consentWindow);
  check('the app’s own capture button sends its language (English here) to the consent window', appLanguage.lang === 'en' && appLanguage.title === 'PoC Automation · allow the capture?', JSON.stringify(appLanguage));
  await consentWindow.screenshot({ path: path.join(out, 'lens-consent.png') });
  const busyAnswer = await sendFromApp(page, plan);
  check('a second capture while one runs is refused', busyAnswer === 'error: busy', busyAnswer);
  const started = Date.now();
  await answer(consentWindow, '#once');
  await page.waitForSelector('[data-testid="sa-capture"][data-phase="done"], [data-testid="sa-capture"][data-phase="refused"]', { timeout: 300_000 });
  const captureSeconds = Math.round((Date.now() - started) / 1000);
  const phase = await page.getAttribute('[data-testid="sa-capture"]', 'data-phase');
  check('one click: captured and imported, with no file in between', phase === 'done', `${phase} in ${captureSeconds} s · ${await page.textContent('[data-testid="sa-capture"] > span, [data-testid="sa-capture"]').then((t) => (t ?? '').match(/\d+ of \d+ screens came back/)?.[0] ?? '')}`);
  const rows = await page.evaluate(() => [...document.querySelectorAll('[data-testid="sa-checks"] tbody tr')].map((row) => ({ slot: row.getAttribute('data-slot'), inDeck: row.getAttribute('data-in-deck'), identity: row.querySelectorAll('td')[1]?.textContent })));
  check('every planned screen came back into the SE deck', rows.length === plan.shots.length && rows.every((row) => row.inDeck === 'true'), `${rows.filter((r) => r.inDeck === 'true').length}/${rows.length}`);
  const logsRow = rows.find((row) => /^logs-errors/.test(row.slot ?? ''));
  check('the Logs screen opened through its intent, landed in the Logs app and is in the deck', served.intents > 0 && served.intentLandings > 0 && logsRow?.inDeck === 'true', `intent ${served.intents}× → app ${served.intentLandings}× · ${logsRow?.slot ?? 'no row'}`);
  await page.screenshot({ path: path.join(out, 'tab-after-capture.png'), fullPage: true });

  // No one approves: the tab did, as the package came back — every screen but Logs (free text), each other with its reason.
  const approvalRows = () => page.$$eval('[data-testid="sa-checks"] tbody tr', (items) => items.map((row) => ({ slot: row.getAttribute('data-slot'), approval: row.getAttribute('data-approval'), why: row.getAttribute('data-why') })));
  const autoText = await page.textContent('[data-testid="sa-approve-result"]', { timeout: 30_000 });
  let states = await approvalRows();
  const waiting = states.filter((row) => row.approval !== 'approved');
  check(
    'with no one: every screen approved on its own but Logs, which waits for its free text',
    waiting.length === 1 && /^logs-errors/.test(waiting[0]?.slot ?? '') && waiting[0]?.why === 'free-text',
    `${autoText ?? ''} · waiting: ${waiting.map((row) => `${row.slot}=${row.why}`).join(', ')}`,
  );
  // The SE's one choice: mask the log messages, and Logs is approved too.
  await page.click('[data-testid="sa-mask-logs"]');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="sa-checks"] tbody tr')].every((row) => row.getAttribute('data-approval') === 'approved'), null, { timeout: 30_000 });
  states = await approvalRows();
  const approved = states.filter((row) => row.approval === 'approved').length;
  check('masking the log messages approves Logs too: every screen, no screen reviewed by hand', approved === plan.shots.length, `${approved}/${plan.shots.length}`);
  const masked = await page.$$eval('[data-testid="sa-checks"] tbody tr', (items) => items.map((row) => Number(row.getAttribute('data-masks') ?? 0)));
  check('the suggested masks were applied before approving (the trace id on every screen)', masked.every((count) => count >= 1), masked.join(','));
  // Logs in Patterns, word by word: the URL and its host:port, the other host:port, the IP, the 32-hex id and the trace id —
  // and no mask of the whole column (0.2.4).
  const logsMasks = await page.getAttribute('[data-testid="sa-checks"] tbody tr[data-slot^="logs-errors"]', 'data-masks');
  check('the Logs screen is masked word by word (URLs, hosts with their port, the IP, the ids), not as a whole column', Number(logsMasks) >= 6 && Number(logsMasks) <= 12, `${logsMasks} masks`);
  const slideCount = async (label) => {
    await page.waitForSelector('[data-testid="prt-download-deck"]', { timeout: 300_000 });
    await page.waitForFunction(() => !/Reading the evidence of the prints|Preparing the images with their masks/.test(document.body.innerText), null, { timeout: 300_000 });
    const [deck] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), page.click('[data-testid="prt-download-deck"]')]);
    const file = path.join(out, `${label}-${deck.suggestedFilename()}`);
    await deck.saveAs(file);
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    return Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).length;
  };
  const seSlides = await slideCount('se');
  check('the SE deck is built', seSlides >= 2 + 2 * plan.shots.length, `${seSlides} slides`);
  await page.getByText('Customer', { exact: true }).first().click({ timeout: 10_000 });
  const customerSlides = await slideCount('customer');
  check('the customer deck carries the approved screens', customerSlides >= 2 + 2 * approved && customerSlides <= seSlides, `${customerSlides} slides for ${approved} approved`);
  // Captured again one at a time, in the states that must never pass: a Logs query that did not run, and a Transactions list
  // that came back empty (its filter still shows). Each lands, waits with its reason, and the other screens keep their approval.
  const recapture = async (kind) => {
    const id = plan.shots.find((shot) => shot.kind === kind)?.id ?? '';
    await page.selectOption('[data-testid="sa-lens-pick"]', id);
    consent = consentPage();
    await page.click('[data-testid="sa-lens-one"]');
    await answer(await consent, '#once');
    await page.waitForFunction((slot) => document.querySelector(`[data-testid="sa-checks"] tbody tr[data-slot="${slot}"]`)?.getAttribute('data-why')?.includes('identity') === true, id, { timeout: 120_000 });
    return { id, rows: await approvalRows() };
  };
  // 3.9.8: the Logs chart still empty (the owner's 3.9.7 run) — the screen waits as incomplete, and the tab does not fall
  // back to the query screen for it (Patterns is there; only its chart was slow).
  fakeState.noChart = true;
  const chartLogsId = plan.shots.find((shot) => shot.kind === 'logs-errors')?.id ?? '';
  const intentsBeforeChart = served.intents;
  await page.selectOption('[data-testid="sa-lens-pick"]', chartLogsId);
  consent = consentPage();
  await page.click('[data-testid="sa-lens-one"]');
  await answer(await consent, '#once');
  await page.waitForFunction((slot) => document.querySelector(`[data-testid="sa-checks"] tbody tr[data-slot="${slot}"]`)?.getAttribute('data-why')?.includes('incomplete') === true, chartLogsId, { timeout: 120_000 });
  await page.waitForTimeout(4000);
  const chartRow = (await approvalRows()).find((row) => row.slot === chartLogsId);
  const chartLayout = await page.getAttribute(`[data-testid="sa-checks"] tbody tr[data-slot="${chartLogsId}"]`, 'data-layout');
  check(
    'a Logs screen whose chart is still empty waits, and the tab does not fall back for it',
    chartRow?.approval === 'waiting' && chartLayout === 'logs.patterns' && served.intents - intentsBeforeChart === 1,
    JSON.stringify({ chartRow, chartLayout, intents: served.intents - intentsBeforeChart }),
  );
  fakeState.noChart = false;

  // A tenant whose Logs app has no Patterns: the Patterns intent shows the records view. The tab sees Logs landed and yet no
  // pattern table, and captures it again by itself on the query screen (a second permission window), once.
  fakeState.noPatterns = true;
  const logsId = plan.shots.find((shot) => shot.kind === 'logs-errors')?.id ?? '';
  const queryIntentsBefore = served.intents;
  await page.selectOption('[data-testid="sa-lens-pick"]', logsId);
  consent = consentPage();
  await page.click('[data-testid="sa-lens-one"]');
  const second = context.waitForEvent('page', { predicate: (p) => p.url().includes('/consent.html'), timeout: 120_000 });
  await answer(await consent, '#once');
  await answer(await second, '#once');
  await page.waitForFunction(
    (slot) => {
      const row = document.querySelector(`[data-testid="sa-checks"] tbody tr[data-slot="${slot}"]`);
      return row?.getAttribute('data-layout') === 'logs.query' && row?.getAttribute('data-approval') === 'approved';
    },
    logsId,
    { timeout: 180_000 },
  );
  const afterFallback = await approvalRows();
  const fallbackNote = await page.getAttribute('[data-testid="sa-fallback"]', 'data-slots').catch(() => null);
  check(
    'without Patterns, Logs is captured again on its query screen by itself and approved; the other screens keep theirs',
    fallbackNote === logsId && served.intents - queryIntentsBefore === 2 && afterFallback.every((row) => row.approval === 'approved'),
    `note ${fallbackNote} · intents +${served.intents - queryIntentsBefore} · ${afterFallback.filter((row) => row.approval === 'approved').length}/${afterFallback.length}`,
  );
  fakeState.noPatterns = false;
  // On the query screen now: a query that did not run waits, and nothing falls back a second time.
  fakeState.logsNotRun = true;
  const notRun = await recapture('logs-errors');
  const notRunRow = notRun.rows.find((row) => row.slot === notRun.id);
  check(
    'a Logs screen whose query did not run is never approved; recapturing it keeps the other screens approved',
    notRunRow?.approval === 'waiting' && (notRunRow?.why ?? '').includes('identity') && notRun.rows.filter((row) => row.approval === 'approved').length === plan.shots.length - 1,
    JSON.stringify(notRunRow),
  );
  fakeState.logsNotRun = false;
  fakeState.txEmpty = true;
  const empty = await recapture('failed-requests');
  const emptyRow = empty.rows.find((row) => row.slot === empty.id);
  check('a Transactions list that came back empty is never approved, though its filter and the banners show', emptyRow?.approval === 'waiting' && (emptyRow?.why ?? '').includes('identity'), JSON.stringify(emptyRow));
  fakeState.txEmpty = false;

  // 0.2.8 (the owner's Windows run of 0.2.7: three pictures taken before their charts had loaded, every label — the panels'
  // titles — already there). A screen quiet and empty for a moment, then a skeleton, then its content: the picture waits for
  // the content (a 0.2.7 lens takes it at about 5 s, before the labels). And a skeleton that never leaves: the screen comes
  // back said to be still loading, and the tab waits for a look.
  const loaderShot = plan.shots.find((shot) => shot.kind === 'root-cause') ?? plan.shots.find((shot) => layoutOf[shot.id] === 'services.details');
  const addressKey = (shot) => {
    const at = new URL(shot.url);
    return `${at.pathname}${at.search}`;
  };
  const captureAgain = async (id) => {
    await page.selectOption('[data-testid="sa-lens-pick"]', id);
    consent = consentPage();
    await page.click('[data-testid="sa-lens-one"]');
    await answer(await consent, '#once');
    await page.waitForSelector('[data-testid="sa-lens-status"][data-mode]', { timeout: 60_000 });
    await page.waitForSelector('[data-testid="sa-lens-status"][data-mode]', { state: 'detached', timeout: 180_000 });
    await page.waitForSelector('[data-testid="sa-capture"][data-phase="done"]', { timeout: 60_000 });
    const [pkg] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.click('[data-testid="sa-package"]')]);
    const zip = await JSZip.loadAsync(fs.readFileSync(await pkg.path()));
    return { rows: await approvalRows(), diagnostics: JSON.parse(await zip.file('diagnostics.json').async('string')), manifest: JSON.parse(await zip.file('manifest.json').async('string')) };
  };
  if (loaderShot === undefined) check('the plan has a services screen for the loader checks', false);
  else {
    fakeState.loader = { key: addressKey(loaderShot), mode: 'late' };
    const late = await captureAgain(loaderShot.id);
    const lateRow = late.rows.find((row) => row.slot === loaderShot.id);
    const lateShot = late.diagnostics.shots?.[0] ?? {};
    const sawSkeleton = (lateShot.rounds ?? []).some((round) => Array.isArray(round) && round[3] > 0);
    check(
      'a screen whose skeleton shows only after a moment of quiet is pictured once its content is there (0.2.8), with no more than a second’s pause after (0.2.9)',
      lateRow?.approval === 'approved' && sawSkeleton && lateShot.loadingAtShot === false && (late.diagnostics.loading ?? []).length === 0 && !(late.manifest.shots?.[0]?.warnings ?? []).includes('still_loading') && (lateShot.ms?.pause ?? 99_999) <= 1_000,
      JSON.stringify({ row: lateRow, sawSkeleton, settle: lateShot.ms?.settle, pause: lateShot.ms?.pause, rounds: (lateShot.rounds ?? []).length, loading: late.diagnostics.loading }),
    );
    fakeState.loader = { key: addressKey(loaderShot), mode: 'stuck' };
    const stuck = await captureAgain(loaderShot.id);
    const stuckRow = stuck.rows.find((row) => row.slot === loaderShot.id);
    check(
      'a screen still loading at the end of the wait comes back said to be loading, and the tab waits for a look (0.2.8)',
      stuckRow?.approval === 'waiting' && (stuckRow?.why ?? '').includes('loading') && (stuck.diagnostics.loading ?? []).includes(loaderShot.id) && (stuck.manifest.shots?.[0]?.warnings ?? []).includes('still_loading'),
      JSON.stringify({ row: stuckRow, loading: stuck.diagnostics.loading, atShot: stuck.diagnostics.shots?.[0]?.loadingAtShot }),
    );
    fakeState.loader = null;

    // 0.3.2 (the owner's run of 2026-12-11, the platform's navigation collapsed to its 48 px rail): the content's edge is
    // read at 48 px — the picture 1720 px wide from there, nothing cut, no crop warning, the screen still approved alone.
    fakeState.rail = addressKey(loaderShot);
    const rail = await captureAgain(loaderShot.id);
    const railShot = rail.manifest.shots?.[0] ?? {};
    const railRow = rail.rows.find((row) => row.slot === loaderShot.id);
    check(
      'a navigation collapsed to its 48 px rail is read as the content’s edge: the picture starts there, uncut, and the screen is approved alone (0.3.2)',
      railShot.clipX === 48 && railShot.width === 1720 && !(railShot.warnings ?? []).some((w) => /navigation edge not detected/.test(w)) && railRow?.approval === 'approved',
      JSON.stringify({ clipX: railShot.clipX, width: railShot.width, warnings: railShot.warnings, row: railRow }),
    );
    fakeState.rail = null;

    // 0.3.2: a panel that says "No data available" marks the screen, and the tab keeps it for a look.
    fakeState.noData = addressKey(loaderShot);
    const noData = await captureAgain(loaderShot.id);
    const noDataRow = noData.rows.find((row) => row.slot === loaderShot.id);
    check(
      'a screen whose page shows "No data available" comes back marked, and the tab waits for a look (0.3.2)',
      (noData.manifest.shots?.[0]?.warnings ?? []).includes('no_data') && (noData.diagnostics.shots?.[0]?.noData ?? 0) >= 1 && noDataRow?.approval === 'waiting' && (noDataRow?.why ?? '').includes('no-data'),
      JSON.stringify({ warnings: noData.manifest.shots?.[0]?.warnings, noData: noData.diagnostics.shots?.[0]?.noData, row: noDataRow }),
    );
    fakeState.noData = null;

    // 0.3.3: the platform's not-found page marks the screen, the log says so, and the tab keeps it for a look.
    fakeState.notFound = addressKey(loaderShot);
    const notFound = await captureAgain(loaderShot.id);
    const notFoundRow = notFound.rows.find((row) => row.slot === loaderShot.id);
    check(
      'a screen that lands on the platform’s "not found" page comes back marked, and the tab waits for a look (0.3.3)',
      (notFound.manifest.shots?.[0]?.warnings ?? []).includes('not_found') && (notFound.diagnostics.shots?.[0]?.notFound ?? 0) >= 1 && notFoundRow?.approval === 'waiting' && (notFoundRow?.why ?? '').includes('not-found'),
      JSON.stringify({ warnings: notFound.manifest.shots?.[0]?.warnings, notFound: notFound.diagnostics.shots?.[0]?.notFound, row: notFoundRow }),
    );
    fakeState.notFound = null;
  }

  // 0.2.6: the discreet capture — the lens window minimized, the tab showing the progress. Headless Chromium paints a page
  // nobody sees, so this proves the path (the choice, the fallback, the comparison, the summary, the hidden screens' wait),
  // not that Windows paints a minimized window: that is the owner's run on his own machine.
  await page.check('[data-testid="sa-mode-discreet"]');
  consent = consentPage();
  await page.click('[data-testid="sa-lens-capture"]');
  await answer(await consent, '#once');
  await page.waitForSelector('[data-testid="sa-lens-status"][data-mode="discreet"]', { timeout: 60_000 });
  const discreetPanel = await page.textContent('[data-testid="sa-lens-status"]');
  await page.waitForSelector('[data-testid="sa-discreet"]', { timeout: 400_000 });
  await page.waitForSelector('[data-testid="sa-capture"][data-phase="done"]', { timeout: 60_000 });
  const discreetRun = await page.$eval('[data-testid="sa-discreet"]', (el) => ({
    background: Number(el.getAttribute('data-background')),
    front: Number(el.getAttribute('data-front')),
    same: el.getAttribute('data-same'),
    window: el.getAttribute('data-window'),
    hidden: Number(el.getAttribute('data-hidden')),
    placement: el.getAttribute('data-placement'),
    gaveUp: el.getAttribute('data-gave-up'),
    text: el.textContent ?? '',
  }));
  const discreetRows = await approvalRows();
  check('the discreet choice reaches the lens, and the tab shows the progress while it works', /in the background/.test(discreetPanel ?? '') && /of \d+/.test(discreetPanel ?? ''), (discreetPanel ?? '').slice(0, 160));
  // Headless Chromium does not honour a minimized window (it reads back "normal"): the request itself is checked in the unit
  // tests (tests/v398.discreet.test.ts); here the run says which state the browser gave it.
  check(
    'the discreet capture comes back whole, and records the window state the browser gave it',
    discreetRun.background + discreetRun.front === plan.shots.length && discreetRows.length === plan.shots.length && ['minimized', 'normal'].includes(discreetRun.window ?? ''),
    JSON.stringify({ ...discreetRun, text: undefined }),
  );
  check('a picture that comes out empty is taken again in front, and the tab says why', discreetRun.front >= 1 && /empty picture/.test(discreetRun.text), discreetRun.text.slice(0, 240));
  // Taken in front: the blank failed-requests picture, retaken, plus every screen from smartscape (the forced timeout) to the
  // end of the plan — whatever the plan's size (3.9.14: the seeded PoC's dashboards made it 13 screens).
  const inFrontExpected = plan.shots.length - plan.shots.findIndex((shot) => /^smartscape/.test(shot.id)) + 1;
  check(
    'the window finds a place that paints on the first screen, and after a picture takes too long the rest is taken in front (0.2.7)',
    discreetRun.placement === 'behind' && /^smartscape/.test(discreetRun.gaveUp ?? '') && discreetRun.front === inFrontExpected && /worked in the background behind your windows/.test(discreetRun.text) && /after a picture took too long/.test(discreetRun.text),
    JSON.stringify({ placement: discreetRun.placement, gaveUp: discreetRun.gaveUp, front: discreetRun.front, text: discreetRun.text.slice(0, 300) }),
  );
  check('the first screen is compared in the background and in front, once, with its difference', (discreetRun.same === 'true' || discreetRun.same === 'false') && /Comparison on .+ differ by [\d.]+ %/.test(discreetRun.text), discreetRun.text.slice(0, 300));
  const waitingHidden = discreetRows.filter((row) => (row.why ?? '').includes('hidden')).length;
  check('a screen kept from the background while its page was hidden waits for a look', waitingHidden === discreetRun.hidden, `${waitingHidden} waiting · ${discreetRun.hidden} hidden`);
  await page.screenshot({ path: path.join(out, 'tab-after-discreet.png'), fullPage: true });
  await page.check('[data-testid="sa-mode-live"]');

  // 3.9.8 (the review before the release): the report mounts only its open tab, so leaving Deck Screen Auto while the lens
  // worked dropped the capture. Now the capture lives outside the tab: back on it, the progress, then every screen; and the
  // screens are still there after leaving and coming back once more.
  const openTab = async (name) => {
    await page.getByRole('tab', { name, exact: true }).click();
  };
  consent = consentPage();
  await page.click('[data-testid="sa-lens-capture"]');
  await answer(await consent, '#once');
  await page.waitForSelector('[data-testid="sa-lens-status"][data-mode]', { timeout: 60_000 });
  await openTab('First day');
  await page.waitForSelector('[data-testid="sa-tab"]', { state: 'detached', timeout: 20_000 });
  await page.waitForTimeout(3000);
  await openTab('Tech Wrapup Auto');
  await page.waitForSelector('[data-testid="sa-plan"][data-ready="true"]', { timeout: 60_000 });
  const progressBack = await page
    .waitForSelector('[data-testid="sa-lens-status"][data-mode]', { timeout: 15_000 })
    .then(() => true)
    .catch(() => false);
  await page.waitForSelector('[data-testid="sa-lens-status"][data-mode]', { state: 'detached', timeout: 400_000 });
  await page.waitForSelector('[data-testid="sa-checks"]', { timeout: 60_000 });
  const capturedOf = (rows) => rows.filter((row) => !(row.why ?? '').includes('not-captured')).length;
  const backRows = await approvalRows();
  await openTab('First day');
  await page.waitForSelector('[data-testid="sa-tab"]', { state: 'detached', timeout: 20_000 });
  await openTab('Tech Wrapup Auto');
  await page.waitForSelector('[data-testid="sa-checks"]', { timeout: 60_000 });
  const againRows = await approvalRows();
  check(
    'leaving the tab while the lens works does not lose the capture: back on it the progress, then every screen — still there after leaving again',
    progressBack && capturedOf(backRows) === plan.shots.length && capturedOf(againRows) === plan.shots.length,
    JSON.stringify({ progressBack, back: capturedOf(backRows), again: capturedOf(againRows), planned: plan.shots.length }),
  );

  // 0.3.0: the app stops a capture — the lens closes its window, sends no package, and is free for the next one; the screens
  // already in the tab stay.
  consent = consentPage();
  await page.click('[data-testid="sa-lens-capture"]');
  await answer(await consent, '#once');
  await page.waitForSelector('[data-testid="sa-lens-status"][data-mode]', { timeout: 60_000 });
  const lensWindowsBefore = context.pages().filter((p) => !p.url().startsWith(base) && !p.url().startsWith('chrome-extension://')).length;
  await page.click('[data-testid="sa-lens-stop"]');
  const stoppedText = await page
    .waitForFunction(() => /stopped the capture/.test(document.querySelector('[data-testid="sa-lens-status"]')?.textContent ?? ''), null, { timeout: 90_000 })
    .then(() => true)
    .catch(() => false);
  await page.waitForTimeout(1500);
  const lensWindowsAfter = context.pages().filter((p) => !p.url().startsWith(base) && !p.url().startsWith('chrome-extension://')).length;
  const keptRows = capturedOf(await approvalRows());
  // 0.3.1: the lens answers the stop at once and stays busy until the stopped engine ended (15 s at most): free within 25 s.
  const freeSince = Date.now();
  let freeAgain = false;
  while (!freeAgain && Date.now() - freeSince < 25_000) {
    freeAgain = await page.evaluate(
      (id) => new Promise((resolve) => chrome.runtime.sendMessage(id, { type: 'pvs-lens:ping' }, (answer) => resolve(answer?.busy === false))),
      LENS_ID,
    );
    if (!freeAgain) await page.waitForTimeout(1000);
  }
  const freeAfterMs = Date.now() - freeSince;
  check(
    'the app stops a capture: the lens says so, closes its window, is free again, and the screens already here stay',
    stoppedText && lensWindowsAfter < lensWindowsBefore && freeAgain === true && keptRows === plan.shots.length,
    JSON.stringify({ stoppedText, lensWindowsBefore, lensWindowsAfter, freeAgain, freeAfterMs, keptRows, status: await page.evaluate(() => (document.querySelector('[data-testid="sa-lens-status"]')?.textContent ?? '(no status)').slice(0, 200)), stop: await page.locator('[data-testid="sa-lens-stop"]').count() }),
  );

  // 0.3.1: a new capture right after a stop runs alone and brings every screen.
  consent = consentPage();
  await page.click('[data-testid="sa-lens-capture"]');
  await answer(await consent, '#once');
  await page.waitForSelector('[data-testid="sa-lens-status"][data-mode]', { timeout: 60_000 });
  await page.waitForSelector('[data-testid="sa-lens-status"][data-mode]', { state: 'detached', timeout: 400_000 });
  await page.waitForSelector('[data-testid="sa-checks"]', { timeout: 60_000 });
  const afterStop = capturedOf(await approvalRows());
  check('a new capture right after a stop completes with every screen', afterStop === plan.shots.length, JSON.stringify({ captured: afterStop, planned: plan.shots.length }));

  // The diagnostic the owner runs on the deployed app, here on the fake tenant: the app frame (another site) must reach the
  // lens through the bridge, and the report must say so, with the iframe's attributes and the screen-capture policy.
  const lensPage = await context.newPage();
  await lensPage.goto(`chrome-extension://${LENS_ID}/lens.html`);
  const shippedVersion = JSON.parse(fs.readFileSync(path.join(here, 'lens', 'manifest.json'), 'utf8')).version;
  const pageWords = () =>
    lensPage.waitForFunction(() => !document.documentElement.classList.contains('i18n-pending'), null, { timeout: 10_000 }).then(() =>
      lensPage.evaluate(() => ({
        lang: document.documentElement.lang,
        browser: navigator.language,
        h1: document.querySelector('h1')?.textContent ?? '',
        all: document.getElementById('all')?.textContent ?? '',
        version: document.getElementById('version')?.textContent ?? '',
        plan: document.getElementById('planInfo')?.textContent ?? '',
        name: chrome.i18n.getMessage('extName'),
      })),
    );
  const first = await pageWords();
  check(
    'the lens page opens in the browser’s language (English here), with its version and its name from _locales',
    first.lang === 'en' && first.h1 === 'Real PoC screens, no hand-made screenshots' && first.all === 'Capture all' && first.version === `version ${shippedVersion}` && first.name === 'PoC Automation · Lens',
    JSON.stringify(first),
  );
  await lensPage.setInputFiles('#plan', planFile);
  await lensPage.waitForFunction(() => !document.getElementById('diag').disabled, null, { timeout: 10_000 });
  const [diagFile] = await Promise.all([lensPage.waitForEvent('download', { timeout: 120_000 }), lensPage.click('#diag')]);
  const diagPath = path.join(out, 'diagnostic.json');
  await diagFile.saveAs(diagPath);
  const report = JSON.parse(fs.readFileSync(diagPath, 'utf8'));
  await lensPage.screenshot({ path: path.join(out, 'lens-page.png'), fullPage: true });
  const appFrame = report.frames.find((frame) => frame.inIframe === true && /localhost/.test(frame.origin ?? ''));
  check('the diagnostic reaches the app frame and the bridge answers it', appFrame !== undefined && /^pong /.test(appFrame.bridge ?? ''), JSON.stringify(appFrame));
  check('the diagnostic reports the iframe’s attributes and the screen-capture policy', report.owners.length > 0 && 'sandbox' in report.owners[0] && appFrame !== undefined && 'displayCapture' in appFrame, JSON.stringify(report.owners[0]));
  const summaryApp = report.summary?.appFrames?.find((frame) => /localhost/.test(frame.origin ?? ''));
  check('the diagnostic carries the worker’s own verdict and the iframe element found by the browser', appFrame?.verdict?.accepted === true && summaryApp?.accepted === true && summaryApp?.ownerFound === true && /^pong /.test(summaryApp?.bridge ?? ''), JSON.stringify(summaryApp));
  const logText = await lensPage.textContent('#log');
  check('the log speaks the page’s language', /opening the app on the tenant…/.test(logText ?? '') && /diagnostic done/.test(logText ?? '') && !/diagnóstico pronto/.test(logText ?? ''));
  // 0.2.6, the owner's Windows test before the deploy: the lens page's own "discreet" box (manual mode, the plan file), one
  // screen, and the package's diagnostics.json saying how it was taken — the file he sends back.
  await lensPage.check('#discreet');
  const [lensPackage] = await Promise.all([lensPage.waitForEvent('download', { timeout: 300_000 }), lensPage.click('#one')]);
  const packagePath = path.join(out, 'lens-page-discreet.zip');
  await lensPackage.saveAs(packagePath);
  const packageZip = await JSZip.loadAsync(fs.readFileSync(packagePath));
  const lensDiagnostics = JSON.parse(await packageZip.file('diagnostics.json').async('string'));
  const lensDiscreet = lensDiagnostics.discreet ?? {};
  check(
    'the lens page’s own discreet box runs a discreet capture, and its diagnostics.json says how the screen was taken',
    lensDiagnostics.mode === 'discreet' && Number(lensDiscreet.background ?? 0) + Number(lensDiscreet.front ?? 0) === 1 && typeof lensDiscreet.windowAtStart === 'string' && Array.isArray(lensDiscreet.shots) && lensDiscreet.shots.length === 1 && Array.isArray(lensDiscreet.placements) && lensDiscreet.placements.length >= 1 && lensDiscreet.placements.every((tried) => typeof tried.placement === 'string' && typeof tried.outcome === 'string') && 'gaveUp' in lensDiscreet,
    JSON.stringify({ mode: lensDiagnostics.mode, windowAtStart: lensDiscreet.windowAtStart, background: lensDiscreet.background, front: lensDiscreet.front, placement: lensDiscreet.placement, placements: lensDiscreet.placements, gaveUp: lensDiscreet.gaveUp, check: lensDiscreet.check }),
  );
  await lensPage.uncheck('#discreet');
  // The menu on the bar: the page and the plan line change at once, and the choice survives a reload.
  await lensPage.selectOption('#lang', 'es');
  const switched = await pageWords();
  await lensPage.reload();
  const reloaded = await pageWords();
  await lensPage.screenshot({ path: path.join(out, 'lens-page-es.png'), fullPage: true });
  check(
    'the language menu redraws the page and the plan line, and the choice is kept',
    switched.lang === 'es' && switched.h1 === 'Pantallas reales de la PoC, sin capturas a mano' && /pantallas/.test(switched.plan) && switched.version === `versión ${shippedVersion}` && reloaded.lang === 'es' && reloaded.all === 'Capturar todas',
    JSON.stringify({ switched, reloaded }),
  );
  await lensPage.selectOption('#lang', 'pt-BR');
  await lensPage.setInputFiles('#plan', planFile);
  const portuguese = await pageWords();
  await lensPage.screenshot({ path: path.join(out, 'lens-page-pt.png'), fullPage: true });
  check('and in Português', portuguese.lang === 'pt-BR' && portuguese.h1 === 'Telas reais da PoC, sem print à mão' && /telas/.test(portuguese.plan), JSON.stringify(portuguese));
  await lensPage.selectOption('#lang', 'en');
  await lensPage.close();

  // A browser without the lens: the tab offers the lens it carries, ready to load (manifest at the root, the shipped one).
  const bare = await chromium.launch({ channel: 'chromium', headless: true });
  try {
    const bareContext = await bare.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
    const barePage = await bareContext.newPage();
    await barePage.goto(`${base}ui/wrapup/screen-auto?scenario=rich&locale=pt-BR&exec=0&state=seeded&as=se`, { waitUntil: 'domcontentloaded' });
    await barePage.waitForSelector('[data-testid="sa-install"]', { timeout: 120_000 });
    const [lensZip] = await Promise.all([barePage.waitForEvent('download', { timeout: 60_000 }), barePage.click('[data-testid="sa-lens-download"]')]);
    const zipPath = path.join(out, lensZip.suggestedFilename());
    await lensZip.saveAs(zipPath);
    const carried = await JSZip.loadAsync(fs.readFileSync(zipPath));
    const carriedManifest = JSON.parse(await carried.file('manifest.json').async('string'));
    const shipped = JSON.parse(fs.readFileSync(path.join(here, 'lens', 'manifest.json'), 'utf8'));
    check(
      'without the lens, the tab hands out the one it carries (manifest at the root, no test flag)',
      carried.file('manifest.json') !== null && carried.file('icons/icon-128.png') !== null && carried.file('i18n.js') !== null && carried.file('_locales/pt_BR/messages.json') !== null && carried.file('_locales/es/messages.json') !== null && carriedManifest.version === shipped.version && carriedManifest.pvs_test_fixture === undefined && carriedManifest.key === shipped.key,
      `${lensZip.suggestedFilename()} · ${Object.keys(carried.files).length} files`,
    );
  } finally {
    await bare.close();
  }

  // The browser's own first tab is about:blank from the start; the lens's window is the one on the tenant.
  check('the lens closed its capture window', context.pages().every((p) => !p.url().includes(tenantHost) && !p.url().includes('/consent.html')), context.pages().map((p) => p.url().slice(0, 60)).join(' | '));
} catch (error) {
  check('the run finished', false, String(error?.message ?? error).split('\n')[0]);
  // Where it stopped (the line of this script), to tell a guard that failed from a window that closed early.
  console.log(String(error?.stack ?? '').split('\n').filter((line) => line.includes('lens-e2e.mjs')).slice(0, 3).join('\n'));
  // What the tab showed when it stopped, to read why.
  try {
    for (const p of context.pages()) if (p.url().includes('/ui/wrapup/')) {
      await p.screenshot({ path: path.join(out, 'failed-tab.png'), fullPage: true });
      console.log(`tab status: ${((await p.textContent('[data-testid="sa-capture"]').catch(() => '')) ?? '').slice(0, 600)}`);
    }
  } catch {
    /* best effort */
  }
} finally {
  await context.close();
  await server.close();
  tenant.close();
  frameServer.close();
  fs.rmSync(work, { recursive: true, force: true });
}
const failed = checks.filter((item) => !item.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed · ${out}`);
process.exitCode = failed.length === 0 ? 0 : 1;
