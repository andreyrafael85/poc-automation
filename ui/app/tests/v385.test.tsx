import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ALL_KEYS, LOCALES, LOCALE_LABELS, LOCALE_TAG, textFor, translate } from '../i18n/strings';
import { ES_STRINGS } from '../i18n/es';
import { triageText } from '../features/triage/triage';
import { fromDigest, DIGEST_IDS, grailTimestamp } from '../queries/digest';
import { CATALOG, getQuery } from '../queries/catalog';
import { BUDGET_WARN_SHARE, budgetState, readSince } from '../features/consumption/economy';
import { catalogIdOf, readProjection } from '../features/consumption/appReads';
import { SPECIALTY_BLUEPRINTS, SPECIALTY_IDS, VALIDATED_DQL } from '../features/dashboard/blueprints';
import { SPECIALTY_DASHBOARD_IDS, parsePocPlan } from '../models/pocPlan';
import { oneAgentVersions } from '../features/assessment/CoverageExtras';
import { summariseBuilt } from '../features/platformBuild/platformBuild';
import { operationsVerdict, profilesOf } from '../features/operations/operations';
import { WHATS_NEW } from '../components/HelpPanels';

/**
 * 3.8.5 (the owner, 2026-11-28: "uma v3.8.5 robusta como se fosse uma versão final"): Spanish, the app's consumption in
 * layers 2–5, "metrics first", F-03/F-04/F-05/F-11/F-12, G-D2/G-D3, two more dashboards and the v7 Settings and PoC Builder.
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
  throw new Error('app.config.json not found');
})();
const source = (path: string) => readFileSync(join(root, path), 'utf8');

describe('Spanish (es)', () => {
  it('is a third language with its own label and number format', () => {
    expect(LOCALES).toContain('es');
    expect(LOCALE_LABELS.es).toBe('Español');
    expect(LOCALE_TAG.es).toBe('es-419');
  });

  it('has a Spanish text for every key, with the same placeholders as English', () => {
    const names = (text: string) => [...text.matchAll(/\{(\w+)(\||\})/g)].map((match) => match[1]).sort().join(',');
    const missing: string[] = [];
    const mismatched: string[] = [];
    for (const key of ALL_KEYS) {
      const es = textFor(key, 'es');
      if (es.trim() === '') missing.push(key);
      if (names(textFor(key, 'en')) !== names(es)) mismatched.push(key);
    }
    expect(missing).toEqual([]);
    expect(mismatched).toEqual([]);
  });

  it('keeps no Spanish entry for a key the dictionary does not have', () => {
    const keys = new Set<string>(ALL_KEYS);
    expect(Object.keys(ES_STRINGS).filter((key) => !keys.has(key))).toEqual([]);
  });

  it('reads Spanish on screen and in the workflow actions', () => {
    expect(translate('shell.refresh', 'es')).toBe('Actualizar');
    expect(translate('nav.settings', 'es')).not.toBe(translate('nav.settings', 'en'));
    expect(triageText('triage.sec.root', 'es')).not.toBe(triageText('triage.sec.root', 'en'));
  });
});

describe('"metrics first" (phases 1 and 2)', () => {
  it('reads the log counts from the metric, with the old read as the reserve', () => {
    expect(getQuery('log.quality.metric').dql).toContain('dt.log.status_per_entity_count');
    expect(getQuery('log.quality.metric').validation.scannedBytesOnDemand).toBe(0);
    expect(getQuery('rca.logs.metric').dql).toContain('dt.log.status_per_entity_count');
    expect(getQuery('log.quality.service').dql).toContain('samplingRatio: 10');
    const hook = source('ui/app/hooks/useMetricFirst.ts');
    expect(hook).toContain("useCatalogQuery('log.quality', ");
    expect(hook).toContain("useCatalogQuery('rca.logs', ");
  });

  it('derives the six problem panels from one digest, exactly as their queries', () => {
    const rows = [
      { name: 'CPU saturation', category: 'RESOURCE_CONTENTION', status: 'ACTIVE', start: '2026-11-27T01:30:00.000000000Z', openNs: 7200e9, rcaId: 'HOST-1', rcaName: 'host-a', affected: ['host-a'] },
      { name: 'CPU saturation', category: 'RESOURCE_CONTENTION', status: 'CLOSED', start: '2026-11-27T02:10:00.000000000Z', openNs: null, rcaId: 'HOST-1', rcaName: 'host-a', affected: ['host-a', 'svc-b'] },
      { name: 'Failure rate', category: 'ERROR', status: 'ACTIVE', start: '2026-11-27T08:00:00.000000000Z', openNs: 3600e9, rcaId: null, rcaName: null, affected: [] },
    ];
    expect([...DIGEST_IDS].sort()).toEqual(['prob.exposure', 'prob.exposure.rca', 'prob.recurrent.total', 'prob.summary', 'prob.timeline', 'prob.topentities.total']);
    expect(fromDigest('prob.summary', rows)).toEqual([
      { 'event.category': 'RESOURCE_CONTENTION', 'event.status': 'ACTIVE', problems: 1 },
      { 'event.category': 'RESOURCE_CONTENTION', 'event.status': 'CLOSED', problems: 1 },
      { 'event.category': 'ERROR', 'event.status': 'ACTIVE', problems: 1 },
    ]);
    expect(fromDigest('prob.timeline', rows)).toEqual([
      { interval: '2026-11-27T00:00:00.000000000Z', problems: 2 },
      { interval: '2026-11-27T06:00:00.000000000Z', problems: 1 },
    ]);
    expect(fromDigest('prob.exposure', rows)).toEqual([{ activeProblems: 2, totalOpenNs: 10800e9, avgOpenNs: 5400e9, oldestOpenNs: 7200e9 }]);
    expect(fromDigest('prob.exposure.rca', rows)).toEqual([{ activeProblems: 1, totalOpenNs: 7200e9, avgOpenNs: 7200e9, oldestOpenNs: 7200e9 }]);
    expect(fromDigest('prob.topentities.total', rows)).toEqual([{ entities: 2, problems: 3 }]);
    expect(fromDigest('prob.mttx', rows)).toBeNull();
    expect(grailTimestamp(Date.UTC(2026, 10, 27) * 1e6)).toBe('2026-11-27T00:00:00.000000000Z');
  });
});

describe('the app\'s consumption, layers 2 to 5', () => {
  it('marks only the heavier billable reads as on demand in economy mode', () => {
    const onDemand = Object.values(CATALOG).filter((entry) => entry.economy === 'on-demand').map((entry) => entry.id).sort();
    expect(onDemand).toEqual(['biz.events.total', 'log.errors.grouped', 'log.quality', 'log.quality.service', 'rum.sessions']);
  });

  it('warns at 80 % of the budget and spends it at 100 %; no budget, no level', () => {
    expect(BUDGET_WARN_SHARE).toBe(0.8);
    expect(budgetState(null, 10).level).toBe('none');
    expect(budgetState(100, null).level).toBe('none');
    expect(budgetState(100, 79).level).toBe('ok');
    expect(budgetState(100, 80).level).toBe('warn');
    expect(budgetState(100, 100).level).toBe('spent');
    const day = Date.UTC(2026, 10, 20);
    expect(readSince([{ dayMs: day, readBytes: 2 * 1024 ** 3 }, { dayMs: day + 86_400_000, readBytes: 1024 ** 3 }], day + 1)).toBe(1);
  });

  it('keeps the budget and the economy mode inside the plan, refusing a slip of zeros', () => {
    expect(parsePocPlan({ consumption: { budgetGiB: 500, economy: true } })?.consumption).toEqual({ budgetGiB: 500, economy: true });
    expect(parsePocPlan({ consumption: { budgetGiB: 5e9, economy: false } })?.consumption).toBeUndefined();
  });

  it('projects the measured pace over the rest of the PoC and on a larger tenant', () => {
    const now = Date.UTC(2026, 10, 28, 12);
    const days = Array.from({ length: 7 }, (_, index) => ({ dayMs: now - (index + 1) * 86_400_000, queries: 10, readBytes: 2 * 1024 ** 3 }));
    const projection = readProjection(days, '2026-12-05', 20, now);
    expect(projection.totalGiB).toBe(14);
    expect(projection.dailyGiB).toBe(2);
    expect(projection.daysLeft).toBe(8);
    expect(projection.restGiB).toBe(16);
    expect(projection.scaledDailyGiB).toBe(40);
  });

  it('matches a query the tenant recorded to its catalog entry by its text', () => {
    expect(catalogIdOf(getQuery('prob.summary').dql.replace(/\n/g, '\n  '))).toBe('prob.summary');
    expect(catalogIdOf('fetch logs | limit 1')).toBeNull();
  });

  it('shows money for the app only inside Licensing', () => {
    expect(source('ui/app/pages/Licensing.tsx')).toContain('<AppCostProjection money={fine} />');
    const consumers = ['ui/app/pages/Settings.tsx', 'ui/app/App.tsx'].map(source).join('\n');
    expect(consumers).not.toContain('AppCostProjection');
  });
});

describe('F-03, F-04, F-05, F-11, F-12', () => {
  it('reads the new coverage queries at 0 B, with a total behind the capped list', () => {
    for (const id of ['cov.oneagent.versions', 'cov.gaps.groups', 'cov.spof', 'cov.spof.total', 'app.query.daily', 'app.query.top'] as const) {
      expect(getQuery(id).validation.scannedBytesOnDemand, id).toBe(0);
    }
    expect(getQuery('cov.spof').guards?.maxResultRecords).toBe(15);
  });

  it('counts the OneAgent versions behind the newest seen', () => {
    const rows = oneAgentVersions([
      { version: '1.349.1.2', hosts: 3 },
      { version: '1.333.2.1', hosts: 2 },
      { version: '1.349.1.2', hosts: 1 },
    ]);
    expect(rows).toEqual([
      { version: '1.349.1.2', minor: 349, hosts: 4, behind: 0 },
      { version: '1.333.2.1', minor: 333, hosts: 2, behind: 16 },
    ]);
  });

  it('counts what the customer built apart from what the PoC created, never naming people', () => {
    const docs = [
      { id: 'a', name: 'Ops', type: 'dashboard' as const, owner: 'u1', isPrivate: false, createdMs: Date.UTC(2026, 10, 25), modifiedMs: Date.UTC(2026, 10, 27) },
      { id: 'b', name: 'Notes', type: 'notebook' as const, owner: 'u2', isPrivate: true, createdMs: Date.UTC(2026, 9, 1), modifiedMs: Date.UTC(2026, 9, 2) },
      { id: 'poc', name: 'PoC', type: 'dashboard' as const, owner: 'se', isPrivate: false, createdMs: Date.UTC(2026, 10, 26), modifiedMs: Date.UTC(2026, 10, 26) },
    ];
    const summary = summariseBuilt(docs, new Set(['poc']), '2026-11-20', Date.UTC(2026, 10, 28));
    expect(summary).toMatchObject({ total: 2, owners: 2, shared: 1, sinceStart: 1, active30d: 1, byPoc: 1 });
    expect(summary.byType).toEqual({ dashboard: 1, notebook: 1, launchpad: 0 });
  });

  it('says where the problems go', () => {
    expect(operationsVerdict({ slos: [], profiles: profilesOf([{ name: 'Default', severityRules: [{}] }]), notifications: [] })).toBe('profilesOnly');
    expect(operationsVerdict({ slos: [], profiles: [], notifications: [{ type: 'EMAIL', name: 'Ops', enabled: true }] })).toBe('routed');
    expect(operationsVerdict({ slos: [], profiles: [], notifications: [] })).toBe('nothing');
    expect(operationsVerdict({ slos: null, profiles: null, notifications: null })).toBe('unknown');
  });
});

describe('ten dashboards', () => {
  it('adds the AIOps command center and capacity & efficiency', () => {
    expect(SPECIALTY_IDS).toHaveLength(10);
    // 3.8.6: Cloud took the card of "Capacity and efficiency", which a PoC that created it still keeps (register, clean-up).
    expect(SPECIALTY_IDS.slice(-2)).toEqual(['aiops', 'cloud']);
    expect([...SPECIALTY_DASHBOARD_IDS].sort()).toEqual([...SPECIALTY_IDS, 'capacity'].sort());
    expect(SPECIALTY_BLUEPRINTS.aiops.sections).toEqual(['pulse', 'now', 'behaviour', 'noise', 'impact']);
    expect(SPECIALTY_BLUEPRINTS.capacity.sections).toEqual(['pulse', 'reclaim', 'risk', 'trend', 'kubernetes']);
  });

  it('reads one record per problem, duplicates out, and never money', () => {
    for (const key of ['aiopsKpis', 'aiopsActive', 'aiopsOpenList', 'aiopsWeekday', 'aiopsTopNames', 'aiopsMttrTrend'] as const) {
      expect(VALIDATED_DQL[key].dql, key).toContain('dedup event.id');
      expect(VALIDATED_DQL[key].validation.validatedOn).toBe('2026-11-28');
    }
    for (const entry of Object.values(VALIDATED_DQL)) expect(entry.dql).not.toMatch(/price|cost|usd|currency/i);
  });

  it('names the tab "Smart Dashboards" without a count', () => {
    for (const locale of LOCALES) expect(textFor('builder.tab.dashboards', locale)).toBe('Smart Dashboards');
  });
});

describe('G-D2, G-D3', () => {
  it('keeps two actions in the header; signing in or out lives in the access chip, What\'s new in the Help menu', () => {
    const header = source('ui/app/components/StudioHeader.tsx');
    expect(header.match(/<AppHeader\.ActionButton/g)?.length).toBe(2);
    expect(header).toContain('data-testid="access-sign-out"');
    expect(header).toContain('whatsNew: { onSelect: openWhatsNew }');
  });

  it('labels the AI chip "Intelligence" with the "AI-powered feature" tooltip', () => {
    expect(textFor('ai.mark.short', 'en')).toBe('Intelligence');
    expect(textFor('ai.mark.tooltip', 'en')).toBe('AI-powered feature');
    expect(textFor('ai.mark.tooltip', 'pt-BR')).toBe('Recurso com IA');
    expect(source('ui/app/components/IntelligenceMark.tsx')).toContain('<Tooltip');
  });
});

describe('v7 (Settings and the PoC Builder)', () => {
  it('replaces the tabs with a preparation rail and objectives', () => {
    expect(source('ui/app/pages/Settings.tsx')).not.toMatch(/<Tabs\b/);
    expect(source('ui/app/pages/PocBuilder.tsx')).not.toMatch(/<Tabs\b/);
    // 3.8.6 (v8.7): the objectives gave way to the Dynatrace features, in a side menu.
    expect(source('ui/app/pages/PocBuilder.tsx')).toContain("export const FEATURES: readonly Feature[] = ['dashboards', 'documents', 'slos', 'workflows', 'synthetic', 'anomaly', 'guardian', 'openpipeline', 'inventory'];");
    expect(source('ui/app/features/setup/readiness.ts')).toContain("path: '/settings?tab=automation'");
  });

  it('creates the starter pack only after one confirmation, and only what is missing', () => {
    const builder = source('ui/app/pages/PocBuilder.tsx');
    expect(builder).toContain("export const STARTER_PACK: readonly SpecialtyId[] = ['overview', 'sre', 'aiops', 'cloud'];");
    expect(builder).toContain("STARTER_PACK.filter((id) => pocPlan.specialtyDashboards?.[id] === undefined)");
    expect(builder).toContain("show={phase === 'confirm'}");
  });
});

describe("What's new", () => {
  it('keeps 3.8.5 among the ten', () => {
    // 3.8.6: i128 comes first.
    expect(WHATS_NEW[1]).toEqual({ key: 'help.whatsNew.i127', published: '2026-11-28' });
    expect(WHATS_NEW).toHaveLength(10);
    expect(textFor('help.whatsNew.i127', 'es')).toMatch(/^3\.8\.5 — Español/);
  });
});
