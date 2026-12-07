import type { Locale } from '../../../i18n/locales';
import type { ShotList } from '../prints/types';
import { captureWithLens, LensRefusal, type CaptureMode, type LensEvent, type LensFound } from './lensClient';

/**
 * Deck Screen Auto, 3.9.8 (the review before the release): a capture outlives the tab that asked for it.
 *
 * Report SE mounts only its active tab, and the tab kept everything in its own state — so opening another tab or another
 * page while the lens worked (two minutes, and in the discreet capture nothing on screen says "stay here") dropped the
 * capture: the package came back to a component that was gone, and the tab opened empty again. This module keeps, for the
 * page's lifetime (never saved: a reload starts again, as the tab says), the capture in flight and the packages already
 * read, so the tab finds them when it opens again: the progress if the lens is still working, the screens if it finished.
 */

export type ProgressRow = Extract<LensEvent, { type: 'progress' }>;

/** What a capture in flight looks like to whoever is watching. */
export type RunView = { phase: 'consent' } | { phase: 'running'; total: number; rows: ProgressRow[]; current: string | null; mode: CaptureMode | null };

/** A package this page read: `merge` when it holds some screens only and replaces those, keeping the others. */
export interface SessionPackage {
  zip: Blob;
  merge: boolean;
}

export interface RunListener {
  onView(view: RunView): void;
  /** The lens's package, already remembered here. */
  onPackage(pkg: SessionPackage): void;
  onFailure(reason: string): void;
}

interface Run {
  view: RunView;
  listener: RunListener | null;
  cancel: (() => void) | null;
}

const session: { packages: SessionPackage[]; run: Run | null; failure: string | null } = { packages: [], run: null, failure: null };

/** The packages read so far, in order: a whole capture first, then the screens captured again one by one. */
export const sessionPackages = (): readonly SessionPackage[] => session.packages;

/** Remembers a package the tab read. A whole capture replaces everything before it, as it does in the tab. */
export function rememberPackage(pkg: SessionPackage): void {
  if (!pkg.merge) session.packages = [];
  session.packages.push(pkg);
}

/** The capture in flight, if any. */
export const runInFlight = (): RunView | null => session.run?.view ?? null;

/** Why the last capture failed while no one was watching; read once. */
export function takeFailure(): string | null {
  const reason = session.failure;
  session.failure = null;
  return reason;
}

/** Watches the capture in flight (there is none: nothing happens). Returns how to stop watching. */
export function watchRun(listener: RunListener): () => void {
  const run = session.run;
  if (run !== null) run.listener = listener;
  return () => {
    if (run !== null && run.listener === listener) run.listener = null;
  };
}

/** The view after one event of the lens. */
export function nextView(view: RunView, event: LensEvent): RunView {
  if (event.type === 'consent-wait') return { phase: 'consent' };
  if (event.type === 'started') return { phase: 'running', total: event.total, rows: [], current: null, mode: event.mode };
  const running = view.phase === 'running' ? view : { phase: 'running' as const, total: event.total, rows: [], current: null, mode: null };
  return event.type === 'shot' ? { ...running, current: event.id } : { ...running, rows: [...running.rows, event], current: null };
}

export interface RunOptions {
  only?: readonly string[];
  locale?: Locale;
  mode?: CaptureMode;
}

type Capture = (lens: LensFound, shotList: ShotList, options: RunOptions & { onEvent: (event: LensEvent) => void; onCancel: (cancel: () => void) => void }) => Promise<Blob>;

/**
 * Starts a capture and reports to `listener` — or, once the tab is gone, to whoever watches next. One at a time: a second
 * start while one runs is refused as the lens itself would ("busy").
 */
export function startRun(lens: LensFound, shotList: ShotList, options: RunOptions, listener: RunListener, capture: Capture = captureWithLens): void {
  if (session.run !== null) {
    listener.onFailure('busy');
    return;
  }
  const run: Run = { view: { phase: 'consent' }, listener, cancel: null };
  session.run = run;
  session.failure = null;
  const merge = options.only !== undefined && options.only.length > 0;
  capture(lens, shotList, {
    ...options,
    onEvent: (event) => {
      run.view = nextView(run.view, event);
      run.listener?.onView(run.view);
    },
    onCancel: (cancel) => {
      run.cancel = cancel;
    },
  }).then(
    (zip) => {
      const pkg = { zip, merge };
      rememberPackage(pkg);
      session.run = null;
      run.listener?.onPackage(pkg);
    },
    (error: unknown) => {
      const reason = error instanceof LensRefusal ? error.reason : error instanceof Error ? error.message : String(error);
      session.run = null;
      if (run.listener === null) session.failure = reason;
      else run.listener.onFailure(reason);
    },
  );
}

/** Asks the lens to stop the capture in flight (a lens 0.3.0 or later; an older one runs to its end). */
export function cancelRun(): void {
  session.run?.cancel?.();
}

/** Tests only: forget everything. */
export function resetSession(): void {
  session.packages = [];
  session.run = null;
  session.failure = null;
}
