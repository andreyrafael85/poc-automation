#!/usr/bin/env node
/**
 * PoC Automation 3.0 — Deck Screen Auto capture engine (2026-12-05, engine 1.2.0), the 3.2.7 capture companion brought back
 * from `a46f8e0` for the "Deck Screen Auto" test tab, with three changes:
 *   - the customer tenants are refused by their SHA-256 (the app's own `BLOCKED_TENANT_SHA256`), on every run, and never
 *     named in this file;
 *   - attached with --cdp, it opens a tab of its own in the attached browser (sized 1920×1080 for itself only) and closes it
 *     at the end; it never takes over a tab it did not open, and if its tab lands on sign-on it stops;
 *   - no self-test and no noVNC: the signed-in browser is the connector v4's session daemon (`dynatrace-v4 auth login`).
 * Everything below this paragraph is the 3.2.7 text, kept as it was.
 *
 * PoC Value Studio — capture companion (3.2.7, companion 1.1.0).
 *
 * Turns the app's shot list (`pvs.shotlist.v1`, downloaded from Report SE → "Teste Deck Wrapup
 * Print") into real Dynatrace screenshots, using a browser where a PERSON signed in by hand. The
 * script never sees a credential: it does not read cookies, storage state or tokens, it sends no
 * input events at all (it only navigates and reads), and it stops the batch the moment a page
 * lands on single sign-on or leaves the tenant it was told to work on.
 *
 * Two ways to reach the signed-in browser:
 *   --launch            opens a visible Chromium (or --channel chrome|msedge) with a throw-away
 *                       profile that is deleted when the run ends; the SE signs in in that window
 *                       (SE laptop — UNVERIFIED until the owner runs it once). `--profile persist`
 *                       keeps the session in ~/.pvs-capture/<tenant-host> until `--forget`.
 *   --cdp <url>         attaches to a browser already running with remote debugging on THIS
 *                       machine (the VM's browser behind noVNC, where the owner signed in). Only
 *                       127.0.0.1 / localhost / [::1] are accepted. On the VM use `run-vm.sh`.
 *
 * Safety (S1–S12 of the 3.2.7 spec): `--tenant-host` is required and must equal the shot list's
 * host; hosts in PVS_DENY_HOSTS are refused; PVS_VM=1 refuses --launch; generic entity links,
 * bare intents and licensing/billing/cost pages are refused before anything opens; a landing on
 * another host stops the batch without a screenshot; on-screen text that reaches the manifest is
 * redacted; the output folder is private (0700) and the ZIP 0600.
 *
 * Every shot is taken in the SAME tab the person signed in with — the platform validates the
 * session per tab, so a new tab falls back to sign-on (learned on 2026-09-30). For each shot:
 * navigate (through the launcher first when only the #hash would change), wait for the network
 * and for busy indicators to settle, check where the page really landed (sign-on → stop; another
 * host → stop; the launcher instead of the requested app → "unresolved_link"; another app →
 * "unexpected_page"), crop the platform's 200 px navigation (1720×1080 CSS px, also on HiDPI), save
 * a JPEG (quality 82), then read the screen: up to 3 hits per anchor label (with the numbers next
 * to them), the timeframe label ("Last 30 minutes") and rectangles that look sensitive (e-mails,
 * IPs, cloud host names, URLs, UUIDs, money, secrets) as mask suggestions — never the text itself.
 *
 * Output: <out>/manifest.json (`pvs.capture.manifest.v1`, companion 1.1.0 fields are additive),
 * <out>/shots/NN_<id>.jpg and, with --zip (default on), <out>.zip holding the same files — the file
 * the app imports. `--probe` runs the same navigation and checks but writes no screenshot.
 *
 * Usage:
 *   node pvs-capture.mjs --shots <pvs-shotlist.json> --tenant-host <host> (--cdp http://127.0.0.1:9222 | --launch) [options]
 *   node pvs-capture.mjs --forget --tenant-host <host>     # deletes ~/.pvs-capture/<host> and exits
 *   (no self-test since 2026-12-05)
 * Options: --out <dir> · --zip true|false · --crop auto|200|none · --settle <ms> · --nav-timeout <ms>
 *          --login-timeout <ms> · --raw true|false (also keep the uncropped PNG)
 *          --profile ephemeral|persist|<dir> · --probe · --only <id,id> · --channel chrome|msedge
 * Exit codes: 0 all ok · 1 crash · 2 usage, invalid shot list or Playwright missing · 3 not signed
 *             in or session lost · 4 finished with ≥ 1 shot not ok · 5 safety refusal
 *
 * Needs Playwright: set PVS_PLAYWRIGHT_CORE to a playwright-core folder, or install one where Node
 * can resolve it (`npm i playwright-core` + `npx playwright install chromium`).
 */

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

export const SHOTLIST_SCHEMA = 'pvs.shotlist.v1';
export const MANIFEST_SCHEMA = 'pvs.capture.manifest.v1';
export const COMPANION_VERSION = '1.2.0';
export const SHOT_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const VIEWPORT = { width: 1920, height: 1080 };
const NAV_WIDTH = 200;
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);
const LAUNCHER_PATH = '/ui/apps/dynatrace.launcher/';
const SCRIPT = fileURLToPath(import.meta.url);

/** The rules the safety deltas (S1–S12) are made of, in one place so the tests can pin them. */
export const SAFETY = Object.freeze({
  /** S1: the only tenant hosts a run may target. */
  tenantHost: /^[a-z0-9-]+\.(apps\.dynatrace\.com|live\.dynatrace\.com|apps\.dynatracelabs\.com)$/,
  /** S1: the self-test's fake tenant, allowed only with PVS_CAPTURE_FIXTURE=1. */
  fixtureHost: /^127\.0\.0\.1:\d{1,5}$/,
  /** S3: an intent link must name its intent (`/ui/intent/<app>/<intent>`). */
  intentPath: /^\/ui\/intent\/[a-z0-9.]+\/[A-Za-z0-9_.-]+$/,
  /** S3: commercial screens never enter a deck (same list as the app's planner). */
  commercialDeny: /(licen[cs]|billing|subscription|cost|consumption|\bdps\b|account-?management|pricing)/i,
  shotId: SHOT_ID,
  env: Object.freeze({ deny: 'PVS_DENY_HOSTS', vm: 'PVS_VM', fixture: 'PVS_CAPTURE_FIXTURE' }),
  exit: Object.freeze({ ok: 0, crash: 1, usage: 2, session: 3, notOk: 4, safety: 5 }),
  jpegQuality: 82,
  maxHits: 3,
  maxCandidates: 5,
  maxNumbers: 4,
  nearChars: 60,
  labelChars: 80,
  titleChars: 120,
  timeframeChars: 40,
  maxMasks: 200,
  maxNodes: 20_000,
  maxTextNode: 4000,
});
const EXIT = SAFETY.exit;

/**
 * Mask suggestions: hard-coded here, never taken from the shot list, so a bad list cannot switch
 * them off. Only the reason and the rectangle leave the page, never the matched text.
 */
export const MASK_PATTERNS = Object.freeze([
  { reason: 'email', source: '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}' },
  // IPv4, and IPv6 (eight groups, or one `::` with a digit somewhere) — the app's redaction knows both (3.2.7 review PS-1).
  {
    reason: 'ipv4',
    source:
      '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b|(?<![\\w:.])(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}(?![\\w:])|(?<![\\w:.])(?=[0-9a-f:]*\\d)(?:[0-9a-f]{1,4}:){1,6}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,5})?(?![\\w:])',
  },
  { reason: 'tenant-url', source: '[a-z0-9-]+\\.(?:apps\\.)?(?:live\\.)?dynatrace(?:labs)?\\.com' },
  { reason: 'url', source: 'https?:\\/\\/[^\\s"\'<>]+' },
  {
    reason: 'cloud-host',
    source:
      '\\bip-\\d{1,3}-\\d{1,3}-\\d{1,3}-\\d{1,3}(?:\\.[a-z0-9.-]+)?\\b|\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.(?:ec2|compute)\\.internal\\b|\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.internal\\.cloudapp\\.net\\b' +
      // Public cloud and in-cluster names, and a GCE `vm.c.<project>` (cut short on screen or not) — 3.2.7 review PS-1.
      '|\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.(?:amazonaws\\.com|cloudapp\\.azure\\.com|azurewebsites\\.net|cluster\\.local)\\b|\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.c\\.[a-z][a-z0-9-]*(?:\\.internal)?\\b' +
      // A GCP resource path (`projects/<project-id>/zones/…`) names the same project.
      '|\\bprojects\\/[a-z][a-z0-9-]*',
  },
  { reason: 'uuid', source: '\\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\b' },
  // The whole amount, not only its first digit (§6.6's `…\s?\d`): an accepted suggestion is the
  // solid fill itself, so "R$ 1.234,56" covered up to "R$ 1" would leave ".234,56" on the slide.
  { reason: 'money', source: '(?:R\\$|US\\$|€|£|\\$)\\s?\\d(?:[\\d.,]*\\d)?' },
  { reason: 'secret-pair', source: '\\b(?:pass(?:word)?|token|api[_-]?key|secret)\\s*[=:]\\s*\\S+' },
]);
const MASK_REASONS = new Set(MASK_PATTERNS.map((pattern) => pattern.reason));
const TIMEFRAME_LABEL = '^Last (?:\\d+ (?:minutes?|hours?|days?)|minute|hour|day)$';

// ---------------------------------------------------------------------------------- arguments

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = 'true';
    else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

const bool = (value, fallback) => (value === undefined ? fallback : !/^(false|0|no)$/i.test(value));
const int = (value, fallback) => {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
const firstLine = (error) => String(error?.message ?? error).split('\n')[0];

/** Log text without query strings or hashes: logs show where a page is, never what it carries. */
const scrubUrls = (text) => String(text).replace(/(https?:\/\/[^\s/?#"'<>]+[^\s?#"'<>]*)[?#][^\s"'<>]*/gi, '$1');

const USAGE = [
  'usage: node pvs-capture.mjs --shots <pvs-shotlist.json> --tenant-host <host> (--cdp http://127.0.0.1:9222 | --launch) [options]',
  '       node pvs-capture.mjs --forget --tenant-host <host>',

  'options: --out <dir> · --zip true|false · --crop auto|200|none · --settle <ms> · --nav-timeout <ms> · --login-timeout <ms>',
  '         --raw true|false · --profile ephemeral|persist|<dir> · --probe · --only <id,id> · --channel chrome|msedge',
].join('\n');

// ---------------------------------------------------------------------------------- safety

/** The tenant id of a host (`abc12345` of `abc12345.apps.dynatrace.com`): its first label. */
const tenantIdOf = (host) => host.split(/[.:]/)[0];

/**
 * The owner's lab VM (3.2.7 review PS-8). `run-vm.sh` marks a run there with PVS_VM=1 and denies
 * the customer tenants; a run started on the VM with plain `node pvs-capture.mjs` is recognised by
 * the VM's account instead, so the same guards hold without the wrapper.
 */
export const VM = Object.freeze({
  // The VM's account, from the environment (never written in the code): PVS_VM_ACCOUNT.
  account: process.env.PVS_VM_ACCOUNT ?? '',
  /** Customer tenants are refused by their SHA-256 (BLOCKED_TENANT_SHA256), never named here. */
  denyHosts: Object.freeze([]),
});

/** What the script knows about the machine it runs on (`checkTenantHost`'s 4th argument; pure when given). */
export function machineFacts() {
  let account = '';
  try {
    account = os.userInfo().username;
  } catch {
    account = '';
  }
  return { vmAccount: process.platform === 'linux' && VM.account !== '' && account === VM.account };
}

/**
 * S1/S2/S7: may this run target this tenant? `--tenant-host` is required, must look like a
 * Dynatrace tenant (or the self-test's 127.0.0.1 tenant with PVS_CAPTURE_FIXTURE=1), must not be in
 * PVS_DENY_HOSTS, must equal the shot list's host (when a list is given), and the VM (PVS_VM=1)
 * never launches a browser of its own. A refusal means exit 5.
 *
 * The deny list guards a customer TENANT, not one spelling of it: an entry also refuses the same
 * tenant id on another Dynatrace domain (`abc12345.live.dynatrace.com`), and entries written as a
 * URL or as a bare id are read as their host / id.
 *
 * On the VM — PVS_VM=1, or `machine.vmAccount` when the script was started without `run-vm.sh` —
 * the customer tenants (`VM.denyHosts`) are always denied, and --launch is refused (on the VM's
 * account without PVS_VM, only the self-test's fixture tenant may still launch its headless browser).
 */
/** The customer tenants (AGENTS.md rule 11), as SHA-256 of their environment id — the same list as the app's `tenantGuard.ts`. */
export const BLOCKED_TENANT_SHA256 = Object.freeze([
  'd0af30ffe99291f1e3e9a65c7000b749a4237d9afe71ec3bcc58b77af41f7fef',
  'cbfb075bad77dd6da6c4b32b5ef5e078863dd07c15def84278d34b1a5d51a2a7',
]);

/** True when the host (or a bare id) is one of the blocked customer tenants. */
export function isBlockedTenantHost(hostOrId) {
  const id = String(hostOrId ?? '').trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split(/[./?#]/)[0].replace(/[^a-z0-9-]/g, '');
  return id !== '' && BLOCKED_TENANT_SHA256.includes(createHash('sha256').update(id).digest('hex'));
}

export function checkTenantHost(args, list, env = process.env, machine = { vmAccount: false }) {
  const refuse = (reason, message) => ({ ok: false, host: null, reason, message });
  const value = typeof args?.['tenant-host'] === 'string' ? args['tenant-host'].trim().toLowerCase() : '';
  if (value === '' || value === 'true') return refuse('missing', '--tenant-host <host> is required');
  if (isBlockedTenantHost(value)) return refuse('denied', 'a customer tenant this tool never opens (AGENTS.md rule 11)');
  const markedVm = env?.[SAFETY.env.vm] === '1';
  const onVm = markedVm || machine?.vmAccount === true;
  const denied = [...String(env?.[SAFETY.env.deny] ?? '').split(','), ...(onVm ? VM.denyHosts : [])]
    .map((entry) => entry.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, ''))
    .filter((entry) => entry !== '');
  if (denied.some((entry) => entry === value || tenantIdOf(entry) === tenantIdOf(value))) {
    return refuse('denied', `host refused by ${SAFETY.env.deny}${onVm ? ' or the VM\'s own deny list' : ''}`);
  }
  const fixture = env?.[SAFETY.env.fixture] === '1';
  const fixtureHost = fixture && SAFETY.fixtureHost.test(value);
  if (!SAFETY.tenantHost.test(value) && !fixtureHost) {
    return refuse('pattern', `--tenant-host ${value} is not a Dynatrace tenant host (<id>.apps.dynatrace.com)`);
  }
  if (args?.launch !== undefined && (markedVm || (onVm && !fixtureHost))) {
    return refuse('vm_launch', '--launch is not allowed on the VM (PVS_VM=1 or the VM account): attach with --cdp to the browser the owner signed in with, through ./run-vm.sh');
  }
  if (list !== null && list !== undefined) {
    const listHost = typeof list.tenantHost === 'string' ? list.tenantHost.trim().toLowerCase() : '';
    if (listHost !== value) return refuse('mismatch', `--tenant-host ${value} does not match the shot list's tenantHost`);
  }
  return { ok: true, host: value, reason: null, message: null };
}

/**
 * S3: why a URL is refused before it is ever opened — 'entity' (generic `/ui/entity/` links land
 * on the launcher), 'intent' (an intent without its id), 'commercial' (licensing, billing, cost…),
 * 'malformed' — or null when it may be captured. Checked over the decoded path and hash.
 */
export function isRefusedPath(value) {
  let url;
  try {
    url = value instanceof URL ? value : new URL(String(value));
  } catch {
    return 'malformed';
  }
  if (url.pathname.startsWith('/ui/entity/')) return 'entity';
  if (url.pathname.startsWith('/ui/intent/') && !SAFETY.intentPath.test(url.pathname)) return 'intent';
  let decoded;
  try {
    decoded = decodeURIComponent(`${url.pathname}${url.hash}`);
  } catch {
    return 'malformed';
  }
  return SAFETY.commercialDeny.test(decoded) ? 'commercial' : null;
}

/**
 * S11: on-screen text that reaches the manifest (anchor labels, page titles) is untrusted. E-mails,
 * IPv4, `ip-a-b-c-d` and cloud-internal host names, tenant hosts, URLs, UUIDs and `key=secret`
 * pairs become ‹›; control and bidi characters go; the result is cut at 80 characters.
 */
const REDACTIONS = [
  /https?:\/\/[^\s"'<>]+/gi,
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  /\b(?:pass(?:word)?|token|api[_-]?key|secret)\s*[=:]\s*\S+/gi,
  /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:internal|cloudapp\.net)\b/gi,
  /\bip-\d{1,3}-\d{1,3}-\d{1,3}-\d{1,3}(?:\.[a-z0-9.-]+)?\b/gi,
  /\b[a-z0-9-]+\.(?:apps\.)?(?:live\.)?dynatrace(?:labs)?\.com\b/gi,
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
];
// Control characters, zero-width marks and bidi overrides/isolates (escaped: never invisible in the source).
const UNSAFE_CHARS = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g;

export function redactLabel(text) {
  let out = String(text ?? '')
    .slice(0, 2000)
    .replace(UNSAFE_CHARS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (const pattern of REDACTIONS) out = out.replace(pattern, '‹›');
  return out.slice(0, SAFETY.labelChars);
}

/**
 * The numbers next to an anchor ("30" of "30 Users"), the only on-screen text the app keeps.
 * Same token shape as the app's `numericTokens`; dotted quads (an IPv4 such as 192.168.100.200
 * would pass as a thousands-grouped number) are never numbers.
 */
const NUMBER_TOKEN = /^\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?[KkMm%]?$/;
const DOTTED_QUAD = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export function numericTokensNode(text) {
  return String(text ?? '')
    .split(/\s+/)
    .filter((token) => NUMBER_TOKEN.test(token) && !DOTTED_QUAD.test(token))
    .slice(0, SAFETY.maxNumbers);
}

// ---------------------------------------------------------------------------------- validation

/**
 * Checks a shot list and returns the problems found (empty = valid). Every URL must be https on the
 * list's own tenant host under `/ui/`, and not a refused path (S3); `allowLocalHttp` is for the
 * self-test's fake tenant only.
 */
export function validateShotList(list, { allowLocalHttp = false } = {}) {
  const problems = [];
  if (list === null || typeof list !== 'object') return ['the shot list is not a JSON object'];
  if (list.schema !== SHOTLIST_SCHEMA) problems.push(`schema must be "${SHOTLIST_SCHEMA}"`);
  const host = typeof list.tenantHost === 'string' ? list.tenantHost.toLowerCase() : '';
  if (!/^[a-z0-9.-]+(:\d+)?$/.test(host)) problems.push('tenantHost must be a bare host name');
  if (/(^|\.)sso\./.test(host)) problems.push('tenantHost cannot be a sign-on host');
  if (!Array.isArray(list.shots) || list.shots.length === 0) problems.push('shots must be a non-empty array');
  const seen = new Set();
  for (const [index, shot] of (Array.isArray(list.shots) ? list.shots : []).entries()) {
    const where = `shots[${index}]`;
    if (typeof shot?.id !== 'string' || !SHOT_ID.test(shot.id)) problems.push(`${where}.id must match ${SHOT_ID}`);
    else if (seen.has(shot.id)) problems.push(`${where}.id "${shot.id}" is repeated`);
    else seen.add(shot.id);
    let url;
    try {
      url = new URL(shot?.url);
    } catch {
      problems.push(`${where}.url is not a URL`);
      continue;
    }
    const localHttp = allowLocalHttp && url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname);
    if (url.protocol !== 'https:' && !localHttp) problems.push(`${where}.url must be https`);
    if (url.host.toLowerCase() !== host) problems.push(`${where}.url must be on ${host}`);
    if (!url.pathname.startsWith('/ui/')) problems.push(`${where}.url must be a /ui/ page`);
    if (url.username || url.password) problems.push(`${where}.url must not carry credentials`);
    const refused = isRefusedPath(url);
    if (refused !== null) problems.push(`${where}.url is refused (${refused})`);
    if (shot.anchors !== undefined && !Array.isArray(shot.anchors)) problems.push(`${where}.anchors must be an array`);
  }
  return problems;
}

/** `http://127.0.0.1:9222` and friends only: a debugging port is a full session, never remote. */
export function isLocalCdp(value) {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'ws:') && LOCAL_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

const appIdOf = (url) => /^\/ui\/(?:apps|intent)\/([^/]+)/.exec(url.pathname)?.[1] ?? null;

/**
 * Where a page really landed, from its final URL: `session_lost` on any sign-on host (the batch
 * stops); `unexpected_page` with `offTenant: true` on any other host (S4: the batch stops, nothing
 * of that page is captured); `error` on a browser error page; `unresolved_link` on the launcher
 * when another app was asked for; `unexpected_page` in another app than the one requested;
 * otherwise `ok`.
 */
export function classifyLandingDetailed(requestedUrl, finalUrl, tenantHost) {
  let requested;
  let landed;
  try {
    requested = new URL(requestedUrl);
    landed = new URL(finalUrl);
  } catch {
    return { status: 'error', offTenant: false };
  }
  if (/^(about|chrome-error|data):$/.test(landed.protocol)) return { status: 'error', offTenant: false };
  if (landed.host.toLowerCase() !== String(tenantHost).toLowerCase()) {
    return /sso|signin|login|auth/i.test(`${landed.hostname}${landed.pathname}`)
      ? { status: 'session_lost', offTenant: false }
      : { status: 'unexpected_page', offTenant: true };
  }
  const wanted = appIdOf(requested);
  if (landed.pathname.startsWith(LAUNCHER_PATH) && !requested.pathname.startsWith(LAUNCHER_PATH)) {
    return { status: 'unresolved_link', offTenant: false };
  }
  // An intent (`/ui/intent/<app>/…`) resolves into that app's own page.
  if (wanted !== null && appIdOf(landed) !== null && appIdOf(landed) !== wanted) return { status: 'unexpected_page', offTenant: false };
  return { status: 'ok', offTenant: false };
}

/** The 1.0 signature, kept for callers: the status of `classifyLandingDetailed`. */
export function classifyLanding(requestedUrl, finalUrl, tenantHost) {
  return classifyLandingDetailed(requestedUrl, finalUrl, tenantHost).status;
}

/**
 * S12: true when going from `current` to `next` would only change the #hash (Logs, Smartscape),
 * which a single-page app may ignore — the companion then goes through the launcher first.
 */
export function sameExceptHash(current, next) {
  try {
    const a = new URL(current);
    const b = new URL(next);
    return b.hash !== '' && a.origin === b.origin && a.pathname === b.pathname && a.search === b.search;
  } catch {
    return false;
  }
}

/** The process exit code a finished batch deserves (§6.2). */
export function exitCodeOf(manifest) {
  if (manifest?.stopReason === 'off_tenant') return EXIT.safety;
  if (manifest?.stopReason === 'session_lost') return EXIT.session;
  return Array.isArray(manifest?.shots) && manifest.shots.every((shot) => shot.status === 'ok') ? EXIT.ok : EXIT.notOk;
}

const sanitize = (value) => value.replace(/[^a-zA-Z0-9_-]/g, '_');

/** A sign-on or foreign URL keeps only its origin and path: its query may carry a login hint. */
function originAndPath(value) {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

/**
 * Records on `entry` where `page` is now (status, offTenant, final URL and app id). Returns true
 * when the batch must stop here: the page is on sign-on (S5) or on another host (S4).
 */
function recordLanding(page, shot, entry, tenantHost) {
  const finalUrl = page.url();
  const { status, offTenant } = classifyLandingDetailed(shot.url, finalUrl, tenantHost);
  const away = offTenant || status === 'session_lost';
  entry.status = status;
  entry.offTenant = offTenant;
  entry.finalUrl = away ? originAndPath(finalUrl) : finalUrl;
  let appId = null;
  try {
    appId = away ? null : appIdOf(new URL(finalUrl));
  } catch {
    appId = null;
  }
  entry.finalAppId = appId;
  if (offTenant && !entry.warnings.includes('off_tenant')) entry.warnings.push('off_tenant');
  return away;
}

// ---------------------------------------------------------------------------------- JPEG size

/** Width and height from a JPEG's frame header (SOF0…SOF15), or null when there is none. */
export function jpegSize(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 8 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    if (marker === 0xff) {
      i += 1; // fill byte
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2; // markers without a length
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null; // end of image / scan data before a frame header
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
    }
    i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
  }
  return null;
}

// ---------------------------------------------------------------------------------- ZIP (store)

const CRC = (buffer) => (typeof zlib.crc32 === 'function' ? zlib.crc32(buffer) >>> 0 : crc32Fallback(buffer));
let crcTable = null;
function crc32Fallback(buffer) {
  crcTable ??= Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** MS-DOS time and date of a moment, as ZIP headers carry them. */
function dosStamp(date) {
  const year = Math.max(1980, date.getFullYear());
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

/** A ZIP of `[{ name, data }]`, stored (JPEGs are already compressed; JSON is small). */
export function zipStore(entries, when = new Date()) {
  const stamp = dosStamp(when);
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const crc = CRC(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(0, 8); // store
    local.writeUInt16LE(stamp.time, 10);
    local.writeUInt16LE(stamp.date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBytes, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(stamp.time, 12);
    central.writeUInt16LE(stamp.date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

// ---------------------------------------------------------------------------------- browser

function loadChromium() {
  const require = createRequire(import.meta.url);
  const candidates = [
    process.env.PVS_PLAYWRIGHT_CORE,
    'playwright-core',
    'playwright-core',
    'playwright',
    'playwright',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      return require(candidate).chromium;
    } catch {
      // try the next one
    }
  }
  throw new Error('Playwright not found: set PVS_PLAYWRIGHT_CORE to a playwright-core folder (or `npm i playwright-core`).');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until a busy indicator (progress bar, aria-busy) has been absent for two checks in a row. */
async function waitForQuiet(page, budgetMs = 10_000) {
  const until = Date.now() + budgetMs;
  let quiet = 0;
  while (Date.now() < until && quiet < 2) {
    let busy = false;
    for (const frame of page.frames()) {
      try {
        busy ||= await frame.evaluate(() =>
          [...document.querySelectorAll('[role="progressbar"], [aria-busy="true"]')].some((el) => {
            const box = el.getBoundingClientRect();
            return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden';
          }),
        );
      } catch {
        // a frame that navigated away mid-check
      }
    }
    quiet = busy ? 0 : quiet + 1;
    await sleep(500);
  }
}

/** The page's CSS viewport: the emulated one, else (an attached browser has none) the window's. */
async function viewportOf(page) {
  const size = page.viewportSize();
  if (size !== null) return size;
  return page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight })).catch(() => VIEWPORT);
}

/** The x where the platform's content starts (its left navigation is 200 px wide); null when unsure. */
async function detectContentClipX(page) {
  try {
    return await page.evaluate(() => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const candidates = [...document.querySelectorAll('div, iframe, main')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > vw * 0.6 && r.height > vh * 0.6 && r.x > 100 && r.x < 300)
        .sort((a, b) => a.width * a.height - b.width * b.height);
      return candidates.length > 0 ? Math.round(candidates[0].x) : null;
    });
  } catch {
    return null;
  }
}

/**
 * In the page: the text around an anchor hit — the hit's own box, or up to two parents while
 * their text stays short — so "Users" yields "30 Users". The climb stops at the first box that
 * already shows a number: a short row of tiles ("Throughput 1.2K Throughput 8,559") would
 * otherwise hand every hit its neighbour's number. Only the numeric tokens are kept.
 */
function nearText(el, { max, token }) {
  const number = new RegExp(token);
  const hasNumber = (text) => text.split(/\s+/).some((word) => number.test(word));
  let node = el;
  for (let up = 0; up < 2 && node.parentElement && !hasNumber(node.innerText || ''); up += 1) {
    const text = (node.parentElement.innerText || '').trim();
    if (text.length > max) break;
    node = node.parentElement;
  }
  return (node.innerText || node.textContent || '').slice(0, max);
}

/**
 * Finds each anchor's label on screen, in any frame (apps run in their own frames; Playwright's
 * boxes are relative to the main viewport), and returns up to 3 hits per key in the crop's pixel
 * space and as fractions of it, each with the numbers shown next to it. The label is redacted.
 */
async function locateAnchors(page, anchors, clip) {
  const found = [];
  for (const anchor of anchors ?? []) {
    const texts = (Array.isArray(anchor?.match) ? anchor.match : []).filter((text) => typeof text === 'string' && text.trim() !== '');
    if (typeof anchor?.key !== 'string' || texts.length === 0) continue;
    const hits = [];
    for (const text of texts) {
      for (const frame of page.frames()) {
        if (hits.length >= SAFETY.maxHits) break;
        try {
          const locator = frame.getByText(text, { exact: false });
          const count = Math.min(await locator.count(), SAFETY.maxCandidates);
          for (let i = 0; i < count && hits.length < SAFETY.maxHits; i += 1) {
            const candidate = locator.nth(i);
            const box = await candidate.boundingBox({ timeout: 1000 });
            if (box === null || box.width === 0 || box.height === 0) continue;
            const x = Math.round(box.x - clip.x);
            const y = Math.round(box.y - clip.y);
            if (x < 0 || y < 0 || x > clip.width || y > clip.height) continue;
            // The same label reached through a second match text is one hit, not two.
            if (hits.some((hit) => Math.abs(hit.x - x) <= 1 && Math.abs(hit.y - y) <= 1)) continue;
            const near = await candidate.evaluate(nearText, { max: SAFETY.nearChars, token: NUMBER_TOKEN.source }).catch(() => '');
            const label = redactLabel((await candidate.textContent({ timeout: 1000 })) ?? '');
            hits.push({
              key: anchor.key,
              matched: text,
              label,
              x,
              y,
              width: Math.round(box.width),
              height: Math.round(box.height),
              fx: Number((x / clip.width).toFixed(4)),
              fy: Number((y / clip.height).toFixed(4)),
              hit: hits.length,
              numbers: numericTokensNode(typeof near === 'string' ? near : ''),
            });
          }
        } catch {
          // not in this frame
        }
      }
      if (hits.length >= SAFETY.maxHits) break;
    }
    found.push(...hits);
  }
  return found;
}

/**
 * In the page (one call per frame): visible text nodes only. Returns the rectangles of text that
 * matches a mask pattern (never the text), the first timeframe label and the document language.
 */
function domRead({ patterns, timeframe, maxNodes, maxTextNode, maxMasks }) {
  const out = { masks: [], timeframeLabel: null, lang: document.documentElement.lang || null };
  if (!document.body) return out;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const range = document.createRange();
  const compiled = patterns.map((p) => ({ reason: p.reason, re: new RegExp(p.source, 'gi') }));
  const tf = new RegExp(timeframe);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n = 0;
  while (walker.nextNode() && n++ < maxNodes) {
    const node = walker.currentNode;
    const raw = node.nodeValue || '';
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!text || raw.length > maxTextNode) continue;
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.right <= 0 || r.top >= vh || r.left >= vw) continue;
    if (out.timeframeLabel === null && text.length <= 40 && tf.test(text)) out.timeframeLabel = text;
    for (const p of compiled) {
      p.re.lastIndex = 0;
      let m;
      while ((m = p.re.exec(raw)) !== null && out.masks.length < maxMasks) {
        if (m[0].length === 0) {
          p.re.lastIndex += 1;
          continue;
        }
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const mr = range.getBoundingClientRect();
        if (mr.width >= 1 && mr.height >= 1) out.masks.push({ reason: p.reason, x: mr.x - 4, y: mr.y - 3, width: mr.width + 8, height: mr.height + 6 });
      }
    }
  }
  return out;
}

/**
 * Runs `domRead` in every frame and maps what comes back into crop pixels: a child frame's
 * rectangles are offset by its frame element's content box, then by the crop, intersected with
 * the crop and rounded. The page's answers are untrusted, so they are checked before use.
 */
async function readFrames(page, clip) {
  const out = { masks: [], timeframeLabel: null, langs: [] };
  const seen = new Set();
  const timeframe = new RegExp(TIMEFRAME_LABEL);
  for (const frame of page.frames()) {
    let offset = { x: 0, y: 0 };
    if (frame !== page.mainFrame()) {
      const element = await frame.frameElement().catch(() => null);
      if (element === null) continue;
      const box = await element.boundingBox().catch(() => null);
      const inset = await element
        .evaluate((el) => {
          const style = getComputedStyle(el);
          return { x: parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft), y: parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop) };
        })
        .catch(() => ({ x: 0, y: 0 }));
      await element.dispose().catch(() => undefined);
      if (box === null) continue; // a hidden frame shows nothing
      offset = { x: box.x + (Number.isFinite(inset.x) ? inset.x : 0), y: box.y + (Number.isFinite(inset.y) ? inset.y : 0) };
    }
    let read;
    try {
      read = await frame.evaluate(domRead, {
        patterns: MASK_PATTERNS,
        timeframe: TIMEFRAME_LABEL,
        maxNodes: SAFETY.maxNodes,
        maxTextNode: SAFETY.maxTextNode,
        maxMasks: SAFETY.maxMasks,
      });
    } catch {
      continue; // a frame that navigated away mid-read
    }
    const label = typeof read?.timeframeLabel === 'string' ? read.timeframeLabel.slice(0, SAFETY.timeframeChars) : null;
    if (out.timeframeLabel === null && label !== null && timeframe.test(label)) out.timeframeLabel = label;
    const lang = typeof read?.lang === 'string' ? read.lang.replace(/[^A-Za-z0-9-]/g, '').slice(0, 16) : '';
    if (lang !== '' && !out.langs.includes(lang)) out.langs.push(lang);
    for (const mask of Array.isArray(read?.masks) ? read.masks : []) {
      if (!MASK_REASONS.has(mask?.reason) || ![mask.x, mask.y, mask.width, mask.height].every(Number.isFinite)) continue;
      const x0 = Math.max(0, mask.x + offset.x - clip.x);
      const y0 = Math.max(0, mask.y + offset.y - clip.y);
      const x1 = Math.min(clip.width, mask.x + offset.x - clip.x + mask.width);
      const y1 = Math.min(clip.height, mask.y + offset.y - clip.y + mask.height);
      if (x1 - x0 < 1 || y1 - y0 < 1) continue;
      const rect = { reason: mask.reason, x: Math.round(x0), y: Math.round(y0), width: Math.round(x1 - x0), height: Math.round(y1 - y0) };
      const key = `${rect.reason}:${rect.x},${rect.y},${rect.width},${rect.height}`;
      if (seen.has(key) || out.masks.length >= SAFETY.maxMasks) continue;
      seen.add(key);
      out.masks.push(rect);
    }
  }
  return out;
}

/** Time zone and device pixel ratio of the browser (numbers and a zone name only). */
async function browserFacts(page) {
  return page
    .evaluate(() => ({ browserTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null, deviceScaleFactor: window.devicePixelRatio }))
    .then((facts) => ({
      browserTimeZone: typeof facts.browserTimeZone === 'string' ? facts.browserTimeZone.slice(0, 64) : null,
      deviceScaleFactor: Number.isFinite(facts.deviceScaleFactor) ? facts.deviceScaleFactor : null,
    }))
    .catch(() => ({ browserTimeZone: null, deviceScaleFactor: null }));
}

async function waitForSignIn(page, tenantHost, timeoutMs, retryUrl = null) {
  const until = Date.now() + timeoutMs;
  let onTenant = 0;
  let told = false;
  // 2026-12-05: attached to the session daemon, our own tab does not follow a sign-in done in the daemon's tab: it asks the
  // tenant again every 30 s (the launcher, a light page) until the session lets it in.
  let lastTry = Date.now();
  while (Date.now() < until) {
    if (retryUrl !== null && Date.now() - lastTry > 30_000) {
      lastTry = Date.now();
      await page.goto(retryUrl, { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => undefined);
    }
    let host = '';
    try {
      host = new URL(page.url()).host.toLowerCase();
    } catch {
      host = '';
    }
    onTenant = host === tenantHost ? onTenant + 1 : 0;
    if (onTenant >= 2) return true;
    if (!told) {
      console.log(`[pvs-capture] waiting for a signed-in session on ${tenantHost} (up to ${Math.round(timeoutMs / 60000)} min)…`);
      told = true;
    }
    await sleep(2000);
  }
  return false;
}

// ---------------------------------------------------------------------------------- capture

/**
 * One shot, in place on `entry`. Returns early (and the batch stops) on sign-on or another host.
 * Once the per-shot cap has cancelled it (`run.cancelled`), it neither navigates nor writes again:
 * the batch has moved on in the same tab.
 */
async function shootOne(page, shot, entry, ctx) {
  const { index, outDir, tenantHost, probe, crop, raw, navTimeoutMs, settleMs, run, hop } = ctx;
  const halted = () => run.cancelled || recordLanding(page, shot, entry, tenantHost);

  if (hop) {
    await page
      .goto(new URL(LAUNCHER_PATH, shot.url).href, { waitUntil: 'domcontentloaded', timeout: navTimeoutMs })
      .catch(() => entry.warnings.push('launcher hop before a hash-only navigation failed'));
  }
  if (run.cancelled) return;
  try {
    await page.goto(shot.url, { waitUntil: 'domcontentloaded', timeout: navTimeoutMs });
  } catch (error) {
    entry.warnings.push(`navigation: ${firstLine(error)}`);
  }
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => entry.warnings.push('network never went idle (normal on live pages)'));
  if (halted()) return;
  if (typeof shot.waitFor === 'string' && shot.waitFor !== '') {
    await page.waitForSelector(shot.waitFor, { state: 'visible', timeout: 15_000 }).catch(() => entry.warnings.push(`waitFor "${shot.waitFor}" not seen`));
  }
  await waitForQuiet(page);
  await page.waitForTimeout(settleMs);
  if (halted() || probe || entry.status === 'error') return;

  const viewport = await viewportOf(page);
  let clipX = 0;
  if (crop === 'auto') {
    const detected = await detectContentClipX(page);
    clipX = detected ?? NAV_WIDTH;
    if (detected === null) entry.warnings.push('navigation edge not detected; cropped at 200 px');
  } else if (crop === '200') clipX = NAV_WIDTH;
  const clip = { x: clipX, y: 0, width: viewport.width - clipX, height: viewport.height };
  // CSS pixels: a HiDPI browser still yields 1720×1080 (S9).
  const image = await page.screenshot({ type: 'jpeg', quality: SAFETY.jpegQuality, clip, scale: 'css' });
  // The uncropped PNG (debug, never zipped) is the same moment as the JPEG, so the same checks drop it.
  const rawImage = raw ? await page.screenshot({ type: 'png', scale: 'css' }).catch(() => null) : null;
  if (halted()) return; // left the tenant while shooting: the images are dropped, never written
  const file = `shots/${String(index + 1).padStart(2, '0')}_${sanitize(shot.id)}.jpg`;
  const rawFile = path.join(outDir, 'raw', `${sanitize(shot.id)}.png`);
  fs.writeFileSync(path.join(outDir, file), image, { mode: 0o600 });
  if (rawImage !== null) fs.writeFileSync(rawFile, rawImage, { mode: 0o600 });
  const anchors = await locateAnchors(page, shot.anchors, clip);
  const dom = await readFrames(page, clip);
  const title = await page.title().catch(() => '');
  // Last check; nothing below awaits, so what is recorded is what was checked.
  if (halted()) {
    fs.rmSync(path.join(outDir, file), { force: true });
    fs.rmSync(rawFile, { force: true });
    return;
  }
  const size = jpegSize(image);
  if (size === null) entry.warnings.push('JPEG size not readable');
  for (const lang of dom.langs) if (!/^en/i.test(lang)) entry.warnings.push(`ui_lang:${lang}`);
  Object.assign(entry, {
    file,
    width: size?.width ?? null,
    height: size?.height ?? null,
    bytes: image.length,
    sha256: createHash('sha256').update(image).digest('hex'),
    clipX,
    anchors,
    pageTitle: redactLabel(title) || null,
    maskSuggestions: dom.masks,
    timeframeLabel: dom.timeframeLabel,
    capturedAt: new Date().toISOString(),
  });
}

/**
 * Captures every shot of `list` into `outDir`, one after another in `page`, and returns the
 * manifest. Stops at the first sign-on landing or the first landing on another host and marks the
 * rest `skipped`. `mode: 'probe'` navigates and classifies only (no screenshot, no page reads);
 * `only` limits the run to those ids (the file numbers keep each shot's place in the list).
 * `slackMs` is the per-shot cap beyond its navigation(s) (30 s; the tests shorten it).
 */
export async function captureShots(page, list, outDir, options = {}) {
  const {
    crop = 'auto',
    settleMs = 2500,
    navTimeoutMs = 45_000,
    raw = false,
    browserVersion = null,
    mode = 'capture',
    only = null,
    slackMs = 30_000,
  } = options;
  const probe = mode === 'probe';
  const wanted = only === null ? null : new Set(only);
  const tenantHost = list.tenantHost.toLowerCase();
  fs.mkdirSync(outDir, { recursive: true, mode: 0o700 });
  if (!probe) fs.mkdirSync(path.join(outDir, 'shots'), { recursive: true, mode: 0o700 });
  if (!probe && raw) fs.mkdirSync(path.join(outDir, 'raw'), { recursive: true, mode: 0o700 });
  const manifest = {
    schema: MANIFEST_SCHEMA,
    tenantHost,
    shotlistGeneratedAt: list.generatedAt ?? null,
    browser: browserVersion,
    viewport: await viewportOf(page),
    crop: { mode: crop },
    startedAt: new Date().toISOString(),
    finishedAt: null,
    companionVersion: COMPANION_VERSION,
    planId: typeof list.planId === 'string' ? list.planId.slice(0, 64) : null,
    mode: probe ? 'probe' : 'capture',
    ...(await browserFacts(page)),
    stopReason: null,
    shots: [],
  };
  for (const [index, shot] of list.shots.entries()) {
    if (wanted !== null && !wanted.has(shot.id)) continue;
    const entry = {
      id: shot.id,
      title: typeof shot.title === 'string' ? shot.title.slice(0, SAFETY.titleChars) : shot.id,
      requestedUrl: shot.url,
      finalUrl: null,
      finalAppId: null,
      status: 'skipped',
      offTenant: false,
      file: null,
      width: null,
      height: null,
      bytes: null,
      sha256: null,
      clipX: null,
      anchors: [],
      maskSuggestions: [],
      timeframeLabel: null,
      pageTitle: null,
      capturedAt: null,
      warnings: [],
    };
    manifest.shots.push(entry);
    if (manifest.stopReason !== null) continue;
    const started = Date.now();
    const run = { cancelled: false };
    // Decided once, before the shot moves the tab: S12 hop, and the cap that allows for it.
    const hop = sameExceptHash(page.url(), shot.url);
    const work = shootOne(page, shot, entry, {
      index,
      outDir,
      tenantHost,
      probe,
      crop,
      raw,
      navTimeoutMs,
      settleMs: Math.min(int(String(shot.settleMs ?? ''), settleMs), 30_000),
      run,
      hop,
    });
    work.catch(() => undefined); // a shot cut short by the cap may still fail later; it no longer counts
    // The cap: one navigation (two with the S12 launcher hop) plus 30 s for the waits and the reads.
    const capMs = navTimeoutMs * (hop ? 2 : 1) + slackMs;
    let timer;
    try {
      await Promise.race([
        work,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('shot took too long')), capMs);
        }),
      ]);
    } catch (error) {
      run.cancelled = true;
      entry.warnings.push(firstLine(error));
      // A shot cut short may have ended on sign-on or on another host: that still stops the batch
      // (S4/S5). Anything else is this shot's error, and the batch goes on.
      if (!recordLanding(page, shot, entry, tenantHost)) entry.status = 'error';
    } finally {
      clearTimeout(timer);
    }
    const counts = [
      entry.anchors.length > 0 ? `${entry.anchors.length} anchors` : '',
      entry.maskSuggestions.length > 0 ? `${entry.maskSuggestions.length} mask suggestions` : '',
      probe && entry.finalAppId !== null ? `app ${entry.finalAppId}` : '',
    ].filter((part) => part !== '');
    console.log(`[pvs-capture] ${String(index + 1).padStart(2, '0')}/${list.shots.length} ${shot.id}: ${entry.status} (${Date.now() - started} ms)${counts.map((part) => ` · ${part}`).join('')}`);
    if (entry.status === 'session_lost') {
      manifest.stopReason = 'session_lost';
      console.error(`[pvs-capture] ${shot.id}: the page landed on sign-on — the session ended. Sign in again in the browser window and re-run the pending shots.`);
    } else if (entry.offTenant) {
      manifest.stopReason = 'off_tenant';
      console.error(`[pvs-capture] ${shot.id}: the page left ${tenantHost} — the batch stopped and nothing of that page was kept.`);
    }
  }
  if (manifest.browserTimeZone === null || manifest.deviceScaleFactor === null) Object.assign(manifest, await browserFacts(page));
  manifest.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  return manifest;
}

export function writeZip(outDir, manifest) {
  const entries = [{ name: 'manifest.json', data: fs.readFileSync(path.join(outDir, 'manifest.json')) }];
  for (const shot of manifest.shots) {
    if (shot.file !== null) entries.push({ name: shot.file, data: fs.readFileSync(path.join(outDir, shot.file)) });
  }
  const zipPath = `${outDir.replace(/\/+$/, '')}.zip`;
  fs.writeFileSync(zipPath, zipStore(entries), { mode: 0o600 });
  fs.chmodSync(zipPath, 0o600); // also when an older ZIP of the same name existed
  return zipPath;
}

// ---------------------------------------------------------------------------------- profiles

const persistedProfileDir = (tenantHost) => path.join(os.homedir(), '.pvs-capture', sanitize(tenantHost));

/**
 * S7: the --launch profile. Ephemeral by default (a private temp folder, deleted when the run
 * ends, also on Ctrl+C); `persist` keeps ~/.pvs-capture/<host> (0700) and says so; any other value
 * is a folder of the SE's choosing, treated as persist.
 */
function openProfile(choice, tenantHost) {
  const keyword = String(choice ?? '').toLowerCase();
  const value = choice === undefined || keyword === 'true' || keyword === 'ephemeral' ? 'ephemeral' : keyword === 'persist' ? 'persist' : choice;
  if (value === 'ephemeral') {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvs-capture-'));
    fs.chmodSync(dir, 0o700);
    let removed = false;
    const dispose = () => {
      if (removed) return;
      removed = true;
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
      } catch (error) {
        console.error(`[pvs-capture] could not delete the temporary profile ${dir}: ${firstLine(error)} — delete it by hand.`);
      }
    };
    return { dir, ephemeral: true, dispose };
  }
  const dir = value === 'persist' ? persistedProfileDir(tenantHost) : path.resolve(value);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  console.warn(
    value === 'persist'
      ? '[pvs-capture] this profile keeps your session on disk; remove it with --forget'
      : `[pvs-capture] this profile keeps your session on disk (${dir}); delete that folder when you are done`,
  );
  return { dir, ephemeral: false, dispose: () => undefined };
}

function forget(args, env) {
  const check = checkTenantHost(args, null, env, machineFacts());
  if (!check.ok) {
    console.error(`[pvs-capture] refused: ${check.message}`);
    return EXIT.safety;
  }
  const dir = persistedProfileDir(check.host);
  if (!fs.existsSync(dir)) {
    console.log(`[pvs-capture] no saved profile for ${check.host}.`);
    return EXIT.ok;
  }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`[pvs-capture] removed the saved profile for ${check.host} (${dir}).`);
  return EXIT.ok;
}

// ---------------------------------------------------------------------------------- self-test

async function main(argv = process.argv.slice(2), env = process.env) {
  const args = parseArgs(argv);
  if (args.forget !== undefined) return forget(args, env);
  const viaCdp = args.cdp !== undefined;
  if (args.shots === undefined || viaCdp === (args.launch !== undefined)) {
    console.error(USAGE);
    return EXIT.usage;
  }
  const refused = (check) => {
    console.error(`[pvs-capture] refused: ${check.message}`);
    return EXIT.safety;
  };
  const machine = machineFacts();
  const early = checkTenantHost(args, null, env, machine);
  if (!early.ok) return refused(early);
  let list;
  try {
    list = JSON.parse(fs.readFileSync(args.shots, 'utf8'));
  } catch (error) {
    console.error(`[pvs-capture] cannot read the shot list: ${firstLine(error)}`);
    return EXIT.usage;
  }
  const fixture = env[SAFETY.env.fixture] === '1';
  const problems = validateShotList(list, { allowLocalHttp: fixture });
  if (problems.length > 0) {
    console.error(`[pvs-capture] the shot list is not valid:\n - ${problems.join('\n - ')}`);
    return EXIT.usage;
  }
  const safety = checkTenantHost(args, list, env, machine);
  if (!safety.ok) return refused(safety);
  if (viaCdp && !isLocalCdp(args.cdp)) return refused({ message: '--cdp must point to this machine (127.0.0.1, localhost or [::1])' });
  const tenantHost = safety.host;
  const only = args.only === undefined ? null : args.only.split(',').map((id) => id.trim()).filter((id) => id !== '');
  const unknown = (only ?? []).filter((id) => !list.shots.some((shot) => shot.id === id));
  if (only !== null && (only.length === 0 || unknown.length > 0)) {
    console.error(`[pvs-capture] --only names ids that are not in the shot list: ${unknown.join(', ') || '(none given)'}`);
    return EXIT.usage;
  }
  if (args.channel !== undefined && !['chrome', 'msedge'].includes(args.channel)) {
    console.error('[pvs-capture] --channel must be chrome or msedge');
    return EXIT.usage;
  }
  const mode = bool(args.probe, false) ? 'probe' : 'capture';
  if (list.purpose === 'probe' && mode !== 'probe') console.log('[pvs-capture] this is a probe list; add --probe to check the links without taking screenshots.');
  const crop = ['auto', '200', 'none'].includes(args.crop) ? args.crop : 'auto';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outDir = path.resolve(args.out ?? path.join(process.cwd(), `pvs-captures-${stamp}`));
  let chromium;
  try {
    chromium = loadChromium();
  } catch (error) {
    console.error(`[pvs-capture] ${firstLine(error)}`);
    return EXIT.usage;
  }

  let browser = null;
  let ownPage = null;
  let context = null;
  let profile = null;
  let notice = null;
  let code;
  const onSignal = () => {
    void Promise.resolve(context?.close())
      .catch(() => undefined)
      .finally(() => {
        profile?.dispose();
        process.exit(130);
      });
  };
  try {
    let page;
    if (viaCdp) {
      browser = await chromium.connectOverCDP(args.cdp);
      // 2026-12-05: a tab of our own in the signed-in context (the session daemon's), never one we did not open.
      const signedInContext = browser.contexts()[0];
      if (signedInContext === undefined) throw new Error('no browser context in the attached browser');
      page = await signedInContext.newPage();
      ownPage = page;
      // Stopped from outside (Ctrl+C, a kill): close the tab this script opened before leaving, never the daemon's own.
      const closeOwn = () => {
        void Promise.resolve(ownPage?.close())
          .catch(() => undefined)
          .finally(() => process.exit(130));
      };
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, closeOwn);
      await page.setViewportSize(VIEWPORT);
      await page.goto(`https://${tenantHost}${LAUNCHER_PATH}getting-started`, { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => undefined);
    } else {
      profile = openProfile(args.profile, tenantHost);
      if (profile.ephemeral) process.once('exit', profile.dispose);
      // Ctrl+C closes the launched browser (any profile) and deletes an ephemeral profile.
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, onSignal);
      context = await chromium.launchPersistentContext(profile.dir, {
        // Only the self-test's fake tenant runs without a window; a real tenant always shows one.
        headless: fixture && SAFETY.fixtureHost.test(tenantHost),
        viewport: VIEWPORT,
        args: ['--window-size=1920,1160'],
        ...(args.channel !== undefined ? { channel: args.channel } : {}),
        handleSIGINT: false,
        handleSIGTERM: false,
        handleSIGHUP: false,
      });
      page = context.pages()[0] ?? (await context.newPage());
      const scheme = fixture && SAFETY.fixtureHost.test(tenantHost) ? 'http' : 'https';
      if (!page.url().includes(tenantHost)) await page.goto(`${scheme}://${tenantHost}${LAUNCHER_PATH}getting-started`).catch(() => undefined);
    }

    const signedIn = await waitForSignIn(page, tenantHost, int(args['login-timeout'], viaCdp ? 20_000 : 10 * 60_000), viaCdp ? `https://${tenantHost}${LAUNCHER_PATH}getting-started` : null);
    if (!signedIn) {
      console.error(`[pvs-capture] not signed in to ${tenantHost}; nothing captured.`);
      code = EXIT.session;
    } else {
      const manifest = await captureShots(page, list, outDir, {
        crop,
        settleMs: int(args.settle, 2500),
        navTimeoutMs: int(args['nav-timeout'], 45_000),
        raw: bool(args.raw, false),
        browserVersion: browser?.version() ?? context?.browser()?.version() ?? null,
        mode,
        only,
      });
      const ok = manifest.shots.filter((shot) => shot.status === 'ok').length;
      console.log(`[pvs-capture] ${ok}/${manifest.shots.length} shots ok · ${outDir}/manifest.json`);
      if (bool(args.zip, true)) {
        console.log(`[pvs-capture] import this file in the app: ${writeZip(outDir, manifest)}`);
        notice = `This ZIP contains ${mode === 'probe' ? 'the page addresses checked on' : 'screenshots of'} ${tenantHost}. Treat it as customer data and delete it after importing.`;
      } else {
        notice = `The folder ${outDir} contains ${mode === 'probe' ? 'the page addresses checked on' : 'screenshots of'} ${tenantHost}. Treat it as customer data and delete it after importing.`;
      }
      code = exitCodeOf(manifest);
    }
  } finally {
    // Attached: close only the tab this script opened, then drop the connection; the daemon's own tabs stay. Launched: close it.
    if (ownPage !== null) await ownPage.close().catch(() => undefined);
    if (browser !== null) await browser.close().catch(() => undefined);
    else await context?.close().catch(() => undefined);
    if (profile !== null) {
      profile.dispose();
      process.removeListener('exit', profile.dispose);
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.removeListener(signal, onSignal);
    }
  }
  if (notice !== null) console.log(notice);
  return code;
}

// fileURLToPath, not URL.pathname: on a Windows laptop the latter is '/C:/…' and would never match.
const invokedDirectly = process.argv[1] !== undefined && path.resolve(process.argv[1]) === path.resolve(SCRIPT);
if (invokedDirectly) {
  main().then(
    (code) => {
      process.exitCode = code ?? EXIT.ok;
    },
    (error) => {
      console.error(`[pvs-capture] ${scrubUrls(error?.stack ?? error)}`);
      process.exitCode = EXIT.crash;
    },
  );
}
