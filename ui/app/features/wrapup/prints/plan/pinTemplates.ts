import type { StringKey } from '../../../../i18n/strings';
import { PIN_OFFSET_PX, PRINT_SPACE } from '../constants';
import type { AnchorSpec, LayoutKey, Rect } from '../types';

/**
 * Where the numbered pins of a real print go, page by page (3.2.7, spec §5.6), and how a print
 * proves it shows the right entity (§3.5).
 *
 * Each platform page the planner links to has a layout here: the on-screen labels the companion
 * looks for (the English platform UI), the zone each label must fall in, the fallback position of
 * every pin as a fraction of the 1720×1080 crop (measured on the reference captures of 2026-09-30),
 * the legend key of each pin and the lupa region. The planner turns a layout into the `anchors` of
 * a shot, resolving the placeholders (`{entityName}`, `{displayId}`…) from the chosen entity; the
 * evidence engine places the pins on the real print from these templates (`analysis/pins.ts`).
 *
 * The `identity` anchor is the proof that the screen shows the planned entity: the companion's
 * landing check ('ok') only proves which app opened. A layout without one (host, free) needs the
 * SE's confirmation instead.
 */

/** Values a template's `match` can name instead of a fixed text; resolved per shot by the planner. */
export type AnchorFact = 'entityName' | 'displayId' | 'clusterName' | 'firstRootEventName' | 'frontendName' | 'rootName' | 'hubName';

/** The facts known for one shot; a null or missing fact drops that match text (and an anchor left with none). */
export type AnchorFacts = Partial<Record<AnchorFact, string | null>>;

/** A region of the crop, as fractions (0..1); a hit counts when its centre lies inside. */
export interface Zone {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PinTemplate {
  /** 3.5.7: up to 8 — a layout may offer more pins than a slide draws (`PRINT_BUDGET.pins`); the ones found win. */
  n: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  /** Fallback position, fractions of the 1720×1080 crop ("posição estimada" in the editor). */
  x: number;
  y: number;
  anchor: {
    /** The manifest anchor key; 'identity' when the pin sits on the identity label. */
    key: string;
    match: readonly (string | { fact: AnchorFact })[];
    zone: Zone;
    place: 'left' | 'right' | 'above' | 'below';
    offsetPx: number;
  } | null;
  /** chrome: no anchor, fixed by the platform chrome; variable: shown only when anchored or placed by the SE; estimated: never measured on a reference crop. */
  stability: 'chrome' | 'stable' | 'variable' | 'estimated';
  /** The default legend; `analysis/pins.ts` swaps the service variants by the subject's role. */
  legendKey: StringKey;
  /** Facts the legend needs (documentation for `analysis/pins.ts`); 'a|b' is satisfied by either. */
  needs: readonly string[];
  /**
   * 3.9.8: the order a slide takes the pins found in (lower first; the pin's number when absent). The number stays the
   * pin's identity — a pin the SE saved keeps its legend by number — while the slide shows the most telling ones first.
   */
  rank?: number;
}

export interface LayoutTemplate {
  key: LayoutKey;
  /** The platform app's name, for the caption ("Tela real · {app} · …"). */
  appLabelKey: StringKey;
  pins: readonly PinTemplate[];
  identity: {
    match: 'entityName' | 'displayId' | 'clusterName' | 'frontendName' | 'literal';
    /** The text when `match` is 'literal'. */
    literal?: string;
    /** More texts that also prove the screen (any one is enough). */
    alternatives?: readonly string[];
    zone: Zone;
  } | null;
  /** The lupa region (fractions, ≤ 520 px wide) and the pin it magnifies. */
  lupa: { x: number; y: number; w: number; h: number; pin: number } | null;
  /** The window the screen shows when its own label was not read (minutes). */
  screenWindowFallbackMin: number | null;
  screenWindowSource: 'url' | 'layout-default' | 'unknown';
  /** '2026-09-30' for layouts measured on reference crops; null = never seen. */
  measuredOn: string | null;
}

/** The manifest key of the identity anchor. */
export const IDENTITY_KEY = 'identity';

/** The widest lupa region, in print pixels. */
export const LUPA_MAX_PX = 520;

/** Longest text sent to the companion as an anchor match (an entity name, an event name). */
const MATCH_MAX = 120;

const MEASURED = '2026-09-30';
/** Pixels between a pin's centre and the label it sits beside (its radius on the slide plus a gap). */
const OFFSET = PIN_OFFSET_PX;

/*
 * Which side of its label a pin takes: never the side where the platform prints the number the
 * label names (3.2.7 final review, D1: pins set 'below' a tile label covered its value). A tile
 * (Experience Vitals, Kubernetes, the service header) prints its value under the label, aligned
 * to its left edge, so the pin goes to the label's left; a table's column header has its first row
 * under it, so the pin goes above. The problem page prints its count before the label on the same
 * line ("30 Users"), so that pin stays below. `NUMBER_UNDER_LABEL` lists the labels with a number
 * under them, so a test can hold every one of those pins clear of it.
 */

/** Anchor keys whose label has its number printed under it: a tile's value, a column's first row (`prints.analysis.test.ts`). */
export const NUMBER_UNDER_LABEL: Readonly<Partial<Record<LayoutKey, readonly string[]>>> = {
  'services.details': ['health'],
  'vitals.web': ['inp', 'errorRate', 'sessions'],
  'k8s.cluster': ['monitoring', 'cpu', 'memory'],
  'vulns.list': ['score', 'assessment', 'type'],
};

const zone = (x0: number, y0: number, x1: number, y1: number): Zone => ({ x0, y0, x1, y1 });
const ANYWHERE = zone(0, 0, 1, 1);
const fact = (name: AnchorFact) => ({ fact: name });

type Place = NonNullable<PinTemplate['anchor']>['place'];

function pin(
  n: PinTemplate['n'],
  x: number,
  y: number,
  anchor: { key: string; match: readonly (string | { fact: AnchorFact })[]; zone: Zone; place: Place } | null,
  legendKey: StringKey,
  needs: readonly string[] = [],
  stability: PinTemplate['stability'] = anchor === null ? 'chrome' : 'stable',
  rank?: number,
): PinTemplate {
  return { n, x, y, anchor: anchor === null ? null : { ...anchor, offsetPx: OFFSET }, stability, legendKey, needs, ...(rank === undefined ? {} : { rank }) };
}

export const LAYOUTS: Readonly<Record<LayoutKey, LayoutTemplate>> = {
  'problems.detail': {
    key: 'problems.detail',
    appLabelKey: 'prt.app.problems',
    pins: [
      pin(1, 0.395, 0.092, { key: IDENTITY_KEY, match: [fact('displayId')], zone: zone(0, 0, 1, 0.12), place: 'right' }, 'prt.pin.problem.header', ['duration']),
      pin(2, 0.355, 0.131, { key: 'users', match: ['Users'], zone: zone(0, 0.1, 1, 0.16), place: 'below' }, 'prt.pin.problem.impact', ['rumUsers|davisUsers']),
      pin(3, 0.209, 0.342, { key: 'frontend', match: [fact('frontendName')], zone: zone(0, 0.3, 0.5, 0.4), place: 'right' }, 'prt.pin.problem.frontend', ['feErrorPeak']),
      pin(4, 0.6, 0.24, { key: 'rootCause', match: ['Root cause'], zone: zone(0.5, 0.2, 1, 0.27), place: 'right' }, 'prt.pin.problem.root', ['root']),
      pin(5, 0.84, 0.361, { key: 'signals', match: [fact('firstRootEventName')], zone: zone(0.5, 0.33, 1, 0.42), place: 'left' }, 'prt.pin.problem.signals', ['firstRootEvent']),
      pin(6, 0.512, 0.497, { key: 'path', match: ['Visual resolution path'], zone: zone(0.5, 0.45, 1, 0.55), place: 'left' }, 'prt.pin.problem.path', ['root']),
      // 3.5.7 (owner: "slide 4 do problema está rico de informações na captura de tela mais somente 2 pins"): what a
      // screen added by hand always shows — the events grouped in the problem and the remediation it triggered.
      pin(7, 0.49, 0.112, { key: 'events', match: ['Events'], zone: zone(0.25, 0.08, 0.75, 0.17), place: 'below' }, 'prt.pin.problem.events'),
      pin(8, 0.49, 0.878, { key: 'automation', match: ['Automation and remediation'], zone: zone(0.4, 0.75, 1, 1), place: 'left' }, 'prt.pin.problem.automation'),
    ],
    identity: { match: 'displayId', zone: zone(0, 0, 1, 0.12) },
    lupa: { x: 0.334, y: 0.112, w: 0.28, h: 0.038, pin: 2 },
    screenWindowFallbackMin: 120,
    screenWindowSource: 'layout-default',
    measuredOn: MEASURED,
  },
  'services.details': {
    key: 'services.details',
    appLabelKey: 'prt.app.services',
    pins: [
      // 3.5.6: the zones cover the details with and without the service list at the left (the owner's two screens):
      // the four request panels sit two by two under the health chips, the endpoints below them.
      // 3.9.8 (the owner's validation of 3.9.7, slide 5: pins 2 and 3 off their data): the panels' titles, never the chips
      // row nor the tabs (y ≈ 0.215, where "Response time" also reads); each pin right of its title, inside its panel (on
      // the left it fell on the service list). Drawn first: the name, the failure rate, the response time, the throughput.
      pin(1, 0.483, 0.128, { key: IDENTITY_KEY, match: [fact('entityName')], zone: zone(0.1, 0, 1, 0.16), place: 'right' }, 'prt.pin.service.callerName', [], 'stable', 1),
      pin(2, 0.549, 0.176, { key: 'health', match: ['Throughput'], zone: zone(0, 0.12, 1, 0.19), place: 'left' }, 'prt.pin.service.health', ['screenTotals'], 'stable', 6),
      pin(3, 0.387, 0.297, { key: 'responseTime', match: ['Response time'], zone: zone(0, 0.25, 0.6, 0.36), place: 'right' }, 'prt.pin.service.rt', ['avg', 'p50'], 'stable', 3),
      pin(4, 0.714, 0.297, { key: 'throughput', match: ['Throughput'], zone: zone(0.4, 0.25, 1, 0.36), place: 'right' }, 'prt.pin.service.throughput', ['perMin'], 'stable', 4),
      pin(5, 0.378, 0.534, { key: 'failureRate', match: ['Failure rate'], zone: zone(0, 0.45, 0.6, 0.6), place: 'right' }, 'prt.pin.service.outage', [], 'stable', 2),
      pin(6, 0.384, 0.775, { key: 'endpoints', match: ['Endpoints'], zone: zone(0, 0.65, 0.7, 0.85), place: 'right' }, 'prt.pin.service.endpoints', ['endpoints'], 'stable', 5),
    ],
    // The service list on the left also shows the name, hence the zone.
    identity: { match: 'entityName', zone: zone(0.1, 0, 1, 0.16) },
    lupa: { x: 0.309, y: 0.111, w: 0.231, h: 0.079, pin: 2 },
    screenWindowFallbackMin: 30,
    screenWindowSource: 'layout-default',
    measuredOn: MEASURED,
  },
  'vitals.web': {
    key: 'vitals.web',
    appLabelKey: 'prt.app.vitals',
    pins: [
      pin(1, 0.267, 0.112, { key: IDENTITY_KEY, match: [fact('frontendName')], zone: zone(0, 0, 1, 0.14), place: 'right' }, 'prt.pin.frontend.name', ['screenRequests']),
      pin(2, 0.3, 0.3, { key: 'inp', match: ['INP'], zone: zone(0, 0.27, 1, 0.32), place: 'left' }, 'prt.pin.frontend.vitals', ['lcp', 'inp']),
      pin(3, 0.593, 0.329, { key: 'errorRate', match: ['Error rate'], zone: zone(0, 0.27, 1, 0.36), place: 'left' }, 'prt.pin.frontend.errors', ['per100']),
      pin(4, 0.83, 0.329, { key: 'sessions', match: ['Active sessions'], zone: zone(0, 0.27, 1, 0.36), place: 'left' }, 'prt.pin.frontend.users', ['users']),
      pin(5, 0.18, 0.517, { key: 'actions', match: ['User action duration'], zone: zone(0, 0.48, 1, 0.55), place: 'right' }, 'prt.pin.frontend.actions', ['actionP75']),
      pin(6, 0.125, 0.85, { key: 'cwv', match: ['Core web vitals'], zone: zone(0, 0.8, 1, 1), place: 'right' }, 'prt.pin.frontend.cwv', ['ratings']),
    ],
    identity: { match: 'frontendName', zone: zone(0, 0, 1, 0.14) },
    lupa: { x: 0.145, y: 0.278, w: 0.285, h: 0.069, pin: 2 },
    screenWindowFallbackMin: 120,
    screenWindowSource: 'layout-default',
    measuredOn: MEASURED,
  },
  'k8s.cluster': {
    key: 'k8s.cluster',
    appLabelKey: 'prt.app.kubernetes',
    pins: [
      pin(1, 0.027, 0.197, null, 'prt.pin.k8s.overview', ['clusterCount']),
      pin(2, 0.227, 0.321, { key: 'cluster', match: [fact('clusterName')], zone: zone(0, 0.3, 0.5, 0.45), place: 'right' }, 'prt.pin.k8s.selected', [], 'stable', 1),
      // 3.5.6: the zones cover the cluster's details beside the list (x ≥ 0.5) and full width (the owner's screen):
      // the health chips under the name, the utilisation panels below them (never the chip of the same word).
      // 3.9.8 (slide 9: "o item 4 está na parte de CPU"): the memory pin above its title, in the free space beside the panel's
      // heading (on the left it sat on the CPU block); the CPU pin stays left of its block. Never right of these short titles:
      // a pin there reaches the numbers printed under them. Below the chips row, where "CPU" and "Memory" also read; chips last.
      pin(3, 0.797, 0.204, { key: 'monitoring', match: ['Monitoring'], zone: zone(0.2, 0.08, 1, 0.24), place: 'left' }, 'prt.pin.k8s.health', ['capacity'], 'stable', 5),
      pin(4, 0.565, 0.401, { key: 'cpu', match: ['CPU'], zone: zone(0, 0.3, 1, 0.43), place: 'left' }, 'prt.pin.k8s.cpu', ['capacity'], 'stable', 2),
      pin(5, 0.734, 0.401, { key: 'memory', match: ['Memory'], zone: zone(0.2, 0.3, 1, 0.43), place: 'above' }, 'prt.pin.k8s.memory', ['capacity'], 'stable', 3),
      pin(6, 0.608, 0.746, { key: 'workloads', match: ['Workloads'], zone: zone(0, 0.5, 1, 1), place: 'right' }, 'prt.pin.k8s.workloads', ['churn'], 'stable', 4),
    ],
    identity: { match: 'clusterName', zone: zone(0, 0, 1, 0.2) },
    lupa: { x: 0.527, y: 0.384, w: 0.301, h: 0.151, pin: 4 },
    screenWindowFallbackMin: 30,
    screenWindowSource: 'layout-default',
    measuredOn: MEASURED,
  },
  'tracing.failedList': {
    key: 'tracing.failedList',
    appLabelKey: 'prt.app.tracing',
    // Estimated: the reference capture was a trace, not this list; the probe settles the address.
    pins: [
      pin(1, 0.192, 0.074, { key: IDENTITY_KEY, match: ['Request status'], zone: zone(0, 0, 1, 0.1), place: 'right' }, 'prt.pin.failed.filter', ['totals'], 'estimated'),
      pin(2, 0.09, 0.15, { key: 'series', match: ['Requests'], zone: zone(0, 0.12, 1, 0.2), place: 'right' }, 'prt.pin.failed.series', ['envRate'], 'estimated'),
      pin(3, 0.225, 0.41, { key: 'list', match: ['requests'], zone: zone(0, 0.38, 1, 0.46), place: 'right' }, 'prt.pin.failed.list', ['rows'], 'estimated'),
      pin(4, 0.175, 0.463, { key: 'endpoint', match: ['Endpoint'], zone: zone(0, 0.44, 1, 0.49), place: 'right' }, 'prt.pin.failed.top', ['rows'], 'estimated'),
    ],
    identity: { match: 'literal', literal: 'Request status', zone: zone(0, 0, 1, 0.1) },
    lupa: null,
    screenWindowFallbackMin: 120,
    screenWindowSource: 'layout-default',
    measuredOn: null,
  },
  'logs.filter': {
    key: 'logs.filter',
    appLabelKey: 'prt.app.logs',
    pins: [
      pin(1, 0.166, 0.074, { key: 'filter', match: ['status'], zone: zone(0, 0, 1, 0.1), place: 'right' }, 'prt.pin.logs.filter', ['totalErrors']),
      pin(2, 0.074, 0.126, { key: 'chart', match: ['Timeseries'], zone: zone(0, 0, 1, 0.16), place: 'right' }, 'prt.pin.logs.chart'),
      pin(3, 0.237, 0.352, { key: 'records', match: ['records'], zone: zone(0, 0.33, 1, 0.4), place: 'right' }, 'prt.pin.logs.records', ['totalErrors']),
      pin(4, 0.3, 0.41, { key: 'message', match: ['Log message'], zone: zone(0, 0.39, 1, 0.43), place: 'right' }, 'prt.pin.logs.message', ['signatures']),
      pin(5, 0.84, 0.352, { key: 'columns', match: ['columns hidden'], zone: zone(0.7, 0, 1, 1), place: 'left' }, 'prt.pin.logs.columns'),
    ],
    identity: { match: 'literal', literal: 'status = ERROR', zone: zone(0, 0, 1, 0.1) },
    lupa: null,
    screenWindowFallbackMin: 120,
    screenWindowSource: 'url',
    measuredOn: MEASURED,
  },
  // Deck Screen Auto (2026-12-05) — the Logs app opened by its intent `view_query`: the query editor on top, the query run on
  // opening and its records below (measured on the owner's capture of 2026-12-05 14:20Z, lens 0.2.1). The identity is the
  // result, not the query: "ERROR" in the rows' status column or messages, below the editor — a query that did not run or
  // returned nothing shows "ERROR" only in the editor and stays unconfirmed.
  'logs.query': {
    key: 'logs.query',
    appLabelKey: 'prt.app.logs',
    pins: [
      pin(1, 0.2, 0.137, { key: 'query', match: ['ERROR'], zone: zone(0, 0.1, 0.6, 0.27), place: 'right' }, 'prt.pin.logsq.query', ['totalErrors']),
      pin(2, 0.29, 0.295, { key: 'records', match: ['records'], zone: zone(0, 0.27, 0.6, 0.32), place: 'right' }, 'prt.pin.logs.records', ['totalErrors']),
      pin(3, 0.22, 0.345, { key: 'message', match: ['Log message'], zone: zone(0, 0.31, 1, 0.35), place: 'right' }, 'prt.pin.logs.message', ['signatures']),
      pin(4, 0.86, 0.295, { key: 'columns', match: ['columns hidden'], zone: zone(0.7, 0.27, 1, 0.32), place: 'left' }, 'prt.pin.logs.columns'),
    ],
    identity: { match: 'literal', literal: 'ERROR', zone: zone(0, 0.34, 1, 1) },
    lupa: null,
    screenWindowFallbackMin: 120,
    screenWindowSource: 'url',
    measuredOn: '2026-12-05',
  },
  // Deck Screen Auto (0.2.4, 2026-12-05) — Logs in its Patterns view, opened by the Logs app's own intent `view_log_patterns`
  // with the filter `status = ERROR` (the owner: "Poderia ter a visão do patterns como primária"). Each row a pattern of the
  // error logs, its count, when it happens, and its content with the variable parts read `<*>`. The identity is "ERROR" in
  // the rows' status column (left of the table), below the facets' own "ERROR" (y < 0.3) and away from the chart's legend
  // (right edge). The labels hold only in the Patterns view: the filter field's "status" (top, not the facet heading), the
  // "N patterns" chip and the "occurrences" and "content" headers — a records view never has them, so a Logs app without
  // Patterns reads as incomplete and the tab falls back to `logs.query`. Zones wide enough for the facets panel open or
  // closed and the chart shown or hidden. Positions from the owner's screenshot, then the real 0.2.4 capture (the lab tenant,
  // 2026-12-05 21:37Z: 5 of 5 labels in their zones). Pin 4 says no number: the screen's counts are Patterns' own, which
  // never match the DQL signatures of the analytical slide; pin 2 sits above its chip (the gap under the chart), out of pin 4's way.
  'logs.patterns': {
    key: 'logs.patterns',
    appLabelKey: 'prt.app.logs',
    pins: [
      // 3.9.8 (slide 14: the chart came empty, pins 2–4 bunched on the headers): the chart's own legend ("ERROR", drawn
      // only once the chart is), the chip above, and the first row's occurrences and content under their headers.
      pin(1, 0.3, 0.071, { key: 'filter', match: ['status'], zone: zone(0.04, 0.03, 0.75, 0.11), place: 'right' }, 'prt.pin.logs.filter', ['totalErrors'], 'estimated', 1),
      pin(2, 0.52, 0.383, { key: 'patterns', match: ['patterns'], zone: zone(0.04, 0.1, 0.75, 0.6), place: 'above' }, 'prt.pin.logsp.patterns', [], 'estimated', 3),
      pin(3, 0.3, 0.44, { key: 'occurrences', match: ['occurrences'], zone: zone(0.04, 0.1, 0.75, 0.6), place: 'below' }, 'prt.pin.logsp.occurrences', [], 'estimated', 5),
      pin(4, 0.44, 0.44, { key: 'content', match: ['content'], zone: zone(0.1, 0.1, 0.8, 0.6), place: 'below' }, 'prt.pin.logsp.content', [], 'estimated', 4),
      pin(5, 0.93, 0.17, { key: 'chart', match: ['ERROR'], zone: zone(0.85, 0.12, 1, 0.32), place: 'left' }, 'prt.pin.logs.chart', [], 'estimated', 2),
    ],
    identity: { match: 'literal', literal: 'ERROR', zone: zone(0, 0.3, 0.32, 1) },
    lupa: null,
    screenWindowFallbackMin: 120,
    screenWindowSource: 'url',
    measuredOn: null,
  },
  // Deck Screen Auto (2026-12-05) — the Distributed Tracing app after "Requests are now Transactions": the filter reads
  // `transaction.status = Failure`, and two banners on top repeat "Requests", "Transactions", "Endpoint requests"… — where
  // `tracing.failedList`'s labels now land (the 0.1.2 capture: every hit on the banner). The lens keeps the first 3 hits of a
  // label, so these labels are words the banners do not hold: the table's own headers. The identity is the result, as for
  // Logs: "Failure" in the rows' status column, so a list that came back empty never counts (the filter shows either way).
  // Positions from one capture (the lab tenant, 2026-12-05): estimated.
  'tracing.transactions': {
    key: 'tracing.transactions',
    appLabelKey: 'prt.app.tracing',
    pins: [
      pin(1, 0.37, 0.074, { key: 'filter', match: ['transaction.status'], zone: zone(0, 0, 1, 0.1), place: 'right' }, 'prt.pin.tx.filter', ['totals'], 'estimated'),
      pin(2, 0.86, 0.352, { key: 'series', match: ['Failed transactions'], zone: zone(0.5, 0.28, 1, 0.5), place: 'left' }, 'prt.pin.failed.series', ['envRate'], 'estimated'),
      // 3.9.8 (slide 12: "poderia ter um pin na parte de HTTP errors ou no duration"): the duration and the HTTP status of the
      // first failure, under their headers; the main hotspot last (the start-time pin left: it said nothing of its column).
      pin(3, 0.53, 0.63, { key: 'duration', match: ['Duration'], zone: zone(0.45, 0.57, 0.62, 0.63), place: 'below' }, 'prt.pin.tx.duration', [], 'estimated'),
      pin(4, 0.38, 0.607, { key: 'endpoint', match: ['Transaction name'], zone: zone(0.25, 0.59, 0.5, 0.63), place: 'right' }, 'prt.pin.failed.top', ['rows'], 'estimated', 6),
      pin(5, 0.7, 0.63, { key: 'http', match: ['HTTP'], zone: zone(0.66, 0.57, 0.78, 0.63), place: 'below' }, 'prt.pin.tx.http', [], 'estimated', 4),
    ],
    identity: { match: 'literal', literal: 'Failure', zone: zone(0.55, 0.62, 0.8, 1) },
    lupa: null,
    screenWindowFallbackMin: 30,
    screenWindowSource: 'layout-default',
    measuredOn: null,
  },
  'smartscape.services': {
    key: 'smartscape.services',
    appLabelKey: 'prt.app.smartscape',
    pins: [
      // 3.9.8 (slide 16: pins 1–3 bunched in the side panel): the view on the panel's own title (the menu on the left also
      // reads "Service dependency graph"); the nodes on the "SERVICE" line of the node types, beside its count (pin 7, new —
      // the "Nodes" header keeps pin 2, last, so a screen still counts it); the window, the hub and the root next.
      pin(1, 0.36, 0.081, { key: IDENTITY_KEY, match: ['Service dependency graph'], zone: zone(0.12, 0.03, 0.45, 0.12), place: 'right' }, 'prt.pin.topo.view', ['services'], 'stable', 1),
      pin(2, 0.349, 0.267, { key: 'nodes', match: ['Nodes'], zone: zone(0, 0, 0.4, 1), place: 'right' }, 'prt.pin.topo.nodes', ['isolated'], 'stable', 8),
      pin(7, 0.3, 0.43, { key: 'services', match: ['SERVICE'], zone: zone(0.12, 0.33, 0.45, 0.5), place: 'right' }, 'prt.pin.topo.nodes', ['isolated'], 'estimated', 2),
      pin(3, 0.294, 0.21, { key: 'hide', match: ['Hide unconnected nodes'], zone: zone(0, 0, 0.4, 1), place: 'right' }, 'prt.pin.topo.hide', [], 'stable', 6),
      // The hub and the root move with the graph: shown only when anchored or placed by the SE.
      pin(4, 0.675, 0.5, { key: 'hub', match: [fact('hubName')], zone: zone(0.35, 0, 1, 1), place: 'above' }, 'prt.pin.topo.hub', ['hub'], 'variable', 4),
      pin(5, 0.675, 0.5, { key: 'root', match: [fact('rootName')], zone: zone(0.35, 0, 1, 1), place: 'above' }, 'prt.pin.topo.root', ['blast'], 'variable', 5),
      pin(6, 0.882, 0.12, { key: 'window', match: ['Last 2 hours'], zone: zone(0.7, 0, 1, 0.15), place: 'left' }, 'prt.pin.topo.window', [], 'stable', 3),
    ],
    identity: { match: 'literal', literal: 'Service dependency graph', zone: zone(0, 0, 0.4, 1) },
    lupa: { x: 0.174, y: 0.25, w: 0.173, h: 0.171, pin: 2 },
    screenWindowFallbackMin: 120,
    screenWindowSource: 'url',
    measuredOn: MEASURED,
  },
  'vulns.list': {
    key: 'vulns.list',
    appLabelKey: 'prt.app.vulnerabilities',
    pins: [
      pin(1, 0.174, 0.194, { key: 'total', match: ['vulnerabilities detected'], zone: ANYWHERE, place: 'right' }, 'prt.pin.vulns.total', ['security']),
      // 3.5.6: with a vulnerability open, the score is explained at the bottom of its panel.
      pin(2, 0.33, 0.34, { key: 'score', match: ['Dynatrace Security Score', 'Dynatrace security score calculation'], zone: zone(0, 0.27, 1, 1), place: 'above' }, 'prt.pin.vulns.score', ['security']),
      pin(3, 0.456, 0.34, { key: 'assessment', match: ['Dynatrace Assessment'], zone: zone(0, 0.27, 1, 0.36), place: 'above' }, 'prt.pin.vulns.assessment', ['security']),
      pin(4, 0.096, 0.255, { key: 'advisor', match: ['Security Advisor'], zone: ANYWHERE, place: 'right' }, 'prt.pin.vulns.advisor', [], 'stable', 6),
      pin(5, 0.565, 0.33, { key: 'type', match: ['Vulnerability type'], zone: zone(0, 0.27, 1, 0.36), place: 'above' }, 'prt.pin.vulns.type', ['byTechnology'], 'stable', 5),
      pin(6, 0.858, 0.077, { key: 'runtime', match: ['Vulnerability analytics enabled'], zone: ANYWHERE, place: 'left' }, 'prt.pin.vulns.runtime', [], 'stable', 7),
      // 3.9.8 (slide 18: "o item 4 poderia estar em open since explicando o tempo que o item está aberto"): under the header,
      // on the first row's age with its warning mark.
      pin(7, 0.94, 0.33, { key: 'open', match: ['Open since'], zone: zone(0.75, 0.24, 1, 0.31), place: 'below' }, 'prt.pin.vulns.open', [], 'estimated', 4),
    ],
    identity: { match: 'literal', literal: 'vulnerabilities detected', alternatives: ['Vulnerabilities'], zone: zone(0, 0, 1, 0.25) },
    lupa: { x: 0.009, y: 0.31, w: 0.3, h: 0.06, pin: 2 },
    screenWindowFallbackMin: 30,
    screenWindowSource: 'url',
    measuredOn: MEASURED,
  },
  // The SE places the pins (legends `prt.pin.host.*` or their own text) and confirms the screen.
  'infraops.host': {
    key: 'infraops.host',
    appLabelKey: 'prt.app.infraops',
    pins: [],
    identity: null,
    lupa: null,
    screenWindowFallbackMin: 120,
    screenWindowSource: 'layout-default',
    measuredOn: null,
  },
  // Deck Screen Auto (3.9.8): what the PoC created with the PoC Builder, on layouts of their own in this tab only (Real proof
  // keeps them free, confirmed by the SE): a screen is confirmed by its own words at the top — the dashboard's name, the SLO
  // app's heading, the executions list's heading. Never measured on a real screen yet (the owner's 3.9.7 run waited "name
  // not found" on all three, with no label asked): estimated, to be read by the next capture.
  'built.dashboard': {
    key: 'built.dashboard',
    appLabelKey: 'prt.app.free',
    pins: [pin(1, 0.3, 0.06, { key: IDENTITY_KEY, match: [fact('entityName')], zone: zone(0, 0, 1, 0.2), place: 'right' }, 'prt.pin.built.dashboard', [], 'estimated')],
    identity: { match: 'entityName', zone: zone(0, 0, 1, 0.2) },
    lupa: null,
    screenWindowFallbackMin: 120,
    screenWindowSource: 'layout-default',
    measuredOn: null,
  },
  'built.slos': {
    key: 'built.slos',
    appLabelKey: 'prt.app.free',
    pins: [pin(1, 0.3, 0.06, { key: IDENTITY_KEY, match: ['Service-level objectives', 'Service level objectives'], zone: zone(0, 0, 1, 0.2), place: 'right' }, 'prt.pin.built.slos', [], 'estimated')],
    identity: { match: 'literal', literal: 'Service-level objectives', alternatives: ['Service level objectives'], zone: zone(0, 0, 1, 0.2) },
    lupa: null,
    screenWindowFallbackMin: 120,
    screenWindowSource: 'layout-default',
    measuredOn: null,
  },
  'built.workflows': {
    key: 'built.workflows',
    appLabelKey: 'prt.app.free',
    pins: [pin(1, 0.3, 0.06, { key: IDENTITY_KEY, match: ['Executions'], zone: zone(0, 0, 1, 0.2), place: 'right' }, 'prt.pin.built.workflows', [], 'estimated')],
    identity: { match: 'literal', literal: 'Executions', zone: zone(0, 0, 1, 0.2) },
    lupa: null,
    screenWindowFallbackMin: 120,
    screenWindowSource: 'layout-default',
    measuredOn: null,
  },
  free: {
    key: 'free',
    appLabelKey: 'prt.app.free',
    pins: [],
    identity: null,
    lupa: null,
    screenWindowFallbackMin: 120,
    screenWindowSource: 'layout-default',
    measuredOn: null,
  },
};

/** A fact as a match text: trimmed and cut, or null when unknown. */
function factText(facts: AnchorFacts, name: AnchorFact): string | null {
  const value = facts[name];
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return text === '' || text === '—' ? null : text.slice(0, MATCH_MAX);
}

function identityTexts(layout: LayoutTemplate, facts: AnchorFacts): string[] {
  const identity = layout.identity;
  if (identity === null) return [];
  const texts = identity.match === 'literal' ? [identity.literal ?? null] : [factText(facts, identity.match)];
  return [...texts, ...(identity.alternatives ?? [])].filter((text): text is string => text !== null && text !== '');
}

/**
 * The anchors of a shot (`pvs.shotlist.v1`): the identity anchor first, then each pin's label, the
 * placeholders resolved from the shot's facts. Pins on the same key share one anchor; a match
 * whose fact is unknown is dropped, and so is an anchor left with no text.
 */
export function resolveAnchors(layoutKey: LayoutKey, facts: AnchorFacts): AnchorSpec[] {
  const layout = LAYOUTS[layoutKey];
  const byKey = new Map<string, string[]>();
  const add = (key: string, texts: readonly string[]) => {
    const list = byKey.get(key) ?? [];
    for (const text of texts) if (!list.includes(text)) list.push(text);
    byKey.set(key, list);
  };
  add(IDENTITY_KEY, identityTexts(layout, facts));
  for (const template of layout.pins) {
    if (template.anchor === null) continue;
    const texts = template.anchor.match
      .map((item) => (typeof item === 'string' ? item : factText(facts, item.fact)))
      .filter((text): text is string => text !== null);
    add(template.anchor.key, texts);
  }
  return [...byKey.entries()].filter(([, match]) => match.length > 0).map(([key, match]) => ({ key, match }));
}

/** Where a layout expects a label: the identity zone for the identity, else the zone of the first pin on that label. */
export function anchorZone(layoutKey: LayoutKey, key: string): Zone | null {
  const layout = LAYOUTS[layoutKey];
  if (key === IDENTITY_KEY && layout.identity !== null) return layout.identity.zone;
  return layout.pins.find((pin) => pin.anchor !== null && pin.anchor.key === key)?.anchor?.zone ?? null;
}

/** True when a hit's centre lies inside the zone (hits are print-space rectangles). */
export function insideZone(rect: Rect, area: Zone): boolean {
  const cx = (rect.x + rect.w / 2) / PRINT_SPACE.width;
  const cy = (rect.y + rect.h / 2) / PRINT_SPACE.height;
  return cx >= area.x0 && cx <= area.x1 && cy >= area.y0 && cy <= area.y1;
}

/**
 * The identity result of a captured print: true when any of the ≤ 3 hits of the identity anchor
 * lies inside the layout's identity zone ("Tela verificada · {nome} visível"). A layout without an
 * identity anchor (host, free) is never verified this way: the SE confirms it.
 */
export function identityFound(layoutKey: LayoutKey, anchors: readonly { key: string; rect: Rect }[]): boolean {
  const identity = LAYOUTS[layoutKey].identity;
  if (identity === null) return false;
  return anchors.some((anchor) => anchor.key === IDENTITY_KEY && insideZone(anchor.rect, identity.zone));
}

/** The layout's lupa region in print pixels (the default focus of a new print), or null. */
export function defaultFocus(layoutKey: LayoutKey): Rect | null {
  const lupa = LAYOUTS[layoutKey].lupa;
  if (lupa === null) return null;
  return {
    x: Math.round(lupa.x * PRINT_SPACE.width),
    y: Math.round(lupa.y * PRINT_SPACE.height),
    w: Math.round(lupa.w * PRINT_SPACE.width),
    h: Math.round(lupa.h * PRINT_SPACE.height),
  };
}
