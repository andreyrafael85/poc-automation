import type { Locale } from '../../../i18n/locales';
import type { ShotList } from '../prints/types';

/**
 * Deck Screen Auto, Fase 1 (2026-12-05): the tab asks the PoC Automation Lens directly — no plan file, no ZIP to carry.
 *
 * The lens declares the Dynatrace app hosts in its `externally_connectable`, so this frame can reach it by its id: a ping
 * says whether it is installed (and its version), and a connection carries the plan out and the capture package back,
 * with progress on the way. The lens checks the rest on its side (this frame's environment equals the plan's tenant, the
 * customer tenants refused, the person's consent, one capture at a time). Nothing here reaches the network.
 */

/** The lens's id, fixed by the public key in its manifest (a store listing would give another one: add it here). */
export const LENS_EXTENSION_IDS: readonly string[] = ['pfidcejiodhpeifbonamklocakehgeob'];

interface RuntimePort {
  postMessage(message: unknown): void;
  disconnect(): void;
  onMessage: { addListener(listener: (message: unknown) => void): void };
  onDisconnect: { addListener(listener: () => void): void };
}

interface ExternalRuntime {
  sendMessage(extensionId: string, message: unknown, callback: (answer: unknown) => void): void;
  connect(extensionId: string, info: { name: string }): RuntimePort;
  lastError?: { message?: string };
}

/** The browser's extension messaging, when an extension exposes it to this page; null otherwise (any other browser, tests). */
export function externalRuntime(): ExternalRuntime | null {
  const scope = globalThis as { chrome?: { runtime?: Partial<ExternalRuntime> } };
  const runtime = scope.chrome?.runtime;
  return runtime !== undefined && typeof runtime.sendMessage === 'function' && typeof runtime.connect === 'function' ? (runtime as ExternalRuntime) : null;
}

export interface LensFound {
  id: string;
  version: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Finds the lens: the first id that answers a ping in time. */
export async function findLens(runtime: ExternalRuntime | null = externalRuntime(), ids: readonly string[] = LENS_EXTENSION_IDS, timeoutMs = 1500): Promise<LensFound | null> {
  if (runtime === null) return null;
  for (const id of ids) {
    const found = await new Promise<LensFound | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), timeoutMs);
      try {
        runtime.sendMessage(id, { type: 'pvs-lens:ping' }, (answer) => {
          clearTimeout(timer);
          if (runtime.lastError !== undefined || !isRecord(answer) || answer.type !== 'pvs-lens:pong') return resolve(null);
          resolve({ id, version: typeof answer.version === 'string' ? answer.version : '?' });
        });
      } catch {
        clearTimeout(timer);
        resolve(null);
      }
    });
    if (found !== null) return found;
  }
  return null;
}

/** 0.2.6: how the lens captures — the window in front (as before) or minimized ("discreet", a test). */
export type CaptureMode = 'live' | 'discreet';

/** The first lens that understands the mode (an older one ignores it and captures in front). */
export const DISCREET_SINCE = '0.2.6';

/**
 * 3.9.8: the first lens whose discreet capture the tab chooses by itself — 0.2.8, the one that waits for each screen to
 * finish loading (the owner's Windows runs: 0.2.6 painted nothing minimized, 0.2.7 took 3 of 9 pictures early, 0.2.8 and
 * 0.2.9 gave 12 of 12 whole, the same as live). The SE may still choose to watch it live.
 */
export const DISCREET_DEFAULT_SINCE = '0.2.8';

/** The mode the tab starts on for a lens of this version. */
export const defaultMode = (version: string): CaptureMode => (versionAtLeast(version, DISCREET_DEFAULT_SINCE) ? 'discreet' : 'live');

/** 0.3.0: the first lens the app can stop ("pvs-lens:cancel"); an older one runs to its end. */
export const CANCEL_SINCE = '0.3.0';

/** True when lens version `version` is `since` or later ("0.2.10" after "0.2.9"). */
export function versionAtLeast(version: string, since: string): boolean {
  const parts = (text: string) => text.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const [a, b] = [parts(version), parts(since)];
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return true;
}

export type LensEvent =
  | { type: 'consent-wait' }
  | { type: 'started'; total: number; mode: CaptureMode | null }
  | { type: 'shot'; index: number; total: number; id: string }
  | { type: 'progress'; index: number; total: number; id: string; status: string; found: number; wanted: number; ms: number };

/**
 * Chrome stops an extension's worker after 30 s with no event; a message on a long-lived connection counts as one
 * (Chrome 114+). While the person reads the consent window or a screen settles, the tab sends this every 15 s.
 */
export const LENS_KEEPALIVE_MS = 15_000;

export class LensRefusal extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

function base64Blob(base64: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: 'application/zip' });
}

/**
 * Sends the plan to the lens and resolves with the capture package (a ZIP the tab imports with Real proof's own guards).
 * `only` limits the capture to those screens; `locale` is the screen's language, for the lens's consent window. Rejects with a `LensRefusal` (its reason from the lens: refused, busy, another
 * tenant…) or when the connection closes first.
 */
export function captureWithLens(
  lens: LensFound,
  shotList: ShotList,
  options: {
    only?: readonly string[];
    locale?: Locale;
    mode?: CaptureMode;
    onEvent?: (event: LensEvent) => void;
    /** Receives how to ask the lens to stop (0.3.0; an older lens ignores it). */
    onCancel?: (cancel: () => void) => void;
    runtime?: ExternalRuntime | null;
  } = {},
): Promise<Blob> {
  const runtime = options.runtime === undefined ? externalRuntime() : options.runtime;
  if (runtime === null) return Promise.reject(new LensRefusal('no-runtime'));
  return new Promise<Blob>((resolve, reject) => {
    let settled = false;
    const port = runtime.connect(lens.id, { name: 'pvs-lens' });
    const keepalive = setInterval(() => {
      try {
        port.postMessage({ type: 'pvs-lens:keepalive' });
      } catch {
        // The connection is gone: onDisconnect settles the promise.
      }
    }, LENS_KEEPALIVE_MS);
    const finish = (outcome: () => void) => {
      if (settled) return;
      settled = true;
      clearInterval(keepalive);
      outcome();
      port.disconnect();
    };
    port.onDisconnect.addListener(() => finish(() => reject(new LensRefusal('disconnected'))));
    options.onCancel?.(() => {
      if (settled) return;
      try {
        port.postMessage({ type: 'pvs-lens:cancel' });
      } catch {
        // The connection is gone: onDisconnect settles the promise.
      }
    });
    port.onMessage.addListener((message) => {
      if (!isRecord(message) || typeof message.type !== 'string') return;
      if (message.type === 'pvs-lens:package' && typeof message.zip === 'string') {
        const zip = message.zip;
        finish(() => resolve(base64Blob(zip)));
      } else if (message.type === 'pvs-lens:error') {
        const reason = typeof message.reason === 'string' ? message.reason : 'error';
        finish(() => reject(new LensRefusal(reason)));
      } else if (message.type === 'pvs-lens:consent-wait') options.onEvent?.({ type: 'consent-wait' });
      else if (message.type === 'pvs-lens:started') {
        // The mode the lens says it used (0.2.6); null from an older lens, which always captures in front.
        const mode = message.mode === 'discreet' || message.mode === 'live' ? message.mode : null;
        options.onEvent?.({ type: 'started', total: Number(message.total) || 0, mode });
      } else if (message.type === 'pvs-lens:shot') {
        options.onEvent?.({ type: 'shot', index: Number(message.index) || 0, total: Number(message.total) || 0, id: typeof message.id === 'string' ? message.id.slice(0, 64) : '' });
      }
      else if (message.type === 'pvs-lens:progress') {
        options.onEvent?.({
          type: 'progress',
          index: Number(message.index) || 0,
          total: Number(message.total) || 0,
          id: typeof message.id === 'string' ? message.id : '',
          status: typeof message.status === 'string' ? message.status : '',
          found: Number(message.found) || 0,
          wanted: Number(message.wanted) || 0,
          ms: Number(message.ms) || 0,
        });
      }
    });
    // The screen's language rides along (lens 0.2.3 opens its consent window in it; older lenses ignore it).
    port.postMessage({
      type: 'pvs-lens:capture',
      shotList,
      ...(options.locale !== undefined ? { locale: options.locale } : {}),
      // 0.2.6: the capture's mode; a lens before 0.2.6 ignores it.
      ...(options.mode !== undefined ? { mode: options.mode } : {}),
      ...(options.only !== undefined && options.only.length > 0 ? { only: [...options.only] } : {}),
    });
  });
}
