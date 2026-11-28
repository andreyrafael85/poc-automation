import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { WHATS_NEW } from '../components/HelpPanels';
import { RETIRED_SPECIALTY_IDS, SPECIALTY_BLUEPRINTS, SPECIALTY_IDS, VALIDATED_DQL } from '../features/dashboard/blueprints';
import { textFor, translate } from '../i18n/strings';
import { parsePocPlan, SPECIALTY_DASHBOARD_IDS } from '../models/pocPlan';
import { pocRoad, roadCandidates, ROAD_BACKUPS, ROAD_MAX, ROAD_WEIGHT, type RoadInput } from '../models/pocRoad';
import type { ProblemDay } from '../models/pocBaseline';

/**
 * 3.8.6 — the fix of 3.8.5 (the owner's validation of 3.8.5 and his approval of the v8.7 proposal): the PoC Builder and
 * Settings with one side menu, the road of the PoC (at most ten milestones, chosen by weight, with backups), the Cloud
 * dashboard in place of "Capacity and efficiency", the app's expected cost on Licensing → App consumption, and the shorter
 * credit line.
 */

const root = (() => {
  let dir = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    try {
      readFileSync(join(dir, 'app.config.json'));
      return dir;
    } catch {
      dir = join(dir, '..');
    }
  }
  return process.cwd();
})();
const source = (file: string) => readFileSync(join(root, file), 'utf8');

const DAY = 86_400_000;
const START = '2026-08-26';
const start = Date.parse(`${START}T00:00:00.000Z`);
const NOW = new Date(start + 20 * DAY + 12 * 3_600_000); // day 21, midday

/** 21 days read: day 1 with a root cause, a peak on day 3, falling afterwards. */
function days(closedPerDay: number): ProblemDay[] {
  return Array.from({ length: 21 }, (_, index) => ({
    day: start + index * DAY,
    opened: index === 2 ? 656 : 600 - index * 8,
    closed: closedPerDay,
    closedNs: closedPerDay * (index === 16 ? 30 : 120) * 60e9,
    rootCaused: index === 0 ? 2 : index === 9 ? 6 : 0,
  }));
}

function series(name: string, values: number[]) {
  return {
    timeframe: { start: new Date(start).toISOString(), end: new Date(start + values.length * DAY).toISOString() },
    interval: String(DAY * 1_000_000),
    [name]: values,
  };
}

const builtPlan = parsePocPlan({
  specialtyDashboards: { overview: { id: 'd1', name: 'Overview', createdAt: new Date(start + 7 * DAY).toISOString(), shared: true } },
  slos: [{ id: 's1', name: 'Availability', createdAt: new Date(start + 9 * DAY).toISOString(), shared: true, kind: 'availability', serviceId: 'SERVICE-1' }],
});

const input = (overrides: Partial<RoadInput>): RoadInput => ({
  startDate: START,
  endDate: '2026-09-25',
  days: days(40),
  signals: [],
  rum: [],
  pocPlan: parsePocPlan(null),
  now: NOW,
  ...overrides,
});

describe('the road of the PoC', () => {
  it('opens on the kick-off, closes on the planned end, keeps today before it and never passes ten', () => {
    const road = pocRoad(input({ pocPlan: builtPlan }));
    expect(road.events.length).toBeLessThanOrEqual(ROAD_MAX);
    expect(road.events[0]?.kind).toBe('kickoff');
    expect(road.events.at(-1)?.kind).toBe('end');
    expect(road.events.at(-2)?.kind).toBe('today');
    expect(road.todayN).toBe(21);
    expect(road.total).toBe(31);
    // What the PoC Builder created enters, below the road.
    const built = road.events.filter((event) => event.built).map((event) => event.kind);
    expect(built).toEqual(expect.arrayContaining(['dashboards', 'slos']));
  });

  it('fills the road from what was measured when nothing was created, and keeps the rest as backups', () => {
    // 60 problems resolved a day: 1,000 is crossed on day 17.
    const road = pocRoad(input({ days: days(60) }));
    const kinds = road.events.map((event) => event.kind);
    expect(kinds).toEqual(expect.arrayContaining(['firstRoot', 'closed100', 'closed1000', 'peak']));
    expect(road.events.some((event) => event.built)).toBe(false);
    expect(road.events.length).toBe(ROAD_MAX);
    // The owner: the problems-resolved marks are 100 and 1,000; 10,000 is a backup.
    expect(ROAD_WEIGHT.closed100).toBe(60);
    expect(ROAD_WEIGHT.closed1000).toBe(60);
    expect(ROAD_BACKUPS).toContain('closed10000');
    expect(ROAD_BACKUPS.length).toBeGreaterThanOrEqual(5);
    for (const kind of ROAD_BACKUPS) expect(ROAD_WEIGHT[kind as keyof typeof ROAD_WEIGHT]).toBe(30);
  });

  it('puts at most two milestones on one day and dates every one from a read', () => {
    const road = pocRoad(input({ pocPlan: builtPlan }));
    const perDay = new Map<number, number>();
    for (const event of road.events) perDay.set(event.day, (perDay.get(event.day) ?? 0) + 1);
    expect(Math.max(...perDay.values())).toBeLessThanOrEqual(2);
    for (const event of roadCandidates(input({ pocPlan: builtPlan }))) {
      expect(event.day).toBeGreaterThanOrEqual(start);
      expect(event.day).toBeLessThanOrEqual(start + 20 * DAY);
    }
  });

  it('reads automation, logs and real users from the daily series, and leaves out a workflow already running on day one', () => {
    const fresh = roadCandidates(input({ signals: [{ ...series('succeeded', [0, 0, 0, 2, 1]), ...series('executions', [0, 0, 0, 4, 9]), ...series('logBytes', [0, 5e9, 6e9, 6e9, 6e9]) }], rum: [series('actions', [0, 120, 300, 280, 260])] }));
    expect(fresh.find((event) => event.kind === 'firstAutomation')?.day).toBe(start + 3 * DAY);
    expect(fresh.find((event) => event.kind === 'rum')?.day).toBe(start + DAY);
    expect(fresh.find((event) => event.kind === 'logs')?.day).toBe(start + DAY);
    const running = roadCandidates(input({ signals: [series('succeeded', [3, 2, 4])] }));
    expect(running.some((event) => event.kind === 'firstAutomation')).toBe(false);
  });

  it('ends the road at the end once it has passed, without "today"', () => {
    const road = pocRoad(input({ endDate: '2026-09-10' }));
    expect(road.events.at(-1)?.kind).toBe('end');
    expect(road.events.some((event) => event.kind === 'today')).toBe(false);
  });

  it('replaces the line with dots on the PoC timeline', () => {
    const page = source('ui/app/pages/PocTimeline.tsx');
    expect(page).toContain('<PocRoad');
    expect(page).not.toContain('<PocTrack');
    expect(source('ui/app/features/timeline/road.css')).not.toMatch(/gradient/);
  });
});

describe('the PoC Builder and Settings with one side menu (v8.7)', () => {
  it('finds the kits by the Dynatrace feature, with the platform icons', () => {
    const builder = source('ui/app/pages/PocBuilder.tsx');
    expect(builder).toContain('data-testid={`builder-feature-${item}`}');
    for (const icon of ['ChartCollectionIcon', 'DocumentStackIcon', 'ServiceLevelObjectivesIcon', 'AutomationsSignetIcon', 'SyntheticMonitoringSignetIcon', 'DynatraceIntelligenceSignetIcon', 'SiteReliabilitySignetIcon', 'FlowIcon', 'ListIcon']) {
      expect(builder).toContain(icon);
    }
    expect(builder).not.toContain('pvs-v7-missions');
  });

  it('opens the Settings step beside the menu, in a panel with the previous step, save and save-and-next', () => {
    const settings = source('ui/app/pages/Settings.tsx');
    expect(settings).toContain('className="pvs-v8-bld"');
    expect(settings).toContain('data-testid="settings-panel"');
    expect(settings).toContain('data-testid="settings-prev"');
    expect(settings).toContain('data-testid="settings-next"');
    expect(settings).toContain('data-testid="settings-apply-all"');
    expect(source('ui/app/features/v7/SettingsRail.tsx')).toContain('className="pvs-v8-nav"');
    expect(translate('v8.set.saveNext', 'pt-BR', { n: '4' })).toBe('Salvar e ir para o passo 4 →');
  });
});

describe('the Cloud dashboard', () => {
  it('takes the card of "Capacity and efficiency", which stays in the register of a PoC that created it', () => {
    expect(SPECIALTY_IDS).toContain('cloud');
    expect(SPECIALTY_IDS).not.toContain('capacity');
    expect(RETIRED_SPECIALTY_IDS).toEqual(['capacity']);
    expect(SPECIALTY_DASHBOARD_IDS).toEqual(expect.arrayContaining(['cloud', 'capacity']));
    expect(SPECIALTY_BLUEPRINTS.cloud.sections).toEqual(['pulse', 'discovery', 'compute', 'managed', 'mapped']);
  });

  it('discovers whatever cloud is connected, each read on its own, at 0 B', () => {
    for (const key of ['cloudPulse', 'cloudCatalog', 'cloudCompute', 'cloudOneAgent', 'cloudManaged'] as const) {
      expect(VALIDATED_DQL[key].validation.scannedBytes).toBe(0);
      expect(VALIDATED_DQL[key].validation.validatedOn).toBe('2026-11-28');
    }
    expect(VALIDATED_DQL.cloudManaged.dql.match(/\| append \[/g)?.length).toBe(11);
    expect(VALIDATED_DQL.cloudCatalog.dql).toContain('startsWith(metric.key, "cloud.gcp.")');
    expect(VALIDATED_DQL.cloudManaged.dql).not.toMatch(/cost|price|USD/i);
  });
});

describe('the rest of the validation', () => {
  it('moves the expected cost of using the app to Licensing → App consumption', () => {
    const licensing = source('ui/app/pages/Licensing.tsx');
    expect(licensing.indexOf('data-testid="lic-appcost"')).toBeGreaterThan(licensing.indexOf("<Tab title={t('settings.tab.consumption')}>"));
  });

  it('keeps only the invitation and the e-mail in the credit line', () => {
    expect(translate('settings.creator.body', 'pt-BR')).toBe('Sugestões e ideias de melhoria são bem-vindas.');
    expect(textFor('settings.creator.body', 'es')).toBe('Los comentarios y las ideas de mejora son bienvenidos.');
    expect(source('ui/app/pages/Settings.tsx')).not.toContain('APP_CREATOR.role');
  });

  it('opens What’s new on 3.8.6 and keeps ten', () => {
    expect(WHATS_NEW[0]).toEqual({ key: 'help.whatsNew.i128', published: '2026-11-28' });
    expect(WHATS_NEW).toHaveLength(10);
    expect(translate('help.whatsNew.i128', 'pt-BR')).toMatch(/^3\.8\.6 — A correção da 3\.8\.5/);
    expect(textFor('help.whatsNew.i128', 'es')).toMatch(/^3\.8\.6 — /);
  });
});
