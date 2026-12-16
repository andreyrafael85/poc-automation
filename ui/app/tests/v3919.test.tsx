import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { WHATS_NEW } from '../components/HelpPanels';
import { fleetSelection } from '../features/builder/PocAutomationKits';
import { AI_ACTION, aiAnswer, buildTriageWorkflow, buildWeeklyWorkflow } from '../features/builder/pocAutomation';
import { SPECIALTY_BLUEPRINTS, SPECIALTY_IDS, VALIDATED_DQL } from '../features/dashboard/blueprints';
import { POC_BLUEPRINT, buildDashboard, type DashboardDocument, type DashboardWords } from '../features/dashboard/pocDashboard';
import { VALIDATED_DQL_SMARTSCAPE } from '../features/dashboard/smartscapeDql';
import { NO_OVERRIDES, buildShotPlan } from '../features/wrapup/prints/plan/planner';
import { plannerInputsFrom, type CatalogRead, type PlannerReads } from '../features/wrapup/prints/plan/usePlannerInputs';
import type { EvidenceQueryResult } from '../features/wrapup/prints/types';
import { ALL_KEYS, entryFor } from '../i18n/strings';
import { frontendIdMap } from '../models/trailLinks';
import { CLEAN_QUALITY } from '../queries/grailMetadata';
import { getQuery } from '../queries/catalog';
import {
  PROBE_ATTEMPTS,
  applyProbeVerdict,
  beginEntityModelDetection,
  detectEntityModelWith,
  endEntityModelDetection,
  getEntityModel,
  getEntityModelSource,
  getEntityModelState,
  probeVerdict,
  resetEntityModelForTests,
  setEntityModel,
} from '../queries/entityModel';
import { isWebAppId } from '../utils/deepLinks';
import type { GrailRecord } from '../utils/records';
import { compare, verdict } from '../../../scripts/smartscape-compare-lib.mjs';

/**
 * 3.9.19 (the fix of 3.9.18 — the automated review of the internal library's pull request 107, 2026-12-16, at the owner's
 * order "Sim, corrigir!"): the six points it raised, each answered here.
 */

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');
const root = (path: string) => readFileSync(join(__dirname, '..', '..', '..', path), 'utf8');

afterEach(() => resetEntityModelForTests());

describe('3.9.19 — the comparison script compares whole rows', () => {
  const A = [
    { serviceId: 'A', requests: 10 },
    { serviceId: 'B', requests: 20 },
  ];

  it('sees two entities that swapped their values', () => {
    const swapped = [
      { serviceId: 'A', requests: 20 },
      { serviceId: 'B', requests: 10 },
    ];
    const diff = compare(A, swapped);
    // Each column alone holds the same values: the 3.9.18 check called this "same".
    expect(diff.differ).toEqual([]);
    expect(diff.rowsSame).toBe(false);
    expect(verdict({}, {}, diff)).toBe('rows-differ');
  });

  it('keeps the rows in any order, and says when the counts differ', () => {
    expect(verdict({}, {}, compare(A, [...A].reverse()))).toBe('same');
    const fewer = compare(A, A.slice(0, 1));
    expect(fewer.counts).toEqual([2, 1]);
    expect(verdict({}, {}, fewer)).toBe('count-differs');
    expect(verdict({}, {}, compare(A, [{ serviceId: 'A', requests: 10 }, { serviceId: 'B', requests: 21 }]))).toBe('values-differ');
    expect(verdict({}, {}, compare(A, [{ serviceId: 'A' }, { serviceId: 'B' }]))).toBe('fields-differ');
    expect(verdict({ error: 'x' }, {}, compare([], []))).toBe('error');
  });

  it('is the script’s own comparison', () => {
    const script = root('scripts/smartscape-compare.mjs');
    expect(script).toContain("import { compare, verdict } from './smartscape-compare-lib.mjs';");
    expect(script).not.toContain('function compare(');
  });
});

describe('3.9.19 — the fleet SLO of Kubernetes, never planned where no cluster reports', () => {
  it('leaves it out of the boxes ticked too, not only of the default', () => {
    // A box ticked while the clusters were read kept `k8sRestarts`; the read then came back empty.
    const ticked = new Set(['hostCpu', 'k8sRestarts'] as const);
    expect([...fleetSelection(ticked, true)]).toEqual(['hostCpu']);
    expect([...fleetSelection(null, true)]).toEqual(['hostCpu', 'hostMemory']);
    expect([...fleetSelection(ticked, false)]).toEqual(['hostCpu', 'k8sRestarts']);
    expect([...fleetSelection(null, false)]).toEqual(['hostCpu', 'hostMemory', 'k8sRestarts']);
  });

  it('is what the kit plans and ticks', () => {
    const kit = read('features/builder/PocAutomationKits.tsx');
    expect(kit).toContain('const fleet = fleetSelection(fleetPicked, noKubernetes);');
    expect(kit).not.toContain('const fleet = fleetPicked ??');
  });
});

describe('3.9.19 — the idle CPU of a workload, both averages guarded', () => {
  it('averages a series only when it has values', () => {
    const dql = VALIDATED_DQL.capK8sIdle.dql;
    expect(dql).toContain('requestedMillicores = if(arraySize(arrayRemoveNulls(req)) > 0, round(arrayAvg(req), decimals: 0))');
    expect(dql).toContain('usedMillicores = if(arraySize(arrayRemoveNulls(use)) > 0, round(arrayAvg(use), decimals: 0), else: 0)');
    expect(dql).not.toContain('coalesce(round(arrayAvg(use)');
    expect(VALIDATED_DQL.capK8sIdle.validation.validatedOn).toBe('2026-12-16');
  });
});

describe('3.9.19 — a probe that did not answer decides nothing', () => {
  it('reads the probe’s outcome: an answer decides, a failure does not', () => {
    expect(probeVerdict('loading', undefined)).toBeNull();
    expect(probeVerdict('deferred', undefined)).toBeNull();
    expect(probeVerdict('ok', false)).toBe('classic');
    expect(probeVerdict('empty', false)).toBe('classic');
    expect(probeVerdict('scan-limit', false)).toBe('classic');
    expect(probeVerdict('error', true)).toBe('smartscape');
    expect(probeVerdict('error', false)).toBe('inconclusive');
    expect(probeVerdict('no-permission', false)).toBe('inconclusive');
  });

  it('lets the reads go on, and a read failing the classic way still switch the session', () => {
    beginEntityModelDetection();
    expect(getEntityModelState()).toBe('detecting');
    applyProbeVerdict('inconclusive');
    // Released: the twinned reads and the problem digest no longer wait…
    expect(getEntityModelState()).toBe('classic');
    // …and nothing was decided: until 3.9.18 this was the probe's "classic", which refused the switch below.
    expect(getEntityModelSource()).toBe('default');
    setEntityModel('smartscape', 'fallback');
    expect(getEntityModel()).toBe('smartscape');
  });

  it('keeps the probe’s answer final when it answered', () => {
    beginEntityModelDetection();
    applyProbeVerdict('classic');
    setEntityModel('smartscape', 'fallback');
    expect(getEntityModel()).toBe('classic');
    expect(getEntityModelSource()).toBe('probe');
  });

  it('ends the wait only while it waits', () => {
    endEntityModelDetection();
    expect(getEntityModelState()).toBe('classic');
    setEntityModel('smartscape', 'probe');
    endEntityModelDetection();
    expect(getEntityModelState()).toBe('smartscape');
  });

  it('is what the probe component does', () => {
    const probe = read('features/entityModel/EntityModelProbe.tsx');
    // 3.9.20: the table's answer still goes through probeVerdict (`tableAnswerOf`), now beside the names and dimensions.
    expect(probe).toContain('tableAnswerOf(table.outcome, table.classicMissing)');
    expect(probe).toContain('const decision = decideEntityModel(tableAnswer, namesAnswer, dimsAnswer, smartscapeAnswer);');
    // 3.9.20: past the patience a wait decides classic or nothing — never Smartscape (`patientDecision`).
    expect(probe).toContain('applyModelDecision(patient ? decision : patientDecision(decision, tableAnswer));');
  });
});

describe('3.9.19 — the workflow actions try the probe again', () => {
  const pauses: number[] = [];
  const pause = (ms: number) => {
    pauses.push(ms);
    return Promise.resolve();
  };

  it('decides on a second try that answers', async () => {
    pauses.length = 0;
    let calls = 0;
    const verdict = await detectEntityModelWith(() => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error('timeout')) : Promise.resolve([]);
    }, pause);
    expect(verdict).toBe('classic');
    expect(calls).toBe(2);
    expect(pauses).toHaveLength(1);
    expect(getEntityModelSource()).toBe('probe');
  });

  it('decides Smartscape at once on the classic table’s refusal', async () => {
    pauses.length = 0;
    const verdict = await detectEntityModelWith(() => Promise.reject(new Error('UNKNOWN_DATA_OBJECT: dt.entity.host isn\'t a valid data object.')), pause);
    expect(verdict).toBe('smartscape');
    expect(pauses).toHaveLength(0);
    expect(getEntityModel()).toBe('smartscape');
  });

  it('decides nothing when it never answers, and says so', async () => {
    pauses.length = 0;
    let calls = 0;
    const verdict = await detectEntityModelWith(() => {
      calls += 1;
      return Promise.reject(new Error('Missing permission'));
    }, pause);
    expect(verdict).toBe('inconclusive');
    expect(calls).toBe(PROBE_ATTEMPTS);
    expect(getEntityModelSource()).toBe('default');
    for (const action of ['actions/poc-triage.action.ts', 'actions/poc-weekly.action.ts']) {
      const text = root(action);
      expect(text, action).toContain('await detectEntityModelWith(');
      expect(text, action).toContain("if (verdict === 'inconclusive') userLogger.info(");
      // Two tries within the function's 120 s: the probe waits at most 5 s + 5 polls of 1 s a try (a full read waits 75 s).
      expect(text, action).toContain('const PROBE_READ: ReadBudget = { requestMs: 5000, polls: 5 };');
      expect(text, action).toContain("getQuery('env.entity.model').dql, window, PROBE_READ)");
      expect(text, action).toContain('poll < budget.polls;');
    }
  });
});

describe('3.9.19 — the dashboards’ root-cause trend follows the dashboard’s window', () => {
  const words = (): DashboardWords => ({
    title: 'Board — Acme',
    intro: 'Intro',
    objectivesTitle: 'Objectives',
    objectives: [],
    footer: 'Footer',
    sectionTitle: (section, index) => `${index}. ${section}`,
    tileTitle: (key) => key,
    evidence: new Set(['experience', 'security', 'automation', 'kubernetes', 'synthetic']),
  });
  const queryOf = (doc: DashboardDocument, title: string) => {
    const tile = Object.values(doc.tiles).find((item) => item.type === 'data' && item.title === title);
    return tile?.type === 'data' ? tile.query : undefined;
  };

  it('counts each problem on the day it began inside the query’s own window, with no clock and one record', () => {
    for (const dql of [VALIDATED_DQL.rcaTrend.dql, VALIDATED_DQL_SMARTSCAPE.rcaTrend?.dql ?? '']) {
      expect(dql).toMatch(/\| makeTimeseries \{opened = count\(\), rootCaused = countIf\(.+\)\}, time: event\.start, interval: 1d$/);
      expect(dql).not.toContain('now()');
      expect(dql).not.toContain('avgAffected');
    }
  });

  it('is what the SRE and AIOps dashboards read, in each entity model', () => {
    for (const [id, key] of [['sre', 'sre.rcaTrend'], ['aiops', 'aiops.rcaTrend']] as const) {
      expect(queryOf(buildDashboard(SPECIALTY_BLUEPRINTS[id], words(), 'classic'), key)).toBe(VALIDATED_DQL.rcaTrend.dql);
      expect(queryOf(buildDashboard(SPECIALTY_BLUEPRINTS[id], words(), 'smartscape'), key)).toBe(VALIDATED_DQL_SMARTSCAPE.rcaTrend?.dql);
    }
  });

  it('leaves the app’s own trend pinned to the 7 days its filter names', () => {
    const entry = getQuery('rca.trend', 'classic');
    expect(entry.timeframe !== 'global' && 'relative' in entry.timeframe ? entry.timeframe.relative : null).toBe('now-7d');
    expect(entry.dql).toContain('event.start >= now() - 7d');
  });

  it('reads no catalog query whose text keeps its own clock on any dashboard', () => {
    // A tile follows the dashboard's window; a catalog read bounded by `now()` would not (rca.trend until 3.9.18).
    const withClock = ['prob.exposure', 'prob.exposure.rca', 'rca.top', 'rca.trend', 'prob.digest'];
    for (const id of withClock) expect(getQuery(id as Parameters<typeof getQuery>[0], 'classic').dql, id).toContain('now()');
    for (const blueprint of [POC_BLUEPRINT, ...SPECIALTY_IDS.map((id) => SPECIALTY_BLUEPRINTS[id])]) {
      for (const tile of blueprint.tiles) expect(withClock, `${blueprint.id} ${tile.key}`).not.toContain(tile.queryId);
    }
  });
});

describe('3.9.19 — a frontend that is its own Smartscape node', () => {
  const FE = 'FRONTEND-32E311F297817EA0';
  const FE2 = 'FRONTEND-1C56BD052D1AD8FF';
  const ROOT = 'SERVICE-E1990917A56EB6C5';
  const ok = (records: GrailRecord[]): CatalogRead => ({ outcome: 'ok', records });
  const evidence = (records: GrailRecord[]): EvidenceQueryResult => ({ request: null, outcome: 'ok', records, quality: CLEAN_QUALITY, readAtIso: null });
  // The twin of `rum.frontend.ids` on an environment with only Smartscape: each frontend mapped to itself.
  const IDENTITY: GrailRecord[] = [
    { 'frontend.name': 'shop', applicationId: FE2, frontendId: FE2, requests: 90_000 },
    { 'frontend.name': 'portal', applicationId: FE, frontendId: FE, requests: 45_000 },
  ];
  const reads = (): PlannerReads => ({
    tenantHost: 'abc12345.apps.dynatrace.com',
    rcaTop: ok([
      {
        displayId: 'P-26121601',
        name: 'Request error rate increase',
        category: 'ERROR',
        status: 'CLOSED',
        severity: 3,
        impact: ['Application', 'Services'],
        affectedNames: ['checkout', 'portal'],
        affectedTypes: ['SERVICE', 'FRONTEND'],
        relatedNames: [],
        affectedIds: [ROOT, FE],
        relatedIds: [],
        rootCauseName: 'checkout',
        rootCauseId: ROOT,
        eventId: 'P-26121601',
        start: '2026-12-15T10:00:00.000Z',
        end: '2026-12-15T10:20:00.000Z',
        durationNs: 1_200_000_000_000,
        affectedCount: 2,
        cluster: [],
        namespace: [],
        workload: [],
        description: null,
      },
    ]),
    preferredIncident: null,
    problemEvents: evidence([
      { 'event.id': 'e1', 'event.name': 'Failure rate increase', 'event.category': 'ERROR', 'event.start': '2026-12-15T09:58:00.000Z', writtenAt: '2026-12-15T10:21:00.000Z', source: ROOT, sourceName: 'checkout' },
      { 'event.id': 'e2', 'event.name': 'JavaScript error rate increase', 'event.category': 'ERROR', 'event.start': '2026-12-15T10:00:00.000Z', writtenAt: '2026-12-15T10:21:00.000Z', source: FE, sourceName: 'portal' },
    ]),
    callers: evidence([]),
    incidentWindow: { kind: 'incident', startIso: '2026-12-15T09:30:00.000Z', endIso: '2026-12-15T10:50:00.000Z', source: 'derived', minutes: 80 },
    frontendIds: ok(IDENTITY),
    svcRanking: ok([]),
    svcTotals: ok([]),
    clusterIds: ok([]),
    k8sPressure: ok([]),
    posture: ok([]),
    capacity: ok([]),
    globalWindowLabel: 'last 24 hours',
    locale: 'en',
    timeZone: 'UTC',
    now: Date.parse('2026-12-16T02:00:00.000Z'),
  });

  it('is a web application, and maps to itself', () => {
    expect(isWebAppId(FE)).toBe(true);
    expect(isWebAppId('APPLICATION-6331991FD4EFBB24')).toBe(true);
    expect(isWebAppId(ROOT)).toBe(false);
    expect(frontendIdMap(IDENTITY).get(FE)).toBe(FE);
  });

  it('is offered by the planner, the incident’s frontend with its own id for the evidence reads', () => {
    const inputs = plannerInputsFrom(reads());
    expect(inputs.frontendRows.map((row) => row.frontendId)).toEqual([FE2, FE]);
    const slot = buildShotPlan(inputs, [], NO_OVERRIDES).slots.find((item) => item.kind === 'frontend');
    expect(slot?.chosen?.entityId).toBe(FE);
    expect(slot?.subject).toEqual({ kind: 'frontend', frontendId: FE, applicationId: FE, incidentBound: true });
    // The busiest one stays an alternate (until 3.9.18 no row passed, so there were none).
    expect(slot?.alternates.map((item) => item.entityId)).toContain(FE2);
  });

  it('is read as the frontend by the deck’s analysis', () => {
    for (const path of ['features/wrapup/prints/analysis/narrative.ts', 'features/wrapup/prints/analysis/crossLinks.ts']) {
      expect(read(path), path).not.toContain("=== 'APPLICATION'");
      expect(read(path), path).toContain('isWebAppId(');
    }
  });
});

describe('3.9.19 — the AI reading through the platform’s built-in action', () => {
  const triageWords = { title: 'T', description: 'd', triageDescription: 'x', taskDescription: 't', aiDescription: 'a', aiPrompt: 'p', aiHeading: 'H' };
  const weeklyWords = { title: 'W', description: 'd', weeklyDescription: 'w', aiDescription: 'a', aiPrompt: 'p', aiHeading: 'H', taskDescription: 'e' };

  it('asks “Prompt generative AI” of the built-in Dynatrace Intelligence app, never the preview app', () => {
    expect(AI_ACTION).toBe('dynatrace.davis.workflow.actions:prompt-generative-ai');
    for (const path of ['features/builder/pocAutomation.ts', 'features/builder/pocCapacity.ts', 'features/builder/pocTokens.ts']) {
      expect(read(path), path).not.toMatch(/'dynatrace\.davis\.copilot\.workflow\.actions/);
      expect(read(path), path).toContain('action: AI_ACTION');
    }
  });

  it('sends the input the lab ran, and the e-mail waits for the reading in any state', () => {
    const triage = buildTriageWorkflow(triageWords, ['team@example.com'], false, true);
    const assist = triage.tasks['dynatrace_assist'];
    expect(assist).toMatchObject({ action: AI_ACTION, input: { autoTrim: true, config: 'disabled', instruction: '', supplementary: '' } });
    expect(Object.keys(assist?.input ?? {}).sort()).toEqual(['autoTrim', 'config', 'instruction', 'prompt', 'supplementary']);
    expect(triage.tasks['notify_team']).toMatchObject({ conditions: { states: { dynatrace_assist: 'ANY' } } });
    const weekly = buildWeeklyWorkflow(weeklyWords, ['team@example.com'], true, false, 'en', 'Acme', 'UTC');
    expect(weekly.tasks['weekly_assist']).toMatchObject({ action: AI_ACTION, input: { autoTrim: true, config: 'disabled' } });
    expect(weekly.tasks['notify_team']).toMatchObject({ conditions: { states: { weekly_assist: 'ANY' } } });
    // The answer is read from `text`, as the lab's run returned it.
    expect(aiAnswer('weekly_assist')).toContain('result("weekly_assist").text');
  });

  it('says in the four kits what the reading needs, in the three languages', () => {
    const kits = read('features/builder/PocAutomationKits.tsx');
    expect(kits).toContain('data-testid="builder-wf-ai-needs"');
    expect(kits).toContain('data-testid="builder-weekly-ai-needs"');
    expect(read('features/builder/CapacityKit.tsx')).toContain('data-testid="cap-ai-needs"');
    expect(read('features/builder/TokenKit.tsx')).toContain('data-testid="tok-ai-needs"');
    const entry = entryFor('builder.ai.needs');
    for (const text of [entry?.en, entry?.['pt-BR'], entry?.es]) {
      expect(text).toContain('Prompt generative AI');
      expect(text).toContain('davis-copilot:conversations:execute');
    }
  });
});

describe('3.9.19 — the release package carries the app’s name', () => {
  it('is written as out/poc-automation-<version>.zip, with its .sha256 and .json', () => {
    const script = read('../../scripts/release.mjs');
    expect(script).toMatch(/join\(OUT, `poc-automation-\$\{version\}\.zip`\)/);
    expect(script).toMatch(/join\(OUT, `poc-automation-\$\{version\}\.json`\)/);
    expect(script).not.toMatch(/poc-value-studio-\$\{/);
  });
});

describe('3.9.19 — What’s new', () => {
  it('opens on 3.9.19, in the three languages', () => {
    expect(WHATS_NEW[1]).toEqual({ key: 'help.whatsNew.i147', published: '2026-12-16' }); // 3.9.20 opens it now
    expect(ALL_KEYS).toContain('help.whatsNew.i147');
    const entry = entryFor('help.whatsNew.i147');
    expect(entry?.en).toMatch(/^3\.9\.19 — /);
    expect(entry?.['pt-BR']).toMatch(/^3\.9\.19 — /);
    expect(entry?.es).toMatch(/^3\.9\.19 — /);
  });
});
