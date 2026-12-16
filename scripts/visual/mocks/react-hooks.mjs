/**
 * Mock of `@dynatrace-sdk/react-hooks`.
 *
 * `useDql(params, options)` returns what the real hook returns for the fields
 * this app consumes (`data`, `error`, `isLoading`, `refetch` and the usual
 * status flags). The query text is matched against the app's own catalog
 * (`ui/app/queries/catalog.ts`), so a fixture is selected by catalog id, never
 * by guessing.
 *
 * Queries rendered from a parameterised catalog template (TD-08, 3.3.2: their text carries the
 * ids, so it never equals the template) are recognised by their text: the incident's logs and its
 * root cause's callers by the regexes below, and the evidence queries of the real-prints deck
 * (3.2.7) by the app's own `identifyEvidenceQuery` (one source of truth for their shapes). An evidence query is keyed by its window as well, since one text can run over several
 * windows (B6 over the incident, the screen and the problem), and its fixture may be a function of
 * `{ query, startIso, endIso }`.
 *
 * Scenarios (window.__PVS__.scenario):
 *   rich | sparse   -> fixture rows
 *   denied          -> scopes security.events / user.sessions fail with a 403 envelope
 *   error           -> every query fails with a generic 500 envelope
 *   loading         -> promises never resolve (isLoading stays true)
 *   scanlimit       -> rich rows plus a Grail scan-limit notification (metadata.grail.notifications)
 *
 * Live (2026-12-05, the "Deck Screen Auto" test, `scripts/deck-screen-auto/run-live.mjs`): when the page carries
 * `window.__PVS_LIVE__` and the run exposed `window.__pvsLive`, a query whose catalog id the run allows is answered by the
 * real tenant (through the owner's dtctl, with the entry's own guards); every other query keeps its rich fixture. Never set
 * by the harness itself, so the gates stay offline.
 *
 * Everything not mocked is re-exported from the real package.
 */

import { useCallback, useSyncExternalStore } from 'react';

import { identifyEvidenceQuery } from '../../../ui/app/features/wrapup/prints/evidence/registry.ts';
import { CATALOG } from '../../../ui/app/queries/catalog.ts';
import { CLASSIC_CONSTRUCT } from '../../../ui/app/queries/entityModel.ts';
import { SMARTSCAPE_TWINS } from '../../../ui/app/queries/smartscape/index.ts';
import { fixtureFor } from '../fixtures/index.mjs';
import { classicModelMissingError, entitlementMissingError, functionRefusedError, permissionDeniedError, platformError, smartscapeMissingError } from './errors.mjs';
import { table } from '../fixtures/lib.mjs';

export * from '@pvs-real/react-hooks';

const DENIED_SCOPES = new Set(['storage:security.events:read', 'storage:user.sessions:read']);

const DQL_TO_ID = new Map(Object.values(CATALOG).map((entry) => [entry.dql, entry.id]));
// 3.9.17: a Smartscape twin answers with its catalog read's own fixture (the same fields, by design).
for (const [id, twin] of Object.entries(SMARTSCAPE_TWINS)) if (twin.dql !== '') DQL_TO_ID.set(twin.dql, id);
/** A template twin's text with its values in: matched by its fixed parts around the placeholders. */
const TWIN_TEMPLATES = Object.entries(SMARTSCAPE_TWINS)
  .filter(([, twin]) => /\{\{\w+\}\}/.test(twin.dql))
  .map(([id, twin]) => [id, new RegExp(`^${twin.dql.split(/\{\{\w+\}\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\S]+?')}$`)]);

/**
 * 3.9.17: `window.__PVS__.entityModel === 'smartscape'` plays an environment with only Smartscape: a read written for the
 * classic entity model is refused as that environment refuses it (UNKNOWN_DATA_OBJECT / UNKNOWN_FUNCTION), so the app's
 * probe finds the model and every twin runs. A classic problem field is no error there (it is only empty) — the fixtures
 * of the twins answer instead.
 */
/**
 * 3.9.20: the environment the harness plays (`?model=` / `--model`, `?licence=` / `--licence`):
 * - `classic` (the default): both models, as the lab.
 * - `smartscape`: only Smartscape, as a Smartscape-only tenant answered on 2026-12-15/16 — a classic table refused
 *   (UNKNOWN_DATA_OBJECT), a classic function refused (UNKNOWN_FUNCTION), the host series carrying the Smartscape host and
 *   none the classic one, and a read grouped by a classic dimension answered with nothing (the real one answers one empty
 *   row; warned here, since its twin should have run).
 * - `transition` (simulated): the classic tables answer and the classic functions are refused, in words the app does not
 *   know (`functionRefusedError`).
 * - `dimsnull` (simulated): the metrics carry the Smartscape host and no longer the classic one.
 * - `classiconly` (simulated): no Smartscape at all — its commands refused, its dimensions empty.
 * - `licence=classic` (simulated): no DPS usage event, and spans refused for an entitlement.
 * None of the simulated states was observed on a tenant.
 */
const playedModel = () => harness().entityModel ?? 'classic';
const playedLicence = () => harness().licence ?? 'dps';
const CLASSIC_TABLE = /\bfetch\s+dt\.entity\./;
const CLASSIC_FUNCTION = /\b(?:entityName|entityAttr|classicEntitySelector)\b/;
const SMARTSCAPE_COMMAND = /\bsmartscape(?:Nodes|Edges)\b/;
const SMARTSCAPE_DIMENSION = /\bdt\.smartscape\./;
const SPANS = /^\s*fetch\s+spans\b/;
const DPS_USAGE = /BILLING_USAGE_EVENT/;
const NO_ROWS = () => ({ kind: 'data', data: { records: [], types: [{ indexRange: [0, 0], mappings: {} }], metadata: { grail: {} } } });
const hostSeries = (classic, smartscape) => ({ kind: 'data', data: table([{ series: 62, classic, smartscape }]) });

/** The answer of the played environment, or null where it answers as the lab does (the fixtures). */
function playedEnvironment(id, query) {
  const model = playedModel();
  if (model === 'smartscape') {
    if (CLASSIC_TABLE.test(query) || CLASSIC_FUNCTION.test(query)) return { kind: 'error', error: classicModelMissingError(query) };
    if (id === 'env.entity.dims') return hostSeries(0, 62);
    if (CLASSIC_CONSTRUCT.test(query)) {
      console.warn(`[pvs-harness] a read grouped by a classic dimension on a Smartscape-only environment: ${id ?? 'unknown'}`);
      return NO_ROWS();
    }
  }
  if (model === 'transition' && CLASSIC_FUNCTION.test(query)) return { kind: 'error', error: functionRefusedError(query) };
  if (model === 'dimsnull' && id === 'env.entity.dims') return hostSeries(0, 62);
  if (model === 'classiconly') {
    if (SMARTSCAPE_COMMAND.test(query)) return { kind: 'error', error: smartscapeMissingError(query) };
    if (id === 'env.entity.dims') return hostSeries(62, 0);
    if (SMARTSCAPE_DIMENSION.test(query)) return NO_ROWS();
  }
  if (playedLicence() === 'classic') {
    // The daily signals read DPS usage beside other events: only their log part would be empty, so they keep the fixture.
    if (DPS_USAGE.test(query) && id !== 'poc.daily.signals') return NO_ROWS();
    if (SPANS.test(query)) return { kind: 'error', error: entitlementMissingError() };
  }
  return null;
}

/** 3.9.17: a template twin's id; the incident's logs answer from the `incident.logs` fixture in both models. */
function twinTemplateId(query) {
  for (const [id, pattern] of TWIN_TEMPLATES) if (pattern.test(query)) return id === 'rca.incident.logs.services' ? 'incident.logs' : id;
  return null;
}
const INCIDENT_LOGS = /^fetch logs\n\| filter in\(dt\.source_entity/;
/** 3.2.7: the callers of an incident's root-cause service (`useRootCallers`). */
/** 3.6.1: the calls among an incident's services (`rca.edges`). */
const RCA_EDGES = /^fetch dt\.entity\.service\n\| filter in\(id, array\(/;
const ROOT_CALLERS = /^timeseries \{ requests = sum\(dt\.service\.request\.count, scalar: true\)[^\n]*\n\| lookup \[fetch dt\.entity\.service \| filter id == "SERVICE-/;

const harness = () => {
  const state = (globalThis.__PVS__ ??= { scenario: 'rich', pending: 0, hung: 0, queries: {}, unmatched: [] });
  state.queries ??= {};
  state.unmatched ??= [];
  state.pending ??= 0;
  state.hung ??= 0;
  return state;
};

function resolveId(query) {
  const id = DQL_TO_ID.get(query);
  if (id !== undefined) return id;
  if (INCIDENT_LOGS.test(query)) return 'incident.logs';
  if (ROOT_CALLERS.test(query)) return 'rca.callers';
  if (RCA_EDGES.test(query)) return 'rca.edges';
  const twin = twinTemplateId(query);
  if (twin !== null) return twin;
  // 3.2.7: the real-prints evidence queries (B3 has the callers' text and was resolved just above).
  return identifyEvidenceQuery(query) ?? null;
}

/** An evidence query of the real-prints deck (`ev.*`): its window is part of what it asks. */
const isEvidence = (id) => typeof id === 'string' && id.startsWith('ev.');

const hash = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

const base = (extra) => ({
  state: 'SUCCEEDED',
  progress: 100,
  cancel: () => Promise.resolve(),
  refetch: () => Promise.resolve(undefined),
  forceRefetch: () => Promise.resolve(undefined),
  isPending: false,
  isSuccess: false,
  isError: false,
  isLoading: false,
  isLoadingError: false,
  isFetching: false,
  isRefetchError: false,
  isFetched: true,
  isStale: false,
  isPlaceholderData: false,
  data: undefined,
  error: null,
  _getQueryKey: () => [],
  ...extra,
});

const IDLE = base({ isPending: true, isFetched: false });

const store = new Map();

function outcomeFor(id, scenario, request) {
  if (scenario === 'loading') return { kind: 'hang' };
  const played = playedEnvironment(id, request.query);
  if (played !== null) return played;
  if (scenario === 'error') return { kind: 'error', error: platformError() };
  if (scenario === 'denied' && id !== null && id !== 'incident.logs') {
    const scope = CATALOG[id]?.requiredScope;
    if (DENIED_SCOPES.has(scope)) return { kind: 'error', error: permissionDeniedError(scope) };
  }
  const stored = id === null ? undefined : fixtureFor(scenario, id);
  // A fixture may depend on what was asked (the entity id in the text, the window).
  const fixture = typeof stored === 'function' ? stored(request) : stored;
  if (fixture === undefined) {
    harness().unmatched.push(id ?? 'unknown-dql');
    console.warn(`[pvs-harness] no fixture for ${id ?? 'an unrecognised query'}; returning an empty table`);
    return { kind: 'data', data: { records: [], types: [{ indexRange: [0, 0], mappings: {} }], metadata: { grail: {} } } };
  }
  if (scenario === 'scanlimit') {
    const notifications = [
      ...(fixture.metadata?.grail?.notifications ?? []),
      { notificationType: 'SCAN_LIMIT_GBYTES', severity: 'WARN', message: 'Your execution was stopped after the scan limit was reached.' },
    ];
    return { kind: 'data', data: { ...fixture, metadata: { ...fixture.metadata, grail: { ...fixture.metadata.grail, notifications } } } };
  }
  // 3.4.11 (F-16): Grail says what it scanned; the mock answers with the bytes the query read when it was
  // validated on the lab tenant, so the session meter has realistic figures to add up.
  const scanned = id === null ? undefined : CATALOG[id]?.validation?.scannedBytesOnDemand;
  if (typeof scanned === 'number' && !(fixture.metadata?.grail?.scannedBytes > 0)) {
    return { kind: 'data', data: { ...fixture, metadata: { ...fixture.metadata, grail: { ...fixture.metadata?.grail, scannedBytes: scanned } } } };
  }
  return { kind: 'data', data: fixture };
}

function entryFor(query, frame) {
  const scenario = harness().scenario;
  const id = resolveId(query);
  // Catalog queries keep their text as the key (their windows follow the app's own scope); an
  // evidence query adds its window, which the app computes once per request key (stable).
  const key = isEvidence(id) ? `${scenario}␟${query}␟${frame.startIso}␟${frame.endIso}` : `${scenario}␟${query}`;
  // (3.9.17: the entity model is fixed for a page's life, so it needs no place in the key.)
  let entry = store.get(key);
  if (entry === undefined) {
    entry = { key, query, scenario, id, request: { query, ...frame }, snapshot: base({ isPending: true, isLoading: true, isFetching: true, isFetched: false, state: 'RUNNING', progress: 0 }), listeners: new Set() };
    store.set(key, entry);
    run(entry);
  }
  return entry;
}

/** The live bridge, when this page is a live run and the id is one it allows; null otherwise. */
function liveBridge(id) {
  const live = globalThis.__PVS_LIVE__;
  if (live === undefined || live === null || typeof globalThis.__pvsLive !== 'function' || id === null) return null;
  const allowed = Array.isArray(live.allow) && live.allow.some((rule) => rule === id || (rule.endsWith('*') && id.startsWith(rule.slice(0, -1))));
  return allowed ? globalThis.__pvsLive : null;
}

function finish(entry, outcome, label) {
  const h = harness();
  const refetch = () => {
    entry.snapshot = { ...entry.snapshot, isLoading: false, isFetching: true };
    entry.listeners.forEach((listener) => listener());
    run(entry);
    return Promise.resolve(entry.snapshot);
  };
  entry.snapshot =
    outcome.kind === 'error'
      ? base({ isError: true, error: outcome.error, state: 'FAILED', refetch, forceRefetch: refetch })
      : base({ isSuccess: true, data: outcome.data, refetch, forceRefetch: refetch });
  h.queries[label] = outcome.kind === 'error' ? 'error' : outcome.data.records.length === 0 ? 'empty' : 'ok';
  h.pending -= 1;
  entry.listeners.forEach((listener) => listener());
}

function run(entry) {
  const h = harness();
  const bridge = liveBridge(entry.id);
  if (bridge !== null) {
    const label = entry.id;
    h.pending += 1;
    h.queries[label] = 'loading';
    bridge(JSON.stringify({ id: entry.id, ...entry.request }))
      .then((answer) => {
        const parsed = JSON.parse(answer);
        finish(entry, parsed.ok ? { kind: 'data', data: parsed.data } : { kind: 'error', error: platformError() }, label);
      })
      .catch(() => finish(entry, { kind: 'error', error: platformError() }, label));
    return;
  }
  const outcome = outcomeFor(entry.id, entry.scenario, entry.request);
  const label = entry.id ?? entry.query.slice(0, 40);
  if (outcome.kind === 'hang') {
    h.hung += 1;
    h.queries[label] = 'loading';
    return;
  }
  h.pending += 1;
  h.queries[label] = 'loading';
  setTimeout(() => {
    const refetch = () => {
      entry.snapshot = { ...entry.snapshot, isLoading: false, isFetching: true };
      entry.listeners.forEach((listener) => listener());
      run(entry);
      return Promise.resolve(entry.snapshot);
    };
    entry.snapshot =
      outcome.kind === 'error'
        ? base({ isError: true, error: outcome.error, state: 'FAILED', refetch, forceRefetch: refetch })
        : base({ isSuccess: true, data: outcome.data, refetch, forceRefetch: refetch });
    h.queries[label] = outcome.kind === 'error' ? 'error' : outcome.data.records.length === 0 ? 'empty' : 'ok';
    h.pending -= 1;
    entry.listeners.forEach((listener) => listener());
  }, 20 + (hash(entry.key) % 70));
}

export function useDql(queryOrParams, options = {}) {
  const query = typeof queryOrParams === 'string' ? queryOrParams : queryOrParams.query;
  // The window asked for (named `frame`: `window` is the browser's global).
  const frame =
    typeof queryOrParams === 'string'
      ? { startIso: null, endIso: null }
      : {
          startIso: queryOrParams.defaultTimeframeStart ?? null,
          endIso: queryOrParams.defaultTimeframeEnd ?? null,
          // The entry's guards, which only the live bridge reads (it passes them to the tenant as they are).
          scanLimitGbytes: queryOrParams.defaultScanLimitGbytes ?? null,
          maxResultRecords: queryOrParams.maxResultRecords ?? null,
          fetchTimeoutSeconds: queryOrParams.fetchTimeoutSeconds ?? null,
        };
  const enabled = options.enabled !== false;
  const entry = enabled ? entryFor(query, frame) : null;
  const subscribe = useCallback(
    (listener) => {
      if (entry === null) return () => undefined;
      entry.listeners.add(listener);
      return () => entry.listeners.delete(listener);
    },
    [entry],
  );
  const getSnapshot = useCallback(() => (entry === null ? IDLE : entry.snapshot), [entry]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
