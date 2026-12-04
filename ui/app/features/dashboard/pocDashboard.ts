import Colors from '@dynatrace/strato-design-tokens/colors';
import { isSafeImageDataUrl } from '../../utils/logo';
import { documentsClient } from '@dynatrace-sdk/client-document';

import { getQuery, type CatalogId } from '../../queries/catalog';

/**
 * The "Value of the PoC" dashboard (3.2.5, milestone M5).
 *
 * Built only when the SE clicks "Create on the tenant" in Settings — never at deploy, never on its
 * own — from catalog queries that are already validated, and from none that carries licensing,
 * consumption or price: the dashboard sells the PoC by what it measured. The document is the
 * SE's, private unless the SE shares it read-only with the environment; updating it replaces the
 * same document (optimistic locking on its version) instead of adding a copy.
 *
 * The content follows the Dashboards app's document format, version 21 until 3.9.4 and 22 since 3.9.5 (tiles keyed by id, a
 * 24-column layout, a default timeframe), as found in dashboards exported from the platform.
 *
 * 3.2.6: the owner found the first version "too simple" — eight plain tiles. It is now laid out like
 * the field dashboards SEs build by hand: a header that says who, when and what question it
 * answers; the objectives as a table, pillar by pillar, with their verdict; numbered sections with
 * emoji headers; status-coloured single values over the charts and tables; and a closing block
 * with the next steps. Sections the tenant did not prove (real users, security, automation) are
 * left out. Still nothing commercial, and still only created by the SE's own click.
 */

/**
 * 3.9.5 (proposal v10, item 4, the owner's showcase dashboard): version 22 — the version the Dashboards app writes today, the
 * one whose markdown tiles carry `markdownSettings` (the section banners) and whose figures carry `iconRules` and
 * `unitsOverrides`. Every query stays as it was; only the look changes.
 */
export const DASHBOARD_VERSION = 22;
/** The dashboard's default window: the PoC's working week. */
export const DASHBOARD_TIMEFRAME = { from: 'now()-7d', to: 'now()' } as const;

export type DashboardVisualization = 'table' | 'categoricalBarChart' | 'singleValue' | 'lineChart' | 'areaChart' | 'barChart' | 'donutChart' | 'honeycomb';

/** The sections of the dashboard, in reading order (3.2.6). */
export type DashboardSectionId = 'estate' | 'problems' | 'services' | 'experience' | 'security' | 'automation' | 'coverage';

export const DASHBOARD_SECTIONS: readonly DashboardSectionId[] = ['estate', 'problems', 'services', 'experience', 'security', 'automation', 'coverage'];

/** The sections a tenant has to prove before they are drawn; the others are always there. */
export type DashboardEvidence = 'experience' | 'security' | 'automation' | 'kubernetes' | 'synthetic';

/**
 * 3.9.5: the unit a figure is read in — declared to the dashboard (`unitsOverrides`: ms, µs, %) and written after a review
 * line in the tile's description (min, h and plain counts are only written).
 */
export type FigureUnit = 'ms' | 'us' | 'pct' | 'min' | 'h' | 'count';

/** How a single value is coloured: by status bands, the platform's own status colours. */
export interface SingleValueRule {
  field: string;
  /** `lower`: green under `good`, amber from it, red from `bad`. `higher`: the other way round. `none`: no colour. */
  better: 'lower' | 'higher' | 'none';
  good?: number;
  bad?: number;
  /** 3.9.5: the icon of a neutral count (a Strato icon's name); a figure with review lines gets the status icons instead. */
  icon?: string;
  /** 3.9.5: a field of the same record with the value to compare against (the week before) — the platform draws the trend. */
  trendField?: string;
  /** 3.9.5: the figure's unit, when its field name does not say it (`…Ms`, `…Pct`, `…Min`, `…Hours`). */
  unit?: FigureUnit;
}

/**
 * 3.9.5: a review line the app already reads a figure by (the assumptions register or the line the tile's table already
 * used), drawn on a chart (`thresholdRules`), on a bar chart's bars or on a table's cells. Never a new line (rule 8).
 */
export interface ReviewLine {
  field: string;
  better: 'lower' | 'higher';
  /** In the field's own unit (a line of 300 ms on a field in µs is 300,000). */
  good: number;
  bad: number;
  unit: FigureUnit;
  /** A chart's lines as two lines (`line`) or as three bands (`range`, the default). */
  mode?: 'line' | 'range';
}

export interface DashboardTilePlan {
  /** Stable key: the tile's i18n title is `dash2.tile.<key>`. */
  key: string;
  /** A section of the blueprint the tile belongs to (`DashboardSectionId` for "Value of the PoC"). */
  section: string;
  /** A catalog query, as the app runs it. */
  queryId?: CatalogId;
  /** …or a dashboard query, validated on the validation tenant (2026-10-05). */
  dql?: string;
  /** Lines appended to the catalog query (a projection or a sum of its own fields). */
  tail?: readonly string[];
  visualization: DashboardVisualization;
  w: number;
  h: number;
  singleValue?: SingleValueRule;
  /** 3.7.1: visualization settings of the tile's own (a honeycomb's mapping and colours, a table's colour rules…). */
  settings?: Readonly<Record<string, unknown>>;
  /** 3.9.5: the review lines drawn on the chart or the table's cells. */
  lines?: readonly ReviewLine[];
  /** 3.9.5: the units of a chart's or a table's fields. */
  units?: Readonly<Record<string, FigureUnit>>;
  /** 3.9.5: a donut that reads a sample shows each slice's share, never a total (the 1:100 log reads). */
  donutShare?: boolean;
}

/**
 * Dashboard queries that are not in the catalog (3.2.6), each run live on the validation tenant
 * on 2026-10-05 over 7 days: entity counts (0 bytes), the problem KPIs in one pass (2,507 problems,
 * 20 root-caused, 85 active, MTTR 10.6 h; 0 bytes), problems by start in 6-hour bins
 * (`makeTimeseries` on `event.start`), and the services' golden signals with the response time
 * in milliseconds.
 */
export const DQL = {
  hosts: 'fetch dt.entity.host\n| summarize hosts = count()',
  services: 'fetch dt.entity.service\n| summarize services = count()',
  processes: 'fetch dt.entity.process_group_instance\n| summarize processes = count()',
  webApps: 'fetch dt.entity.application\n| summarize webApps = count()',
  problemKpis: [
    'fetch dt.davis.problems',
    '| filter not dt.davis.is_duplicate',
    '| summarize total = count(), rootCaused = countIf(isNotNull(root_cause_entity_name)),',
    '    active = countIf(event.status == "ACTIVE"), closed = countIf(event.status == "CLOSED"),',
    '    resolvedNs = sum(if(event.status == "CLOSED", resolved_problem_duration))',
    '| fieldsAdd rootCausePct = round(100.0 * rootCaused / total, decimals: 1),',
    '    mttrHours = round(toDouble(resolvedNs) / closed / 3600000000000.0, decimals: 1)',
  ].join('\n'),
  problemTimeline: [
    'fetch dt.davis.problems',
    '| filter not dt.davis.is_duplicate',
    '| makeTimeseries {problems = count(), rootCaused = countIf(isNotNull(root_cause_entity_name))}, time: event.start, interval: 6h',
  ].join('\n'),
  golden: [
    'timeseries { requests = sum(dt.service.request.count), failures = sum(dt.service.request.failure_count) }, interval: 1h',
  ].join('\n'),
  responseTime: [
    'timeseries { rt = avg(dt.service.request.response_time) }, interval: 1h',
    '| fieldsAdd responseTimeMs = rt[] / 1000',
    '| fields timeframe, interval, responseTimeMs',
  ].join('\n'),
} as const;

/** The tiles, in reading order. Each section starts on a row of its own, under its header. */
export const DASHBOARD_TILES: readonly DashboardTilePlan[] = [
  // 🗺️ the estate under observation
  { key: 'hosts', section: 'estate', dql: DQL.hosts, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'hosts', better: 'none' } },
  { key: 'services', section: 'estate', dql: DQL.services, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'services', better: 'none' } },
  { key: 'processes', section: 'estate', dql: DQL.processes, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'processes', better: 'none' } },
  { key: 'webApps', section: 'estate', dql: DQL.webApps, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'webApps', better: 'none' } },
  { key: 'inventory', section: 'estate', queryId: 'cov.inventory', visualization: 'categoricalBarChart', w: 24, h: 6 },
  // 🧠 problems and their root causes
  { key: 'problemsActive', section: 'problems', dql: DQL.problemKpis, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'active', better: 'lower', good: 1, bad: 10 } },
  { key: 'problemsTotal', section: 'problems', dql: DQL.problemKpis, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'total', better: 'none' } },
  { key: 'rootCausePct', section: 'problems', dql: DQL.problemKpis, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'rootCausePct', better: 'none' } },
  { key: 'mttrHours', section: 'problems', dql: DQL.problemKpis, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'mttrHours', better: 'lower', good: 4, bad: 24 } },
  { key: 'problemTimeline', section: 'problems', dql: DQL.problemTimeline, visualization: 'lineChart', w: 24, h: 5 },
  { key: 'problemMix', section: 'problems', queryId: 'prob.summary', visualization: 'categoricalBarChart', w: 12, h: 6 },
  { key: 'mttx', section: 'problems', queryId: 'prob.mttx', visualization: 'table', w: 12, h: 6 },
  { key: 'topEntities', section: 'problems', queryId: 'prob.topentities', visualization: 'table', w: 24, h: 6 },
  // ⚡ services
  { key: 'svcTraffic', section: 'services', queryId: 'svc.ranking.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'services', better: 'none' } },
  { key: 'svcAboveOne', section: 'services', queryId: 'svc.ranking.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'aboveOnePct', better: 'lower', good: 1, bad: 5 } },
  {
    key: 'svcResponse',
    section: 'services',
    queryId: 'svc.ranking.total',
    tail: ['| fieldsAdd responseMs = round(weightedResponseUs / 1000, decimals: 0)'],
    visualization: 'singleValue',
    w: 8,
    h: 3,
    singleValue: { field: 'responseMs', better: 'lower', good: 300, bad: 1000 },
  },
  { key: 'golden', section: 'services', dql: DQL.golden, visualization: 'lineChart', w: 12, h: 5 },
  { key: 'responseTime', section: 'services', dql: DQL.responseTime, visualization: 'lineChart', w: 12, h: 5 },
  { key: 'svcRanking', section: 'services', queryId: 'svc.ranking', visualization: 'table', w: 24, h: 7 },
  // 🖥️ digital experience (only when real users were measured)
  { key: 'rumScorecard', section: 'experience', queryId: 'rum.scorecard', visualization: 'table', w: 12, h: 6 },
  { key: 'rumVitals', section: 'experience', queryId: 'rum.webvitals', visualization: 'table', w: 12, h: 6 },
  // 🛡️ security (only when the posture could be read)
  {
    key: 'secTotal',
    section: 'security',
    queryId: 'sec.posture',
    tail: ['| summarize total = sum(vulnerabilities)'],
    visualization: 'singleValue',
    w: 8,
    h: 3,
    singleValue: { field: 'total', better: 'lower', good: 1, bad: 1 },
  },
  {
    key: 'secActNow',
    section: 'security',
    queryId: 'sec.posture',
    tail: ['| summarize actNow = sum(actNow)'],
    visualization: 'singleValue',
    w: 8,
    h: 3,
    singleValue: { field: 'actNow', better: 'lower', good: 1, bad: 1 },
  },
  {
    key: 'secExploitable',
    section: 'security',
    queryId: 'sec.posture',
    tail: ['| summarize exploitable = sum(exploitable)'],
    visualization: 'singleValue',
    w: 8,
    h: 3,
    singleValue: { field: 'exploitable', better: 'lower', good: 1, bad: 10 },
  },
  { key: 'secPosture', section: 'security', queryId: 'sec.posture', visualization: 'table', w: 24, h: 6 },
  // 🤖 automation (only when workflows ran)
  { key: 'wfCount', section: 'automation', queryId: 'auto.workflows.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'workflows', better: 'none' } },
  { key: 'wfExecutions', section: 'automation', queryId: 'auto.workflows.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'executions', better: 'none' } },
  {
    key: 'wfSuccess',
    section: 'automation',
    queryId: 'auto.workflows.total',
    tail: ['| fieldsAdd successPct = round(100.0 * succeeded / executions, decimals: 1)'],
    visualization: 'singleValue',
    w: 8,
    h: 3,
    singleValue: { field: 'successPct', better: 'higher', good: 95, bad: 80 },
  },
  // 🧩 coverage and technologies
  { key: 'technologies', section: 'coverage', queryId: 'proc.technologies', visualization: 'table', w: 24, h: 6 },
];

interface MarkdownTile {
  type: 'markdown';
  /** The banners carry none, as the Dashboards app writes them (3.9.5). */
  title?: string;
  content: string;
  /** 3.9.5: a section banner — the heading centred on a coloured background (dashboard version 22). */
  markdownSettings?: { horizontalAlignment: 'center'; verticalAlignment: 'center'; backgroundColor: string };
}

/** 3.9.5: a single value's or a bar's colour from a status band, as the Dashboards app writes it (the last rule that matches wins). */
export interface ColorRule {
  colorMode: 'single-color';
  color: string;
  comparator: '≥';
  field: string;
  type: 'double';
  /** `null`: the base colour, whatever the value. */
  value: number | null;
}

/** 3.9.5: a single value's icon, chosen by its value (the last rule that matches wins); `= *value*` matches any value. */
export interface IconRule {
  icon: string;
  field: string;
  comparator: '<' | '≥' | '= *value*';
  value: number | '';
}

/** 3.9.5: a table cell coloured when its value reaches a review line. */
export interface CellRule {
  value: number;
  comparator: '≥' | '<';
  field: string;
  colorMode: 'custom-color';
  customColor: string;
  metadata: { applyTo: 'cell'; fields: [string] };
}

/** 3.9.5: a review line on a chart — a line or a band. */
export interface ThresholdRule {
  colorMode: 'single-color';
  color: string;
  mode: 'line' | 'range';
  position: 'left';
  strokeOnly: false;
  value?: number;
  min?: number | null;
  max?: number | null;
  label?: string;
}

/** 3.9.5: a unit declared to the dashboard, so the platform formats the figure itself. */
export interface UnitOverride {
  identifier: string;
  unitCategory: 'time' | 'percentage';
  baseUnit: 'millisecond' | 'microsecond' | 'percent';
  displayUnit: null;
  decimals: number | null;
  suffix: '';
  delimiter: true;
  cascade: null;
  added: number;
}

interface DataTile {
  type: 'data';
  title: string;
  /** 3.9.5: which review lines colour the tile, in words. */
  description?: string;
  query: string;
  visualization: DashboardVisualization;
  visualizationSettings: {
    autoSelectVisualization: false;
    singleValue?: {
      labelMode: 'none';
      recordField: string;
      colorThresholdTarget?: 'background';
      sparklineSettings: { isVisible: false };
      trend: { isVisible: false } | { isVisible: true; trendField: string; trendType: 'custom' };
    };
    coloring?: { colorRules?: readonly unknown[]; thresholdRules?: readonly ThresholdRule[] };
    iconRules?: readonly IconRule[];
    unitsOverrides?: readonly UnitOverride[];
    [setting: string]: unknown;
  };
  querySettings: {
    maxResultRecords: number;
    defaultScanLimitGbytes: number;
    maxResultMegaBytes: number;
    defaultSamplingRatio: number;
    enableSampling: false;
  };
  davis: { davisVisualization: { isAvailable: true } };
}

/** 3.7.1: an SLO the PoC created, drawn by the platform's own SLO tile. */
interface SloTile {
  type: 'slo';
  title: string;
  input: string;
  /** 3.7.2: the dashboards app refuses an SLO tile without its columns and options (the owner's overview, 3.7.1). */
  visualizationSettings: { columns: readonly SloColumn[]; options: { showLabels: boolean; colorizeBackground: boolean } };
}

export type SloColumn = 'status' | 'errorBudget' | 'target' | 'evaluationPeriod';

/** 3.7.2: the settings of an SLO tile as the dashboards app writes them (read from an SLO tile made in its editor on the lab). */
export const SLO_TILE_SETTINGS: SloTile['visualizationSettings'] = {
  columns: ['status', 'errorBudget', 'target', 'evaluationPeriod'],
  options: { showLabels: true, colorizeBackground: false },
};

/** 3.7.2 — the owner's resized dashboard ("Operação e confiabilidade", 2026-11-22) as rules for every section. */
// 3.9.5 (the owner's resize on the lab, 2026-12-03): a honeycomb beside its figures 12 × 2 with the figures 4 × 2; a
// honeycomb alone opens its section across the page, 24 × 3, and the tiles under it pair at 12 × 5.
export const TILE_HEIGHT = { single: 2, chart: 5, table: 6, honeycomb: 3, honeycombWithFigures: 2 } as const;

interface Placed<T> {
  plan: T;
  x: number;
  /** Rows below the section's banner. */
  dy: number;
  w: number;
  h: number;
}

const kindOf = (visualization: DashboardVisualization) =>
  visualization === 'singleValue' ? 'single' : visualization === 'honeycomb' ? 'honeycomb' : visualization === 'table' ? 'table' : 'chart';

/** `n` widths that fill the 24 columns (the first ones a column wider when 24 does not divide). */
export function rowWidths(n: number): number[] {
  const base = Math.floor(24 / n);
  return Array.from({ length: n }, (_, index) => base + (index < 24 - base * n ? 1 : 0));
}

/**
 * 3.7.2: a section's tiles laid out after the owner's own resize of the SRE dashboard — the figures first, in rows of up to
 * six at height 2; a health map with up to three figures beside it in one row of height 3; then the charts and tables in the
 * blueprint's order, two to a row at half width (a chart 5 high, a table 6, a pair as high as its taller one), the one left
 * over across the whole width.
 */
export function arrangeSection<T extends { visualization: DashboardVisualization }>(plans: readonly T[]): Placed<T>[] {
  const out: Placed<T>[] = [];
  let dy = 0;
  const singles = plans.filter((plan) => kindOf(plan.visualization) === 'single');
  const combs = plans.filter((plan) => kindOf(plan.visualization) === 'honeycomb');
  let rest = plans.filter((plan) => kindOf(plan.visualization) !== 'single');
  let combLed = false;
  if (combs.length === 1 && singles.length >= 1 && singles.length <= 3) {
    const comb = combs[0] as T;
    const h = TILE_HEIGHT.honeycombWithFigures;
    out.push({ plan: comb, x: 0, dy, w: 12, h });
    const w = 12 / singles.length;
    singles.forEach((plan, index) => out.push({ plan, x: 12 + index * w, dy, w, h }));
    dy += h;
    rest = rest.filter((plan) => plan !== comb);
  } else {
    // 3.9.5: a honeycomb without figures beside it opens the section across the page.
    if (combs.length === 1) {
      const comb = combs[0] as T;
      out.push({ plan: comb, x: 0, dy, w: 24, h: TILE_HEIGHT.honeycomb });
      dy += TILE_HEIGHT.honeycomb;
      rest = rest.filter((plan) => plan !== comb);
      // The tiles under it pair at a chart's height, the chart on the left.
      combLed = true;
    }
    const rows = Math.ceil(singles.length / 6);
    for (let row = 0; row < rows; row += 1) {
      const perRow = Math.ceil(singles.length / rows);
      const chunk = singles.slice(row * perRow, (row + 1) * perRow);
      const widths = rowWidths(chunk.length);
      let x = 0;
      chunk.forEach((plan, index) => {
        const w = widths[index] ?? 4;
        out.push({ plan, x, dy, w, h: TILE_HEIGHT.single });
        x += w;
      });
      dy += TILE_HEIGHT.single;
    }
  }
  const heightOf = (plan: T) => (combLed ? TILE_HEIGHT.chart : TILE_HEIGHT[kindOf(plan.visualization) as 'chart' | 'table' | 'honeycomb']);
  for (let index = 0; index < rest.length; index += 2) {
    let left = rest[index] as T;
    let right = rest[index + 1];
    if (combLed && right !== undefined && kindOf(left.visualization) === 'table' && kindOf(right.visualization) === 'chart') [left, right] = [right, left];
    if (right === undefined) {
      out.push({ plan: left, x: 0, dy, w: 24, h: heightOf(left) });
      dy += heightOf(left);
    } else {
      // 3.9.5 (the owner, 2026-12-03: "onde está 12x6 deixar como 12x5"): a pair is always a chart's height.
      const h = Math.min(TILE_HEIGHT.chart, Math.max(heightOf(left), heightOf(right)));
      out.push({ plan: left, x: 0, dy, w: 12, h }, { plan: right, x: 12, dy, w: 12, h });
      dy += h;
    }
  }
  return out;
}

export interface DashboardDocument {
  version: number;
  variables: never[];
  tiles: Record<string, MarkdownTile | DataTile | SloTile>;
  layouts: Record<string, { x: number; y: number; w: number; h: number }>;
  settings: { defaultTimeframe: { enabled: true; value: { from: string; to: string } } };
  annotations: never[];
}

/**
 * A query pinned to another window than the dashboard's carries that window in its own text
 * (`fetch security.events, from: now()-30m`), so the tile reads what the app reads. Only a query
 * with a single `fetch` is pinned this way; any other follows the dashboard's window.
 */
export function pinWindow(dql: string, relative: string | null): string {
  if (relative === null || relative === 'now-7d') return dql;
  const fetches = dql.match(/\bfetch\s+[\w.]+/g) ?? [];
  if (fetches.length !== 1) return dql;
  const amount = relative.replace(/^now-/, '');
  return dql.replace(/^fetch\s+([\w.]+)/, `fetch $1, from: now()-${amount}`);
}

/** One objective of the PoC plan, as the dashboard's table lists it. */
export interface DashboardGoal {
  pillar: string;
  text: string;
  target: string;
  measured: string;
  status: 'met' | 'not-met' | 'open';
}

export interface DashboardWords {
  /** "Value of the PoC — Acme". */
  title: string;
  /**
   * 3.6.6 (the owner: the customer's logo in the top-left corner of every dashboard the PoC creates): a raster data URL
   * the app already validated and reduced (`dashboardLogo.ts`), drawn in a markdown tile of its own beside the header.
   */
  logo?: { src: string; alt: string };
  /**
   * 3.8.1 (the owner: "ao selecionar a cor nas configurações o dashboard além da logo … ter o padrão de cores do cliente"): the
   * customer's brand colour (Settings → Customer's brand colour) on every section banner; absent (the "Default" tone), each
   * dashboard keeps its own banner colour.
   */
  banner?: string;
  /** The opening paragraph: engagement, window, provenance. */
  intro: string;
  /** "Customer: … · Start: … · Day 12" — label/value pairs, already translated. */
  facts?: readonly { label: string; value: string }[];
  /** "This dashboard answers: …" */
  question?: string;
  /** The objectives heading, and one line per objective (kept for a plan without pillars). */
  objectivesTitle: string;
  objectives: string[];
  /** 3.2.6: the objectives as a table, pillar by pillar, with their live verdict at creation. */
  goals?: readonly DashboardGoal[];
  goalHeaders?: readonly [string, string, string, string, string];
  goalStatus?: Readonly<Record<DashboardGoal['status'], string>>;
  /** "Snapshot of 5 Oct 2026 — update it from the app." */
  snapshot?: string;
  /** The heading of each section, with its emoji. */
  sectionTitle?: (section: string, index: number) => string;
  /** What to do next, as bullets under the footer heading. */
  nextTitle?: string;
  next?: readonly string[];
  /** Closing note. */
  footer: string;
  /** The title of each tile, already translated. */
  tileTitle: (key: string) => string;
  /** The sections the tenant proved; the others are left out ("only what the estate proves"). */
  evidence?: ReadonlySet<DashboardEvidence>;
  /** 3.7.1: the SLOs the PoC created (id and name), for a blueprint with an SLO section; none yet → `sloNone`. */
  slos?: readonly { id: string; name: string; kind?: string }[];
  sloNone?: string;
  /**
   * 3.9.5: the review lines a tile is coloured by, in words — its description. `good` and `bad` arrive formatted with their
   * unit; `one` when there is a single line. Absent: no description.
   */
  lineNote?: (line: { better: 'lower' | 'higher'; good: string; bad: string; one: boolean }) => string;
  /** 3.9.5: a number in the screen's language (the lines in the descriptions); absent: as written. */
  formatNumber?: (value: number) => string;
  /** 3.9.5: the names of the three bands drawn on a chart. */
  statusWords?: { ideal: string; warning: string; critical: string };
  /** 3.9.5: the label under a donut's total. */
  totalLabel?: string;
}

/** Escapes Markdown control characters in text that came from Settings. */
export function markdownText(text: string): string {
  return text.replace(/[\\`*_{}[\]<>()#+\-.!|]/g, (char) => `\\${char}`);
}

/** The platform's status colours (Strato tokens, with their fallback), for states only — never on a banner. */
export const STATUS_COLOUR = {
  ideal: Colors.Charts.Status.Ideal.Default,
  warning: Colors.Charts.Status.Warning.Default,
  critical: Colors.Charts.Status.Critical.Default,
} as const;

/** 3.9.5: the status icons a figure with review lines carries beside its colour (the colour never stands alone). */
export const STATUS_ICON = { ideal: 'SuccessIcon', warning: 'WarningIcon', critical: 'CriticalIcon' } as const;

type Status = keyof typeof STATUS_COLOUR;

/** The bands of a review line, in rising order of the value: each band from its `from` (null: the lowest) on. */
function bands(better: 'lower' | 'higher', good: number, bad: number): { status: Status; from: number | null }[] {
  if (better === 'lower') {
    return bad > good ? [{ status: 'ideal', from: null }, { status: 'warning', from: good }, { status: 'critical', from: bad }] : [{ status: 'ideal', from: null }, { status: 'critical', from: good }];
  }
  return good > bad ? [{ status: 'critical', from: null }, { status: 'warning', from: bad }, { status: 'ideal', from: good }] : [{ status: 'critical', from: null }, { status: 'ideal', from: good }];
}

const linesOf = (spec: SingleValueRule): { better: 'lower' | 'higher'; good: number; bad: number } | null =>
  spec.better === 'none' || spec.good === undefined ? null : { better: spec.better, good: spec.good, bad: spec.bad ?? spec.good };

/**
 * Status colours of a single value (or of a bar), in rising order: the Dashboards app applies the last rule that matches
 * (3.9.5 — read from the owner's showcase dashboard, where 99.05 against 98 and 98.8 is drawn in the ideal tone). Until
 * 3.9.4 the rules came strictest first, so a figure past its line could show the ideal tone.
 */
export function colourRules(spec: SingleValueRule): ColorRule[] {
  const lines = linesOf(spec);
  if (lines === null) return [];
  return bands(lines.better, lines.good, lines.bad).map((band) => ({
    colorMode: 'single-color',
    color: STATUS_COLOUR[band.status],
    comparator: '≥',
    field: spec.field,
    type: 'double',
    value: band.from,
  }));
}

/** 3.9.5: the icon rules of a single value — the status icon of its band, or the count's own icon. */
export function iconRules(spec: SingleValueRule): IconRule[] {
  const lines = linesOf(spec);
  if (lines === null) {
    const icon = spec.icon ?? NEUTRAL_ICON[spec.field];
    return icon === undefined ? [] : [{ icon, field: spec.field, comparator: '= *value*', value: '' }];
  }
  const list = bands(lines.better, lines.good, lines.bad);
  return list.map((band, index) => ({
    icon: STATUS_ICON[band.status],
    field: spec.field,
    // The first band is everything below where the next one starts.
    comparator: band.from === null ? '<' : '≥',
    value: band.from ?? list[index + 1]?.from ?? 0,
  }));
}

/**
 * 3.9.5: the icon of each neutral count, by the field it reads (Strato icon names). A field not listed carries no icon.
 */
export const NEUTRAL_ICON: Readonly<Record<string, string>> = {
  hosts: 'HostsIcon',
  services: 'ServicesIcon',
  processes: 'ProcessIcon',
  webApps: 'ApplicationsIcon',
  total: 'EventIcon',
  rootCausePct: 'DynatraceIntelligenceSignetIcon',
  workflows: 'AutomationsSignetIcon',
  executions: 'PlayIcon',
  candidates: 'RepeatIcon',
  worst: 'RepeatIcon',
  workloads: 'ContainerIcon',
  clusters: 'ContainerIcon',
  namespaces: 'ContainerIcon',
  sessions: 'UserSessionsIcon',
  sessionsChangePct: 'UserSessionsIcon',
  events: 'EventIcon',
  types: 'CategoryIcon',
  calls: 'DatabaseIcon',
  problems: 'EventIcon',
  closed: 'CheckmarkIcon',
  withRca: 'DynatraceIntelligenceSignetIcon',
  // eslint-disable-next-line noSecrets/no-secrets -- a Strato icon's name
  clouds: 'InfrastructureObservabilitySignetIcon',
  metrics: 'LineChartIcon',
  series: 'LineChartIcon',
  resources: 'SmartscapeIcon',
  pressured: 'ResourceContentionIcon',
  oversized: 'HostsIcon',
  oversizedCores: 'HostsIcon',
  reclaimGiB: 'RAMIcon',
};

/** 3.9.5: the unit a field is read in, by its name when the plan does not say it. */
export function unitOf(field: string, unit?: FigureUnit): FigureUnit {
  if (unit !== undefined) return unit;
  if (/Ms$/.test(field)) return 'ms';
  if (/Us$/.test(field)) return 'us';
  if (/Pct$|^successPct$/.test(field)) return 'pct';
  if (/Min$/.test(field)) return 'min';
  if (/Hours$/.test(field)) return 'h';
  return 'count';
}

/** A fixed epoch for `unitsOverrides[].added` (the Dashboards app writes when a unit was set; any fixed time keeps the JSON stable). */
export const UNITS_ADDED = 1_796_256_000_000;

/** 3.9.5: the unit declared to the dashboard, for the units the platform knows (ms, µs, %); none for the others. */
export function unitOverride(field: string, unit: FigureUnit): UnitOverride | null {
  // In the order the Dashboards app writes the keys.
  const of = (unitCategory: UnitOverride['unitCategory'], baseUnit: UnitOverride['baseUnit'], decimals: number | null): UnitOverride => ({
    identifier: field,
    unitCategory,
    baseUnit,
    displayUnit: null,
    decimals,
    suffix: '',
    delimiter: true,
    cascade: null,
    added: UNITS_ADDED,
  });
  if (unit === 'ms') return of('time', 'millisecond', 0);
  if (unit === 'us') return of('time', 'microsecond', 0);
  if (unit === 'pct') return of('percentage', 'percent', null);
  return null;
}

/** 3.9.5: a review line in the description's words — µs shown as ms. */
function lineValue(value: number, unit: FigureUnit, format: (value: number) => string): string {
  if (unit === 'us') return `${format(value / 1000)} ms`;
  const suffix: Record<FigureUnit, string> = { ms: ' ms', us: ' µs', pct: '%', min: ' min', h: ' h', count: '' };
  return `${format(value)}${suffix[unit]}`;
}

/** 3.9.5: the lines of a chart, as bands (`range`) or as two lines. */
export function thresholdRules(line: ReviewLine, words?: DashboardWords['statusWords']): ThresholdRule[] {
  const list = bands(line.better, line.good, line.bad);
  const label = (status: Status) => (words === undefined ? {} : { label: words[status] });
  if (line.mode === 'line') {
    return list
      .filter((band) => band.from !== null && band.status !== 'ideal')
      .map((band) => ({ colorMode: 'single-color', color: STATUS_COLOUR[band.status], mode: 'line', position: 'left', strokeOnly: false, value: band.from as number, ...label(band.status) }));
  }
  return list.map((band, index) => ({
    colorMode: 'single-color',
    color: STATUS_COLOUR[band.status],
    mode: 'range',
    position: 'left',
    strokeOnly: false,
    min: band.from,
    max: list[index + 1]?.from ?? null,
    ...label(band.status),
  }));
}

/** 3.9.5: a table's cells coloured from a review line on (attention, then critical); the ideal cells stay plain. */
export function cellRules(line: ReviewLine): CellRule[] {
  // Lower is better: attention from `good`, critical from `bad`. Higher is better: attention under `good`, critical under `bad`.
  const comparator = line.better === 'lower' ? '≥' : '<';
  const statuses: Status[] = line.good === line.bad ? ['critical'] : ['warning', 'critical'];
  const values = line.good === line.bad ? [line.good] : [line.good, line.bad];
  return statuses.map((status, index) => ({
    value: values[index] as number,
    comparator,
    field: line.field,
    colorMode: 'custom-color',
    customColor: STATUS_COLOUR[status],
    metadata: { applyTo: 'cell', fields: [line.field] },
  }));
}

/** The review lines of a single value, in the shape of a chart's or a table's. */
const figureLine = (spec: SingleValueRule): ReviewLine | null => {
  const lines = linesOf(spec);
  return lines === null ? null : { field: spec.field, ...lines, unit: unitOf(spec.field, spec.unit) };
};

/** 3.9.5: the review lines of a tile in words (its description), or nothing when the words cannot say it. */
export function lineDescription(lines: readonly ReviewLine[], words: DashboardWords): string | undefined {
  const note = words.lineNote;
  if (note === undefined || lines.length === 0) return undefined;
  const format = words.formatNumber ?? ((value: number) => String(value));
  const notes = lines.map((line) => {
    const text = note({ better: line.better, good: lineValue(line.good, line.unit, format), bad: lineValue(line.bad, line.unit, format), one: line.good === line.bad });
    return lines.length > 1 ? `${line.field}: ${text}` : text;
  });
  return notes.join(' ');
}

/**
 * 3.9.5 (proposal v10, item 4): the look of a data tile, on the Dashboards app's newer settings — a figure with review lines
 * coloured on its background with its status icon beside it, a neutral count with an icon of its own, the units declared,
 * a chart's review lines drawn on it, a table's cells coloured from them, a donut with its total. The query is never touched.
 */
export function tileLook(plan: DashboardTilePlan, words: DashboardWords): { settings: DataTile['visualizationSettings']; description?: string } {
  const settings: DataTile['visualizationSettings'] = { autoSelectVisualization: false };
  const units = new Map<string, FigureUnit>(Object.entries(plan.units ?? {}));
  const lines: ReviewLine[] = [...(plan.lines ?? [])];
  const spec = plan.singleValue;
  if (spec !== undefined) {
    const line = figureLine(spec);
    settings.singleValue = {
      labelMode: 'none',
      recordField: spec.field,
      ...(line === null ? {} : { colorThresholdTarget: 'background' as const }),
      sparklineSettings: { isVisible: false },
      trend: spec.trendField === undefined ? { isVisible: false } : { isVisible: true, trendField: spec.trendField, trendType: 'custom' },
    };
    const colours = colourRules(spec);
    if (colours.length > 0) settings.coloring = { colorRules: colours };
    const icons = iconRules(spec);
    if (icons.length > 0) settings.iconRules = icons;
    units.set(spec.field, unitOf(spec.field, spec.unit));
    if (line !== null) lines.push(line);
  } else if (plan.lines !== undefined) {
    for (const line of plan.lines) units.set(line.field, line.unit);
    if (plan.visualization === 'table') {
      settings.coloring = { colorRules: plan.lines.flatMap(cellRules) };
    } else if (plan.visualization === 'categoricalBarChart') {
      settings.coloring = { colorRules: plan.lines.flatMap((line) => colourRules({ field: line.field, better: line.better, good: line.good, bad: line.bad })) };
    } else {
      settings.coloring = { thresholdRules: plan.lines.flatMap((line) => thresholdRules(line, words.statusWords)) };
    }
  }
  if (plan.visualization === 'donutChart') {
    settings.chartSettings = {
      circleChartSettings:
        plan.donutShare === true ? { valueType: 'relative' } : { showTotalValue: true, ...(words.totalLabel === undefined ? {} : { totalValueLabel: words.totalLabel }) },
    };
  }
  const overrides = [...units].flatMap(([field, unit]) => {
    const override = unitOverride(field, unit);
    return override === null ? [] : [override];
  });
  if (overrides.length > 0) settings.unitsOverrides = overrides;
  Object.assign(settings, plan.settings ?? {});
  const description = lineDescription(lines, words);
  return description === undefined ? { settings } : { settings, description };
}

const SECTION_EVIDENCE: Partial<Record<string, DashboardEvidence>> = {
  experience: 'experience',
  security: 'security',
  automation: 'automation',
};

const GOAL_EMOJI: Record<DashboardGoal['status'], string> = { met: '✅', 'not-met': '❌', open: '⏳' };

/** The logo as a markdown image (the alt text without the characters that would end it). */
export function logoMarkdown(logo: { src: string; alt: string }): string {
  const alt = logo.alt.replace(/[[\]\\]/g, '').trim() || 'Logo';
  return `![${alt}](${logo.src})`;
}

function headerMarkdown(words: DashboardWords): string {
  const lines = [`# 🚀 ${markdownText(words.title)}`, ''];
  if (words.facts !== undefined && words.facts.length > 0) {
    lines.push(words.facts.map((fact) => `**${markdownText(fact.label)}:** ${markdownText(fact.value)}`).join(' · '), '');
  }
  lines.push(markdownText(words.intro));
  if (words.question !== undefined) lines.push('', `> 💡 ${markdownText(words.question)}`);
  return lines.join('\n');
}

function goalsMarkdown(words: DashboardWords): { content: string; rows: number } {
  const title = `## 🎯 ${markdownText(words.objectivesTitle)}`;
  const goals = words.goals ?? [];
  if (goals.length > 0 && words.goalHeaders !== undefined) {
    const [pillar, goal, target, measured, status] = words.goalHeaders.map(markdownText);
    const table = [
      `| ${pillar} | ${goal} | ${target} | ${measured} | ${status} |`,
      '|---|---|---|---|---|',
      ...goals.map(
        (row) =>
          `| ${markdownText(row.pillar)} | ${markdownText(row.text)} | ${markdownText(row.target)} | ${markdownText(row.measured)} | ${GOAL_EMOJI[row.status]} ${markdownText(words.goalStatus?.[row.status] ?? row.status)} |`,
      ),
    ];
    const snapshot = words.snapshot === undefined ? [] : ['', `_${markdownText(words.snapshot)}_`];
    return { content: [title, '', ...table, ...snapshot].join('\n'), rows: goals.length };
  }
  const list = words.objectives.length === 0 ? [] : ['', ...words.objectives.map((line) => `- ${markdownText(line)}`)];
  return { content: [title, ...list].join('\n'), rows: words.objectives.length };
}

/**
 * What a dashboard is made of (3.3.4): its sections in order, its tiles, the evidence each optional
 * section needs, and whether it opens on the PoC's objectives. "Value of the PoC" is one; the three
 * specialty dashboards (SRE/DevOps, Cloud & Infra, Experience & business) are the others
 * (`blueprints.ts`).
 */
export interface DashboardBlueprint {
  id: string;
  sections: readonly string[];
  tiles: readonly DashboardTilePlan[];
  sectionEvidence: Readonly<Partial<Record<string, DashboardEvidence>>>;
  /** The objectives table under the header (the PoC dashboard); the specialty ones skip it. */
  goals: boolean;
  /** 3.7.1: the Strato icon of each section's banner (the Dynatrace-style coloured section header). */
  icons?: Readonly<Partial<Record<string, string>>>;
  /** 3.7.1: the banner colour (a categorical chart token), one per dashboard. */
  banner?: string;
  /** 3.7.1: the section drawn from the SLOs the PoC created (SLO tiles), if any. */
  sloSection?: string;
  /** 3.7.3: only the first SLO of each of these kinds (the Experience dashboard shows the main availability and performance). */
  sloKinds?: readonly string[];
  /** 3.7.1: the dashboard's own default window (logs read the last 2 hours; the rest 7 days). */
  timeframe?: { from: string; to: string };
}

/** 3.7.1: the banner colour when a blueprint names none — the steel blue of the platform's own dashboards. */
export const BANNER_DEFAULT = Colors.Charts.CategoricalThemed.BlueSteel.Color05.Default;

/**
 * A section heading as the platform's dashboards draw it.
 *
 * 3.7.1–3.9.4: a one-line single value on a coloured band — one `data record` query per banner. 3.9.5 (proposal v10, item
 * 4): a markdown tile with its own background (`markdownSettings`, dashboard version 22), the heading centred — no query at
 * all, so the 8 to 10 banners of a dashboard no longer read Grail. The colour is the customer's brand tone when one was
 * chosen, else the dashboard's own; never a status colour. The heading keeps its emoji; the section's Strato icon stays in
 * the blueprint for the Builder.
 */
export function sectionBanner(heading: string, colour: string): MarkdownTile {
  return {
    type: 'markdown',
    content: `### ${markdownText(heading)}`,
    markdownSettings: { horizontalAlignment: 'center', verticalAlignment: 'center', backgroundColor: colour },
  };
}

/** The heading a section banner carries, or null for any other tile (tests and the Builder's preview read it). */
export function bannerHeading(tile: DashboardDocument['tiles'][string]): string | null {
  if (tile.type !== 'markdown' || tile.markdownSettings === undefined) return null;
  const match = /^### (.*)$/.exec(tile.content);
  const escaped = match?.[1];
  return escaped === undefined ? null : escaped.replace(/\\(.)/g, '$1');
}

export const POC_BLUEPRINT: DashboardBlueprint = {
  id: 'poc',
  sections: DASHBOARD_SECTIONS,
  tiles: DASHBOARD_TILES,
  sectionEvidence: SECTION_EVIDENCE,
  goals: true,
};

export function buildPocDashboard(words: DashboardWords): DashboardDocument {
  return buildDashboard(POC_BLUEPRINT, words);
}

/** A dashboard document from a blueprint: header, (objectives), its sections, what to do next. */
export function buildDashboard(blueprint: DashboardBlueprint, words: DashboardWords): DashboardDocument {
  const tiles: DashboardDocument['tiles'] = {};
  const layouts: DashboardDocument['layouts'] = {};
  let y = 0;
  let id = 0;
  const place = (tile: MarkdownTile | DataTile | SloTile, w: number, h: number, x = 0) => {
    tiles[String(id)] = tile;
    layouts[String(id)] = { x, y, w, h };
    id += 1;
  };

  // The header: who, when, the question this dashboard answers.
  // 3.7.2: three rows, as the owner sized it (a row more for the PoC dashboard's facts).
  const headerHeight = 3 + (words.facts !== undefined && words.facts.length > 0 ? 1 : 0);
  const logo = words.logo !== undefined && isSafeImageDataUrl(words.logo.src) ? words.logo : undefined;
  if (logo !== undefined) {
    // The customer's logo in the top-left corner, the header beside it (3.6.6).
    place({ type: 'markdown', title: '', content: logoMarkdown(logo) }, 4, headerHeight);
    place({ type: 'markdown', title: '', content: headerMarkdown(words) }, 20, headerHeight, 4);
  } else {
    place({ type: 'markdown', title: '', content: headerMarkdown(words) }, 24, headerHeight);
  }
  y += headerHeight;

  // The objectives, pillar by pillar.
  if (blueprint.goals) {
    const goals = goalsMarkdown(words);
    const goalsHeight = Math.min(10, 2 + Math.ceil(goals.rows * 0.75) + (words.snapshot === undefined ? 0 : 1));
    place({ type: 'markdown', title: '', content: goals.content }, 24, goalsHeight);
    y += goalsHeight;
  }

  let sectionIndex = blueprint.goals ? 1 : 0;
  for (const section of blueprint.sections) {
    const needs = blueprint.sectionEvidence[section];
    if (needs !== undefined && words.evidence !== undefined && !words.evidence.has(needs)) continue;
    const plans = blueprint.tiles.filter((plan) => plan.section === section);
    const isSlo = blueprint.sloSection === section;
    if (plans.length === 0 && !isSlo) continue;
    sectionIndex += 1;
    const heading = words.sectionTitle === undefined ? section : words.sectionTitle(section, sectionIndex);
    place(sectionBanner(heading, words.banner ?? blueprint.banner ?? BANNER_DEFAULT), 24, 1);
    y += 1;

    // 3.7.1: the SLOs the PoC created, each on the platform's own SLO tile, three to a row; none yet → a note.
    if (isSlo) {
      const all = words.slos ?? [];
      const kinds = blueprint.sloKinds;
      const slos =
        kinds === undefined ? all : kinds.flatMap((kind) => all.filter((slo) => slo.kind === kind).slice(0, 1));
      // 3.7.3: up to three to a row, the row filled (two SLOs take half each).
      const perRow = Math.min(3, Math.max(1, slos.length));
      const sloWidth = 24 / perRow;
      if (slos.length === 0) {
        place({ type: 'markdown', title: '', content: `_${markdownText(words.sloNone ?? '')}_` }, 24, 2);
        y += 2;
      }
      slos.forEach((slo, index) => {
        place({ type: 'slo', title: slo.name, input: slo.id, visualizationSettings: SLO_TILE_SETTINGS }, sloWidth, 4, (index % perRow) * sloWidth);
        if (index % perRow === perRow - 1 || index === slos.length - 1) y += 4;
      });
    }

    let sectionHeight = 0;
    for (const { plan, x, dy, w, h } of arrangeSection(plans)) {
      const entry = plan.queryId === undefined ? null : getQuery(plan.queryId);
      const relative = entry !== null && entry.timeframe !== 'global' && 'relative' in entry.timeframe ? entry.timeframe.relative : null;
      const base = entry === null ? (plan.dql ?? '') : pinWindow(entry.dql, relative);
      const query = plan.tail === undefined ? base : [base, ...plan.tail].join('\n');
      const look = tileLook(plan, words);
      tiles[String(id)] = {
        type: 'data',
        title: words.tileTitle(plan.key),
        ...(look.description === undefined ? {} : { description: look.description }),
        query,
        visualization: plan.visualization,
        visualizationSettings: look.settings,
        querySettings: {
          maxResultRecords: Math.min(entry?.guards?.maxResultRecords ?? 1000, 1000),
          // The app's own ceiling for the query, so the dashboard never costs more than the app.
          defaultScanLimitGbytes: entry?.guards?.scanLimitGbytes ?? 5,
          maxResultMegaBytes: 1,
          defaultSamplingRatio: 10,
          enableSampling: false,
        },
        davis: { davisVisualization: { isAvailable: true } },
      };
      layouts[String(id)] = { x, y: y + dy, w, h };
      id += 1;
      sectionHeight = Math.max(sectionHeight, dy + h);
    }
    y += sectionHeight;
  }

  // What to do next, and where the figures come from.
  const next = words.next ?? [];
  const nextBlock = next.length === 0 ? [] : [`## 🧭 ${markdownText(words.nextTitle ?? '')}`, '', ...next.map((line) => `- ${markdownText(line)}`), ''];
  place({ type: 'markdown', title: '', content: [...nextBlock, `📌 ${markdownText(words.footer)}`].join('\n') }, 24, 2 + (next.length === 0 ? 0 : 1 + next.length));

  return {
    version: DASHBOARD_VERSION,
    variables: [],
    tiles,
    layouts,
    settings: { defaultTimeframe: { enabled: true, value: { ...(blueprint.timeframe ?? DASHBOARD_TIMEFRAME) } } },
    annotations: [],
  };
}

export type DashboardFailure = 'forbidden' | 'missing' | 'conflict' | 'error';

/** What went wrong, from a document-service error. */
export function classifyDashboardError(error: unknown): DashboardFailure {
  const candidate = error as { response?: { status?: number }; status?: number; body?: { error?: { code?: number } }; message?: string } | null;
  const status = candidate?.response?.status ?? candidate?.status ?? candidate?.body?.error?.code;
  if (status === 401 || status === 403 || /scope|forbidden|not authori[sz]ed|permission/i.test(candidate?.message ?? '')) return 'forbidden';
  if (status === 404) return 'missing';
  if (status === 409 || /optimistic|version/i.test(candidate?.message ?? '')) return 'conflict';
  return 'error';
}

const blobOf = (content: DashboardDocument) => new Blob([JSON.stringify(content)], { type: 'application/json' });

/** Creates the dashboard on the tenant; returns its document id. */
export async function createPocDashboard(content: DashboardDocument, name: string, shared: boolean): Promise<string> {
  const metadata = await documentsClient.createDocument({ body: { name, type: 'dashboard', content: blobOf(content), isPrivate: !shared } });
  return metadata.id;
}

/** Replaces the content (and name, visibility) of the dashboard this app created. */
export async function updatePocDashboard(id: string, content: DashboardDocument, name: string, shared: boolean): Promise<void> {
  const metadata = await documentsClient.getDocumentMetadata({ id });
  await documentsClient.updateDocument({ id, optimisticLockingVersion: metadata.version, body: { name, content: blobOf(content) } });
  // `isPrivate` on an update is deprecated (client-document 1.35): visibility has its own operations, a no-op when unchanged.
  await (shared ? documentsClient.makePublic({ id }) : documentsClient.makePrivate({ id }));
}
