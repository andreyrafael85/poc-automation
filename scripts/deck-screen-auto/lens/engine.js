/**
 * PoC Automation Lens — the capture engine (engine 1.5.1, lens 0.3.2), for the "Tech Wrapup Auto" tab ("Deck Screen Auto" until 3.9.8). No DOM of its own:
 * the lens page (manual mode) and the service worker (the app asks, Fase 1) both run it. `globalThis.PvsLens` is its API.
 *
 * Runs in the SE's (or the partner's) own browser, where they already signed in to the tenant: no VM, no second sign-in,
 * no passkey prompt in a remote browser. It reads the app's plan (`pvs.shotlist.v1`), opens a window of its own, drives
 * that window's tab through the Chrome DevTools Protocol (`chrome.debugger`) — navigate, wait for the screen to settle,
 * check where it landed, read the labels the plan names in every frame, take a 1720×1080 picture of the content — and
 * downloads the package the app imports (`pvs.capture.manifest.v1`, the format of the retired capture companion, plus a
 * `diagnostics.json` the import ignores).
 *
 * Rules (AGENTS.md):
 * - rule 14: it never reads a credential. Only the commands in ALLOWED leave this page — no cookie, storage or network
 *   command — and it sends no input event; it holds no permission but `debugger`, and nothing is sent anywhere.
 * - rule 11: the plan's tenant must look like a Dynatrace tenant and is refused when it is a customer tenant (SHA-256);
 *   every address must be on that tenant, under /ui/, never an entity link nor a commercial screen; a landing on sign-on or
 *   on another host stops the batch and keeps nothing of that page.
 * - it touches only the window it opened, and detaches and closes it on every way out.
 * A loopback test tenant (`127.0.0.1:<port>`, http) is accepted only when this page is opened with `#fixture`.
 */

'use strict';

const VERSION = '1.5.2';
/**
 * The log's words when the page gives none (0.2.3): English. The lens page passes `hooks.t(key, vars)` with the same keys
 * in the language chosen on its bar (`i18n.js`). Only the words change; nothing here decides anything from them.
 */
const LOG_WORDS = {
  'log.shot': '{n}/{total} {id} …',
  'log.result': '   {status} · {found}/{wanted} labels · {masks} suggested masks',
  'log.sessionLost': '   the session went back to the sign-in: sign in to the tenant in this browser and run it again.',
  'log.offTenant': '   the page left the tenant: the batch stopped and nothing of it was kept.',
  'log.done': 'done: {ok} of {total} screens',
  'log.discreet': 'discreet capture: {background} in the background, {front} brought to the front · background × front: {diff} %',
  'log.placement': '   where the window worked in the background: {placement}',
  'log.placementNone': '   no window position was painted in the background: the rest is taken in front',
  'log.gaveUp': '   a background picture took too long: from here on the screens are taken in front',
  'log.loading': '   the screen was still loading when its picture was taken: it waits for a look in the tab',
  'log.window': '   the screen showed: {window}',
  'log.noData': '   a panel showed "No data available": it waits for a look in the tab',
  'log.notFound': '   the page says it was not found (a plan from before?): it waits for a look — generate the plan again in the tab',
  'log.plan': 'plan {id} of {date}',
  'log.planOld': 'this plan is {days} days old: generate it again in the tab before capturing, its screens may have changed',
  'log.openingApp': 'opening the app on the tenant…',
  'log.diagDone': 'diagnostic done',
};
const logWords = (hooks) =>
  typeof hooks.t === 'function'
    ? hooks.t
    : (key, vars = {}) => (LOG_WORDS[key] ?? key).replace(/\{(\w+)\}/g, (whole, name) => (Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole));
/** How many hits of one label a frame is read for (0.2.2): enough to get past banners and facets that repeat the word. */
const LABEL_SCAN_MAX = 12;
/** How many hits of one label the package keeps — the import's rule (`hit` 0..2): those in the label's zone first. */
const LABEL_KEEP = 3;
/** 1.5.1: the warning on a screen whose page showed an empty panel; the tab keeps such a screen waiting. */
const NO_DATA_WARNING = 'no_data';
/** 1.5.2 (0.3.3): the page is the platform's "not found" page (a dashboard or document a plan from before still names). */
const NOT_FOUND_WARNING = 'not_found';
/** 1.5.2: a plan older than this many days is flagged on the lens page and in the log (its screens may have changed). */
const PLAN_OLD_DAYS = 7;
/** The picture the import keeps as is: 1720 × 1080 of content. The window is sized so the content is exactly that wide. */
const CONTENT = { width: 1720, height: 1080 };
const VIEWPORT = { width: 1920, height: 1080 };
const NAV_WIDTH = 200;
const LAUNCHER_PATH = '/ui/apps/dynatrace.launcher/';
const SHOT_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const TENANT_HOST = /^[a-z0-9-]+\.(apps\.dynatrace\.com|live\.dynatrace\.com|apps\.dynatracelabs\.com)$/;
const FIXTURE_HOST = /^127\.0\.0\.1:\d{1,5}$/;
const INTENT_PATH = /^\/ui\/intent\/[a-z0-9.]+\/[A-Za-z0-9_.-]+$/;
const COMMERCIAL = /(licen[cs]|billing|subscription|cost|consumption|\bdps\b|account-?management|pricing)/i;
/** The customer tenants (rule 11), as SHA-256 of their environment id — the app's own `tenantGuard.ts` list. */
const BLOCKED_TENANT_SHA256 = ['d0af30ffe99291f1e3e9a65c7000b749a4237d9afe71ec3bcc58b77af41f7fef', 'cbfb075bad77dd6da6c4b32b5ef5e078863dd07c15def84278d34b1a5d51a2a7'];
const NUMBER_TOKEN = /^\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?[KkMm%]?$/;
const DOTTED_QUAD = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const TIMEFRAME_LABEL = '^Last (?:\\d+ (?:minutes?|hours?|days?)|minute|hour|day)$';
/**
 * A secret named before its value, the value masked with its name: the 0.2.2 names with "=" or ":" ("password=…",
 * "api_key: …"); the names 0.2.4 adds only as "name=value" (a log's pair), so a screen's own words such as
 * "Authorization: required" or "Credentials: exposed" stay as they are.
 */
const SECRET_KEYS =
  '\\b(?:pass(?:word)?|token|api[_-]?key|secret)\\s*[=:]\\s*\\S+|\\b(?:passwd|pwd|access[_-]?token|refresh[_-]?token|client[_-]?secret|auth(?:orization)?|session[_-]?id|cookie|credentials?|private[_-]?key|access[_-]?key)\\s*=\\s*\\S+';
const MASK_PATTERNS = [
  { reason: 'email', source: '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}' },
  { reason: 'ipv4', source: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b' },
  { reason: 'tenant-url', source: '[a-z0-9-]+\\.(?:apps\\.)?(?:live\\.)?dynatrace(?:labs)?\\.com' },
  { reason: 'url', source: 'https?:\\/\\/[^\\s"\'<>]+' },
  // Cloud and in-cluster host names, as the 3.2.7 capturer suggested them (restored in 0.1.2).
  {
    reason: 'cloud-host',
    source:
      '\\bip-\\d{1,3}-\\d{1,3}-\\d{1,3}-\\d{1,3}(?:\\.[a-z0-9.-]+)?\\b|\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.(?:ec2|compute)\\.internal\\b|\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.internal\\.cloudapp\\.net\\b|\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.(?:amazonaws\\.com|cloudapp\\.azure\\.com|azurewebsites\\.net|cluster\\.local)\\b',
  },
  { reason: 'uuid', source: '\\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\b' },
  { reason: 'money', source: '(?:R\\$|US\\$|€|£|\\$)\\s?\\d(?:[\\d.,]*\\d)?' },
  { reason: 'secret-pair', source: SECRET_KEYS },
  // 0.2.4 (the owner: mask only the harmful words and the IPs in the log messages, never the whole column). Each one under a
  // reason the app's import already knows — an unknown reason would be dropped there, leaving the word unmasked.
  // A host with its port ("localhost:9090", "easytrade-frontendreverseproxy:8080"): "localhost", or a name with a dot or a
  // dash that starts with a letter — so a time ("19:58"), a date-time ("05T19:58"), a pair such as "status:500", a source
  // file with its line ("configmap.go:106"), a time zone ("GMT-3:00") and a header pair ("content-length:1234",
  // "retry-after:30", "x-request-id:123") are left alone.
  {
    reason: 'url',
    source:
      '\\b(?:localhost|[a-z][a-z0-9_]*(?:[.-][a-z0-9_]+)+)(?<!\\.(?:go|py|java|js|mjs|cjs|ts|tsx|jsx|h|hpp|c|cc|cpp|rb|cs|kt|scala|php|rs|swift|sh|ya?ml|json|xml|conf|cfg|ini|log|txt|properties))(?<![-_](?:length|id|after|age|size|count|type|time|timeout|seconds|ms|version|code|status|limit|retries|attempts|port))(?<!\\b(?:gmt|utc)[+-]\\d{1,2}):\\d{2,5}\\b',
  },
  // IPv6, whole (five groups or more: a time has three) or shortened with "::".
  { reason: 'ipv4', source: '\\b(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}\\b|\\b(?:[0-9a-f]{1,4}:){1,6}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,5})?' },
  // Long hexadecimal ids (trace ids, hashes, keys): 20 or more, with at least one letter — an entity id's 16-digit tail
  // ("SERVICE-4ADEB64396A4CC49") and a span id stay as they are; and long numbers (15 to 19 digits).
  { reason: 'uuid', source: '\\b(?=[0-9]*[a-f])[0-9a-f]{20,}\\b|\\b\\d{15,19}\\b' },
  // Tokens: a bearer or basic credential, a JWT, an AWS access key id.
  { reason: 'secret-pair', source: '\\b(?:Bearer|Basic)\\s+[A-Za-z0-9._~+/=-]{8,}|\\beyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}(?:\\.[A-Za-z0-9_-]*)?|\\b(?:AKIA|ASIA)[A-Z0-9]{16}\\b' },
];

/** The only DevTools commands this page sends (rule 14: nothing that reads cookies, storage or traffic). */
const ALLOWED = new Set([
  'Page.enable',
  'Page.bringToFront',
  'Emulation.setFocusEmulationEnabled',
  'Page.navigate',
  'Page.getFrameTree',
  'Page.createIsolatedWorld',
  'Page.captureScreenshot',
  'Emulation.setDeviceMetricsOverride',
  'Runtime.evaluate',
  'DOM.enable',
  'DOM.getFrameOwner',
  'DOM.getBoxModel',
  'DOM.describeNode',
  'Target.setAutoAttach',
]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 0.2.6 (the owner, 2026-12-06: "captura discreta … ou ver em tempo real"), a test build: the capture may run with the lens's
 * window minimized. Chrome may not paint a page nobody sees (on Windows a covered window gave blank pictures in 0.1.0), so
 * every picture taken in the background is checked — no answer in time, one flat colour, or the very same picture as the
 * screen before — and taken again with the window in front when it fails. Once per run the same loaded page is also taken in
 * front and the two compared, so the run itself says whether the background pictures are the real screen.
 */
const CAPTURE_TIMEOUT_MS = 30_000;
/**
 * 0.2.7 (the owner's Windows run of 0.2.6, 2026-12-06: a minimized window painted no frame, every screen waited 20 s and was
 * taken again in front, the window flashing each time; "esse ajuste que propõe pode ser uma 0.2.7"): on the run's first
 * screen the lens tries where its window can sit without being in the way — behind the other windows, mostly past the
 * screen's edge (half the window past it: Chrome keeps at least half a window on screen), small in a corner (the page keeps its
 * size: DevTools sets it), minimized — and keeps the first that paints;
 * the account of each try goes into the diagnostics. After a background picture times out, the rest of the run is taken in
 * front, once, with no more waiting and no more flashing. A painted window answers in about a second: 8 s, no longer 20.
 */
const DISCREET_TIMEOUT_MS = 8_000;
const PROBE_TIMEOUT_MS = 4_000;
const PLACEMENTS = ['behind', 'edge', 'small', 'minimized'];
const SMALL_SIZE = { width: 360, height: 240 };
/** At the edge, half the window past the screen's right side: Chrome refuses bounds with less than half a window on screen. */
const EDGE_SHARE = 0.5;
const FRONT_SIZE = { width: 1600, height: 1000 };
/** Two pictures of the same loaded page differing by at most this share of brightness are the same screen. */
const SAME_SCREEN_PCT = 3;
const CAPTURE_MODES = new Set(['live', 'discreet']);
/**
 * 0.2.8 (the owner's Windows run of 0.2.7, 2026-12-06: 3 of 9 discreet pictures taken before their charts had loaded — the
 * wait counted only progress bars, and a Strato skeleton carries neither role="progressbar" nor aria-busy; the live run was
 * whole by a few hundred milliseconds). A page is quiet after three checks in a row, half a second apart, in which no loader
 * shows inside the picture's viewport (a progress bar, aria-busy, a Strato skeleton), the app's own frame shows its content,
 * and the count of texts on screen stays the same. It is checked again right before the labels are read and right before the
 * picture; a screen still loading at the limit is kept, said to be loading (`still_loading` and `diagnostics.loading`), and
 * the tab waits for a look rather than approve it. Each check is kept in the diagnostics (`rounds`).
 */
const LOADER_SELECTOR = '[data-dt-component="Skeleton"], [data-dt-component="SkeletonText"]';
const QUIET_ROUNDS = 3;
const QUIET_STEP_MS = 400;
const SETTLE_MAX_MS = 20_000;
const RECHECK_MAX_MS = 8_000;
/** The app's frame shows its content once it has this many texts on screen (a platform app's loaded screen has dozens). */
const CONTENT_MIN_TEXTS = 3;
/** An iframe at least this share of the top page's viewport is the app's own frame (the platform draws each app in one). */
const CONTENT_FRAME_SHARE = 0.25;
const ROUNDS_KEPT = 80;
const STILL_LOADING = 'still_loading';
/**
 * 0.2.9 (the owner, 2026-12-06: "maximizar este novo teste para a 0.2.9 e deixar performatica"; his 0.2.8 runs spent 40–49 s of
 * 147–170 s in the plan's fixed pause after a page was already quiet, and 12 s counting frames in the discreet capture): once
 * the wait above calls a page quiet, the plan's pause is cut to POST_QUIET_MS — the time a chart's entry animation takes; a
 * page the wait could not call quiet keeps the plan's whole pause. The checks run a little closer (QUIET_STEP_MS 400, was 500),
 * the navigation waits for the new page itself in shorter steps, and the discreet capture counts the page's frames (one second)
 * only on the run's first screen and when a background picture fails — the other screens record the page's visibility.
 */
const POST_QUIET_MS = 1_000;
const NAV_FIRST_MS = 300;
const NAV_STEP_MS = 250;
const NAV_SAME_PAGE_MS = 2_500;

/** What a test copy of the lens may force on a screen, to walk the fallback path (never in a shipped lens). */
const TEST_FORCES = new Set(['blank', 'stale', 'timeout']);

/** A promise's value, or null when it fails or does not settle within `ms` (a late answer is ignored, never unhandled). */
function withTimeout(promise, ms) {
  let timer;
  const settled = promise.catch(() => null).finally(() => clearTimeout(timer));
  return Promise.race([settled, new Promise((resolve) => (timer = setTimeout(() => resolve(null), ms)))]);
}

/** Animation frames the page drew in `opts.ms` milliseconds (a page nobody sees may draw none: its charts wait). */
function rafTicks(opts) {
  return new Promise((resolve) => {
    let ticks = 0;
    let done = false;
    const tick = () => {
      if (done) return;
      ticks += 1;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(() => {
      done = true;
      resolve(ticks);
    }, opts.ms);
  });
}

/** The mean brightness difference of two pictures, in percent (both drawn at 160 × 100). */
async function imageDiffPct(a, b) {
  try {
    const draw = async (bytes) => {
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
      const canvas = new OffscreenCanvas(160, 100);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0, 160, 100);
      return ctx.getImageData(0, 0, 160, 100).data;
    };
    const [x, y] = await Promise.all([draw(a), draw(b)]);
    let sum = 0;
    for (let i = 0; i < x.length; i += 4) {
      const lx = (x[i] * 299 + x[i + 1] * 587 + x[i + 2] * 114) / 1000;
      const ly = (y[i] * 299 + y[i + 1] * 587 + y[i + 2] * 114) / 1000;
      sum += Math.abs(lx - ly);
    }
    return Number(((100 * sum) / (255 * (x.length / 4))).toFixed(2));
  } catch {
    return null;
  }
}
// A loopback test tenant: only in a test copy of the lens (its manifest carries `pvs_test_fixture`), or the lens page with
// `#fixture`. The shipped manifest never has the flag (a test checks it).
const fixtureMode = chrome.runtime.getManifest().pvs_test_fixture === true || (typeof location !== 'undefined' && location.hash === '#fixture');

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function isBlockedTenant(host) {
  const id = String(host).toLowerCase().split(/[.:]/)[0].replace(/[^a-z0-9-]/g, '');
  return id !== '' && BLOCKED_TENANT_SHA256.includes(await sha256Hex(new TextEncoder().encode(id)));
}

function refusedPath(url) {
  if (url.pathname.startsWith('/ui/entity/')) return 'entity';
  if (url.pathname.startsWith('/ui/intent/') && !INTENT_PATH.test(url.pathname)) return 'intent';
  let decoded;
  try {
    decoded = decodeURIComponent(`${url.pathname}${url.hash}`);
  } catch {
    return 'malformed';
  }
  return COMMERCIAL.test(decoded) ? 'commercial' : null;
}

/** A label's zone from the plan (fractions of the crop, 0..1), or null: where the app's layout expects it (0.2.2). */
function zoneOf(anchor) {
  const z = anchor?.zone;
  if (z === null || typeof z !== 'object') return null;
  const ok = ['x0', 'y0', 'x1', 'y1'].every((k) => typeof z[k] === 'number' && Number.isFinite(z[k]) && z[k] >= 0 && z[k] <= 1) && z.x0 < z.x1 && z.y0 < z.y1;
  return ok ? { x0: z.x0, y0: z.y0, x1: z.x1, y1: z.y1 } : null;
}

/** True when a hit's centre (crop pixels) lies in the zone — the import's own rule (`insideZone`). */
function inZone(hit, zone, clip) {
  const cx = (hit.x + hit.width / 2) / clip.width;
  const cy = (hit.y + hit.height / 2) / clip.height;
  return cx >= zone.x0 && cx <= zone.x1 && cy >= zone.y0 && cy <= zone.y1;
}

/**
 * The hits of one label to keep: those in its zone first, then the others, each group in page order; `keep` of them. A word a
 * banner or a facet repeats above the table no longer pushes the table's own hit out (0.1.2–0.2.1 kept the first 3 in page
 * order: on Transactions the facet, the filter and the filter's echo took the 3 places before the rows' "Failure").
 */
function pickHits(hits, zone, clip, keep) {
  if (zone === null) return hits.slice(0, keep);
  return [...hits.filter((hit) => inZone(hit, zone, clip)), ...hits.filter((hit) => !inZone(hit, zone, clip))].slice(0, keep);
}

/** The plan's problems, empty when it may run. */
async function checkPlan(plan) {
  const problems = [];
  if (plan === null || typeof plan !== 'object' || plan.schema !== 'pvs.shotlist.v1') return ['not a pvs.shotlist.v1 plan'];
  const host = String(plan.tenantHost ?? '').toLowerCase();
  const fixture = fixtureMode && FIXTURE_HOST.test(host);
  if (!TENANT_HOST.test(host) && !fixture) problems.push(`${host} is not a Dynatrace tenant`);
  if (await isBlockedTenant(host)) problems.push('a customer tenant this tool never opens');
  if (!Array.isArray(plan.shots) || plan.shots.length === 0 || plan.shots.length > 64) problems.push('no screen in the plan');
  const seen = new Set();
  for (const shot of Array.isArray(plan.shots) ? plan.shots : []) {
    if (typeof shot?.id !== 'string' || !SHOT_ID.test(shot.id) || seen.has(shot.id)) {
      problems.push(`bad screen id ${shot?.id}`);
      continue;
    }
    seen.add(shot.id);
    let url;
    try {
      url = new URL(shot.url);
    } catch {
      problems.push(`${shot.id}: not an address`);
      continue;
    }
    if (url.protocol !== 'https:' && !(fixture && url.protocol === 'http:')) problems.push(`${shot.id}: not https`);
    if (url.host.toLowerCase() !== host) problems.push(`${shot.id}: not on ${host}`);
    if (!url.pathname.startsWith('/ui/')) problems.push(`${shot.id}: not a /ui/ page`);
    if (url.username || url.password) problems.push(`${shot.id}: carries credentials`);
    const refused = refusedPath(url);
    if (refused !== null) problems.push(`${shot.id}: refused (${refused})`);
    for (const anchor of Array.isArray(shot.anchors) ? shot.anchors : []) {
      if (anchor?.zone !== undefined && zoneOf(anchor) === null) problems.push(`${shot.id}: a label zone out of range`);
    }
  }
  return problems;
}

const appIdOf = (url) => /^\/ui\/(?:apps|intent)\/([^/]+)/.exec(url.pathname)?.[1] ?? null;

/** Where a page landed: the 3.2.7 companion's rules. */
function classifyLanding(requestedUrl, finalUrl, tenantHost) {
  let requested;
  let landed;
  try {
    requested = new URL(requestedUrl);
    landed = new URL(finalUrl);
  } catch {
    return { status: 'error', offTenant: false };
  }
  if (/^(about|chrome-error|data):$/.test(landed.protocol)) return { status: 'error', offTenant: false };
  if (landed.host.toLowerCase() !== tenantHost) {
    return /sso|signin|login|auth/i.test(`${landed.hostname}${landed.pathname}`) ? { status: 'session_lost', offTenant: false } : { status: 'unexpected_page', offTenant: true };
  }
  if (landed.pathname.startsWith(LAUNCHER_PATH) && !requested.pathname.startsWith(LAUNCHER_PATH)) return { status: 'unresolved_link', offTenant: false };
  const wanted = appIdOf(requested);
  if (wanted !== null && appIdOf(landed) !== null && appIdOf(landed) !== wanted) return { status: 'unexpected_page', offTenant: false };
  return { status: 'ok', offTenant: false };
}

function sameExceptHash(current, next) {
  try {
    const a = new URL(current);
    const b = new URL(next);
    return b.hash !== '' && a.origin === b.origin && a.pathname === b.pathname && a.search === b.search;
  } catch {
    return false;
  }
}

const numericTokens = (text) =>
  String(text ?? '')
    .split(/\s+/)
    .filter((token) => NUMBER_TOKEN.test(token) && !DOTTED_QUAD.test(token))
    .slice(0, 4);

// ------------------------------------------------------------------ in the page (run in an isolated world of each frame)

/** One frame's reading: busy or not, the plan's labels it shows (boxes in this frame's viewport), mask boxes, the timeframe. */
function frameRead(opts) {
  const out = { href: location.href, ready: document.readyState, visibility: document.visibilityState, busy: false, loaders: { progress: 0, skeleton: 0 }, area: innerWidth * innerHeight, bigFrames: 0, hits: [], masks: [], timeframeLabel: null, lang: document.documentElement.lang || null, textNodes: 0, noData: 0, notFound: 0 };
  if (!document.body) return out;
  const vw = innerWidth;
  const vh = innerHeight;
  // 0.2.8: only what the picture shows — a loader below the fold is not in the picture.
  const shown = (el) => {
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && box.bottom > 0 && box.right > 0 && box.top < vh && box.left < vw && getComputedStyle(el).visibility !== 'hidden';
  };
  out.loaders.progress = [...document.querySelectorAll('[role="progressbar"], [aria-busy="true"]')].filter(shown).length;
  out.loaders.skeleton = typeof opts.loaders === 'string' && opts.loaders !== '' ? [...document.querySelectorAll(opts.loaders)].filter(shown).length : 0;
  out.busy = out.loaders.progress + out.loaders.skeleton > 0;
  out.bigFrames = [...document.querySelectorAll('iframe')].filter((el) => {
    const box = el.getBoundingClientRect();
    return shown(el) && box.width * box.height >= out.area * (opts.frameShare ?? 0.25);
  }).length;
  if (!opts.read && !opts.count) return out;
  if (!opts.read) {
    // 0.2.8: only the count of texts on screen — the wait's measure of a page still filling in.
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const box = document.createRange();
    let visited = 0;
    while (walk.nextNode() && visited++ < 20000) {
      const raw = walk.currentNode.nodeValue || '';
      if (raw.trim() === '' || raw.length > 4000) continue;
      box.selectNodeContents(walk.currentNode);
      const r = box.getBoundingClientRect();
      if (r.width >= 1 && r.height >= 1 && r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw) out.textNodes += 1;
    }
    return out;
  }
  const range = document.createRange();
  const number = new RegExp(opts.numberToken);
  const hasNumber = (text) => text.split(/\s+/).some((word) => number.test(word));
  const near = (el) => {
    let node = el;
    for (let up = 0; up < 2 && node.parentElement && !hasNumber(node.innerText || ''); up += 1) {
      const text = (node.parentElement.innerText || '').trim();
      if (text.length > opts.nearMax) break;
      node = node.parentElement;
    }
    return (node.innerText || node.textContent || '').slice(0, opts.nearMax);
  };
  const wanted = opts.anchors.flatMap((anchor) =>
    (Array.isArray(anchor.match) ? anchor.match : []).filter((m) => typeof m === 'string' && m.trim() !== '').map((m) => ({ key: anchor.key, matched: m, lower: m.toLowerCase().replace(/\s+/g, ' ').trim() })),
  );
  const counts = {};
  const compiled = opts.patterns.map((p) => ({ reason: p.reason, re: new RegExp(p.source, 'gi') }));
  const timeframe = new RegExp(opts.timeframe);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let seen = 0;
  while (walker.nextNode() && seen++ < 20000) {
    const node = walker.currentNode;
    const raw = node.nodeValue || '';
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!text || raw.length > 4000) continue;
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.right <= 0 || r.top >= vh || r.left >= vw) continue;
    out.textNodes += 1;
    // 1.5.1: a platform panel with nothing to draw says so ("No data available"); the picture would show an empty chart
    // beside every label the plan asked for, so the screen is marked and the tab keeps it for a look. Same walk, no cost.
    // (The words are written here, not in a constant of this file: this function runs serialised inside the page.)
    if (/^no data available$/i.test(text)) out.noData += 1;
    // 1.5.2 (0.3.3; the owner's run of 2026-12-11 photographed "Dashboard not found" and it arrived as ok): the platform's own
    // not-found pages, whole sentences only, so a table cell that merely holds "not found" never marks a screen.
    if (/^(?:(?:dashboard|notebook|launchpad|document|page|app|problem|workflow|service|entity) not found|can['’]t load (?:dashboard|notebook|launchpad|document) with requested id.*|we can['’]t find this page\.?|(?:this|the) (?:page|document) (?:doesn['’]t|does not) exist\.?)$/i.test(text)) out.notFound += 1;
    if (out.timeframeLabel === null && text.length <= 40 && timeframe.test(text)) out.timeframeLabel = text;
    const lower = text.toLowerCase();
    for (const want of wanted) {
      if ((counts[want.key] || 0) >= opts.scanMax || !lower.includes(want.lower)) continue;
      let box = r;
      const at = raw.toLowerCase().indexOf(want.matched.toLowerCase());
      if (at >= 0) {
        range.setStart(node, at);
        range.setEnd(node, at + want.matched.length);
        const own = range.getBoundingClientRect();
        if (own.width >= 1 && own.height >= 1) box = own;
        range.selectNodeContents(node);
      }
      if (out.hits.some((hit) => hit.key === want.key && Math.abs(hit.x - box.x) <= 1 && Math.abs(hit.y - box.y) <= 1)) continue;
      counts[want.key] = (counts[want.key] || 0) + 1;
      out.hits.push({ key: want.key, matched: want.matched, x: box.x, y: box.y, width: box.width, height: box.height, near: node.parentElement ? near(node.parentElement) : text.slice(0, opts.nearMax) });
    }
    for (const p of compiled) {
      p.re.lastIndex = 0;
      let m;
      while ((m = p.re.exec(raw)) !== null && out.masks.length < 200) {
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

/** In the top frame: where the platform's content starts (its left navigation 200 px wide, or its 48 px rail), and the iframes' boxes. */
function topLayout() {
  const vw = innerWidth;
  const vh = innerHeight;
  const candidates = [...document.querySelectorAll('div, iframe, main')]
    .map((el) => el.getBoundingClientRect())
    // 1.5.1 (the owner's run of 2026-12-11): the platform's navigation collapsed to its 48 px rail puts the content at x = 48,
    // which the 100 px floor refused — every screen was cropped at 200 px, 152 px of content gone. The floor is 40 now.
    .filter((r) => r.width > vw * 0.6 && r.height > vh * 0.6 && r.x > 40 && r.x < 300)
    .sort((a, b) => a.width * a.height - b.width * b.height);
  const frames = [...document.querySelectorAll('iframe')].map((el) => {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return { src: el.src, x: r.x + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft), y: r.y + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop), width: r.width, height: r.height };
  });
  return { clipX: candidates.length > 0 ? Math.round(candidates[0].x) : null, frames, title: document.title, dpr: window.devicePixelRatio };
}

// ------------------------------------------------------------------ the debugger session

class Session {
  constructor(tabId) {
    this.tabId = tabId;
    this.root = { tabId };
    this.children = new Map();
    this.onEvent = (source, method, params) => {
      if (source.tabId !== this.tabId) return;
      if (method === 'Target.attachedToTarget') {
        const target = { tabId: this.tabId, sessionId: params.sessionId };
        this.children.set(params.sessionId, { target, type: params.targetInfo?.type ?? '', url: params.targetInfo?.url ?? '' });
        void this.send(target, 'Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }).catch(() => undefined);
        void this.send(target, 'Page.enable').catch(() => undefined);
      } else if (method === 'Target.detachedFromTarget') {
        this.children.delete(params.sessionId);
      }
    };
  }

  send(target, method, params = {}) {
    if (!ALLOWED.has(method)) return Promise.reject(new Error(`command not allowed: ${method}`));
    return chrome.debugger.sendCommand(target, method, params);
  }

  async attach() {
    await chrome.debugger.attach(this.root, '1.3');
    chrome.debugger.onEvent.addListener(this.onEvent);
    await this.send(this.root, 'Page.enable');
    await this.setWidth(VIEWPORT.width);
    // 0.1.1: the page behaves as focused (apps that pause when blurred keep loading).
    await this.send(this.root, 'Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => undefined);
    await this.send(this.root, 'Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  }

  async setWidth(width) {
    this.width = width;
    await this.send(this.root, 'Emulation.setDeviceMetricsOverride', { width, height: VIEWPORT.height, deviceScaleFactor: 1, mobile: false });
  }

  async detach() {
    chrome.debugger.onEvent.removeListener(this.onEvent);
    await chrome.debugger.detach(this.root).catch(() => undefined);
  }

  /** Every frame the tab shows, with the session that owns its document. */
  async frames() {
    const out = new Map();
    const targets = [{ target: this.root, kind: 'root' }, ...[...this.children.values()].map((child) => ({ target: child.target, kind: child.type || 'child' }))];
    for (const { target, kind } of targets) {
      let tree;
      try {
        tree = (await this.send(target, 'Page.getFrameTree')).frameTree;
      } catch {
        continue;
      }
      const walk = (node, parentId, isRootOfSession) => {
        const id = node.frame.id;
        const entry = { frameId: id, parentId: node.frame.parentId ?? parentId, url: node.frame.url, target, kind };
        // A frame's own session (its root frame) wins over the same frame seen from its parent's session.
        if (!out.has(id) || isRootOfSession) out.set(id, entry);
        for (const child of node.childFrames ?? []) walk(child, id, false);
      };
      walk(tree, null, kind !== 'root');
    }
    return [...out.values()];
  }

  async evaluate(frame, fn, arg, retry = true) {
    // One isolated world per frame document, made again when a navigation destroyed it.
    const key = `${frame.target.sessionId ?? 'root'}|${frame.frameId}|${frame.url}`;
    this.worlds ??= new Map();
    let contextId = this.worlds.get(key);
    if (contextId === undefined) {
      contextId = (await this.send(frame.target, 'Page.createIsolatedWorld', { frameId: frame.frameId, worldName: 'pvsLens', grantUniveralAccess: false })).executionContextId;
      this.worlds.set(key, contextId);
    }
    let result;
    try {
      result = await this.send(frame.target, 'Runtime.evaluate', { expression: `(${fn.toString()})(${JSON.stringify(arg ?? {})})`, contextId, returnByValue: true, awaitPromise: true });
    } catch (error) {
      this.worlds.delete(key);
      if (retry) return this.evaluate(frame, fn, arg, false);
      throw error;
    }
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'page error');
    return result.result.value;
  }

  /** The frame's box in its parent's viewport, from the element that owns it. */
  async ownerOffset(frame, parent) {
    await this.send(parent.target, 'DOM.enable').catch(() => undefined);
    const owner = await this.send(parent.target, 'DOM.getFrameOwner', { frameId: frame.frameId });
    const box = await this.send(parent.target, 'DOM.getBoxModel', { backendNodeId: owner.backendNodeId });
    return { x: box.model.content[0], y: box.model.content[1] };
  }
}

// ------------------------------------------------------------------ one batch

async function readAll(session, shot, diag) {
  const frames = await session.frames();
  const top = frames.find((frame) => frame.parentId === null || frame.parentId === undefined) ?? frames[0];
  const offsets = new Map(top === undefined ? [] : [[top.frameId, { x: 0, y: 0 }]]);
  let layout = { clipX: null, frames: [], title: '' };
  try {
    if (top !== undefined) layout = await session.evaluate(top, topLayout);
  } catch (error) {
    diag.errors.push(`layout: ${error.message}`);
  }
  const offsetOf = async (frame) => {
    if (offsets.has(frame.frameId)) return offsets.get(frame.frameId);
    const parent = frames.find((item) => item.frameId === frame.parentId);
    if (parent === undefined) return null;
    const base = await offsetOf(parent);
    if (base === null) return null;
    let local = null;
    try {
      local = await session.ownerOffset(frame, parent);
    } catch (error) {
      if (!/^https:\/\/sso\./.test(frame.url)) diag.errors.push(`owner ${new URL(frame.url || 'about:blank').pathname.slice(0, 60)}: ${error.message}`);
      // Fallback, first level only: the top frame's iframe with this address, else the largest one.
      if (parent === top) {
        const match = layout.frames.find((item) => item.src === frame.url) ?? [...layout.frames].sort((a, b) => b.width * b.height - a.width * a.height)[0];
        if (match !== undefined) local = { x: match.x, y: match.y };
      }
    }
    const offset = local === null ? null : { x: base.x + local.x, y: base.y + local.y };
    offsets.set(frame.frameId, offset);
    return offset;
  };
  const opts = { read: true, anchors: (shot.anchors ?? []).map((anchor) => ({ key: anchor.key, match: anchor.match })), patterns: MASK_PATTERNS, timeframe: TIMEFRAME_LABEL, numberToken: NUMBER_TOKEN.source, nearMax: 60, scanMax: LABEL_SCAN_MAX };
  const readings = [];
  for (const frame of frames) {
    let origin = '';
    try {
      const url = new URL(frame.url);
      origin = `${url.origin}${url.pathname.slice(0, 60)}`;
    } catch {
      origin = String(frame.url).slice(0, 40);
    }
    const entry = { frame: origin, session: frame.kind, offset: null, ok: false, hits: 0, textNodes: 0, visibility: null, error: null };
    diag.frames.push(entry);
    try {
      const offset = await offsetOf(frame);
      entry.offset = offset;
      const reading = await session.evaluate(frame, frameRead, opts);
      entry.ok = true;
      entry.hits = reading.hits.length;
      entry.textNodes = reading.textNodes;
      entry.visibility = reading.visibility;
      if (offset !== null) readings.push({ reading, offset });
      else entry.error = 'no offset';
    } catch (error) {
      entry.error = error.message.slice(0, 160);
    }
  }
  return { readings, layout };
}

/**
 * 0.2.8: the page as the wait sees it — the loaders shown in every frame's viewport, the texts on screen, and whether the
 * app's own frame (an iframe of a quarter of the page or more; the top page when it has none) shows its content. A frame
 * that does not answer counts as showing nothing.
 */
async function pageState(session) {
  const frames = await session.frames().catch(() => []);
  const opts = { read: false, count: true, loaders: LOADER_SELECTOR, frameShare: CONTENT_FRAME_SHARE };
  const readings = [];
  for (const frame of frames) {
    const isTop = frame.parentId === null || frame.parentId === undefined;
    try {
      readings.push({ isTop, reading: await session.evaluate(frame, frameRead, opts) });
    } catch {
      readings.push({ isTop, reading: null }); // a frame navigating away, or not attached yet
    }
  }
  const state = { progress: 0, skeleton: 0, texts: 0, content: false };
  for (const { reading } of readings) {
    if (reading === null) continue;
    state.progress += reading.loaders.progress;
    state.skeleton += reading.loaders.skeleton;
    state.texts += reading.textNodes;
  }
  const top = readings.find((item) => item.isTop && item.reading !== null)?.reading ?? null;
  if (top !== null) {
    const appTexts =
      top.bigFrames > 0
        ? Math.max(0, ...readings.filter((item) => !item.isTop && item.reading !== null && item.reading.area >= top.area * CONTENT_FRAME_SHARE).map((item) => item.reading.textNodes))
        : top.textNodes;
    state.content = appTexts >= CONTENT_MIN_TEXTS;
  }
  state.busy = state.progress + state.skeleton > 0;
  return state;
}

/** Two counts of texts on screen are the same page when they differ by at most 2 texts or 2 %. */
const sameCount = (a, b) => a !== null && Math.abs(a - b) <= Math.max(2, Math.round(a * 0.02));

/**
 * 0.2.8: until the page is quiet (three checks in a row: no loader, the app's content shown, the same count of texts), or the
 * time is up. Each check is kept in `diag.rounds` as [phase, ms since the screen settled from, progress bars, skeletons,
 * texts, content 1/0].
 */
async function waitQuiet(session, diag, phase, maxMs, from = null) {
  const until = performance.now() + maxMs;
  let quiet = 0;
  let last = from?.texts ?? null;
  let state = from;
  for (;;) {
    state = await pageState(session);
    quiet = !state.busy && state.content && sameCount(last, state.texts) ? quiet + 1 : 0;
    last = state.texts;
    diag.busyRounds += 1;
    if (diag.rounds.length < ROUNDS_KEPT) diag.rounds.push([phase, Math.round(performance.now() - (session.roundsFrom ?? 0)), state.progress, state.skeleton, state.texts, state.content ? 1 : 0]);
    if (quiet >= QUIET_ROUNDS || performance.now() >= until) break;
    await sleep(QUIET_STEP_MS);
  }
  return { quiet: quiet >= QUIET_ROUNDS, state };
}

/**
 * 0.2.8: one more look before the next step: still quiet and the same page as the last look, or wait again. Returns whether
 * the page is quiet, whether it had to wait (the labels are then read again), and the state.
 */
async function recheck(session, diag, phase, last) {
  const state = await pageState(session);
  if (diag.rounds.length < ROUNDS_KEPT) diag.rounds.push([phase, Math.round(performance.now() - (session.roundsFrom ?? 0)), state.progress, state.skeleton, state.texts, state.content ? 1 : 0]);
  diag.busyRounds += 1;
  if (!state.busy && state.content && sameCount(last?.texts ?? null, state.texts)) return { quiet: true, waited: false, state };
  const again = await waitQuiet(session, diag, phase, RECHECK_MAX_MS, state);
  return { ...again, waited: true };
}

async function topHref(session) {
  const frames = await session.frames();
  const top = frames.find((frame) => frame.parentId === null || frame.parentId === undefined);
  if (top === undefined) return { href: '', ready: '' };
  try {
    const reading = await session.evaluate(top, frameRead, { read: false });
    return { href: reading.href, ready: reading.ready };
  } catch {
    return { href: top.url, ready: '' };
  }
}

/** 0.1.1: Chrome stops painting a window another one covers (Windows "occlusion"): keep ours in front and wait to be seen. */
async function toFront(session, winId) {
  // 0.2.6: the discreet capture never raises its window on its own; only a fallback does (`raise`).
  if (session.discreet && !session.front) return;
  await chrome.windows.update(winId, { focused: true }).catch(() => undefined);
  await session.send(session.root, 'Page.bringToFront').catch(() => undefined);
}

/** 0.2.7: a line of the run's log from inside a screen (the run gives the session its logger). */
function hooksLog(session, key, vars) {
  try {
    session.log?.(key, vars);
  } catch {
    /* the log never stops a capture */
  }
}

/** 0.2.6: the window back on screen and in front, for one picture the background could not take. */
async function raise(session) {
  session.front = true;
  await chrome.windows.update(session.winId, { state: 'normal', focused: true, ...FRONT_SIZE }).catch(() => undefined);
  await session.send(session.root, 'Page.bringToFront').catch(() => undefined);
}

/** 0.2.7: the window to one of the places it may work in the background (focused: false when it was in front). */
async function place(session, placement) {
  const wasFront = session.front;
  session.front = false;
  const id = session.winId;
  if (placement === 'minimized') {
    await chrome.windows.update(id, { state: 'minimized' }).catch(() => undefined);
    return;
  }
  const edge = session.screenEdge;
  const bounds =
    placement === 'edge'
      ? { left: Math.max(edge.left, edge.right - Math.ceil(FRONT_SIZE.width * EDGE_SHARE)), top: edge.top, ...FRONT_SIZE }
      : placement === 'small'
        ? { left: Math.max(edge.left, edge.right - SMALL_SIZE.width), top: Math.max(edge.top, edge.bottom - SMALL_SIZE.height), ...SMALL_SIZE }
        : { ...FRONT_SIZE };
  if ((await windowState(id)) !== 'normal') await chrome.windows.update(id, { state: 'normal' }).catch(() => undefined);
  // What the browser refuses is recorded with the try (its bounds read back), never a stop.
  session.placeError = null;
  await chrome.windows.update(id, wasFront ? { ...bounds, focused: false } : bounds).catch((error) => {
    session.placeError = String(error?.message ?? error).slice(0, 160);
  });
}

/** 0.2.6: back to the background after a fallback, for the next screens (0.2.7: to the place that painted). */
async function lower(session) {
  await place(session, session.placement ?? 'minimized');
}

/** 0.2.7: the screen's edges, from the browser's windows (a maximized one spans the work area); no permission needed. */
async function screenEdge() {
  const all = await chrome.windows.getAll().catch(() => []);
  const boxes = all.filter((w) => w.state !== 'minimized' && Number.isFinite(w.left) && Number.isFinite(w.width));
  if (boxes.length === 0) return { left: 0, top: 0, right: 1920, bottom: 1080 };
  return {
    left: Math.min(...boxes.map((w) => w.left)),
    top: Math.min(...boxes.map((w) => w.top)),
    right: Math.max(...boxes.map((w) => w.left + w.width)),
    bottom: Math.max(...boxes.map((w) => w.top + w.height)),
  };
}

/**
 * 0.2.7: on the run's first screen, each place in turn until one paints: the window moved there, a moment to settle, the
 * page's frames counted, and one picture asked for in 4 s. What each try gave goes into the diagnostics.
 */
async function probePlacements(session, shootBg) {
  const tries = [];
  for (const placement of PLACEMENTS) {
    await place(session, placement);
    await sleep(1500);
    const win = await chrome.windows.get(session.winId).catch(() => null);
    const life = await pageLife(session);
    const { bytes, ms } = await shootBg(PROBE_TIMEOUT_MS);
    const outcome = bytes === null ? 'timeout' : (await isBlank(bytes)) ? 'blank' : 'painted';
    tries.push({ placement, state: win?.state ?? 'unknown', bounds: win === null ? null : { left: win.left, top: win.top, width: win.width, height: win.height }, refused: session.placeError ?? null, visibility: life.visibility, rafTicks: life.rafTicks, ms, outcome });
    if (outcome === 'painted') return { chosen: placement, bytes, ms, tries };
  }
  return { chosen: null, bytes: null, ms: null, tries };
}

async function windowState(winId) {
  try {
    return (await chrome.windows.get(winId)).state;
  } catch {
    return 'unknown';
  }
}

/** 0.2.9: the top document's visibility alone (null when it does not answer) — no second spent counting frames. */
async function pageVisibility(session) {
  const frames = await session.frames().catch(() => []);
  const top = frames.find((frame) => frame.parentId === null || frame.parentId === undefined);
  if (top === undefined) return null;
  return session.evaluate(top, frameRead, { read: false }).then((r) => r.visibility, () => null);
}

/** The top document's visibility and the animation frames it drew in a second (both null when it does not answer). */
async function pageLife(session) {
  const frames = await session.frames().catch(() => []);
  const top = frames.find((frame) => frame.parentId === null || frame.parentId === undefined);
  if (top === undefined) return { visibility: null, rafTicks: null };
  const visibility = await session.evaluate(top, frameRead, { read: false }).then((r) => r.visibility, () => null);
  const ticks = await session.evaluate(top, rafTicks, { ms: 1000 }).catch(() => null);
  return { visibility, rafTicks: typeof ticks === 'number' ? ticks : null };
}

async function waitVisible(session, winId, diag, budgetMs = 8000) {
  // 0.2.6: in the discreet capture a hidden page is expected; it is recorded with the picture, never waited on.
  if (session.discreet && !session.front) return null;
  const until = performance.now() + budgetMs;
  let tries = 0;
  for (;;) {
    const frames = await session.frames();
    const top = frames.find((frame) => frame.parentId === null || frame.parentId === undefined);
    let visibility = 'unknown';
    try {
      if (top !== undefined) visibility = (await session.evaluate(top, frameRead, { read: false })).visibility;
    } catch {
      visibility = 'unknown';
    }
    if (visibility === 'visible') return true;
    if (performance.now() > until) {
      diag.errors.push(`page stayed ${visibility}`);
      return false;
    }
    tries += 1;
    if (tries % 2 === 1) await toFront(session, winId);
    await sleep(400);
  }
}

/** A picture of one flat colour is a frame Chrome did not paint, never a screen. */
async function isBlank(bytes) {
  try {
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    const canvas = new OffscreenCanvas(64, 40);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, 64, 40);
    const data = ctx.getImageData(0, 0, 64, 40).data;
    let min = 255;
    let max = 0;
    for (let i = 0; i < data.length; i += 4) {
      const y = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
      if (y < min) min = y;
      if (y > max) max = y;
    }
    return max - min < 6;
  } catch {
    return false;
  }
}

function base64Bytes(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

async function shootOne(session, shot, index, plan, files, diagnostics) {
  const tenantHost = plan.tenantHost.toLowerCase();
  const started = performance.now();
  const entry = {
    id: shot.id,
    title: String(shot.title ?? shot.id).slice(0, 120),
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
  const diag = { id: shot.id, ms: {}, frames: [], sessions: 0, errors: [], busyRounds: 0, rounds: [], loadingAtShot: false };
  diagnostics.shots.push(diag);
  const land = async () => {
    const { href } = await topHref(session);
    const { status, offTenant } = classifyLanding(shot.url, href, tenantHost);
    entry.status = status;
    entry.offTenant = offTenant;
    const away = offTenant || status === 'session_lost';
    try {
      const url = new URL(href);
      entry.finalUrl = away ? `${url.origin}${url.pathname}` : href;
      entry.finalAppId = away ? null : appIdOf(url);
    } catch {
      entry.finalUrl = null;
    }
    return away;
  };

  await toFront(session, session.winId);
  const current = (await topHref(session)).href;
  if (sameExceptHash(current, shot.url)) await session.send(session.root, 'Page.navigate', { url: new URL(LAUNCHER_PATH, shot.url).href }).catch(() => undefined);
  await session.send(session.root, 'Page.navigate', { url: shot.url });
  const navStart = performance.now();
  const navUntil = navStart + 45_000;
  // 0.2.9: the new page itself, not the one before it (whose own "complete" ends a short wait early); the same address
  // again (a hash only, through the launcher) waits for that address; after NAV_SAME_PAGE_MS any complete page will do.
  const again = sameExceptHash(current, shot.url);
  await sleep(NAV_FIRST_MS);
  while (performance.now() < navUntil) {
    const { href, ready } = await topHref(session);
    const fresh = again ? sameExceptHash(href, shot.url) : href !== current;
    if (ready === 'complete' && (fresh || performance.now() - navStart > NAV_SAME_PAGE_MS)) break;
    await sleep(NAV_STEP_MS);
  }
  diag.ms.navigate = Math.round(performance.now() - started);
  if (await land()) return entry;

  const settleStart = performance.now();
  session.roundsFrom = settleStart;
  diag.visible = await waitVisible(session, session.winId, diag);
  // 0.2.8: quiet means no loader in view, the app's content shown, and the same texts three checks in a row.
  const settled = await waitQuiet(session, diag, 'settle', SETTLE_MAX_MS);
  // 0.2.9: a quiet page waits only for a chart's entry animation; one the wait could not call quiet, the plan's whole pause.
  const planPause = Math.min(Number(shot.settleMs) || 2500, 30_000);
  diag.ms.pause = settled.quiet ? Math.min(planPause, POST_QUIET_MS) : planPause;
  await sleep(diag.ms.pause);
  // 0.2.8: again right before the labels are read (a chart may start loading after the first quiet moment).
  let look = await recheck(session, diag, 'read', settled.state);
  diag.ms.settle = Math.round(performance.now() - settleStart);
  if (await land()) return entry;

  const readStart = performance.now();
  try {
    if ((await chrome.tabs.getZoom(session.tabId)) !== 1) await chrome.tabs.setZoom(session.tabId, 1);
    diag.zoom = await chrome.tabs.getZoom(session.tabId);
  } catch (error) {
    diag.zoom = `unknown: ${String(error.message).slice(0, 80)}`;
  }
  let { readings, layout } = await readAll(session, shot, diag);
  diag.devicePixelRatio = layout.dpr ?? null;
  if (layout.dpr !== undefined && Math.abs(layout.dpr - 1) > 0.01) entry.warnings.push(`zoom:${layout.dpr}`);
  // 0.1.1: the content is exactly 1720 px wide whatever the platform's navigation measures (it was 229 px, not 200):
  // the page is laid out again at 1720 + the navigation, then read again.
  if (layout.clipX !== null && session.width !== CONTENT.width + layout.clipX) {
    await session.setWidth(CONTENT.width + layout.clipX);
    await sleep(900);
    diag.frames = [];
    ({ readings, layout } = await readAll(session, shot, diag));
  }
  diag.sessions = session.children.size;
  const clipX = layout.clipX ?? NAV_WIDTH;
  if (layout.clipX === null) entry.warnings.push('navigation edge not detected; cropped at 200 px');
  const clip = { x: clipX, y: 0, width: session.width - clipX, height: VIEWPORT.height };
  // 0.2.8: a last look right before the picture; when the page had to settle again, its labels are read again. A screen that
  // still shows a loader (or no content of its app) at the limit is kept and said to be loading: the tab waits for a look.
  look = await recheck(session, diag, 'shot', look.state);
  if (look.waited) {
    diag.frames = [];
    ({ readings } = await readAll(session, shot, diag));
  }
  if (look.state.busy || !look.state.content) {
    diag.loadingAtShot = { progress: look.state.progress, skeleton: look.state.skeleton, content: look.state.content };
    entry.warnings.push(STILL_LOADING);
    diagnostics.loading.push(shot.id);
    hooksLog(session, 'log.loading', {});
  }
  // One picture, or null when Chrome does not answer in time (0.2.6: a page nobody sees may never answer).
  const shoot = async (timeoutMs) => {
    const t = performance.now();
    const answer = await withTimeout(session.send(session.root, 'Page.captureScreenshot', { format: 'jpeg', quality: 82, clip: { ...clip, scale: 1 }, captureBeyondViewport: false }), timeoutMs);
    return { bytes: answer === null || typeof answer?.data !== 'string' ? null : base64Bytes(answer.data), ms: Math.round(performance.now() - t) };
  };
  // The picture with the window in front, as every lens before 0.2.6 took it: two tries, a flat frame never kept.
  const inFront = async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await waitVisible(session, session.winId, diag, 4000);
      const { bytes } = await shoot(CAPTURE_TIMEOUT_MS);
      if (bytes === null) diag.errors.push(`no picture in ${CAPTURE_TIMEOUT_MS / 1000} s (attempt ${attempt + 1})`);
      else if (await isBlank(bytes)) diag.errors.push(`blank frame (attempt ${attempt + 1})`);
      else return bytes;
      await toFront(session, session.winId);
      await sleep(1200);
    }
    return null;
  };
  let image = null;
  if (session.discreet && session.gaveUp !== null) {
    // 0.2.7: a background picture already timed out in this run: the window stays in front, no more waiting or flashing.
    diag.discreet = { windowState: await windowState(session.winId), visibility: null, rafTicks: null, captureMs: null, outcome: 'front', reason: 'gave-up', placement: null };
    image = await inFront();
  } else if (session.discreet) {
    // 0.2.9: the frames counted (one second) on the run's first screen only; later, the page's visibility (and the frames
    // again when a background picture fails, below).
    const life = session.placement === undefined ? await pageLife(session) : { visibility: await pageVisibility(session), rafTicks: null };
    const record = { windowState: await windowState(session.winId), ...life, captureMs: null, outcome: 'background', reason: null, placement: session.placement ?? null };
    diag.discreet = record;
    const forced = session.testForce?.find(([key]) => shot.id.startsWith(key))?.[1] ?? null;
    const shootBg = async (ms) => (forced === 'timeout' ? { bytes: null, ms: 0 } : shoot(ms));
    let first;
    if (session.placement === undefined) {
      const probe = await probePlacements(session, shootBg);
      session.placements = probe.tries;
      session.placement = probe.chosen;
      hooksLog(session, probe.chosen === null ? 'log.placementNone' : 'log.placement', { placement: probe.chosen ?? '' });
      record.placement = probe.chosen;
      record.windowState = await windowState(session.winId);
      first = { bytes: probe.bytes, ms: probe.ms };
    } else {
      first = await shootBg(DISCREET_TIMEOUT_MS);
    }
    record.captureMs = first.ms;
    let reason = null;
    if (first.bytes === null) reason = 'timeout';
    else if (forced === 'blank' || (await isBlank(first.bytes))) reason = 'blank';
    else if (forced === 'stale' || (session.lastHash !== null && (await sha256Hex(first.bytes)) === session.lastHash)) reason = 'stale';
    if (reason === null) {
      image = first.bytes;
      // Once per run: the same loaded page, in front, compared with the background picture.
      if (session.check === null) {
        await raise(session);
        const second = await inFront();
        await lower(session);
        const diffPct = second === null ? null : await imageDiffPct(first.bytes, second);
        session.check = { id: shot.id, diffPct, same: diffPct === null ? null : diffPct <= SAME_SCREEN_PCT };
        // A background picture unlike the real screen is not kept: the front one is.
        if (session.check.same === false && second !== null) {
          image = second;
          record.outcome = 'front';
          record.reason = 'check-differs';
        }
      }
    } else {
      record.outcome = 'front';
      record.reason = reason;
      if (record.rafTicks === null) Object.assign(record, await pageLife(session));
      await raise(session);
      image = await inFront();
      // 0.2.7: a picture that timed out (or no place that painted) ends the background for this run; the window stays in
      // front. An empty or repeated picture is taken again in front and the background goes on.
      if (reason === 'timeout' || session.placement === null) {
        session.gaveUp = { at: shot.id, reason };
        hooksLog(session, 'log.gaveUp', {});
      } else await lower(session);
    }
  } else {
    image = await inFront();
  }
  diag.ms.read = Math.round(performance.now() - readStart);
  if (await land()) return entry; // left the tenant while shooting: nothing of that page is kept
  if (image === null) {
    // Never a blank print: the screen is reported as not captured, with why.
    entry.status = 'error';
    entry.warnings.push('blank_frame: keep the lens window in front while it works');
    return entry;
  }
  const file = `shots/${String(index + 1).padStart(2, '0')}_${shot.id.replace(/[^a-z0-9_-]/g, '_')}.jpg`;
  files.push({ name: file, data: image });

  // Every hit of every label, in page order, in crop pixels; then per label the ones in its zone first (0.2.2), 3 kept.
  const candidates = [];
  diag.noData = readings.reduce((sum, { reading }) => sum + (reading.noData || 0), 0);
  if (diag.noData > 0 && !entry.warnings.includes(NO_DATA_WARNING)) entry.warnings.push(NO_DATA_WARNING);
  diag.notFound = readings.reduce((sum, { reading }) => sum + (reading.notFound || 0), 0);
  if (diag.notFound > 0 && !entry.warnings.includes(NOT_FOUND_WARNING)) entry.warnings.push(NOT_FOUND_WARNING);
  for (const { reading, offset } of readings) {
    for (const hit of reading.hits) {
      const x = Math.round(hit.x + offset.x - clip.x);
      const y = Math.round(hit.y + offset.y - clip.y);
      if (x < 0 || y < 0 || x > clip.width || y > clip.height) continue;
      if (candidates.some((a) => a.key === hit.key && Math.abs(a.x - x) <= 1 && Math.abs(a.y - y) <= 1)) continue;
      candidates.push({ key: hit.key, matched: hit.matched, x, y, width: Math.round(hit.width), height: Math.round(hit.height), near: hit.near });
    }
  }
  diag.inZone = {};
  for (const anchor of shot.anchors ?? []) {
    const zone = zoneOf(anchor);
    const mine = candidates.filter((hit) => hit.key === anchor.key);
    if (zone !== null) diag.inZone[anchor.key] = `${mine.filter((hit) => inZone(hit, zone, clip)).length}/${mine.length}`;
    pickHits(mine, zone, clip, LABEL_KEEP).forEach((hit, n) => {
      entry.anchors.push({ key: hit.key, matched: hit.matched, label: hit.matched, x: hit.x, y: hit.y, width: hit.width, height: hit.height, fx: Number((hit.x / clip.width).toFixed(4)), fy: Number((hit.y / clip.height).toFixed(4)), hit: n, numbers: numericTokens(hit.near) });
    });
  }
  for (const { reading, offset } of readings) {
    if (entry.timeframeLabel === null && reading.timeframeLabel !== null) entry.timeframeLabel = String(reading.timeframeLabel).slice(0, 40);
    for (const mask of reading.masks) {
      const x0 = Math.max(0, mask.x + offset.x - clip.x);
      const y0 = Math.max(0, mask.y + offset.y - clip.y);
      const x1 = Math.min(clip.width, mask.x + offset.x - clip.x + mask.width);
      const y1 = Math.min(clip.height, mask.y + offset.y - clip.y + mask.height);
      if (x1 - x0 >= 1 && y1 - y0 >= 1 && entry.maskSuggestions.length < 200) entry.maskSuggestions.push({ reason: mask.reason, x: Math.round(x0), y: Math.round(y0), width: Math.round(x1 - x0), height: Math.round(y1 - y0) });
    }
    if (reading.lang && !/^en/i.test(reading.lang) && !entry.warnings.includes(`ui_lang:${reading.lang}`)) entry.warnings.push(`ui_lang:${String(reading.lang).replace(/[^A-Za-z0-9-]/g, '').slice(0, 16)}`);
  }
  Object.assign(entry, {
    file,
    width: clip.width,
    height: clip.height,
    bytes: image.length,
    sha256: await sha256Hex(image),
    clipX,
    capturedAt: new Date().toISOString(),
  });
  session.lastHash = entry.sha256;
  diag.ms.total = Math.round(performance.now() - started);
  diag.anchorsKept = entry.anchors.length;
  diag.anchorKeys = [...new Set(entry.anchors.map((a) => a.key))];
  diag.wantedKeys = (shot.anchors ?? []).map((a) => a.key);
  return entry;
}

/**
 * Captures the plan's screens (or only the ids in `only`) in a window of its own and returns the package: the manifest,
 * the diagnostics and the ZIP (a Blob). `hooks.log(text)`, `hooks.t(key, vars)` (the log's words) and `hooks.row({ index, total, id, title, status, found, wanted, ms })`
 * report as it goes; `hooks.onWindow(id)` gets the window, so a caller can close it if it is stopped.
 */
/** 1.5.2: the plan's age in whole days from its `generatedAt`, or null when it has none (or a time in the future). */
function planAgeDays(plan, now = Date.now()) {
  const at = typeof plan?.generatedAt === 'string' ? Date.parse(plan.generatedAt) : NaN;
  if (!Number.isFinite(at) || at > now + 60_000) return null;
  return Math.floor((now - at) / 86_400_000);
}

async function runBatch(plan, only = null, hooks = {}) {
  const log = hooks.log ?? (() => undefined);
  const say = logWords(hooks);
  const mode = CAPTURE_MODES.has(hooks.mode) ? hooks.mode : 'live';
  const problems = await checkPlan(plan);
  if (problems.length > 0) throw new Error(problems.join('; '));
  const wantedIds = Array.isArray(only) && only.length > 0 ? new Set(only) : null;
  const shots = wantedIds === null ? plan.shots : plan.shots.filter((shot) => wantedIds.has(shot.id));
  if (shots.length === 0) throw new Error('no screen of the plan was asked for');
  const files = [];
  // 1.5.2: which plan, and how old — a plan kept from days before names screens the environment may no longer have.
  const age = planAgeDays(plan);
  log(say('log.plan', { id: typeof plan.planId === 'string' ? plan.planId.slice(0, 16) : '—', date: typeof plan.generatedAt === 'string' ? plan.generatedAt.slice(0, 16).replace('T', ' ') : '—' }));
  if (age !== null && age > PLAN_OLD_DAYS) log(say('log.planOld', { days: String(age) }));
  const diagnostics = { lens: VERSION, userAgent: navigator.userAgent, startedAt: new Date().toISOString(), focusedWindow: false, mode, shots: [], loading: [], planAgeDays: age };
  const manifest = {
    schema: 'pvs.capture.manifest.v1',
    tenantHost: plan.tenantHost.toLowerCase(),
    shotlistGeneratedAt: plan.generatedAt ?? null,
    browser: (/Chrome\/[\d.]+/.exec(navigator.userAgent) ?? [null])[0],
    viewport: { width: CONTENT.width + NAV_WIDTH, height: CONTENT.height },
    crop: { mode: 'auto' },
    startedAt: new Date().toISOString(),
    finishedAt: null,
    companionVersion: VERSION,
    planId: typeof plan.planId === 'string' ? plan.planId.slice(0, 64) : null,
    mode: 'capture',
    browserTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
    deviceScaleFactor: 1,
    stopReason: null,
    shots: [],
  };
  // A window of its own: the SE's tabs are never touched.
  // 0.1.1: focused and in front — a covered window is not painted (the 0.1.0 run on Windows gave blank pictures).
  // 0.2.6: in the discreet capture, minimized; each picture is checked and taken again in front when it fails.
  // 0.2.7: in the discreet capture, opened behind the other windows (not focused, where Chrome places it); the first screen
  // tries where it can stay.
  const edge = await screenEdge();
  const win =
    mode === 'discreet'
      ? await chrome.windows.create({ url: 'about:blank', focused: false, state: 'normal', ...FRONT_SIZE, type: 'normal' })
      : await chrome.windows.create({ url: 'about:blank', focused: true, ...FRONT_SIZE, type: 'normal' });
  const tabId = win.tabs[0].id;
  // 0.1.2: the browser zoom of the tenant's site (90 % on the 0.1.1 run) shifts the picture against the page's own
  // coordinates — the crop ate ~25 px of each app and the pins moved. Our tab only: zoom 100 %, per tab, so the
  // person's own zoom for the site is left as it is.
  try {
    await chrome.tabs.setZoomSettings(tabId, { mode: 'automatic', scope: 'per-tab' });
    await chrome.tabs.setZoom(tabId, 1);
  } catch (error) {
    diagnostics.zoomError = String(error.message).slice(0, 160);
  }
  const session = new Session(tabId);
  session.winId = win.id;
  session.discreet = mode === 'discreet';
  session.front = false;
  session.lastHash = null;
  session.check = null;
  session.screenEdge = edge;
  session.placement = undefined;
  session.placements = [];
  session.gaveUp = null;
  session.log = (key, vars) => log(say(key, vars));
  // A test copy only (its manifest flag): screens forced down the fallback path, by the start of their id — from the caller
  // or from the test copy's own manifest (`pvs_test_force`), never in a shipped lens.
  const forces = hooks.testForce ?? chrome.runtime.getManifest().pvs_test_force ?? null;
  session.testForce = fixtureMode && forces !== null && typeof forces === 'object' ? Object.entries(forces).filter(([key, force]) => SHOT_ID.test(key) && TEST_FORCES.has(force)) : null;
  diagnostics.windowAtStart = await windowState(win.id);
  hooks.onWindow?.(win.id);
  try {
    await session.attach();
    for (const [index, shot] of shots.entries()) {
      // 0.3.0: the caller stopped the run (the app's "Stop", or its page closed): the screens left are skipped, as after a lost
      // session. The screen being taken is not interrupted here; the caller closes the window, which ends it.
      if (manifest.stopReason === null && hooks.cancelled?.() === true) manifest.stopReason = 'cancelled';
      if (manifest.stopReason !== null) {
        manifest.shots.push({ id: shot.id, title: shot.title, requestedUrl: shot.url, finalUrl: null, finalAppId: null, status: 'skipped', offTenant: false, file: null, width: null, height: null, bytes: null, sha256: null, clipX: null, anchors: [], maskSuggestions: [], timeframeLabel: null, pageTitle: null, capturedAt: null, warnings: [] });
        continue;
      }
      log(say('log.shot', { n: index + 1, total: shots.length, id: shot.id }));
      hooks.start?.({ index, total: shots.length, id: shot.id, title: shot.title ?? shot.id });
      const t0 = performance.now();
      let entry;
      try {
        entry = await shootOne(session, shot, index, plan, files, diagnostics);
      } catch (error) {
        entry = { id: shot.id, title: shot.title, requestedUrl: shot.url, finalUrl: null, finalAppId: null, status: 'error', offTenant: false, file: null, width: null, height: null, bytes: null, sha256: null, clipX: null, anchors: [], maskSuggestions: [], timeframeLabel: null, pageTitle: null, capturedAt: null, warnings: [String(error.message).slice(0, 160)] };
        diagnostics.shots.push({ id: shot.id, fatal: String(error.message).slice(0, 300) });
      }
      manifest.shots.push(entry);
      const wanted = (shot.anchors ?? []).length;
      const found = new Set(entry.anchors.map((a) => a.key)).size;
      hooks.row?.({ index, total: shots.length, id: shot.id, title: shot.title ?? shot.id, status: entry.status, found, wanted, ms: Math.round(performance.now() - t0) });
      log(say('log.result', { status: entry.status, found, wanted, masks: entry.maskSuggestions.length }));
      // 1.5.2: what the screen showed, said at once in the log — its window, an empty panel, a not-found page.
      if (typeof entry.timeframeLabel === 'string' && entry.timeframeLabel !== '') log(say('log.window', { window: entry.timeframeLabel }));
      if (entry.warnings.includes(NO_DATA_WARNING)) log(say('log.noData'));
      if (entry.warnings.includes(NOT_FOUND_WARNING)) log(say('log.notFound'));
      if (entry.status === 'session_lost') {
        manifest.stopReason = 'session_lost';
        log(say('log.sessionLost'));
      } else if (entry.offTenant) {
        manifest.stopReason = 'off_tenant';
        log(say('log.offTenant'));
      }
    }
  } finally {
    await session.detach();
    await chrome.windows.remove(win.id).catch(() => undefined);
  }
  manifest.finishedAt = new Date().toISOString();
  diagnostics.finishedAt = manifest.finishedAt;
  // 0.2.6: what the discreet capture did, screen by screen, for the tab and for the diagnostics.
  let discreet = null;
  if (mode === 'discreet') {
    const records = diagnostics.shots.filter((d) => d.discreet !== undefined).map((d) => ({ id: d.id, ...d.discreet }));
    const reasons = {};
    for (const record of records) if (record.reason !== null) reasons[record.reason] = (reasons[record.reason] ?? 0) + 1;
    discreet = {
      windowAtStart: diagnostics.windowAtStart,
      background: records.filter((record) => record.outcome === 'background').length,
      front: records.filter((record) => record.outcome === 'front').length,
      reasons,
      check: session.check,
      // Kept from the background while the page said it was hidden: these wait for a look in the tab.
      hidden: records.filter((record) => record.outcome === 'background' && record.visibility === 'hidden').map((record) => record.id),
      shots: records.map((record) => ({ id: record.id, outcome: record.outcome, reason: record.reason, visibility: record.visibility, rafTicks: record.rafTicks, windowState: record.windowState, captureMs: record.captureMs, placement: record.placement ?? null })),
      // 0.2.7: where the window was tried on the first screen and what each place gave, the place kept, and where the run gave up.
      screenEdge: session.screenEdge,
      placements: session.placements,
      placement: session.placement ?? null,
      gaveUp: session.gaveUp,
    };
    diagnostics.discreet = discreet;
    log(say('log.discreet', { background: discreet.background, front: discreet.front, diff: discreet.check?.diffPct ?? '—' }));
  }
  const enc = new TextEncoder();
  const zip = zipStore([{ name: 'manifest.json', data: enc.encode(`${JSON.stringify(manifest, null, 2)}\n`) }, { name: 'diagnostics.json', data: enc.encode(`${JSON.stringify(diagnostics, null, 2)}\n`) }, ...files]);
  const ok = manifest.shots.filter((shot) => shot.status === 'ok').length;
  log(say('log.done', { ok, total: shots.length }));
  return { manifest, diagnostics, zip, ok, total: shots.length, mode, discreet };
}

// ------------------------------------------------------------------ the bridge to the app (Fase 1)

/** The environment an app frame belongs to, from its origin; null when it is not a Dynatrace app frame. */
function envOfOrigin(origin) {
  let url;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  if (fixtureMode && (url.hostname === '127.0.0.1' || url.hostname === 'localhost')) return { env: 'fixture', tenantPattern: FIXTURE_HOST };
  if (url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase();
  const match =
    /^([a-z0-9]+)\.(apps\.dynatrace\.com|apps\.dynatracelabs\.com)$/.exec(host) ?? /^[a-z0-9]+--([a-z0-9]+)\.[a-z0-9-]+\.(apps\.dynatrace\.com|apps\.dynatracelabs\.com)$/.exec(host);
  return match === null ? null : { env: match[1], tenantHost: `${match[1]}.${match[2]}` };
}

/** Why an app frame may not ask for this plan; null when it may. The plan's tenant must be the frame's own environment. */
async function senderProblem(origin, plan) {
  const sender = envOfOrigin(origin);
  if (sender === null) return 'the request did not come from a Dynatrace app';
  if (await isBlockedTenant(sender.tenantHost ?? '')) return 'a customer tenant this tool never opens';
  const host = String(plan?.tenantHost ?? '').toLowerCase();
  if (sender.tenantPattern !== undefined ? !sender.tenantPattern.test(host) : host !== sender.tenantHost) return 'the plan is for another tenant than the app that asked';
  return null;
}

/**
 * What the lens itself decides about an app frame (the worker's verdict, for the diagnostic): the environment it reads from
 * the frame's origin and whether a plan for that environment would be accepted. A page that gets a pong only knows the
 * bridge is there; this says whether a capture would go ahead. The frame's path is cut (no query, no hash).
 */
async function senderVerdict(origin, url) {
  let frame = '';
  try {
    frame = new URL(url).pathname.slice(0, 80);
  } catch {
    frame = '';
  }
  const sender = envOfOrigin(origin);
  if (sender === null) return { origin, frame, env: null, tenantHost: null, accepted: false, reason: 'the request did not come from a Dynatrace app' };
  const reason = sender.tenantHost === undefined ? null : await senderProblem(origin, { tenantHost: sender.tenantHost });
  return { origin, frame, env: sender.env, tenantHost: sender.tenantHost ?? null, accepted: reason === null, reason };
}

// ------------------------------------------------------------------ the app diagnostic (Fase 1 / Fase 2 facts, no deploy)

const originOf = (url) => {
  try {
    return new URL(url).origin;
  } catch {
    return 'null';
  }
};

/** Read-only, in the main world of each frame: what an app frame can reach. */
const MAIN_WORLD_PROBE = (lensId) => `(async () => {
  const policy = document.featurePolicy || document.permissionsPolicy || null;
  let verdict = null;
  const bridge = await new Promise((resolve) => {
    try {
      if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') return resolve('no-api');
      const timer = setTimeout(() => resolve('timeout'), 2500);
      chrome.runtime.sendMessage(${JSON.stringify(lensId)}, { type: 'pvs-lens:ping', diag: true }, (answer) => {
        clearTimeout(timer);
        if (chrome.runtime.lastError) return resolve('error: ' + chrome.runtime.lastError.message);
        if (!answer || answer.type !== 'pvs-lens:pong') return resolve('unexpected');
        verdict = answer.verdict ?? null;
        resolve('pong ' + answer.version);
      });
    } catch (error) {
      resolve('throws: ' + error.message);
    }
  });
  return {
    origin: self.origin,
    page: location.origin + location.pathname.slice(0, 80),
    inIframe: self !== top,
    bridge,
    verdict,
    displayCapture: policy ? policy.allowsFeature('display-capture') : null,
    features: policy ? policy.allowedFeatures().filter((f) => /capture|clipboard|fullscreen|storage|popup/.test(f)) : null,
    crossOriginIsolated: self.crossOriginIsolated === true,
  };
})()`;

/**
 * Opens a light page of the PoC Automation app already deployed on the tenant and reports, for every frame, what the app's
 * own frame can reach: its origin, the iframe's sandbox and allow attributes, whether this lens answers it (the bridge of
 * Fase 1), and whether screen capture is allowed there (Fase 2). Reads only; nothing is clicked.
 */
async function diagnoseApp(tenantHost, hooks = {}) {
  const log = hooks.log ?? (() => undefined);
  const say = logWords(hooks);
  const host = String(tenantHost ?? '').toLowerCase();
  if (!TENANT_HOST.test(host) && !(fixtureMode && FIXTURE_HOST.test(host))) throw new Error(`${host} is not a Dynatrace tenant`);
  if (await isBlockedTenant(host)) throw new Error('a customer tenant this tool never opens');
  const url = `https://${host}/ui/apps/my.poc.automation/settings`;
  const report = { lens: VERSION, at: new Date().toISOString(), page: url.replace(/^https:\/\/[^/]+/, ''), owners: [], frames: [], errors: [] };
  const win = await chrome.windows.create({ url: 'about:blank', focused: true, width: 1600, height: 1000, type: 'normal' });
  const tabId = win.tabs[0].id;
  hooks.onWindow?.(win.id);
  const session = new Session(tabId);
  session.winId = win.id;
  try {
    await chrome.tabs.setZoomSettings(tabId, { mode: 'automatic', scope: 'per-tab' }).catch(() => undefined);
    await session.attach();
    log(say('log.openingApp'));
    await session.send(session.root, 'Page.navigate', { url });
    const until = performance.now() + 45_000;
    await sleep(1500);
    while (performance.now() < until && (await topHref(session)).ready !== 'complete') await sleep(500);
    await waitVisible(session, win.id, { errors: report.errors });
    await sleep(6000);
    const landed = (await topHref(session)).href;
    report.landing = classifyLanding(url, landed, host).status;
    const frames = await session.frames();
    const top = frames.find((frame) => frame.parentId === null || frame.parentId === undefined);
    if (top !== undefined) {
      report.owners = await session
        .evaluate(top, () =>
          [...document.querySelectorAll('iframe')].map((frame) => {
            const box = frame.getBoundingClientRect();
            return { src: (frame.src || '').split(/[?#]/)[0].slice(0, 140), sandbox: frame.getAttribute('sandbox'), allow: frame.getAttribute('allow'), width: Math.round(box.width), height: Math.round(box.height) };
          }),
        )
        .catch((error) => [{ error: error.message }]);
    }
    for (const target of [session.root, ...[...session.children.values()].map((child) => child.target)]) {
      try {
        const answer = await session.send(target, 'Runtime.evaluate', { expression: MAIN_WORLD_PROBE(chrome.runtime.id), returnByValue: true, awaitPromise: true });
        report.frames.push({ session: target.sessionId === undefined ? 'top' : 'child', ...(answer.result?.value ?? { error: answer.exceptionDetails?.text ?? 'no value' }) });
      } catch (error) {
        report.frames.push({ session: target.sessionId === undefined ? 'top' : 'child', error: String(error.message).slice(0, 160) });
      }
    }
    // Every iframe's own element, found through the browser (shadow DOM included): the sandbox and allow it really has.
    report.frameOwners = [];
    const all = await session.frames();
    for (const frame of all) {
      if (frame.parentId === null || frame.parentId === undefined) continue;
      const parent = all.find((item) => item.frameId === frame.parentId);
      const entry = { origin: originOf(frame.url), parentOrigin: parent === undefined ? null : originOf(parent.url), found: false, sandbox: null, allow: null };
      if (parent !== undefined) {
        try {
          await session.send(parent.target, 'DOM.enable').catch(() => undefined);
          const owner = await session.send(parent.target, 'DOM.getFrameOwner', { frameId: frame.frameId });
          const { node } = await session.send(parent.target, 'DOM.describeNode', { backendNodeId: owner.backendNodeId });
          const attributes = node?.attributes ?? [];
          const named = (name) => {
            const at = attributes.indexOf(name);
            return at >= 0 && at % 2 === 0 ? String(attributes[at + 1]).slice(0, 300) : null;
          };
          Object.assign(entry, { found: true, sandbox: named('sandbox'), allow: named('allow') });
        } catch (error) {
          entry.error = String(error.message).slice(0, 120);
        }
      }
      report.frameOwners.push(entry);
    }
  } finally {
    await session.detach();
    await chrome.windows.remove(win.id).catch(() => undefined);
  }
  // To read first: every app frame, what the lens decided for it, and what its iframe element allows. "ownerFound: false"
  // means the element was not found — not that it has no sandbox nor allow.
  report.summary = {
    appFrames: report.frames
      .filter((frame) => frame.inIframe === true)
      .map((frame) => {
        const owner = report.frameOwners.find((item) => item.origin === frame.origin) ?? null;
        return {
          origin: frame.origin ?? null,
          bridge: frame.bridge ?? null,
          accepted: frame.verdict?.accepted ?? null,
          reason: frame.verdict?.reason ?? null,
          env: frame.verdict?.env ?? null,
          planTenantMatches: typeof frame.verdict?.tenantHost === 'string' ? frame.verdict.tenantHost === host : null,
          displayCapture: frame.displayCapture ?? null,
          ownerFound: owner?.found === true,
          sandbox: owner?.sandbox ?? null,
          allow: owner?.allow ?? null,
        };
      }),
  };
  log(say('log.diagDone'));
  return report;
}

globalThis.PvsLens = { VERSION, MASK_PATTERNS, PLAN_OLD_DAYS, planAgeDays, checkPlan, runBatch, diagnoseApp, envOfOrigin, senderProblem, senderVerdict, classifyLanding, pickHits, zoneOf, isBlockedTenant, fixtureMode };

