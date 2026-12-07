#!/usr/bin/env node
/**
 * PoC Automation Lens — local self-test (2026-12-05). No tenant: a fake one on 127.0.0.1 whose app frame is served from
 * `localhost` (another site, so Chromium puts it in a process of its own, as the platform's app frames may be).
 *
 * Loads the unpacked lens in Chromium, opens its page with `#fixture` (the only way a loopback tenant is accepted), hands it
 * a two-screen plan, runs "Capturar todas" and checks the package: the manifest's shape against the import's rules, the
 * pictures' size and hashes, the labels found in the top frame and in the other-site frame at the right place, the wait for
 * a busy indicator, the mask suggestion, and that the lens's window was closed.
 *
 *   node scripts/deck-screen-auto/lens-selftest.mjs
 */

import fs from 'node:fs';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const require = createRequire(import.meta.url);
const JSZip = require(path.join(repo, 'node_modules', 'jszip'));
const { chromium } = require(process.env.PVS_PLAYWRIGHT_CORE ?? 'playwright-core');
const lensDir = process.env.PVS_LENS_DIR ?? path.join(here, 'lens');

const checks = [];
const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const frameServer = await listen((req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  // A busy indicator for the first 1.5 s, then the labels the plan names.
  res.end(`<!doctype html><html lang="en"><body style="margin:0;font:16px sans-serif">
    <div id="busy" role="progressbar" style="width:100px;height:10px;background:#888"></div>
    <div style="position:absolute;left:300px;top:200px"><span>30</span> <span>Users</span></div>
    <div style="position:absolute;left:300px;top:260px">Events 19</div>
    <div style="position:absolute;left:300px;top:320px">owner: someone@example.com</div>
    <div style="position:absolute;left:300px;top:380px">Last 2 hours</div>
    <div style="position:absolute;left:600px;top:400px;width:60px;height:30px;background:#ff0000;color:#ff0000;font:12px sans-serif">MARK</div>
    <script>setTimeout(() => document.getElementById('busy').remove(), 1500);</script>
  </body></html>`);
});
const framePort = frameServer.address().port;

const tenant = await listen((req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  // 0.1.1: a screen Chrome would not paint — one flat colour — must come back "not captured", never as a blank print.
  if (req.url.includes('/blank/')) return res.end('<!doctype html><html lang="en"><body style="margin:0;background:#151515"></body></html>');
  const frameSrc = `http://localhost:${framePort}/app`;
  res.end(`<!doctype html><html lang="en"><body style="margin:0;font:16px sans-serif">
    <nav style="position:fixed;left:0;top:0;width:229px;height:100vh;background:#223"></nav>
    <main style="position:fixed;left:229px;top:0;right:0;bottom:0">
      <h1 style="margin:0;padding:10px 20px;height:40px;font-size:20px">Problem P-1</h1>
      <iframe src="${frameSrc}" style="position:absolute;left:0;top:60px;width:100%;height:calc(100% - 60px);border:0"></iframe>
    </main>
  </body></html>`);
});
const tenantHost = `127.0.0.1:${tenant.address().port}`;

const plan = {
  schema: 'pvs.shotlist.v1',
  tenantHost,
  generatedAt: new Date().toISOString(),
  planId: 'selftest0001',
  purpose: 'capture',
  shots: [
    { id: 'problem--p-1', title: 'Problem P-1', url: `http://${tenantHost}/ui/apps/dynatrace.davis.problems/problem/1`, settleMs: 300, kind: 'problem', anchors: [{ key: 'identity', match: ['P-1'] }, { key: 'users', match: ['Users'] }, { key: 'events', match: ['Events'] }, { key: 'mark', match: ['MARK'] }] },
    { id: 'blank--screen', title: 'Blank', url: `http://${tenantHost}/ui/apps/dynatrace.blank/blank/1`, settleMs: 300, kind: 'custom', anchors: [] },
    { id: 'logs--errors', title: 'Logs', url: `http://${tenantHost}/ui/apps/dynatrace.logs/#q=error`, settleMs: 300, kind: 'logs-errors', anchors: [{ key: 'users', match: ['Users'] }] },
  ],
};
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'pvs-lens-selftest-'));
const planFile = path.join(work, 'plan.json');
fs.writeFileSync(planFile, JSON.stringify(plan));

const context = await chromium.launchPersistentContext(path.join(work, 'profile'), {
  channel: 'chromium',
  headless: true,
  acceptDownloads: true,
  args: [`--disable-extensions-except=${lensDir}`, `--load-extension=${lensDir}`],
});
let zipPath = null;
try {
  let [worker] = context.serviceWorkers();
  worker ??= await context.waitForEvent('serviceworker', { timeout: 15_000 });
  const extensionId = new URL(worker.url()).host;
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/lens.html#fixture`);
  await page.setInputFiles('#plan', planFile);
  await page.waitForFunction(() => !document.getElementById('all').disabled, null, { timeout: 10_000 });
  // 0.1.2: the person's browser zooms the tenant's site to 90 % (as the owner's did): the lens must still align.
  await page.evaluate(async (url) => {
    const tab = await chrome.tabs.create({ url, active: false });
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await chrome.tabs.setZoom(tab.id, 0.9);
  }, `http://${tenantHost}/ui/apps/dynatrace.launcher/getting-started`);
  const pagesBefore = context.pages().length;
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), page.click('#all')]);
  zipPath = path.join(work, download.suggestedFilename());
  await download.saveAs(zipPath);
  check('the lens closed its own window', context.pages().length === pagesBefore, `${context.pages().length} pages, ${pagesBefore} before`);
  console.log(await page.textContent('#log'));
  // The lens page after a capture, in the app's look (PVS_LENS_SHOT: where to keep the picture).
  if (process.env.PVS_LENS_SHOT) await page.screenshot({ path: process.env.PVS_LENS_SHOT, fullPage: true });
} finally {
  await context.close();
  tenant.close();
  frameServer.close();
}

const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
const manifest = JSON.parse(await zip.file('manifest.json').async('string'));
const diagnostics = JSON.parse(await zip.file('diagnostics.json').async('string'));
check('manifest schema and version', manifest.schema === 'pvs.capture.manifest.v1' && /^1\./.test(manifest.companionVersion), manifest.companionVersion);
check('manifest tenant is the plan’s', manifest.tenantHost === tenantHost);
check('viewport and start time', manifest.viewport?.width === 1920 && manifest.viewport?.height === 1080 && !Number.isNaN(Date.parse(manifest.startedAt)));
const SHOT_FILE = /^shots\/\d{2}_[a-z0-9][a-z0-9_-]{0,63}\.jpe?g$/;
const blank = manifest.shots.find((shot) => shot.id === 'blank--screen');
check('a blank frame is refused, not kept', blank?.status === 'error' && blank.file === null && blank.warnings.some((w) => w.startsWith('blank_frame')), JSON.stringify(blank?.warnings));
for (const shot of manifest.shots.filter((item) => item.id !== 'blank--screen')) {
  check(`${shot.id}: landed`, shot.status === 'ok', `${shot.status} ${shot.finalUrl}`);
  check(`${shot.id}: file name`, SHOT_FILE.test(shot.file ?? ''), shot.file);
  const bytes = await zip.file(shot.file)?.async('uint8array');
  check(`${shot.id}: picture in the zip`, bytes !== undefined && bytes[0] === 0xff && bytes[1] === 0xd8);
  if (bytes !== undefined) {
    check(`${shot.id}: hash`, createHash('sha256').update(bytes).digest('hex') === shot.sha256);
    // JPEG frame header: 1720 × 1080 (1920 − the 200 px navigation).
    let w = null;
    let h = null;
    for (let i = 2; i < bytes.length - 9; ) {
      if (bytes[i] !== 0xff) break;
      const marker = bytes[i + 1];
      const length = (bytes[i + 2] << 8) | bytes[i + 3];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        h = (bytes[i + 5] << 8) | bytes[i + 6];
        w = (bytes[i + 7] << 8) | bytes[i + 8];
        break;
      }
      i += 2 + length;
    }
    check(`${shot.id}: 1720×1080`, w === 1720 && h === 1080, `${w}×${h}`);
  }
  for (const anchor of shot.anchors) check(`${shot.id}: anchor ${anchor.key} well formed`, [anchor.x, anchor.y, anchor.width, anchor.height, anchor.fx, anchor.fy].every(Number.isFinite) && anchor.hit >= 0 && anchor.hit <= 2);
}
const problem = manifest.shots.find((shot) => shot.id === 'problem--p-1');
const keys = new Set(problem.anchors.map((anchor) => anchor.key));
check('label in the top frame found (identity)', keys.has('identity'));
check('labels inside the other-site frame found', keys.has('users') && keys.has('events'), [...keys].join(','));
const users = problem.anchors.find((anchor) => anchor.key === 'users');
// "Users" sits at 300 + the "30 " before it, 200 + 60 px down in the frame; the frame starts at x 200 (= the crop) and y 60.
check('frame label placed in crop pixels', users !== undefined && users.x > 300 && users.x < 360 && users.y > 255 && users.y < 270, users && `${users.x},${users.y}`);
check('the number beside the label read', users?.numbers?.includes('30'), JSON.stringify(users?.numbers));
check('a mask suggested for the e-mail', problem.maskSuggestions.some((mask) => mask.reason === 'email'));
check('the timeframe label read', problem.timeframeLabel === 'Last 2 hours', problem.timeframeLabel);
const diag = diagnostics.shots.find((item) => item.id === 'problem--p-1');
check('waited for the busy indicator', diag.busyRounds >= 2, `${diag.busyRounds} rounds`);
check('the other-site frame read through its own session', diag.frames.some((frame) => /localhost/.test(frame.frame) && frame.ok && frame.hits > 0), JSON.stringify(diag.frames));

// 0.1.2: the picture and the page's coordinates agree pixel for pixel (a browser zoom once shifted them ~25 px).
const mark = problem.anchors.find((anchor) => anchor.key === 'mark');
const shotBytes = await zip.file(problem.file).async('nodebuffer');
const { chromium: probeChromium } = require(process.env.PVS_PLAYWRIGHT_CORE ?? 'playwright-core');
const probe = await probeChromium.launch({ headless: true });
const probePage = await probe.newPage();
const pixel = await probePage.evaluate(
  async ({ b64, x, y }) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const at = (px, py) => Array.from(ctx.getImageData(px, py, 1, 1).data.slice(0, 3));
    return { inside: at(x + 40, y + 2), before: at(x - 6, y + 2) };
  },
  { b64: shotBytes.toString('base64'), x: mark?.x ?? 0, y: mark?.y ?? 0 },
);
await probe.close();
const red = ([r, g, b]) => r > 200 && g < 60 && b < 60;
check('the picture matches the page coordinates (a red block where its label says)', mark !== undefined && red(pixel.inside) && !red(pixel.before), JSON.stringify({ mark: mark && [mark.x, mark.y], ...pixel }));
const zoomDiag = diagnostics.shots.find((item) => item.id === 'problem--p-1');
check('the lens set its own tab to 100 % zoom', zoomDiag?.zoom === 1 && diagnostics.zoomError === undefined, `${zoomDiag?.zoom} ${diagnostics.zoomError ?? ''}`);

const failed = checks.filter((item) => !item.ok);
for (const item of checks) console.log(`${item.ok ? 'ok  ' : 'FAIL'} ${item.name}${item.detail ? ` — ${item.detail}` : ''}`);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed · ${zipPath}`);
process.exitCode = failed.length === 0 ? 0 : 1;
