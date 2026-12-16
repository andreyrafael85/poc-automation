import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as Icons from '@dynatrace/strato-icons';
import { describe, expect, it } from 'vitest';

import { assumed } from '../config/assumptions';
import { BRAND_COLOR } from '../design/palette';
import { REVIEW_LINES, SPECIALTY_BLUEPRINTS, SPECIALTY_IDS, VALIDATED_DQL } from '../features/dashboard/blueprints';
import {
  DASHBOARD_VERSION,
  DQL,
  NEUTRAL_ICON,
  STATUS_COLOUR,
  STATUS_ICON,
  UNITS_ADDED,
  bannerHeading,
  buildDashboard,
  pinWindow,
  type DashboardBlueprint,
  type DashboardDocument,
  type DashboardTilePlan,
  type DashboardWords,
} from '../features/dashboard/pocDashboard';
import { v395cStrings } from '../i18n/v395c';
import { getQuery } from '../queries/catalog';

/**
 * 3.9.5 — proposal v10, item 4 (the owner's approval, decision D4): the ten Smart Dashboards on the Dashboards app's newer
 * tiles, after the owner's showcase dashboard (version 22) — markdown banners with a background and no query, figures
 * coloured by the app's own review lines with a status icon, neutral counts with an icon of their own, units declared, the
 * charts with their lines, the tables' cells coloured, the donuts with their total — and every query exactly as before.
 */

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');

const words = (extra: Partial<DashboardWords> = {}): DashboardWords => ({
  title: 'Board — Acme',
  intro: 'Intro',
  objectivesTitle: '',
  objectives: [],
  footer: 'Footer',
  sectionTitle: (section, index) => `🚦 ${index}. ${section} (part-one)`,
  tileTitle: (key) => key,
  evidence: new Set(['experience', 'security', 'automation', 'kubernetes', 'synthetic']),
  lineNote: ({ better, good, bad, one }) => `${better}:${good}:${bad}:${one ? 'one' : 'two'}`,
  statusWords: { ideal: 'Ideal', warning: 'Attention', critical: 'Critical' },
  totalLabel: 'Total',
  ...extra,
});

type DataTile = Extract<DashboardDocument['tiles'][string], { type: 'data' }>;
const dataTiles = (doc: DashboardDocument) => Object.values(doc.tiles).filter((tile): tile is DataTile => tile.type === 'data');
const tileOf = (doc: DashboardDocument, key: string) => dataTiles(doc).find((tile) => tile.title === key);

const statusColours = new Set<string>(Object.values(STATUS_COLOUR));
const docs = SPECIALTY_IDS.map((id) => ({ id, blueprint: SPECIALTY_BLUEPRINTS[id], doc: buildDashboard(SPECIALTY_BLUEPRINTS[id], words()) }));

/** The query a plan reads, as the app reads it (the catalog entry with its own window, or the validated query) and its tail. */
function expectedQuery(plan: DashboardTilePlan): string {
  const entry = plan.queryId === undefined ? null : getQuery(plan.queryId);
  const relative = entry !== null && entry.timeframe !== 'global' && 'relative' in entry.timeframe ? entry.timeframe.relative : null;
  const base = entry === null ? (plan.dql ?? '') : pinWindow(entry.dql, relative);
  return plan.tail === undefined ? base : [base, ...plan.tail].join('\n');
}

const shownPlans = (blueprint: DashboardBlueprint) => blueprint.tiles;

describe('the section banners (3.9.5)', () => {
  it('are markdown tiles with their own background, centred, and read no data', () => {
    for (const { id, doc } of docs) {
      const banners = Object.values(doc.tiles).filter((tile) => bannerHeading(tile) !== null);
      expect(banners.length, id).toBeGreaterThan(2);
      for (const tile of banners) {
        expect(tile.type, id).toBe('markdown');
        if (tile.type !== 'markdown') continue;
        expect(tile.content, id).toMatch(/^### /);
        expect(tile.markdownSettings).toMatchObject({ horizontalAlignment: 'center', verticalAlignment: 'center' });
        expect(tile.markdownSettings?.backgroundColor, id).toMatch(/^var\(--dt-colors-charts-[a-z0-9-]+-default, #[0-9a-f]{6}\)$/);
        // Never a status colour on a banner: status is for states only.
        expect(statusColours.has(tile.markdownSettings?.backgroundColor ?? ''), id).toBe(false);
        expect(tile.markdownSettings?.backgroundColor, id).not.toMatch(/status/);
        expect('query' in tile, id).toBe(false);
      }
      // No tile reads a `data record` any more: the banners cost nothing on Grail.
      expect(dataTiles(doc).some((tile) => tile.query.startsWith('data record(')), id).toBe(false);
    }
  });

  it('give back their heading word for word, the emoji and the escaped characters included', () => {
    const doc = buildDashboard(SPECIALTY_BLUEPRINTS.sre, words());
    const headings = Object.values(doc.tiles).flatMap((tile) => {
      const heading = bannerHeading(tile);
      return heading === null ? [] : [heading];
    });
    expect(headings[0]).toBe('🚦 1. pulse (part-one)');
    // The header and the footer are markdown without a background: not banners.
    expect(bannerHeading(doc.tiles['0'] as DashboardDocument['tiles'][string])).toBeNull();
  });

  it('take the customer’s brand colour when one was chosen, else the dashboard’s own', () => {
    const backgrounds = (banner?: string) =>
      Object.values(buildDashboard(SPECIALTY_BLUEPRINTS.overview, words(banner === undefined ? {} : { banner }))
        .tiles).flatMap((tile) => (tile.type === 'markdown' && tile.markdownSettings !== undefined ? [tile.markdownSettings.backgroundColor] : []));
    expect(new Set(backgrounds(BRAND_COLOR.orange))).toEqual(new Set([BRAND_COLOR.orange]));
    expect(new Set(backgrounds())).toEqual(new Set([SPECIALTY_BLUEPRINTS.overview.banner]));
  });
});

describe('the figures, charts and tables (3.9.5)', () => {
  it('colour only by the platform’s status tokens, and never without a status icon', () => {
    for (const { id, doc } of docs) {
      for (const tile of dataTiles(doc)) {
        const settings = tile.visualizationSettings;
        if (tile.visualization === 'honeycomb') continue; // the health maps keep their category colours (3.7.1)
        const rules = (settings.coloring?.colorRules ?? []) as { color?: string; customColor?: unknown }[];
        for (const rule of rules) expect(statusColours.has(String(rule.color ?? rule.customColor)), `${id} ${tile.title}`).toBe(true);
        for (const rule of settings.coloring?.thresholdRules ?? []) expect(statusColours.has(rule.color), `${id} ${tile.title}`).toBe(true);
        if (tile.visualization === 'singleValue' && rules.length > 0) {
          expect(settings.singleValue?.colorThresholdTarget, `${id} ${tile.title}`).toBe('background');
          const icons = (settings.iconRules ?? []).map((rule) => rule.icon);
          expect(icons.length, `${id} ${tile.title}`).toBe(rules.length);
          for (const icon of icons) expect(Object.values(STATUS_ICON), `${id} ${tile.title}`).toContain(icon);
        }
      }
    }
  });

  it('draws only the app’s existing lines — the figure’s own, or the assumptions register’s', () => {
    expect(REVIEW_LINES.failure).toEqual({ good: assumed('services.failure.good'), bad: assumed('services.failure.attention') });
    expect(REVIEW_LINES.latency).toEqual({ good: assumed('services.latency.good'), bad: assumed('services.latency.attention') });
    expect(REVIEW_LINES.capacity).toEqual({ good: assumed('capacity.pressured'), bad: assumed('capacity.saturated') });
    const known = new Set<number>([
      ...Object.values(REVIEW_LINES).flatMap((line) => [line.good, line.bad]),
      REVIEW_LINES.latency.good * 1000,
      REVIEW_LINES.latency.bad * 1000,
    ]);
    for (const { id, blueprint, doc } of docs) {
      for (const plan of shownPlans(blueprint)) {
        const tile = tileOf(doc, plan.key);
        if (tile === undefined) continue;
        const own = new Set<number>(plan.singleValue === undefined ? [] : [plan.singleValue.good ?? NaN, plan.singleValue.bad ?? NaN]);
        const rules = (tile.visualizationSettings.coloring?.colorRules ?? []) as { value?: unknown }[];
        const values = [
          ...(plan.visualization === 'honeycomb' ? [] : rules.map((rule) => rule.value)),
          ...(tile.visualizationSettings.coloring?.thresholdRules ?? []).flatMap((rule) => [rule.value, rule.min, rule.max]),
          ...(tile.visualizationSettings.iconRules ?? []).map((rule) => rule.value),
        ].filter((value): value is number => typeof value === 'number');
        for (const value of values) expect(own.has(value) || known.has(value), `${id} ${plan.key}: ${value}`).toBe(true);
      }
    }
  });

  it('says in the description which lines colour the tile', () => {
    const doc = buildDashboard(SPECIALTY_BLUEPRINTS.overview, words());
    expect(tileOf(doc, 'sre.successPct')?.description).toBe('higher:99%:95%:two');
    expect(tileOf(doc, 'p90')?.description).toBe('lower:1000 ms:3000 ms:two');
    expect(tileOf(doc, 'serviceFailureRate')?.description).toBe('lower:1%:5%:two');
    expect(tileOf(doc, 'secCritical')?.description).toBe('lower:1:1:one');
    expect(tileOf(doc, 'hosts')?.description).toBeUndefined();
    // Without the words, no description at all (never a sentence the app did not translate).
    const bare = buildDashboard(SPECIALTY_BLUEPRINTS.overview, words({ lineNote: undefined }));
    expect(dataTiles(bare).some((tile) => tile.description !== undefined)).toBe(false);
  });
});

describe('the queries (3.9.5)', () => {
  it('stay exactly as before — the catalog entry or the validated query, with its tail', () => {
    const validated = new Set<string>([...Object.values(VALIDATED_DQL).map((entry) => entry.dql), ...Object.values(DQL)]);
    for (const { id, blueprint, doc } of docs) {
      const tiles = dataTiles(doc);
      for (const plan of shownPlans(blueprint)) {
        if (plan.dql !== undefined) expect(validated.has(plan.dql), `${id} ${plan.key}`).toBe(true);
        const tile = tiles.find((candidate) => candidate.title === plan.key);
        expect(tile, `${id} ${plan.key}`).toBeDefined();
        expect(tile?.query, `${id} ${plan.key}`).toBe(expectedQuery(plan));
      }
      // One data tile per plan: the banners added none.
      expect(tiles.length, id).toBe(shownPlans(blueprint).length);
    }
  });
});

describe('one dashboard, its JSON (3.9.5)', () => {
  const infra = buildDashboard(SPECIALTY_BLUEPRINTS.infra, words());
  const sre = buildDashboard(SPECIALTY_BLUEPRINTS.sre, words());
  const experience = buildDashboard(SPECIALTY_BLUEPRINTS.experience, words());
  const logs = buildDashboard(SPECIALTY_BLUEPRINTS.logs, words());

  it('is version 22', () => {
    expect(DASHBOARD_VERSION).toBe(22);
    expect(infra.version).toBe(22);
  });

  it('colours a table’s cells from attention on, the ideal cells left plain', () => {
    expect(tileOf(infra, 'cpuTable')?.visualizationSettings.coloring?.colorRules).toEqual([
      { value: 75, comparator: '≥', field: 'usage', colorMode: 'custom-color', customColor: STATUS_COLOUR.warning, metadata: { applyTo: 'cell', fields: ['usage'] } },
      { value: 90, comparator: '≥', field: 'usage', colorMode: 'custom-color', customColor: STATUS_COLOUR.critical, metadata: { applyTo: 'cell', fields: ['usage'] } },
    ]);
    // The services ranking reads its response time in µs: the 300 ms and 1 s lines become 300,000 and 1,000,000.
    const ranking = tileOf(sre, 'svcRanking')?.visualizationSettings;
    expect((ranking?.coloring?.colorRules as { field: string; value: number }[]).map((rule) => [rule.field, rule.value])).toEqual([
      ['failureRatePct', 1],
      ['failureRatePct', 5],
      ['avgResponseTimeUs', 300_000],
      ['avgResponseTimeUs', 1_000_000],
    ]);
    expect(ranking?.unitsOverrides?.find((unit) => unit.identifier === 'avgResponseTimeUs')).toMatchObject({ unitCategory: 'time', baseUnit: 'microsecond' });
  });

  it('draws a chart’s lines (two lines) or bands (three ranges)', () => {
    // 3.9.18: on SRE the mean response time became a band (median within p10–p90); the Experience dashboard keeps the mean and its lines.
    const response = tileOf(experience, 'responseTime')?.visualizationSettings.coloring?.thresholdRules;
    expect(response?.map((rule) => [rule.mode, rule.value, rule.label])).toEqual([
      ['line', 300, 'Attention'],
      ['line', 1000, 'Critical'],
    ]);
    const failure = tileOf(sre, 'serviceFailureRate')?.visualizationSettings.coloring?.thresholdRules;
    expect(failure?.map((rule) => [rule.mode, rule.min, rule.max, rule.color])).toEqual([
      ['range', null, 1, STATUS_COLOUR.ideal],
      ['range', 1, 5, STATUS_COLOUR.warning],
      ['range', 5, null, STATUS_COLOUR.critical],
    ]);
  });

  it('gives a figure its status icons, a neutral count its own icon and the units the platform knows', () => {
    const p90 = tileOf(sre, 'p90')?.visualizationSettings;
    expect(p90?.iconRules).toEqual([
      { icon: 'SuccessIcon', field: 'p90Ms', comparator: '<', value: 1000 },
      { icon: 'WarningIcon', field: 'p90Ms', comparator: '≥', value: 1000 },
      { icon: 'CriticalIcon', field: 'p90Ms', comparator: '≥', value: 3000 },
    ]);
    expect(p90?.unitsOverrides).toEqual([
      { identifier: 'p90Ms', unitCategory: 'time', baseUnit: 'millisecond', displayUnit: null, decimals: 0, suffix: '', delimiter: true, cascade: null, added: UNITS_ADDED },
    ]);
    const hosts = tileOf(infra, 'hosts')?.visualizationSettings;
    expect(hosts?.iconRules).toEqual([{ icon: 'HostsIcon', field: 'hosts', comparator: '= *value*', value: '' }]);
    expect(hosts?.coloring).toBeUndefined();
    expect(hosts?.singleValue?.colorThresholdTarget).toBeUndefined();
    // Every icon the dashboards name is a Strato icon.
    const named = [...Object.values(NEUTRAL_ICON), ...Object.values(STATUS_ICON)];
    for (const icon of named) expect(Icons, icon).toHaveProperty(icon);
  });

  it('shows the sessions against the week before the query already reads, and the donuts’ total (a sample only as shares)', () => {
    expect(tileOf(experience, 'exp.sessionsTotal')?.visualizationSettings.singleValue?.trend).toEqual({ isVisible: true, trendField: 'prevSessions', trendType: 'custom' });
    expect(VALIDATED_DQL.expPulse.dql).toContain('prevSessions');
    expect(tileOf(infra, 'monitoringTypes')?.visualizationSettings.chartSettings).toEqual({ circleChartSettings: { showTotalValue: true, totalValueLabel: 'Total' } });
    expect(tileOf(logs, 'logLevels')?.visualizationSettings.chartSettings).toEqual({ circleChartSettings: { valueType: 'relative' } });
  });
});

describe('the Builder (3.9.5)', () => {
  it('rebuilds the document on "Update", so a dashboard already created takes the new look', () => {
    const card = read('features/dashboard/SpecialtyDashboards.tsx');
    expect(card).toMatch(/updatePocDashboard\(existing\.id, content\(\),/);
    expect(card.match(/\.\.\.look,/g)).toHaveLength(2);
    expect(read('features/dashboard/PocDashboardSection.tsx')).toContain('...look,');
  });

  it('speaks the look’s words in the three languages', () => {
    for (const [key, entry] of Object.entries(v395cStrings)) {
      expect(entry.en, key).toBeTruthy();
      expect(entry['pt-BR'], key).toBeTruthy();
      expect(entry.es, key).toBeTruthy();
    }
    expect(v395cStrings['dash.look.line.lower']['pt-BR']).toContain('linhas de revisão do app');
  });
});
