import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, renderHook } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { WHATS_NEW } from '../components/HelpPanels';
import { StudioProvider } from '../config/StudioContext';
import { useDashboardLookWords } from '../features/dashboard/dashboardLogo';
import { guardianSpecs } from '../features/builder/pocGuardians';
import { platformWords } from '../features/builder/pocSettings';
import { SPECIALTY_BLUEPRINTS, VALIDATED_DQL } from '../features/dashboard/blueprints';
import {
  CAPACITY_ROWS,
  WEEKDAY_CHAIN,
  buildDashboard,
  localizeWeekdays,
  querySource,
  sloRows,
  type DashboardDocument,
  type DashboardEvidence,
  type DashboardWords,
} from '../features/dashboard/pocDashboard';
import { day0Rows, nothingMonitoredAtDay0 } from '../features/executive/Day0VsToday';
import { ALL_KEYS, entryFor } from '../i18n/strings';
import { technologyFamilies, topTechnology, toTechnologyRows } from '../models/technologies';
import { useQuietPlotSvgs } from '../engine/strato/mode';
import { CATALOG, getQuery } from '../queries/catalog';
import { CLASSIC_CONSTRUCT, resetEntityModelForTests, setEntityModel, usesClassicEntityModel } from '../queries/entityModel';

/**
 * 3.9.18 (the owner's order of 2026-12-15: compare the lab with the customer's Smartscape-only tenant, fix what either
 * shows wrong, check the PoC Builder, and take the best of two dashboard skills).
 */

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');

const words = (extra: Partial<DashboardWords> = {}, evidence: ReadonlySet<DashboardEvidence> = new Set(['experience', 'security', 'automation', 'kubernetes', 'synthetic'])): DashboardWords => ({
  title: 'Board — Acme',
  intro: 'Intro',
  objectivesTitle: 'Objectives',
  objectives: [],
  footer: 'Footer',
  sectionTitle: (section, index) => `${index}. ${section}`,
  tileTitle: (key) => key,
  evidence,
  ...extra,
});

const dataTiles = (doc: DashboardDocument) =>
  Object.entries(doc.tiles).flatMap(([id, tile]) => (tile.type === 'data' ? [{ id, tile, layout: doc.layouts[id] }] : []));
const tileOf = (doc: DashboardDocument, title: string) => dataTiles(doc).find((entry) => entry.tile.title === title);

afterEach(() => resetEntityModelForTests());

describe('3.9.18 — a read that joins several measures keeps what one of them lacks', () => {
  // Measured on 2026-12-15: by default `timeseries { a, b }` keeps only the groups present in every aggregation, and an
  // aggregation with no series at all empties the read; `union: true` keeps them (the platform's docs: an outer join).
  const UNION_READS = [
    'log.quality.metric',
    'rca.logs.metric',
    'rum.scorecard',
    'rum.webvitals',
    'poc.daily.rum',
    'k8s.pressure',
    'k8s.pressure.total',
    'k8s.restarts.trend',
    'ev.frontend.summary',
    'ev.frontend.minutes',
    'ev.k8s.capacity',
    'ev.k8s.workloads',
  ] as const;

  it('every read that lost groups, in both entity models, asks for the union', () => {
    for (const id of UNION_READS) {
      expect(getQuery(id, 'classic').dql, id).toMatch(/union: true/);
      expect(getQuery(id, 'smartscape').dql, `${id} (Smartscape)`).toMatch(/union: true/);
      expect(CATALOG[id]?.validation.validatedOn, id).toBe('2026-12-15');
    }
  });

  it('counts with no series read as zero (sparse counts), measures stay null', () => {
    expect(getQuery('rum.scorecard', 'classic').dql).toMatch(/errors = sum\(dt\.frontend\.error\.count, scalar: true, default: 0\)/);
    expect(getQuery('k8s.pressure.total', 'classic').dql).toMatch(/cpuThrottled = sum\(dt\.kubernetes\.container\.cpu_throttled, default: 0\)/);
    // A vital not measured is not a zero.
    expect(getQuery('rum.webvitals', 'classic').dql).not.toMatch(/largest_contentful_paint[^)]*default: 0/);
    // A throttled workload with no limit is listed and ranked by the CPU held back (its share is null).
    expect(getQuery('k8s.pressure', 'classic').dql).toMatch(/\| sort totalOom desc, throttledAvg desc/);
    // The workloads slide keeps memory reservations only.
    expect(getQuery('ev.k8s.workloads', 'classic').dql).toMatch(/\| filter isNotNull\(memReqAvg\)/);
  });

  it('the dashboards and the guardian ask for it too', () => {
    expect(VALIDATED_DQL.expPulse.dql).toMatch(/union: true/);
    expect(VALIDATED_DQL.capK8sIdle.dql).toMatch(/union: true/);
    // 3.9.19: both averages guarded (the review of the internal library's pull request 107).
    expect(VALIDATED_DQL.capK8sIdle.dql).toMatch(/usedMillicores = if\(arraySize\(arrayRemoveNulls\(use\)\) > 0, /);
    const apps = guardianSpecs('apps', { slos: [], serviceIds: [], targets: () => ({ target: 99, warning: 99.5 }) });
    expect(apps.find((spec) => spec.key === 'requestErrors')?.dql).toMatch(/union: true/);
  });
});

describe('3.9.18 — the classic RUM dimension, and its Smartscape form', () => {
  it('an average over a series of nulls is never taken (it is NaN, which passes > 0, sorts first and is not null)', () => {
    const guard = (field: string) => `if(arraySize(arrayRemoveNulls(${field})) > 0, arrayAvg(${field}))`;
    for (const model of ['classic', 'smartscape'] as const) {
      const pressure = getQuery('k8s.pressure', model).dql;
      expect(pressure, model).toContain(`throttledAvg = ${guard('throttled')}`);
      expect(pressure, model).toContain(`limitAvg = ${guard('cpuLimit')}`);
      expect(pressure, model).toMatch(/\| filter totalOom > 0 or throttledAvg > 0\n/);
    }
    const workloads = getQuery('ev.k8s.workloads', 'classic').dql;
    for (const field of ['cpu', 'cpuReq', 'mem', 'memReq']) expect(workloads).toContain(guard(field));
    expect(workloads).toMatch(/\| filter isNotNull\(memReqAvg\)/);
  });

  it('a chart that mounts after its data arrives still hides its own svg from assistive technology', () => {
    // SpectrumSpark, SpectrumArea and StratoSpark return null until their points arrive; the hook ran once, on the empty
    // ref, so the platform's svg stayed an unnamed image (AIOps & RCA, once its sparklines drew again).
    const Plot = ({ points }: { points: number[] }) => {
      const ref = React.useRef<HTMLDivElement>(null);
      useQuietPlotSvgs(ref);
      if (points.length < 2) return null;
      return (
        <div ref={ref} role="img" aria-label="trend">
          <svg data-testid="inner" />
        </div>
      );
    };
    const view = render(<Plot points={[]} />);
    view.rerender(<Plot points={[1, 2, 3]} />);
    expect(view.getByTestId('inner').getAttribute('aria-hidden')).toBe('true');
  });

  it('the RCA trend reads only the problems that began in its window, in both entity models', () => {
    // A problem still updated in the window may have begun weeks before; sorted from the oldest and cut at 8 records,
    // the trend drew the oldest days (21 day buckets on the lab over 7 days).
    for (const model of ['classic', 'smartscape'] as const) {
      const dql = getQuery('rca.trend', model).dql;
      expect(dql, model).toMatch(/\| filter event\.start >= now\(\) - 7d\n\| summarize/);
      expect(dql, model).toMatch(/by:\{ day = bin\(event\.start, 1d\) \}\n\| sort day asc$/);
    }
    expect(getQuery('rca.trend', 'classic').guards?.maxResultRecords).toBe(8);
  });

  it('sees `dt.rum.application.entity` as classic, and maps frontends to themselves on Smartscape', () => {
    expect(CLASSIC_CONSTRUCT.test('by: {dt.rum.application.entity}')).toBe(true);
    expect(usesClassicEntityModel(getQuery('rum.frontend.ids', 'classic').dql)).toBe(true);
    const twin = getQuery('rum.frontend.ids', 'smartscape').dql;
    expect(usesClassicEntityModel(twin)).toBe(false);
    expect(twin).toMatch(/applicationId = toString\(dt\.smartscape\.frontend\), frontendId = toString\(dt\.smartscape\.frontend\)/);
  });
});

describe('3.9.18 — what the pages showed wrong', () => {
  it('"Most deployed" and the families leave out the processes with no technology', () => {
    const rows = toTechnologyRows([
      { softwareTechnologies: null, instances: 40 },
      { softwareTechnologies: 'type:JAVA,edition:Adoptium,version:21.0.8', instances: 20 },
      { softwareTechnologies: 'type:NODE_JS,edition:null,version:20.1.0', instances: 5 },
    ]);
    expect(topTechnology(rows)?.technology).toBe('JAVA');
    expect(technologyFamilies(rows)).toBe(2);
  });

  it('Day 0 with nothing monitored yet keeps the counts and leaves the problems out', () => {
    const zero = [
      { category: 'Hosts', value: 0 },
      { category: 'Services', value: 0 },
      { category: 'Process instances', value: 0 },
    ];
    const now = [
      { category: 'Hosts', value: 4 },
      { category: 'Services', value: 50 },
      { category: 'Process instances', value: 30 },
    ];
    expect(nothingMonitoredAtDay0(zero, now)).toBe(true);
    expect(nothingMonitoredAtDay0(now, now)).toBe(false);
    const rows = day0Rows(zero, now, [], '2026-10-01', new Date('2026-11-15T12:00:00Z'));
    expect(rows.map((row) => row.key)).toEqual(['hosts', 'services', 'processes']);
  });

  it('a page opened from the menu starts at its top; a redirect does not move it', () => {
    const app = read('App.tsx');
    expect(app).toMatch(/if \(navigationType === NavigationType\.Push\) scrollToTop\(target\.current\);/);
    expect(app).toMatch(/if \(navigationType === NavigationType\.Replace\) return;/);
  });

  it('the log read by namespace waits for an incident that names one', () => {
    expect(read('hooks/useMetricFirst.ts')).toMatch(/const useReserve = withNamespaces && \(/);
    expect(read('pages/ProblemsRca.tsx')).toMatch(/useRcaLogs\(scope, incidentNamespaces\)/);
  });

  it('Kubernetes with no cluster reads "no telemetry", not a measured zero', () => {
    const page = read('pages/KubernetesAndContainers.tsx');
    expect(page).toMatch(/const noCluster = clusters\.outcome === 'empty';/);
    expect(page).not.toMatch(/fact: factFrom\(pressureTotals, pressureTotals\.outcome === 'ok' \? oomKills : null\)/);
  });

  it('the Synthetic kits say, in the platform’s words, when the environment does not offer their API', async () => {
    const kits = read('features/builder/PocAutomationKits.tsx');
    expect(kits).toMatch(/setLocationsRefused\(said\)/);
    expect(kits).toMatch(/builder\.mon\.apiUnavailable/);
    // The classic synthetic API's answer on a newer environment (a 404), as the client hands it over: parsed or not.
    const said = 'REST endpoint is not available for this environment';
    const answer = { error: { code: 404, message: said } };
    expect(await platformWords({ body: answer })).toBe(said);
    expect(await platformWords({ response: { body: () => Promise.resolve(answer) } })).toBe(said);
    expect(await platformWords(new Error('offline'))).toBe('');
  });

  it('an SLO on workloads where no cluster reports says it measures nothing; the guardian leaves it out', () => {
    expect(read('features/builder/PocAutomationKits.tsx')).toMatch(/builder\.slo\.nothingToMeasure/);
    expect(read('features/builder/GuardianKit.tsx')).toMatch(/!\(noKubernetes && slo\.kind === 'k8sRestarts'\)/);
  });
});

describe('3.9.18 — the Smart Dashboards', () => {
  it('SLO rows are balanced and fill the width', () => {
    expect(sloRows(1)).toEqual([[0, 1]]);
    expect(sloRows(4)).toEqual([[0, 2], [2, 2]]);
    expect(sloRows(5)).toEqual([[0, 3], [3, 2]]);
    expect(sloRows(7)).toEqual([[0, 3], [3, 2], [5, 2]]);
  });

  it('the success share carries its own line (a sparkline)', () => {
    const doc = buildDashboard(SPECIALTY_BLUEPRINTS.sre, words(), 'classic');
    const tile = tileOf(doc, 'sre.successPct');
    expect(tile?.tile.visualizationSettings.singleValue?.sparklineSettings).toEqual({ isVisible: true, record: 'success', variant: 'area' });
    expect(tile?.tile.query).toMatch(/fieldsKeep timeframe, interval, successPct, success/);
  });

  it('the services as points, the users on a map, the problems on a heat map', () => {
    const sre = buildDashboard(SPECIALTY_BLUEPRINTS.sre, words(), 'classic');
    const scatter = tileOf(sre, 'sre.servicesScatter');
    expect(scatter?.tile.visualization).toBe('scatterplot');
    expect(scatter?.tile.visualizationSettings.dataMapping).toEqual({ xAxis: 'failureRatePct', yAxis: 'avgResponseMs', displayedFields: ['name'] });
    const experience = buildDashboard(SPECIALTY_BLUEPRINTS.experience, words(), 'classic');
    expect(tileOf(experience, 'exp.countries')?.tile.visualization).toBe('choropleth');
    const aiops = buildDashboard(SPECIALTY_BLUEPRINTS.aiops, words(), 'classic');
    const heat = tileOf(aiops, 'aiops.heatmap');
    expect(heat?.tile.visualization).toBe('heatmap');
    expect(heat?.layout?.w).toBe(24);
    // On a Smartscape-only environment the scatter reads the ranking's Smartscape form.
    const smart = buildDashboard(SPECIALTY_BLUEPRINTS.sre, words(), 'smartscape');
    expect(usesClassicEntityModel(tileOf(smart, 'sre.servicesScatter')?.tile.query ?? '')).toBe(false);
  });

  it('the weekday names follow the dashboard’s language', () => {
    expect(VALIDATED_DQL.aiopsWeekday.dql).toContain(WEEKDAY_CHAIN);
    expect(VALIDATED_DQL.problemsHeatmap.dql).toContain(WEEKDAY_CHAIN);
    const pt = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
    expect(localizeWeekdays(VALIDATED_DQL.problemsHeatmap.dql, pt)).toContain('if(weekday == 1, "Seg", else: ');
    expect(localizeWeekdays(VALIDATED_DQL.problemsHeatmap.dql, pt)).not.toContain('"Mon"');
    const aiops = buildDashboard(SPECIALTY_BLUEPRINTS.aiops, words({ weekdays: pt }), 'classic');
    expect(tileOf(aiops, 'aiops.weekday')?.tile.query).toContain('"Dom"');
  });

  it('one unit per bar chart', () => {
    const infra = buildDashboard(SPECIALTY_BLUEPRINTS.infra, words(), 'classic');
    expect(tileOf(infra, 'infra.cloudHosts')?.tile.query).toMatch(/\| fields cloudType, hosts$/);
    expect(tileOf(infra, 'infra.hostsByOs')?.tile.query).toMatch(/summarize hosts = sum\(hosts\), by: \{osType\}/);
    // One row per capacity class, named in the dashboard's language (the app's own words for the classes).
    const capacity = tileOf(infra, 'infra.capacityClasses')?.tile.query ?? '';
    expect(capacity).toContain(CAPACITY_ROWS);
    expect(capacity).toMatch(/\| expand classes\n\| fields capacity = classes\[name\], hosts = classes\[hosts\]$/);
    const pt = buildDashboard(SPECIALTY_BLUEPRINTS.infra, words({ capacityClasses: ['No limite', 'Sob pressão', 'Bem dimensionado', 'Espaço a recuperar', 'Não medido'] }), 'classic');
    const ptCapacity = tileOf(pt, 'infra.capacityClasses')?.tile.query ?? '';
    expect(ptCapacity).toContain('record(name = "Sob pressão", hosts = pressured)');
    expect(ptCapacity).not.toContain('Under pressure');
    // The hour of the day is a label, so the hour is never drawn as a second bar beside the count.
    const sre = buildDashboard(SPECIALTY_BLUEPRINTS.sre, words(), 'classic');
    expect(tileOf(sre, 'sre.problemsByHour')?.tile.query).toMatch(/hour = concat\(formatTimestamp\(event\.start, format: "HH", timezone: "UTC"\), ":00"\)/);
    expect(tileOf(sre, 'sre.problemsByHour')?.tile.query).not.toContain('getHour');
    // The databases' failure ranking: the rate alone, over 100 calls (a database with one failed call led it at 100 %).
    const database = buildDashboard(SPECIALTY_BLUEPRINTS.database, words(), 'classic');
    const failures = tileOf(database, 'db.failuresTop')?.tile.query ?? '';
    expect(failures).toMatch(/\| filter calls >= 100\n/);
    expect(failures).toMatch(/\| fields database, failurePct$/);
  });

  it('the look the skills taught: compact tables without ids, problems by status, figures alike, units, axes', () => {
    const sre = buildDashboard(SPECIALTY_BLUEPRINTS.sre, words(), 'classic');
    const settings = (doc: DashboardDocument, key: string) => (tileOf(doc, key)?.tile.visualizationSettings ?? {}) as Record<string, unknown>;
    // Every table condensed; the entity ids kept for the query but not shown.
    for (const id of Object.keys(SPECIALTY_BLUEPRINTS) as (keyof typeof SPECIALTY_BLUEPRINTS)[]) {
      for (const { tile } of dataTiles(buildDashboard(SPECIALTY_BLUEPRINTS[id], words(), 'classic'))) {
        if (tile.visualization === 'table') expect((tile.visualizationSettings.table as { rowDensity?: string } | undefined)?.rowDensity, `${id} ${tile.title}`).toBe('condensed');
      }
    }
    expect(settings(sre, 'svcRanking').table).toEqual({ rowDensity: 'condensed', enableSparklines: false, hiddenColumns: [['serviceId']] });
    const experience = buildDashboard(SPECIALTY_BLUEPRINTS.experience, words(), 'classic');
    expect((settings(experience, 'exp.appFlow').table as { hiddenColumns: string[][] }).hiddenColumns).toEqual([['frontendId'], ['entry'], ['hop']]);
    const infra = buildDashboard(SPECIALTY_BLUEPRINTS.infra, words(), 'classic');
    expect(tileOf(infra, 'infra.capacity')?.tile.query).toMatch(/\| fields host = name, avgCpuPct, [^\n]*$/);
    // Problems by category: one bar each, closed and open stacked in it.
    const aiops = buildDashboard(SPECIALTY_BLUEPRINTS.aiops, words(), 'classic');
    for (const [doc, key] of [[sre, 'problemMix'], [aiops, 'aiops.byCategory']] as const) {
      expect(settings(doc, key).chartSettings).toEqual({
        categoricalBarChartSettings: { categoryAxis: ['event.category'], valueAxis: ['problems'], layout: 'horizontal', groupMode: 'stacked', subcategory: 'event.status' },
      });
    }
    // The most frequent pattern stays a plain count, as its neighbours: with its name beside it the Dashboards app drew the
    // number smaller than theirs (seen on the lab). The name leads the recurring-problems table right below.
    const pattern = tileOf(sre, 'sre.worstPattern')?.tile;
    expect(pattern?.visualizationSettings.singleValue).toMatchObject({ labelMode: 'none', recordField: 'worst' });
    expect(VALIDATED_DQL).not.toHaveProperty('worstPattern');
    // Minutes and hours as plain numbers with their suffix.
    expect(settings(aiops, 'aiops.mttrMin').unitsOverrides).toEqual([expect.objectContaining({ identifier: 'mttrMin', unitCategory: 'unspecified', baseUnit: 'none', decimals: 0, suffix: ' min' })]);
    // Never on a chart's axis, which cut it to "300 …" (seen on the lab): there the tile's title carries the unit.
    expect(settings(aiops, 'aiops.mttrTrend').unitsOverrides).toBeUndefined();
    // A share of capacity on 0–100 %; every line smooth.
    expect(settings(infra, 'infra.cpuTop').chartSettings).toEqual({ curve: 'smooth', leftYAxisSettings: { min: { mode: 'custom', value: 0 }, max: { mode: 'custom', value: 100 } } });
    expect(settings(sre, 'serviceFailureRate').chartSettings).toEqual({ curve: 'smooth' });
    for (const { tile } of dataTiles(infra)) {
      if (tile.visualization === 'lineChart' || tile.visualization === 'areaChart') expect((tile.visualizationSettings.chartSettings as { curve?: string }).curve, tile.title).toBe('smooth');
    }
  });

  it('the response time as a band, the time to close as a histogram, each database through its callers', () => {
    const sre = buildDashboard(SPECIALTY_BLUEPRINTS.sre, words(), 'classic');
    const band = tileOf(sre, 'responseBand');
    expect(band?.tile.visualization).toBe('bandChart');
    expect(band?.tile.visualizationSettings).toMatchObject({ chartSettings: { bandChartSettings: { lower: 'p10Ms', upper: 'p90Ms' } }, dataMapping: { min: 'p10Ms', max: 'p90Ms' } });
    expect(band?.layout).toMatchObject({ w: 12, h: 5 });
    expect(tileOf(sre, 'responseTime')).toBeUndefined();
    // The Experience dashboard keeps the mean response time with its review lines.
    expect(tileOf(buildDashboard(SPECIALTY_BLUEPRINTS.experience, words(), 'classic'), 'responseTime')?.tile.visualization).toBe('lineChart');
    const aiops = buildDashboard(SPECIALTY_BLUEPRINTS.aiops, words(), 'classic');
    const histogram = tileOf(aiops, 'aiops.toClose');
    expect(histogram?.tile.visualization).toBe('histogram');
    expect(histogram?.tile.query).toContain('by: {bucket = range(minutes, 30)}');
    expect(histogram?.tile.query).not.toMatch(/\|\s*limit\b/);
    // A row of its own before the heat map, which keeps the whole width (at half width its labels were cut); the MTTR per
    // day pairs with the weekday table.
    const heat = tileOf(aiops, 'aiops.heatmap');
    expect(histogram?.layout).toMatchObject({ x: 0, w: 24, h: 5 });
    expect(heat?.layout).toMatchObject({ x: 0, w: 24, y: (histogram?.layout?.y ?? 0) + 5 });
    expect(tileOf(aiops, 'aiops.weekday')?.layout).toMatchObject({ x: 12, w: 12, y: tileOf(aiops, 'aiops.mttrTrend')?.layout?.y });
    expect(histogram?.tile.visualizationSettings.histogram).toMatchObject({ dataMappings: [{ rangeAxis: 'bucket', valueAxis: 'problems' }], yAxis: { scale: 'log' } });
    const database = buildDashboard(SPECIALTY_BLUEPRINTS.database, words(), 'classic');
    const byCalls = tileOf(database, 'db.byCalls');
    // No count: the callers' metrics count a query once per caller.
    expect(byCalls?.tile.query).toContain('| fields database, vendor = db.system, meanMs, failurePct\n');
    expect(byCalls?.tile.query).toContain('| filter calls >= 100');
    expect(byCalls?.layout).toMatchObject({ x: 0, w: 24 });
    // None reads an entity: on a Smartscape-only environment the same text, and the database section is drawn there.
    for (const [id, key] of [['sre', 'responseBand'], ['aiops', 'aiops.toClose'], ['database', 'db.byCalls']] as const) {
      const smart = tileOf(buildDashboard(SPECIALTY_BLUEPRINTS[id], words(), 'smartscape'), key);
      expect(smart?.tile.query, key).toBe(tileOf(buildDashboard(SPECIALTY_BLUEPRINTS[id], words(), 'classic'), key)?.tile.query);
      expect(usesClassicEntityModel(smart?.tile.query ?? ''), key).toBe(false);
    }
  });

  it('the footer says which sections were left out, and why', () => {
    const leftOut = (kind: 'evidence' | 'model', sections: readonly string[]) => `[${kind}: ${sections.join(', ')}]`;
    const footerOf = (doc: DashboardDocument) =>
      Object.values(doc.tiles).flatMap((tile) => (tile.type === 'markdown' && tile.content.includes('📌') ? [tile.content] : []))[0] ?? '';
    const noRum = buildDashboard(SPECIALTY_BLUEPRINTS.experience, words({ leftOut }, new Set(['security', 'automation', 'kubernetes', 'synthetic'])), 'classic');
    expect(footerOf(noRum)).toMatch(/\[evidence: pulse, audience, health, journeys/);
    const everything = buildDashboard(SPECIALTY_BLUEPRINTS.experience, words({ leftOut }), 'classic');
    expect(footerOf(everything)).not.toContain('[evidence');
    // On a Smartscape-only environment the database dashboard keeps its counts and names the sections it left out.
    const database = buildDashboard(SPECIALTY_BLUEPRINTS.database, words({ leftOut }), 'smartscape');
    expect(footerOf(database)).toMatch(/\[model: [^\]]+\]/);
    // One section in the singular, several in the plural, naming the PoC Builder's own update button.
    const { result } = renderHook(() => useDashboardLookWords(), { wrapper: ({ children }) => <StudioProvider>{children}</StudioProvider> });
    expect(result.current.leftOut?.('evidence', ['Kubernetes'])).toBe('This dashboard can also show: Kubernetes. Once this environment has that data, the section comes in when the dashboard is updated.');
    expect(result.current.leftOut?.('evidence', ['A', 'B'])).toMatch(/^This dashboard can also show: A, B\. .* these sections come in when the dashboard is updated\.$/);
    expect(result.current.leftOut?.('model', ['A'])).toBe("This dashboard follows this environment's Smartscape entity model. The section A uses the classic entity model and appears on environments that have it.");
    expect(result.current.leftOut?.('model', ['A', 'B'])).toMatch(/The sections A, B use the classic entity model and appear on environments that have it\.$/);
    expect(entryFor('dash.leftOut.evidence.one')['pt-BR']).toMatch(/^Também pode entrar neste dashboard: \{sections\}\. .* a seção entra quando o dashboard for atualizado\.$/);
    expect(entryFor('dash.leftOut.evidence')['pt-BR']).toMatch(/^Também podem entrar neste dashboard: \{sections\}\. .* as seções entram quando o dashboard for atualizado\.$/);
    // The owner (2026-12-16): never words a customer could read as a capability not monitored, nor a button of an app the
    // customer does not open (the footer is read in the Dashboards app).
    for (const key of ['dash.leftOut.evidence', 'dash.leftOut.evidence.one', 'dash.leftOut.model', 'dash.leftOut.model.one'] as const) {
      expect(entryFor(key)['pt-BR']).not.toMatch(/de fora|\bnão\b|ainda não|PoC Automation/i);
      expect(entryFor(key).en).not.toMatch(/left out|\bnot\b|PoC Automation/i);
    }
  });

  it('every data tile says where its figures come from', () => {
    expect(querySource('timeseries a = sum(x)')).toBe('metrics');
    expect(querySource('fetch logs, samplingRatio: 100\n| summarize n = count()')).toBe('logsSample');
    expect(querySource('smartscapeNodes HOST')).toBe('entities');
    expect(querySource('fetch dt.davis.problems')).toBe('problems');
    const doc = buildDashboard(SPECIALTY_BLUEPRINTS.overview, words({ sourceNote: (source) => `[${source}]` }), 'classic');
    for (const { tile } of dataTiles(doc)) expect(tile.description ?? '', tile.title).toMatch(/\[(metrics|entities|logsSample|logs|problems|events|security|spans|system)\]/);
  });

  it('the new keys and What’s new, in three languages', () => {
    for (const key of [
      'exec.d0.nothingYet',
      'builder.mon.apiUnavailable',
      'builder.slo.nothingToMeasure',
      'dash.weekdays',
      'dash2.tile.sre.servicesScatter',
      'dash2.tile.exp.countries',
      'dash2.tile.aiops.heatmap',
      'dash2.tile.infra.hostsByOs',
      'help.whatsNew.i146',
    ] as const) {
      expect(ALL_KEYS).toContain(key);
      const entry = entryFor(key);
      expect(entry.en, key).not.toBe('');
      expect(entry['pt-BR'], key).not.toBe('');
      expect(entry.es, key).toBeTruthy();
    }
    expect(entryFor('dash.weekdays').es?.split(',')).toHaveLength(7);
    expect(WHATS_NEW[2]).toEqual({ key: 'help.whatsNew.i146', published: '2026-12-16' }); // 3.9.20 opens it now
  });
});

describe('3.9.18 — the entity model still decides the forms', () => {
  it('a Smartscape-only session hands out the twins of the new reads', () => {
    setEntityModel('smartscape', 'probe');
    expect(getQuery('rum.frontend.ids').dql).toMatch(/dt\.smartscape\.frontend/);
  });
});
