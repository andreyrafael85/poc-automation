/**
 * PoC Automation Lens — service worker (0.2.6, 2026-12-06).
 *
 * The toolbar button opens the lens page (manual mode). Since Fase 1 the PoC Automation app also asks the lens directly,
 * with no file in between: a frame of a Dynatrace app connects (`externally_connectable`, Dynatrace hosts only), sends its
 * plan, and gets the capture package back on the same connection. Guards, in order:
 * - the sender must be a Dynatrace app frame, and the plan must be for that frame's own environment (never another tenant,
 *   never a customer tenant);
 * - the first time an app origin asks, the person decides in a window of the lens (allow once, allow always for this app,
 *   or refuse); "always" is remembered in the lens's own storage;
 * - one capture at a time; a window left open by a worker that was stopped is closed when the worker starts again.
 * Nothing is sent anywhere else: the package goes back only on the connection that asked for it.
 * The consent window opens in the app's language when the request names one of the three (0.2.3); any other value is
 * ignored, and it is never kept: the lens's own choice stays the person's (the language menu on its pages).
 */
importScripts('zip.js', 'engine.js');

chrome.action.onClicked.addListener(() => {
  void chrome.tabs.create({ url: chrome.runtime.getURL('lens.html') });
});

// A capture window a stopped worker left behind is closed (the debugger leaves with it).
(async () => {
  const { captureWindow } = await chrome.storage.session.get('captureWindow').catch(() => ({}));
  if (typeof captureWindow === 'number') {
    await chrome.windows.remove(captureWindow).catch(() => undefined);
    await chrome.storage.session.remove('captureWindow').catch(() => undefined);
  }
})();

let busy = false;
const consents = new Map();

// When this worker started: a restart in the middle of a capture is visible to the tests and the diagnostic.
void chrome.storage.session.set({ workerStartedAt: Date.now() }).catch(() => undefined);

chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  if (message?.type !== 'pvs-lens:ping') return false;
  const version = chrome.runtime.getManifest().version;
  // The diagnostic asks what the lens would decide for this very frame: the worker's verdict, not the page's guess. It is
  // answered even when the origin does not read as an app frame (that refusal is the case the diagnostic must see); only
  // pages the manifest lets in can ask at all.
  if (message.diag === true) {
    void PvsLens.senderVerdict(sender.origin ?? '', sender.url ?? '').then((verdict) => reply({ type: 'pvs-lens:pong', version, verdict }));
    return true;
  }
  if (PvsLens.envOfOrigin(sender.origin ?? '') === null) return false;
  reply({ type: 'pvs-lens:pong', version, busy });
  return false;
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'pvs-lens:consent' && consents.has(message.request)) {
    consents.get(message.request)(message.answer);
    consents.delete(message.request);
  }
  return false;
});

/** The app's language for the consent window: one of the three, or null (never trusted beyond that). */
const LENS_LOCALES = ['en', 'pt-BR', 'es'];
const requestLocale = (value) => (typeof value === 'string' && LENS_LOCALES.includes(value) ? value : null);

/** Asks the person in a lens window; resolves 'once', 'always' or 'refuse' (closing the window refuses). */
async function askConsent(origin, plan, locale = null) {
  const key = `consent:${origin}`;
  const stored = await chrome.storage.local.get(key);
  if (stored[key] === 'always') return 'always';
  const request = crypto.randomUUID();
  const params = new URLSearchParams({ request, origin, tenant: plan.tenantHost, screens: String(plan.shots.length) });
  if (locale !== null) params.set('locale', locale);
  const win = await chrome.windows.create({ url: chrome.runtime.getURL(`consent.html?${params}`), type: 'popup', width: 620, height: 560, focused: true });
  // Chrome stops a worker after 30 s with no event nor extension API call; while the person reads the window nothing else
  // happens here, so a light API call every 20 s keeps it (and the app's connection) alive. The tab also sends a keepalive.
  const heartbeat = setInterval(() => void chrome.runtime.getPlatformInfo().catch(() => undefined), 20_000);
  const answer = await new Promise((resolve) => {
    consents.set(request, resolve);
    const closed = (id) => {
      if (id !== win.id) return;
      chrome.windows.onRemoved.removeListener(closed);
      if (consents.has(request)) {
        consents.delete(request);
        resolve('refuse');
      }
    };
    chrome.windows.onRemoved.addListener(closed);
    setTimeout(() => {
      if (consents.has(request)) {
        consents.delete(request);
        resolve('refuse');
      }
    }, 120_000);
  });
  clearInterval(heartbeat);
  await chrome.windows.remove(win.id).catch(() => undefined);
  if (answer === 'always') await chrome.storage.local.set({ [key]: 'always' });
  return answer;
}

async function blobBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** 0.3.1: how long a stopped run may take to return on its own before the worker lets go of it. */
const CANCEL_GRACE_MS = 2000;
/** 0.3.1: how long the lens stays busy for a stopped run whose engine has not ended yet. */
const CANCEL_BUSY_MS = 15000;
chrome.runtime.onConnectExternal.addListener((port) => {
  const origin = port.sender?.origin ?? '';
  if (port.name !== 'pvs-lens' || PvsLens.envOfOrigin(origin) === null) {
    port.disconnect();
    return;
  }
  let gone = false;
  // 0.3.0: the app can stop a capture ("pvs-lens:cancel"), and a page that closed stops it too — until 0.2.9 the run went on
  // to its end with no one to give the package to. The screens left are skipped and the capture window is closed at once,
  // which also ends the screen being taken.
  let cancelled = false;
  let captureWindow = null;
  // 0.3.1: a stop that lands while the first screen is still opening closed the window, and the engine, waiting on a page
  // that no longer existed, never came back — the lens stayed busy (found by the e2e on 2026-12-07). The run now ends on the
  // stop itself: the engine gets a moment to return on its own, then the app is answered. The lens stays busy until that
  // engine really ended, or for CANCEL_BUSY_MS at most, so a new capture never runs beside a stopped one still closing.
  let halt = null;
  const cancel = () => {
    cancelled = true;
    if (captureWindow !== null) void chrome.windows.remove(captureWindow).catch(() => undefined);
    halt?.();
  };
  port.onDisconnect.addListener(() => {
    gone = true;
    cancel();
  });
  const send = (message) => {
    if (!gone) port.postMessage(message);
  };
  port.onMessage.addListener(async (message) => {
    if (message?.type === 'pvs-lens:cancel') return cancel();
    if (message?.type !== 'pvs-lens:capture') return;
    const plan = message.shotList;
    const problem = (await PvsLens.senderProblem(origin, plan)) ?? ((await PvsLens.checkPlan(plan)).slice(0, 2).join('; ') || null);
    if (problem !== null) return send({ type: 'pvs-lens:error', reason: problem });
    if (busy) return send({ type: 'pvs-lens:error', reason: 'busy' });
    busy = true;
    cancelled = gone;
    captureWindow = null;
    try {
      send({ type: 'pvs-lens:consent-wait' });
      const consent = await askConsent(origin, plan, requestLocale(message.locale));
      if (consent === 'refuse') return send({ type: 'pvs-lens:error', reason: 'refused' });
      if (cancelled) return send({ type: 'pvs-lens:error', reason: 'cancelled' });
      // 0.2.6: the app chooses how to capture — live (the window in front, as before) or discreet (minimized, each picture
      // checked); anything else is live. The mode used is said back, so the tab knows an older lens ignored it.
      const mode = message.mode === 'discreet' ? 'discreet' : 'live';
      send({ type: 'pvs-lens:started', total: Array.isArray(message.only) && message.only.length > 0 ? message.only.length : plan.shots.length, mode });
      const batch = PvsLens.runBatch(plan, Array.isArray(message.only) ? message.only : null, {
        mode,
        // A test copy of the lens only (the engine checks its manifest flag): screens forced down the fallback path.
        testForce: PvsLens.fixtureMode ? message.testForce ?? null : null,
        start: (shot) => send({ type: 'pvs-lens:shot', index: shot.index, total: shot.total, id: shot.id }),
        row: (row) => send({ type: 'pvs-lens:progress', ...row }),
        cancelled: () => cancelled,
        onWindow: (id) => {
          captureWindow = id;
          void chrome.storage.session.set({ captureWindow: id });
        },
      });
      const halted = new Promise((resolve) => {
        halt = () => setTimeout(() => resolve(null), CANCEL_GRACE_MS);
      });
      batch.catch(() => undefined);
      const result = await Promise.race([batch, halted]);
      halt = null;
      captureWindow = null;
      if (cancelled || result === null) {
        send({ type: 'pvs-lens:error', reason: 'cancelled' });
        if (result === null) await Promise.race([batch.catch(() => undefined), new Promise((resolve) => setTimeout(resolve, CANCEL_BUSY_MS))]);
        return;
      }
      send({ type: 'pvs-lens:package', zip: await blobBase64(result.zip), ok: result.ok, total: result.total, version: chrome.runtime.getManifest().version, mode: result.mode, discreet: result.discreet });
    } catch (error) {
      send({ type: 'pvs-lens:error', reason: cancelled ? 'cancelled' : String(error?.message ?? error).slice(0, 200) });
    } finally {
      busy = false;
      await chrome.storage.session.remove('captureWindow').catch(() => undefined);
    }
  });
});
