import type { EntityModel } from './types';

/**
 * 3.9.17: which entity model this environment has. A new tenant may have only Smartscape: there `fetch dt.entity.*`
 * answers UNKNOWN_DATA_OBJECT ("dt.entity.host isn't a valid data object") and `entityName()` UNKNOWN_FUNCTION, so every
 * read written for the classic tables fails (the owner's test of 3.9.16 on such a tenant, 2026-12-15). The app finds out
 * once per session — one 0 B read of the classic host table (`env.entity.model`), the probe Pulse Assessment runs too
 * (`pulse-assessment/pulse/hooks/usePreflight.ts`) — and, as a safety net, from the first read that fails that way.
 * An environment that has both models (every tenant the app ran on until 3.9.16) keeps the classic reads, untouched.
 *
 * A plain module store, not React state: the builders that write a dashboard, a workflow or an SLO read it when they
 * build, and the workflow actions set it from their own probe.
 */

export type EntityModelState = EntityModel | 'detecting';

/** How the model was decided: the probe, a read that failed the classic way, or nothing yet (the classic default — also after a probe that did not answer, 3.9.19). */
export type EntityModelSource = 'probe' | 'fallback' | 'default';

let state: EntityModelState = 'classic';
let source: EntityModelSource = 'default';
const listeners = new Set<() => void>();

export const getEntityModelState = (): EntityModelState => state;
export const getEntityModelSource = (): EntityModelSource => source;

/** The model the reads use now: Smartscape only once it is known; while the probe runs, classic. */
export const getEntityModel = (): EntityModel => (state === 'smartscape' ? 'smartscape' : 'classic');

/** The probe is starting: the reads that have a Smartscape twin wait for it. No notification (called during a render). */
export function beginEntityModelDetection(): void {
  if (source === 'default' && state === 'classic') state = 'detecting';
}

/**
 * 3.9.19: the probe ended without an answer — a timeout, a missing permission, an outage (the review of the internal
 * library's pull request 107). Until 3.9.18 that was recorded as the probe's "classic", which then refused every later
 * switch: on an environment with only Smartscape, even a read failing the classic way could no longer move the session to
 * its twins. Now the reads that wait for the probe go on with the classic model and nothing is decided, so a read that
 * fails the classic way still switches the session (`useCatalogQuery`).
 */
export function endEntityModelDetection(): void {
  if (state !== 'detecting') return;
  state = 'classic';
  listeners.forEach((listener) => listener());
}

/** 3.9.19: what the probe's answer decides — `null` while it runs. Only a probe that answered decides the classic model. */
export type ProbeVerdict = EntityModel | 'inconclusive';
export function probeVerdict(outcome: string, classicMissing: boolean | undefined): ProbeVerdict | null {
  if (outcome === 'loading' || outcome === 'deferred') return null;
  if (classicMissing === true) return 'smartscape';
  // The classic host table answered — with a host, with none, or past its scan ceiling: it exists.
  if (outcome === 'ok' || outcome === 'empty' || outcome === 'scan-limit') return 'classic';
  return 'inconclusive';
}

/** 3.9.19: records the probe's verdict — a model it decided, or the end of the wait when it decided nothing. */
export function applyProbeVerdict(verdict: ProbeVerdict): void {
  if (verdict === 'inconclusive') endEntityModelDetection();
  else setEntityModel(verdict, 'probe');
}

/** 3.9.19: how many times the workflow actions try the probe, and the pause between two tries. */
export const PROBE_ATTEMPTS = 2;
export const PROBE_RETRY_MS = 1500;

/**
 * 3.9.19: the probe of the two workflow actions, which have no later read to fall back on: tried again once when it does
 * not answer (a timeout or an outage may pass). The classic table answering decides classic; its refusal at parse time,
 * Smartscape; a probe that still does not answer decides nothing, and the reads keep the classic model.
 */
export async function detectEntityModelWith(
  probe: () => Promise<unknown>,
  pause: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<ProbeVerdict> {
  for (let attempt = 1; attempt <= PROBE_ATTEMPTS; attempt += 1) {
    try {
      await probe();
      setEntityModel('classic', 'probe');
      return 'classic';
    } catch (error) {
      if (isClassicModelMissing(errorText(error))) {
        setEntityModel('smartscape', 'probe');
        return 'smartscape';
      }
      if (attempt < PROBE_ATTEMPTS) await pause(PROBE_RETRY_MS);
    }
  }
  return 'inconclusive';
}

export function setEntityModel(next: EntityModel, how: Exclude<EntityModelSource, 'default'>): void {
  // The probe decides; a read that failed the classic way decides only while the probe has not answered (a classic
  // environment may lack one classic table, e.g. Kubernetes). Nothing moves the model back to classic once Smartscape.
  if (how === 'fallback' && source === 'probe') return;
  if (state === next && source !== 'default') return;
  if (state === 'smartscape' && next === 'classic') return;
  state = next;
  source = how;
  listeners.forEach((listener) => listener());
}

export function subscribeEntityModel(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tests only: back to the classic default. */
export function resetEntityModelForTests(): void {
  state = 'classic';
  source = 'default';
  listeners.forEach((listener) => listener());
}

/** Everything a query error carries, flattened into one searchable string (the envelope lives in `body`, not `message`). */
export function errorText(error: unknown): string {
  if (error === null || error === undefined) return '';
  const e = error as Record<string, unknown>;
  const parts: string[] = [];
  for (const value of [e.message, e.body, e.cause, e.details]) {
    if (value === null || value === undefined) continue;
    if (typeof value === 'string') parts.push(value);
    else {
      try {
        parts.push(JSON.stringify(value));
      } catch {
        // circular — skip
      }
    }
  }
  if (parts.length === 0) parts.push(error instanceof Error ? error.message : typeof error === 'string' ? error : JSON.stringify(error) ?? '');
  return parts.join(' | ');
}

/**
 * An error that says this environment has no classic entity model: the table is not a valid data object, or the classic
 * entity functions do not exist. Neither is a permission or an outage: no scope brings back a table the tenant lacks.
 */
export function isClassicModelMissing(text: string): boolean {
  const upper = text.toUpperCase();
  if (upper.includes('UNKNOWN_DATA_OBJECT') && upper.includes('DT.ENTITY.')) return true;
  return upper.includes('UNKNOWN_FUNCTION') && /ENTITYNAME|ENTITYATTR|CLASSICENTITYSELECTOR/.test(upper);
}

/**
 * A DQL text written for the classic entity model: a classic table, the classic entity functions, a classic entity
 * dimension or a classic relationship. The test that every such catalog read has a Smartscape twin, and that no twin
 * uses one, reads this — a twin does not even name an output field `dt.entity.*` (the few readers of such a field read
 * its `dt.smartscape.*` twin too).
 */
// 3.9.18: also the classic RUM application dimension (`dt.rum.application.entity`), which the 3.9.17 pattern did not see —
// `rum.frontend.ids` read it and came back empty on an environment with only Smartscape.
export const CLASSIC_CONSTRUCT = /\bfetch\s+dt\.entity\.|\bentityName\s*\(|\bentityAttr\s*\(|\bclassicEntitySelector\b|\bdt\.entity\.[a-z_]+|\bdt\.rum\.application\.entity\b/;

/**
 * The classic entity fields of a Dynatrace Intelligence problem. On a Smartscape-only environment they are empty on every
 * problem (a customer tenant, 2026-12-15: every problem of 7 days, `root_cause_entity_id` and `affected_entity_ids` null on
 * all) — the problem names its entities in `root_cause.smartscape_entity` and `smartscape.affected_entities` /
 * `smartscape.related_entities` (records of id, name and type). A read of them is no error there, only silently empty.
 */
export const CLASSIC_PROBLEM_FIELD = /\broot_cause_entity_(?:id|name)\b|\baffected_entity_(?:ids|names|types)\b|\brelated_entity_(?:ids|names)\b/;

/**
 * 3.9.17: on a Smartscape-only environment, the classic problem fields filled from their Smartscape twins — a `fieldsAdd`
 * placed right after a problem read's own filters, so the rest of a long text written for the classic fields (the
 * problem-impact report's script) reads the same. Measured there on 2026-12-15: 12 problems in 24 h, 3 with a root cause
 * this way, 0 the classic way.
 */
export const PROBLEM_FIELDS_FROM_SMARTSCAPE =
  '| fieldsAdd affected_entity_ids = smartscape.affected_entities[][id], affected_entity_names = smartscape.affected_entities[][name], ' +
  'related_entity_ids = smartscape.related_entities[][id], root_cause_entity_name = root_cause.smartscape_entity[name], ' +
  'root_cause_entity_id = toString(root_cause.smartscape_entity[id])';

export const usesClassicEntityModel = (dql: string): boolean => CLASSIC_CONSTRUCT.test(dql) || CLASSIC_PROBLEM_FIELD.test(dql);
