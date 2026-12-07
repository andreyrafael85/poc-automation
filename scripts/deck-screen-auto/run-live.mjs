#!/usr/bin/env node
/**
 * Deck Screen Auto — the live test (2026-12-05, the owner's order: "crie uma nova guia de testes 'Deck Screen Auto' sem o
 * deploy no laboratório e gere o teste").
 *
 * Runs the REAL app (the harness build of `ui/main.tsx`, never deployed) on this machine and drives the new tab end to end,
 * with no screenshot taken by hand:
 *   1. the tab's queries are answered by the real tenant — only the catalog ids in ALLOW, each through the owner's dtctl
 *      context with the entry's own guards (window, scan limit, record limit), cached on disk so a re-run reads nothing;
 *      every other query of the page keeps its harness fixture, and the app page itself never reaches the network;
 *   2. the tab's plan (`pvs.shotlist.v1`) is downloaded and handed to the capture engine (`capture-engine.mjs`), which opens
 *      each screen in a tab of its own in the connector v4's signed-in browser (CDP on 127.0.0.1) and writes the package;
 *   3. the package goes back into the tab, which imports it with Real proof's own guards, checks each screen and builds the
 *      SE deck; the .pptx is downloaded and turned into a PDF by LibreOffice.
 * Output (git-ignored, real lab data — never commit it): `.visual-qa/screen-auto-<label>/`.
 *
 * Rules kept: no tenant other than --tenant (and never a customer tenant: rule 11); no credential read (rule 14 — the
 * engine never reads cookies or storage state; dtctl keeps its own token); nothing written to the tenant; a data budget.
 *
 * Usage:
 *   node scripts/deck-screen-auto/run-live.mjs --tenant https://abc12345.apps.dynatrace.com/ --context abc12345 \
 *     --cdp http://127.0.0.1:<port> [--label NAME] [--only N] [--plan-only] [--budget-gb 15] [--locale en] [--wait-login-min 20]
 *   node scripts/deck-screen-auto/run-live.mjs --tenant … --context … --replay <label of the plan run> --package <capture.zip>
 *
 * The page's clock is pinned for the whole run (and to the plan run's moment with --replay), so every window the app computes
 * is the same as when the plan was made: the planner reads its recorded answers again (0 B), the plan — and its shot ids —
 * come out identical, and a package captured elsewhere (the lens, in the SE's own browser) binds to its screens.
 */

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build, preview } from 'vite';

import { isBlockedTenantHost, isLocalCdp } from './capture-engine.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const require = createRequire(import.meta.url);

/** The catalog ids the tab reads (the planner's inputs, the incident pair, the deck's evidence); nothing else goes live. */
export const ALLOW = Object.freeze([
  'rca.top',
  'svc.ranking',
  'svc.totals',
  'rum.frontend.ids',
  'k8s.cluster.ids',
  'k8s.pressure',
  'sec.posture',
  'infra.capacity',
  'rca.callers',
  'incident.logs',
  'ev.*',
]);

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const log = (...parts) => console.log('[screen-auto]', ...parts);
const fail = (message) => {
  console.error(`[screen-auto] ${message}`);
  process.exit(2);
};

const tenantUrl = String(args.tenant ?? '');
let tenantHost = '';
try {
  tenantHost = new URL(tenantUrl).host.toLowerCase();
} catch {
  fail('--tenant must be the tenant URL (https://<id>.apps.dynatrace.com/)');
}
if (!/^[a-z0-9-]+\.apps\.dynatrace\.com$/.test(tenantHost)) fail(`--tenant ${tenantHost} is not a Dynatrace tenant`);
if (isBlockedTenantHost(tenantHost)) fail('a customer tenant this test never opens (AGENTS.md rule 11)');
const context = String(args.context ?? '');
if (!/^[a-z0-9-]+$/.test(context)) fail('--context <dtctl context> is required');
const cdp = args['plan-only'] === true || args.package !== undefined ? null : String(args.cdp ?? '');
if (cdp !== null && !isLocalCdp(cdp)) fail('--cdp must be the signed-in browser on this machine (http://127.0.0.1:<port>)');
const only = args.only === undefined ? null : Number(args.only);
const packageFile = args.package === undefined ? null : path.resolve(String(args.package));
if (packageFile !== null && !fs.existsSync(packageFile)) fail(`--package ${packageFile} does not exist`);
const budgetBytes = Number(args['budget-gb'] ?? 15) * 1e9;
const locale = ['en', 'pt-BR', 'es'].includes(args.locale) ? args.locale : 'en';
const label = String(args.label ?? new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19));
const outDir = path.join(repo, '.visual-qa', `screen-auto-${label.replace(/[^A-Za-z0-9_-]/g, '_')}`);
const cacheDir = path.join(repo, '.visual-qa', 'screen-auto-cache', tenantHost);
fs.mkdirSync(outDir, { recursive: true, mode: 0o700 });
fs.mkdirSync(cacheDir, { recursive: true, mode: 0o700 });

// The moment the page lives in: a fresh run takes now; a replay takes the plan run's own.
let clockIso = new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString();
if (args.replay !== undefined) {
  const earlier = path.join(repo, '.visual-qa', `screen-auto-${String(args.replay).replace(/[^A-Za-z0-9_-]/g, '_')}`, 'report.json');
  if (!fs.existsSync(earlier)) fail(`--replay ${args.replay}: no report.json there`);
  const recorded = JSON.parse(fs.readFileSync(earlier, 'utf8')).clockIso;
  if (typeof recorded !== 'string') fail(`--replay ${args.replay}: that run did not pin its clock`);
  clockIso = recorded;
}
const report = { tenantHost, startedAt: new Date().toISOString(), clockIso, replayOf: args.replay ?? null, locale, only, queries: [], scannedBytes: 0, cachedHits: 0, refused: [], steps: [] };
const step = (name, extra = {}) => {
  report.steps.push({ name, at: new Date().toISOString(), ...extra });
  log(name, Object.keys(extra).length > 0 ? JSON.stringify(extra) : '');
};
const writeReport = () => fs.writeFileSync(path.join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });

// ------------------------------------------------------------------ the live bridge (dtctl)

const allowed = (id) => typeof id === 'string' && ALLOW.some((rule) => rule === id || (rule.endsWith('*') && id.startsWith(rule.slice(0, -1))));

function dtctlQuery(request) {
  const argv = ['query', '-f', '-', '-o', 'json', '--no-agent', '--include-types', '--metadata', '--context', context, '--plain', '--no-progress'];
  if (request.startIso) argv.push('--default-timeframe-start', request.startIso);
  if (request.endIso) argv.push('--default-timeframe-end', request.endIso);
  if (Number.isFinite(request.scanLimitGbytes)) argv.push('--default-scan-limit-gbytes', String(request.scanLimitGbytes));
  if (Number.isFinite(request.maxResultRecords)) argv.push('--max-result-records', String(request.maxResultRecords));
  if (Number.isFinite(request.fetchTimeoutSeconds)) argv.push('--fetch-timeout-seconds', String(request.fetchTimeoutSeconds));
  const run = spawnSync('dtctl', argv, { input: request.query, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 180_000 });
  if (run.status !== 0) throw new Error((run.stderr || run.stdout || 'dtctl failed').split('\n').slice(0, 3).join(' '));
  const parsed = JSON.parse(run.stdout);
  const metadata = parsed.metadata ?? {};
  return {
    records: Array.isArray(parsed.records) ? parsed.records : [],
    types: Array.isArray(parsed.types) ? parsed.types : [{ indexRange: [0, 0], mappings: {} }],
    metadata: { grail: { ...metadata, scannedBytes: Number(metadata.scannedBytes ?? 0) } },
  };
}

async function liveAnswer(payload) {
  let request;
  try {
    request = JSON.parse(payload);
  } catch {
    return JSON.stringify({ ok: false });
  }
  // The page is untrusted for this purpose too: the allowlist is checked again here.
  if (!allowed(request.id) || typeof request.query !== 'string') {
    report.refused.push(request.id ?? 'unknown');
    return JSON.stringify({ ok: false });
  }
  const key = createHash('sha256').update(`${request.query}␟${request.startIso}␟${request.endIso}`).digest('hex').slice(0, 24);
  const cacheFile = path.join(cacheDir, `${key}.json`);
  if (fs.existsSync(cacheFile)) {
    report.cachedHits += 1;
    const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    report.queries.push({ id: request.id, cached: true, records: cached.records.length, scannedBytes: 0 });
    return JSON.stringify({ ok: true, data: cached });
  }
  if (report.scannedBytes >= budgetBytes) {
    report.refused.push(`${request.id} (budget)`);
    return JSON.stringify({ ok: false });
  }
  const started = Date.now();
  try {
    const data = dtctlQuery(request);
    const scanned = data.metadata.grail.scannedBytes;
    report.scannedBytes += scanned;
    report.queries.push({ id: request.id, cached: false, records: data.records.length, scannedBytes: scanned, ms: Date.now() - started });
    fs.writeFileSync(cacheFile, JSON.stringify(data), { mode: 0o600 });
    return JSON.stringify({ ok: true, data });
  } catch (error) {
    report.queries.push({ id: request.id, cached: false, error: String(error.message ?? error).slice(0, 300) });
    return JSON.stringify({ ok: false });
  }
}

// ------------------------------------------------------------------ the app (harness build), the tab, the engine

function loadChromium() {
  for (const candidate of [process.env.PVS_PLAYWRIGHT_CORE, 'playwright-core', 'playwright'].filter(Boolean)) {
    try {
      return require(candidate).chromium;
    } catch {
      // next
    }
  }
  throw new Error('playwright-core not found (PVS_PLAYWRIGHT_CORE)');
}

function runEngine(planFile, captureDir) {
  return new Promise((resolve) => {
    const loginWait = String(Math.max(20, Number(args['wait-login-min'] ?? 0) * 60) * 1000);
    const child = spawn(process.execPath, [path.join(here, 'capture-engine.mjs'), '--shots', planFile, '--tenant-host', tenantHost, '--cdp', cdp, '--out', captureDir, '--login-timeout', loginWait], { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
      process.stdout.write(chunk);
    });
    child.stderr.on('data', (chunk) => {
      output += chunk;
      process.stderr.write(chunk);
    });
    child.on('close', (code) => resolve({ code, output }));
  });
}

async function main() {
  step('build');
  process.env.PVS_HARNESS_DIST = path.join(repo, '.visual-qa', '.dist-screen-auto');
  const configFile = path.join(repo, 'scripts', 'visual', 'vite.config.mjs');
  await build({ configFile, logLevel: 'warn' });
  const server = await preview({ configFile, preview: { port: 5196, host: '127.0.0.1' } });
  const base = server.resolvedUrls.local[0];
  const chromium = loadChromium();
  // The app page is offline by construction: every host but localhost fails to resolve. Its live data comes through the bridge.
  const browser = await chromium.launch({ headless: true, args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1 , EXCLUDE localhost', '--disable-gpu', '--force-color-profile=srgb'] });
  try {
    const pageContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, locale: 'en-US', acceptDownloads: true, serviceWorkers: 'block' });
    // Pinned, not frozen: timers still run, so the page loads and settles as usual.
    await pageContext.clock.setFixedTime(new Date(clockIso));
    await pageContext.exposeFunction('__pvsLive', liveAnswer);
    await pageContext.addInitScript(
      ({ environmentUrl, allow }) => {
        window.__PVS_LIVE__ = { environmentUrl, allow };
      },
      { environmentUrl: `https://${tenantHost}/`, allow: [...ALLOW] },
    );
    const page = await pageContext.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') report.steps.push({ name: 'console-error', text: message.text().slice(0, 300) });
    });

    const params = new URLSearchParams({ scenario: 'rich', locale, exec: '0', state: 'seeded', as: 'se' });
    step('open-tab');
    await page.goto(`${base}ui/wrapup/screen-auto?${params}`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await page.waitForSelector('[data-testid="sa-plan"][data-ready="true"]', { timeout: 300_000 });
    // The SE deck: every print stands in it, marked as not reviewed (the customer deck waits for approvals in Real proof).
    await page.getByRole('radio', { name: /^SE/ }).click({ timeout: 10_000 }).catch(async () => page.getByText(/^SE \(/).first().click());
    await page.waitForSelector('[data-testid="sa-plan"][data-ready="true"]', { timeout: 120_000 });
    const planned = Number(await page.getAttribute('[data-testid="sa-plan"]', 'data-count'));
    step('plan', { planned, scannedGB: +(report.scannedBytes / 1e9).toFixed(3) });
    await page.screenshot({ path: path.join(outDir, '1-plan.png'), fullPage: true });
    if (planned === 0) throw new Error('no screen planned');

    // Fase 1: the plan download sits in the folded manual path.
    await page.click('.pvs-sa__manual summary');
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.click('[data-testid="sa-shotlist"]')]);
    const planFile = path.join(outDir, 'plan.json');
    await download.saveAs(planFile);
    const list = JSON.parse(fs.readFileSync(planFile, 'utf8'));
    if (packageFile === null && only !== null && Number.isFinite(only)) {
      list.shots = list.shots.slice(0, only);
      fs.writeFileSync(planFile, `${JSON.stringify(list, null, 2)}\n`, { mode: 0o600 });
    }
    report.plan = list.shots.map((shot) => ({ id: shot.id, kind: shot.kind, app: /\/ui\/(?:apps|intent)\/([^/]+)/.exec(shot.url)?.[1] ?? null, anchors: shot.anchors?.length ?? 0 }));
    step('plan-saved', { shots: list.shots.length });
    report.planId = list.planId;
    writeReport();
    if (cdp === null && packageFile === null) return;

    const captureDir = path.join(outDir, 'capture');
    fs.rmSync(captureDir, { recursive: true, force: true });
    fs.rmSync(`${captureDir}.zip`, { force: true });
    if (packageFile !== null) {
      // A package captured elsewhere (the lens): its manifest is read here only for the report; the tab imports it with its own guards.
      const JSZip = require(path.join(repo, 'node_modules', 'jszip'));
      const zip = await JSZip.loadAsync(fs.readFileSync(packageFile));
      const manifest = JSON.parse(await zip.file('manifest.json').async('string'));
      report.capture = { from: path.basename(packageFile), companionVersion: manifest.companionVersion, stopReason: manifest.stopReason, shots: manifest.shots.map((shot) => ({ id: shot.id, status: shot.status, finalAppId: shot.finalAppId, anchors: shot.anchors.length, anchorKeys: [...new Set(shot.anchors.map((a) => a.key))], warnings: shot.warnings })) };
      const diagnostics = zip.file('diagnostics.json');
      if (diagnostics !== null) fs.writeFileSync(path.join(outDir, 'lens-diagnostics.json'), await diagnostics.async('string'), { mode: 0o600 });
      fs.copyFileSync(packageFile, `${captureDir}.zip`);
      step('package', { shots: manifest.shots.length });
    }
    const captureStarted = Date.now();
    const engine = packageFile !== null ? { code: 0 } : await runEngine(planFile, captureDir);
    report.engine = { code: engine.code, ms: Date.now() - captureStarted };
    const manifestFile = path.join(captureDir, 'manifest.json');
    if (packageFile === null && fs.existsSync(manifestFile)) {
      const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
      report.capture = {
        stopReason: manifest.stopReason,
        shots: manifest.shots.map((shot) => ({ id: shot.id, status: shot.status, finalAppId: shot.finalAppId, anchors: shot.anchors.length, anchorKeys: [...new Set(shot.anchors.map((a) => a.key))], numbers: shot.anchors.reduce((n, a) => n + (a.numbers?.length ?? 0), 0), masks: shot.maskSuggestions.length, timeframe: shot.timeframeLabel, warnings: shot.warnings })),
      };
    }
    step('captured', { code: engine.code });
    writeReport();
    if (!fs.existsSync(`${captureDir}.zip`)) throw new Error('the engine wrote no package');

    await page.setInputFiles('[data-testid="sa-import"]', `${captureDir}.zip`);
    await page.waitForSelector('[data-testid="sa-capture"][data-phase="done"], [data-testid="sa-capture"][data-phase="refused"]', { timeout: 120_000 });
    const phase = await page.getAttribute('[data-testid="sa-capture"]', 'data-phase');
    if (phase !== 'done') throw new Error(`the tab refused the package: ${await page.textContent('[data-testid="sa-capture"]')}`);
    step('imported');

    // The deck: the evidence read, the images baked, then the download.
    await page.waitForSelector('[data-testid="prt-download-deck"]', { timeout: 600_000 });
    await page.waitForFunction(() => !/Reading the evidence of the prints|Preparing the images with their masks/.test(document.body.innerText), null, { timeout: 600_000 });
    report.checks = await page.evaluate(() =>
      [...document.querySelectorAll('[data-testid="sa-checks"] tbody tr')].map((row) => ({
        slot: row.getAttribute('data-slot'),
        inDeck: row.getAttribute('data-in-deck') === 'true',
        seal: row.getAttribute('data-seal'),
        cells: [...row.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? ''),
      })),
    );
    report.summary = await page.textContent('[data-testid="sa-checks-summary"]').catch(() => null);
    // How far it goes with no one: the approval the tab gives on its own (or the SE's one click), and why each other screen waits.
    if ((await page.$('[data-testid="sa-approve-result"]')) === null) await page.click('[data-testid="sa-approve"]').catch(() => undefined);
    report.approval = await page.textContent('[data-testid="sa-approve-result"]', { timeout: 60_000 }).catch(() => null);
    const approvalRows = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('[data-testid="sa-checks"] tbody tr')].map((row) => ({
          slot: row.getAttribute('data-slot'),
          layout: row.getAttribute('data-layout'),
          approval: row.getAttribute('data-approval'),
          why: row.getAttribute('data-why'),
          masks: Number(row.getAttribute('data-masks') ?? 0),
          cells: [...row.querySelectorAll('td')].map((cell) => cell.textContent?.trim() ?? ''),
        })),
      );
    report.approvalRows = await approvalRows();
    // --mask-logs: the SE's one choice for Logs (mask the message column), measured after the automatic pass.
    if (args['mask-logs'] === true) {
      await page.click('[data-testid="sa-mask-logs"]');
      await page.waitForTimeout(3000);
      report.approvalWithMaskedLogs = await page.textContent('[data-testid="sa-approve-result"]').catch(() => null);
      report.approvalRowsMasked = await approvalRows();
    }
    await page.screenshot({ path: path.join(outDir, '2-checks.png'), fullPage: true });
    const [deck] = await Promise.all([page.waitForEvent('download', { timeout: 300_000 }), page.click('[data-testid="prt-download-deck"]')]);
    const deckFile = path.join(outDir, deck.suggestedFilename());
    await deck.saveAs(deckFile);
    report.deck = path.basename(deckFile);
    step('deck', { file: report.deck });
    const pdf = spawnSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', outDir, deckFile], { encoding: 'utf8', timeout: 300_000 });
    report.pdf = pdf.status === 0 ? path.basename(deckFile).replace(/\.pptx$/, '.pdf') : null;
    step('pdf', { ok: pdf.status === 0 });
    // 3.9.8: "Imprimir em PDF" prints the deck, not the page — the tab printed as the browser prints it (print media, the
    // tab's own DECK_PRINT_CSS), one page per slide of its preview.
    const slidesShown = await page.locator('li[data-wrap-slide]').count();
    await page.emulateMedia({ media: 'print' });
    const tabPdf = path.join(outDir, 'tab-print.pdf');
    await page.pdf({ path: tabPdf, preferCSSPageSize: true, printBackground: true });
    await page.emulateMedia({ media: 'screen' });
    const tabPages = (fs.readFileSync(tabPdf, 'latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    report.tabPrint = { slides: slidesShown, pages: tabPages };
    step('tab-print', report.tabPrint);
    // --customer: the customer deck too (approved screens only, masks burned in).
    if (args.customer === true) {
      // The profile's label in the run's language ("Customer" / "Cliente"), and the wait for its images in any of them.
      await page.getByText(/^(Customer|Cliente)$/).first().click({ timeout: 10_000 });
      await page.waitForTimeout(1500);
      await page.waitForFunction(() => !document.querySelector('[data-testid="prt-deck-wait"]'), null, { timeout: 600_000 });
      const [customer] = await Promise.all([page.waitForEvent('download', { timeout: 300_000 }), page.click('[data-testid="prt-download-deck"]')]);
      const customerFile = path.join(outDir, `customer-${customer.suggestedFilename()}`);
      await customer.saveAs(customerFile);
      const customerPdf = spawnSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', outDir, customerFile], { encoding: 'utf8', timeout: 300_000 });
      report.customerDeck = path.basename(customerFile);
      report.customerPdf = customerPdf.status === 0 ? path.basename(customerFile).replace(/\.pptx$/, '.pdf') : null;
      step('customer-deck', { file: report.customerDeck, pdf: report.customerPdf !== null });
    }
  } finally {
    report.finishedAt = new Date().toISOString();
    report.scannedGB = +(report.scannedBytes / 1e9).toFixed(3);
    writeReport();
    await browser.close().catch(() => undefined);
    await server.close();
  }
}

main().then(
  () => log(`done · ${outDir}`),
  (error) => {
    report.error = String(error?.message ?? error);
    writeReport();
    console.error(`[screen-auto] ${report.error}`);
    process.exitCode = 1;
  },
);
