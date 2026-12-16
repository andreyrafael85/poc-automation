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

/**
 * 3.9.20: why the session reads the model it reads — shown to the SE in Settings ("This environment").
 * - `table-answers`: classic; the classic host table answers and nothing says otherwise.
 * - `dimension-present`: classic; the table did not answer (a permission, an outage), but the metrics carry the classic dimension.
 * - `table-refused`: Smartscape; the environment refuses the classic host table (3.9.17).
 * - `dimension-gone`: Smartscape; the metrics carry the Smartscape host and never the classic one.
 * - `function-gone`: Smartscape; the table answers, the same read with `entityName()` is refused, and Smartscape answers.
 * - `function-gone-kept`: classic; the same, but Smartscape did not answer, so the reads stay where they were.
 * - `read-refused`: Smartscape; a read failed the classic way before the probes answered (the 3.9.17 safety net).
 * - `inconclusive`: classic; no probe answered, the reads go on classic.
 */
export type EntityModelReason =
  | 'table-answers'
  | 'dimension-present'
  | 'table-refused'
  | 'dimension-gone'
  | 'function-gone'
  | 'function-gone-kept'
  | 'read-refused'
  | 'inconclusive';

let state: EntityModelState = 'classic';
let source: EntityModelSource = 'default';
let reason: EntityModelReason | null = null;
const listeners = new Set<() => void>();

export const getEntityModelState = (): EntityModelState => state;
export const getEntityModelSource = (): EntityModelSource => source;
/** 3.9.20: why the session reads its model; null while the probes run (and before any ran). */
export const getEntityModelReason = (): EntityModelReason | null => reason;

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
  reason = 'inconclusive';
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
  else setEntityModel(verdict, 'probe', verdict === 'smartscape' ? 'table-refused' : 'table-answers');
}

/*
 * 3.9.20 — the entity model from more than one answer. Dynatrace is moving from the classic entity model to Smartscape
 * and documents that classic entity queries stay supported "for the next year" (SaaS 1.334); the classic entity functions
 * (`entityName`) need not leave together with the classic tables. So an environment may answer the classic host table and refuse
 * `entityName()`, or carry its metrics without the classic dimension — a read grouped by it then comes back as one empty
 * row with all the traffic, with no error at all (measured on a Smartscape-only tenant). Neither state was observed on a
 * tenant yet; the harness plays them. The rule: the session moves to Smartscape only on positive evidence — the table
 * refused (3.9.17), the metrics carrying the Smartscape host and never the classic one, or the same read refused with
 * `entityName()` while the table answers AND a Smartscape read answers. Anything else (no series, a timeout, a missing
 * permission) decides nothing new: classic stays wherever it answers, byte for byte.
 */
export type TableAnswer = 'present' | 'refused' | 'unknown';
export type NamesAnswer = 'works' | 'refused' | 'unknown';
/** 3.9.20: `none` — the dimension read answered with no series that decides (no host, or no Smartscape host either). */
export type DimsAnswer = 'present' | 'gone' | 'none' | 'unknown';
export type SmartscapeAnswer = 'answers' | 'fails';

export type ModelDecision =
  | { kind: 'wait'; needsSmartscape: boolean }
  | { kind: 'decided'; model: EntityModel; reason: EntityModelReason }
  | { kind: 'inconclusive' };

/** 3.9.20: the model the answers decide; `null` is an answer still on its way. */
export function decideEntityModel(
  table: TableAnswer | null,
  names: NamesAnswer | null,
  dims: DimsAnswer | null,
  smartscape: SmartscapeAnswer | null,
): ModelDecision {
  if (table === null) return { kind: 'wait', needsSmartscape: false };
  if (table === 'refused') return { kind: 'decided', model: 'smartscape', reason: 'table-refused' };
  if (dims === null) return { kind: 'wait', needsSmartscape: false };
  // Series with the Smartscape host and none with the classic one: that answer is its own proof Smartscape answers.
  if (dims === 'gone') return { kind: 'decided', model: 'smartscape', reason: 'dimension-gone' };
  if (table === 'present') {
    if (names === null) return { kind: 'wait', needsSmartscape: false };
    // The names read is the dimension read plus entityName(), the form the app's reads use: refused while the same read
    // without the function answered, the function is the cause — whatever the platform's words. With no such contrast
    // (the dimension read did not answer either), nothing is decided new.
    if (names === 'refused' && dims !== 'unknown') {
      if (smartscape === null) return { kind: 'wait', needsSmartscape: true };
      return smartscape === 'answers'
        ? { kind: 'decided', model: 'smartscape', reason: 'function-gone' }
        : { kind: 'decided', model: 'classic', reason: 'function-gone-kept' };
    }
    return { kind: 'decided', model: 'classic', reason: 'table-answers' };
  }
  // The table did not answer (a permission, an outage), but the metrics still carry the classic dimension.
  if (dims === 'present') return { kind: 'decided', model: 'classic', reason: 'dimension-present' };
  return { kind: 'inconclusive' };
}

/**
 * 3.9.20: how long the session's reads wait for the profile's probes. Until 3.9.19 they waited for the classic table alone;
 * now for the table, the dimensions and the names (and Smartscape when a switch is on the table) — each 0 B and answering
 * in well under a second on the lab, but a probe held up on a busy environment must never hold up every page.
 */
export const PROBE_PATIENCE_MS = 8000;

/**
 * 3.9.20: the decision once the patience ran out. Never Smartscape — only proof moves the session there: with the classic
 * table answering, classic (3.9.19's verdict); without it, nothing decided (the reads go on classic and 3.9.17's fallback
 * stays open). A probe that answers later still decides: a proof then moves the session, which only ever goes to Smartscape.
 */
export function patientDecision(decision: ModelDecision, table: TableAnswer | null): ModelDecision {
  if (decision.kind !== 'wait') return decision;
  if (table === 'present') return { kind: 'decided', model: 'classic', reason: decision.needsSmartscape ? 'function-gone-kept' : 'table-answers' };
  return { kind: 'inconclusive' };
}

/** 3.9.20: records a decision — the model and why, or the end of the wait when nothing was decided. */
export function applyModelDecision(decision: ModelDecision): void {
  if (decision.kind === 'wait') return;
  if (decision.kind === 'inconclusive') endEntityModelDetection();
  else setEntityModel(decision.model, 'probe', decision.reason);
}

const ANSWERED = new Set(['ok', 'empty', 'scan-limit']);
const PENDING = new Set(['loading', 'deferred']);

/** 3.9.20: the classic host table's read (`env.entity.model`), as an answer. */
export function tableAnswerOf(outcome: string, classicMissing: boolean | undefined): TableAnswer | null {
  const verdict = probeVerdict(outcome, classicMissing);
  if (verdict === null) return null;
  return verdict === 'smartscape' ? 'refused' : verdict === 'classic' ? 'present' : 'unknown';
}

/**
 * 3.9.20: the dimension read with `entityName()` (`env.entity.names`). Refused means the platform rejected the query as
 * written (HTTP 400) — whatever its words, which on a tenant in transition nobody has read yet: next to the same read
 * without the function (`env.entity.dims`) that answered, the function is what differs (`decideEntityModel`). A
 * permission, an outage or a timeout says nothing.
 */
export function namesAnswerOf(outcome: string, code: number | undefined, classicMissing?: boolean): NamesAnswer | null {
  if (PENDING.has(outcome)) return null;
  if (ANSWERED.has(outcome)) return 'works';
  return outcome === 'error' && (code === 400 || classicMissing === true) ? 'refused' : 'unknown';
}

/** 3.9.20: the host series by both dimensions (`env.entity.dims`). The two counts are never compared (the lab: 25 and 24). */
export function dimsAnswerOf(outcome: string, record: Readonly<Record<string, unknown>> | undefined): DimsAnswer | null {
  if (PENDING.has(outcome)) return null;
  if (outcome === 'empty' || (outcome === 'ok' && record === undefined)) return 'none';
  if (outcome !== 'ok' || record === undefined) return 'unknown';
  const count = (value: unknown): number => {
    const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
    return Number.isFinite(n) ? n : 0;
  };
  if (count(record.classic) > 0) return 'present';
  if (count(record.series) > 0 && count(record.smartscape) > 0) return 'gone';
  return 'none';
}

/** 3.9.20: a Smartscape read (`env.smartscape`): any answer, even an empty one, is Smartscape answering. */
export function smartscapeAnswerOf(outcome: string): SmartscapeAnswer | null {
  if (PENDING.has(outcome)) return null;
  return ANSWERED.has(outcome) ? 'answers' : 'fails';
}

/** 3.9.20: the HTTP status a query error carries (the platform's envelope), when it carries one. */
export function errorCode(error: unknown): number | undefined {
  if (error === null || error === undefined || typeof error !== 'object') return undefined;
  const e = error as { body?: { error?: { code?: unknown } }; response?: { status?: unknown }; status?: unknown; statusCode?: unknown };
  for (const value of [e.body?.error?.code, e.response?.status, e.status, e.statusCode]) {
    if (typeof value === 'number' && Number.isInteger(value)) return value;
    if (typeof value === 'string' && /^\d{3}$/.test(value)) return Number(value);
  }
  return undefined;
}

/**
 * 3.9.20: the environment does not include this data at all (Pulse Assessment's rule, `usePreflight.ts`: the error names an
 * entitlement — e.g. TRACE_QUERY_ENTITLEMENT_MISSING for spans). Also a 403, but no scope changes it.
 */
export function isEntitlementMissing(text: string): boolean {
  return text.toUpperCase().includes('ENTITLEMENT');
}

/** 3.9.20: the reads of the environment's profile — their answers are the probes', never a read failing the classic way. */
export const PROFILE_PROBE_IDS: ReadonlySet<string> = new Set(['env.entity.model', 'env.entity.names', 'env.entity.dims', 'env.smartscape', 'env.billing.dps']);

/** 3.9.19: how many times the workflow actions try the probe, and the pause between two tries. */
export const PROBE_ATTEMPTS = 2;
export const PROBE_RETRY_MS = 1500;

/** 3.9.20: the probes a workflow action runs; a lone function is the classic host table alone (3.9.19). */
export interface ProbeReads {
  table: () => Promise<unknown>;
  names?: () => Promise<unknown>;
  dims?: () => Promise<readonly Readonly<Record<string, unknown>>[]>;
  smartscape?: () => Promise<unknown>;
}

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };
async function settle<T>(read: () => Promise<T>): Promise<Settled<T>> {
  try {
    return { ok: true, value: await read() };
  } catch (error) {
    return { ok: false, error };
  }
}

/**
 * 3.9.19: the probe of the two workflow actions, which have no later read to fall back on: tried again once when it does
 * not answer (a timeout or an outage may pass). 3.9.20: the table, the names and the dimensions are read together, and
 * Smartscape only when a switch is on the table (or together with the rest on the second try), so the probes never take
 * longer than 3.9.19's two tries; the rule is `decideEntityModel`'s. A probe that still does not answer decides nothing,
 * and the reads keep the classic model.
 */
export async function detectEntityModelWith(
  reads: ProbeReads | (() => Promise<unknown>),
  pause: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<ProbeVerdict> {
  const probes: ProbeReads = typeof reads === 'function' ? { table: reads } : reads;
  const readTable = (): Promise<TableAnswer> =>
    settle(probes.table).then((r) => (r.ok ? 'present' : isClassicModelMissing(errorText(r.error)) ? 'refused' : 'unknown'));
  const readNames = (): Promise<NamesAnswer> =>
    probes.names === undefined
      ? Promise.resolve('unknown')
      : settle(probes.names).then((r) => (r.ok ? 'works' : errorCode(r.error) === 400 || isClassicModelMissing(errorText(r.error)) ? 'refused' : 'unknown'));
  const readDims = (): Promise<DimsAnswer> =>
    probes.dims === undefined
      ? Promise.resolve('unknown')
      : settle(probes.dims).then((r) => (r.ok ? (dimsAnswerOf('ok', r.value[0]) ?? 'unknown') : 'unknown'));
  const readSmartscape = (): Promise<SmartscapeAnswer> =>
    probes.smartscape === undefined ? Promise.resolve('fails') : settle(probes.smartscape).then((r) => (r.ok ? 'answers' : 'fails'));

  let table: TableAnswer = 'unknown';
  let names: NamesAnswer = 'unknown';
  let dims: DimsAnswer = 'unknown';
  let smartscape: SmartscapeAnswer | null = null;
  for (let attempt = 1; attempt <= PROBE_ATTEMPTS; attempt += 1) {
    const [t, n, d, s]: [TableAnswer, NamesAnswer, DimsAnswer, SmartscapeAnswer | null] = await Promise.all([
      table === 'unknown' ? readTable() : Promise.resolve(table),
      names === 'unknown' ? readNames() : Promise.resolve(names),
      dims === 'unknown' ? readDims() : Promise.resolve(dims),
      attempt > 1 && smartscape === null ? readSmartscape() : Promise.resolve(smartscape),
    ]);
    table = t;
    names = n;
    dims = d;
    smartscape = s;
    let decision = decideEntityModel(table, names, dims, smartscape);
    if (decision.kind === 'wait' && decision.needsSmartscape) {
      smartscape = await readSmartscape();
      decision = decideEntityModel(table, names, dims, smartscape);
    }
    if (decision.kind === 'decided') {
      applyModelDecision(decision);
      return decision.model;
    }
    if (attempt < PROBE_ATTEMPTS) await pause(PROBE_RETRY_MS);
  }
  return 'inconclusive';
}

export function setEntityModel(next: EntityModel, how: Exclude<EntityModelSource, 'default'>, why?: EntityModelReason): void {
  // The probe decides; a read that failed the classic way decides only while the probe has not answered (a classic
  // environment may lack one classic table, e.g. Kubernetes). Nothing moves the model back to classic once Smartscape.
  if (how === 'fallback' && source === 'probe') return;
  if (state === next && source !== 'default') return;
  if (state === 'smartscape' && next === 'classic') return;
  state = next;
  source = how;
  reason = why ?? (how === 'fallback' ? 'read-refused' : next === 'smartscape' ? 'table-refused' : 'table-answers');
  listeners.forEach((listener) => listener());
}

export function subscribeEntityModel(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tests only: back to the classic default. */
export function resetEntityModelForTests(): void {
  state = 'classic';
  reason = null;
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
