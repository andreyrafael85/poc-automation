import { translate, type Locale } from '../../../i18n/strings';
import { NO_OVERRIDES, type PlanOverrides } from '../prints/plan/planner';
import { anchorZone, resolveAnchors } from '../prints/plan/pinTemplates';
import { printText } from '../prints/text';
import type { EvidencePack, LayoutKey, PrintRecord, ShotList, ShotPlan, ShotSlot } from '../prints/types';

/**
 * Deck Screen Auto (a test tab, 2026-12-05): the pure parts — which screens the engine is asked for, the plan it reads
 * (`pvs.shotlist.v1`, the wire format the retired capture companion read and the manifest import still answers), and the
 * check of a screen's numbers against the DQL of the same slot.
 *
 * Nobody is there to tick "include anyway", so a screen whose address shape was never checked on this tenant (`probeOnly`)
 * is included as if the SE had forced it: its identity label becomes mandatory, and a capture that does not show the
 * entity's name stays out of the deck (`identityOk`). The engine's own landing check (sign-on, another host, another app)
 * is the probe.
 */

/** Overrides that force every probe-only slot of `plan`, so the engine checks those addresses by capturing them. */
export function autoOverrides(plan: ShotPlan): PlanOverrides {
  const forced = plan.slots.filter((slot) => slot.chosen !== null && slot.probeOnly).map((slot) => slot.id);
  return { ...NO_OVERRIDES, forced };
}

/**
 * Fase 1: the Logs screen through the Logs app's own intent, `view_query` (declared in its manifest: `dt.query` must start
 * with `fetch logs`, `dt.timeframe` from/to). The planner's hash link opens the app with the filter filled in but the query
 * not run ("Run query to fetch logs" on the 0.1.x captures); an intent hands the query over, which is expected to run it —
 * to be confirmed on a real capture. Only this tab's plan changes: Real proof's planner and links stay as they are.
 */
export const LOGS_INTENT_QUERY = 'fetch logs\n| filter status == "ERROR"';

export function logsIntentUrl(tenantHost: string, from = 'now()-2h', to = 'now()'): string {
  const payload = { 'dt.query': LOGS_INTENT_QUERY, 'dt.timeframe': { from, to } };
  return `https://${tenantHost}/ui/intent/dynatrace.logs/view_query#${encodeURIComponent(JSON.stringify(payload))}`;
}

/**
 * 0.2.4 (the owner, 2026-12-05: "Poderia ter a visão do patterns como primária e se não tiver disponível a anterior"): Logs in
 * its Patterns view, through the Logs app's intent `view_log_patterns` (declared in its manifest, read on the lab tenant: Logs
 * 1.31.1; `filterFieldQuery` required, `dt.timeframe` optional), filtered to the errors with the filter field's own syntax.
 * The window stays the two hours of the query screen, so the slide's numbers are read over the same window as before.
 */
export const LOGS_PATTERNS_FILTER = 'status = ERROR';

export function logsPatternsUrl(tenantHost: string, from = 'now()-2h', to = 'now()'): string {
  const payload = { filterFieldQuery: LOGS_PATTERNS_FILTER, 'dt.timeframe': { from, to } };
  return `https://${tenantHost}/ui/intent/dynatrace.logs/view_log_patterns#${encodeURIComponent(JSON.stringify(payload))}`;
}

const pathOf = (url: string): string | null => {
  try {
    return new URL(url).pathname;
  } catch {
    return null;
  }
};

/** The address the lens captured was the Logs query screen (the fallback), not the Patterns view. */
export const isLogsQueryUrl = (url: string): boolean => pathOf(url) === '/ui/intent/dynatrace.logs/view_query';

/**
 * The screens the platform changed since Real proof's layouts were measured, read here with layouts of their own (this tab's
 * plan only; Real proof's planner never picks them): Logs in its Patterns view (its intent), and the failed requests list,
 * now "Transactions" (`transaction.status = Failure`). Their labels are the anchors the lens looks for.
 */
export const AUTO_LAYOUT: Readonly<Partial<Record<ShotSlot['kind'], LayoutKey>>> = {
  'logs-errors': 'logs.patterns',
  'failed-requests': 'tracing.transactions',
  // 3.9.8: what the PoC Builder created, confirmed by its own words (Real proof keeps them free, for the SE to confirm).
  'built-dashboard': 'built.dashboard',
  'built-slos': 'built.slos',
  'built-workflows': 'built.workflows',
};

/** 3.9.8: the Logs chart draws seconds after the table (the owner's 3.9.7 run caught it empty): the lens waits longer there. */
export const LOGS_SETTLE_MS = 9000;

/** The screen used instead when the first one is not there on a tenant: Logs' query screen (the 0.2.2 one) for Patterns. */
export const AUTO_FALLBACK: Readonly<Partial<Record<ShotSlot['kind'], { layout: LayoutKey; url: (tenantHost: string) => string }>>> = {
  'logs-errors': { layout: 'logs.query', url: (tenantHost) => logsIntentUrl(tenantHost) },
};

/**
 * The plan with those screens on their own layouts — Logs in Patterns through its intent, or, for the slots in `fallback`, on
 * the screen used instead — and every other screen untouched.
 */
export function withAutoScreens(plan: ShotPlan, fallback: ReadonlySet<string> = new Set()): ShotPlan {
  return {
    ...plan,
    slots: plan.slots.map((slot) => {
      const primary = AUTO_LAYOUT[slot.kind];
      if (primary === undefined || slot.chosen === null) return slot;
      const instead = fallback.has(slot.id) ? AUTO_FALLBACK[slot.kind] : undefined;
      const layout = instead?.layout ?? primary;
      const url = instead !== undefined ? instead.url(plan.tenantHost) : slot.kind === 'logs-errors' ? logsPatternsUrl(plan.tenantHost) : slot.chosen.url;
      const settleMs = slot.kind === 'logs-errors' ? Math.max(slot.settleMs, LOGS_SETTLE_MS) : slot.settleMs;
      return { ...slot, layout, settleMs, anchors: resolveAnchors(layout, { entityName: slot.chosen.entityName }), chosen: { ...slot.chosen, url } };
    }),
  };
}

/**
 * The slots read on the screen used instead, from what the package says was captured (its manifest's `requestedUrl`): the
 * layout follows the address the lens really opened. A slot the package does not hold keeps what it had.
 */
export function fallbackFromCapture(plan: ShotPlan, current: ReadonlySet<string>, requested: Readonly<Record<string, string>>): Set<string> {
  const next = new Set(current);
  for (const slot of plan.slots) {
    if (AUTO_FALLBACK[slot.kind] === undefined) continue;
    const url = requested[slot.id];
    if (url === undefined) continue;
    if (slot.kind === 'logs-errors' && isLogsQueryUrl(url)) next.add(slot.id);
    else next.delete(slot.id);
  }
  return next;
}


/** The slots the engine is asked for, in deck order. */
export function autoSlots(plan: ShotPlan): ShotSlot[] {
  return plan.slots.filter((slot) => slot.chosen !== null && slot.included).sort((a, b) => a.order - b.order);
}

/** Title cut, as the companion did. */
const SHOT_TITLE_MAX = 120;

/** The plan as the capture engine reads it. Titles in the screen's language, through `printText` (no tenant text leaks into a title). */
export function toShotList(plan: ShotPlan, locale: Locale): ShotList {
  const shots = autoSlots(plan).flatMap((slot) => {
    if (slot.chosen === null) return [];
    return [
      {
        id: slot.id,
        title: printText(translate(slot.titleText.key, locale, slot.titleText.params), SHOT_TITLE_MAX, 'se'),
        url: slot.chosen.url,
        // Each label with the zone its layout expects it in (lens 0.2.2 keeps the hits there first; older lenses ignore it).
        ...(slot.anchors.length > 0
          ? {
              anchors: slot.anchors.map((anchor) => {
                const zone = anchorZone(slot.layout, anchor.key);
                return { key: anchor.key, match: [...anchor.match], ...(zone === null ? {} : { zone: { ...zone } }) };
              }),
            }
          : {}),
        settleMs: slot.settleMs,
        kind: slot.kind,
      },
    ];
  });
  return { schema: 'pvs.shotlist.v1', tenantHost: plan.tenantHost, generatedAt: plan.generatedAtIso, planId: plan.planId, purpose: 'capture', shots };
}

/** The file's text: indented JSON, newline-terminated. */
export const shotListJson = (list: ShotList): string => `${JSON.stringify(list, null, 2)}\n`;

// ------------------------------------------------------------------ the seal: the screen's numbers against the DQL

export type SealState = 'match' | 'differ' | 'none';

export interface Seal {
  state: SealState;
  /** The screen numbers that agreed, for the reviewer to see. */
  matched: number[];
  /** How many of the screen's numbers agree with a number of the slot's DQL. */
  agreeing: number;
  /** How many numbers were read on the screen (next to the slot's labels). */
  read: number;
}

/** Screen numbers below this are too common to prove anything ("1", "3", "5"…). */
export const SEAL_MIN = 10;
/** A screen number agrees with a DQL number within 1 % (the platform rounds: "1.2K", "13.7 %"). */
export const SEAL_TOLERANCE = 0.01;

/** Rows of a list read per item (the top callers, endpoints, the ranking): beyond these, a match proves little. */
const SEAL_ROWS = 10;

/**
 * The slot's headline numbers: every finite number of its evidence, except time series — a minute series (`values`) holds
 * hundreds of points, and a screen number would agree with one of them by chance — and except list rows past the first
 * {@link SEAL_ROWS}. Ids and dates are strings, so they never count.
 */
export function evidenceNumbers(pack: EvidencePack | null, limit = 500): number[] {
  const out: number[] = [];
  const walk = (value: unknown, depth: number) => {
    if (out.length >= limit || depth > 6) return;
    if (typeof value === 'number') {
      if (Number.isFinite(value)) out.push(value);
      return;
    }
    if (Array.isArray(value)) {
      // A series of numbers is never read; a list of rows only its first rows.
      if (value.some((item) => typeof item === 'number')) return;
      for (const item of value.slice(0, SEAL_ROWS)) walk(item, depth + 1);
      return;
    }
    if (value !== null && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) if (key !== 'values' && key !== 'stepMs') walk(item, depth + 1);
    }
  };
  walk(pack, 0);
  return out;
}

/** Screen labels found below this share: the screen is "incomplete" (an empty state, a list that did not load). */
export const CONTENT_MIN_SHARE = 2 / 3;

export const contentComplete = (found: number, total: number): boolean => total === 0 || found / total >= CONTENT_MIN_SHARE;

const agrees = (screen: number, dql: number): boolean => {
  if (screen === dql) return true;
  const scale = Math.max(Math.abs(screen), Math.abs(dql));
  return scale > 0 && Math.abs(screen - dql) / scale <= SEAL_TOLERANCE;
};

/**
 * The seal of one print: "match" when at least one number read next to its labels (≥ {@link SEAL_MIN}) agrees with a number
 * of the same slot's DQL; "differ" when numbers were read and none agrees; "none" when nothing worth comparing was read.
 * A hint for the reviewer — the numbers that agreed are listed — never an approval nor a verification.
 */
export function sealOf(record: Pick<PrintRecord, 'screenNumbers'>, pack: EvidencePack | null): Seal {
  const screen = record.screenNumbers.flatMap((item) => item.values).filter((value) => Number.isFinite(value) && Math.abs(value) >= SEAL_MIN);
  if (screen.length === 0) return { state: 'none', matched: [], agreeing: 0, read: 0 };
  const dql = evidenceNumbers(pack);
  const matched = screen.filter((value) => dql.some((other) => agrees(value, other)));
  return { state: matched.length > 0 ? 'match' : 'differ', matched, agreeing: matched.length, read: screen.length };
}
