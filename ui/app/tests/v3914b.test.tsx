import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deckQa } from '../features/wrapup/deckQa';
import { FINDINGS_MAX, factsOfModel, factsOfSpec, findingsPrompt, findingsSection, numberTokens, parseFindings, type DeckFact } from '../features/wrapup/intelligence/findings';
import { resetIntelligenceCache, useIntelligenceFindings } from '../features/wrapup/intelligence/useIntelligenceFindings';
import { MTTR_MIN_BASE, mttrComparison, mttrPairFrom, mttrPairOf, mttrSection } from '../features/wrapup/mttrPair';
import { objectivesSection } from '../features/wrapup/objectives';
import { actionTitleFor } from '../features/wrapup/prints/analysis/actionTitle';
import { buildPrintDeckSpec, printDeckLabels, type PrintDeckBuildInput, type PrintDeckShot } from '../features/wrapup/prints/deck/buildPrintDeckSpec';
import { NO_OVERRIDES, buildShotPlan, rankBuiltDashboards } from '../features/wrapup/prints/plan/planner';
import { builtScreensOf, plannerInputsFrom, type CatalogRead } from '../features/wrapup/prints/plan/usePlannerInputs';
import type { EvidenceQueryResult } from '../features/wrapup/prints/types';
import { EMPTY_POC_PLAN } from '../models/pocPlan';
import { CLEAN_QUALITY } from '../queries/grailMetadata';
import type { AnalysisCtx, EvidencePack, ShotSlot } from '../features/wrapup/prints/types';
import { BUDGET, buildDeckSpec, sectionSlideFromSection, type CoverInput, type DeckSpec } from '../features/wrapup/spec';
import type { WrapupModel } from '../features/wrapup/deck';
import { translate, type StringKey } from '../i18n/strings';
import { formatNanos } from '../utils/time';

const { recommender } = vi.hoisted(() => ({ recommender: vi.fn() }));
vi.mock('@dynatrace-sdk/client-davis-copilot', () => ({ copilotClient: { recommenderConversation: recommender } }));

/**
 * 3.9.14, the TIP skill absorbed into the three decks (the owner's order of 2026-12-11: "adicionar aos Decks Auto, App e
 * Manual" — the summary first, action titles, the time to close with × without a root cause, the scoreboard, the deck QA
 * and the findings validated by the facts). The deck golden (`deckFingerprint`) and the prints deck tests prove the edits
 * additive: without the new fields the slides are the ones of before.
 */

const t = (key: StringKey, params?: Readonly<Record<string, string | number>>) => translate(key, 'en', params);
const tPt = (key: StringKey, params?: Readonly<Record<string, string | number>>) => translate(key, 'pt-BR', params);
const NS_H = 3_600_000_000_000;
const read = (): CatalogRead => ({ outcome: 'ok', records: [] });
const EV: EvidenceQueryResult = { request: null, outcome: 'ok', records: [], quality: CLEAN_QUALITY, readAtIso: null };
const rows = (entries: [string, number, number][]) => entries.map(([category, problems, totalNs]) => ({ 'event.category': category, problems, totalNs, mttrNs: totalNs / problems }));

afterEach(() => {
  vi.restoreAllMocks();
  recommender.mockReset();
  resetIntelligenceCache();
});

describe('A3 · the time to close with a root cause × without', () => {
  it('derives "without" as every closed problem minus those with a named root cause, by the sums, means only', () => {
    const pair = mttrPairOf(rows([['ERROR', 20, 20 * NS_H], ['AVAILABILITY', 10, 50 * NS_H]]), rows([['ERROR', 6, 3 * NS_H]]));
    expect(pair).not.toBeNull();
    expect(pair!.all).toEqual({ problems: 30, totalNs: 70 * NS_H, mttrNs: (70 * NS_H) / 30 });
    expect(pair!.rca).toEqual({ problems: 6, totalNs: 3 * NS_H, mttrNs: 0.5 * NS_H });
    expect(pair!.without).toEqual({ problems: 24, totalNs: 67 * NS_H, mttrNs: (67 * NS_H) / 24 });
    const comparison = mttrComparison(pair!);
    expect(comparison?.faster).toBe('rca');
    expect(comparison?.ratio).toBeCloseTo((67 / 24) / 0.5, 3);
  });

  it('guards a negative remainder, a small base and reads that did not answer; never assumes the named side is faster', () => {
    expect(mttrPairOf(rows([['ERROR', 5, 5 * NS_H]]), rows([['ERROR', 8, 2 * NS_H]]))!.without).toBeNull();
    expect(mttrPairOf(null, rows([['ERROR', 8, 2 * NS_H]]))).toBeNull();
    expect(mttrPairOf([], rows([]))).toBeNull();
    const small = mttrPairOf(rows([['ERROR', 30, 30 * NS_H]]), rows([['ERROR', MTTR_MIN_BASE - 1, NS_H]]))!;
    expect(mttrComparison(small)).toBeNull();
    const slower = mttrPairOf(rows([['ERROR', 40, 20 * NS_H]]), rows([['ERROR', 10, 15 * NS_H]]))!;
    const slowerComparison = mttrComparison(slower);
    expect(slowerComparison?.faster).toBe('without');
    expect(slowerComparison?.ratio).toBeCloseTo((15 / 10) / (5 / 30), 3);
    expect(mttrPairFrom({ records: rows([['E', 1, NS_H]]), outcome: 'error' }, { records: [], outcome: 'ok' })).toBeNull();
    // Equal means read as "the same time", never as "1× faster" (the harness fixture answers both reads alike).
    const same = mttrPairOf(rows([['ERROR', 30, 30 * NS_H]]), rows([['ERROR', 10, 10 * NS_H]]))!;
    expect(mttrComparison(same)).toEqual({ faster: 'same', ratio: 1 });
  });

  it('writes the section from the direction read, with the method line and the two bars in hours', () => {
    const words = { t, formatNumber: (value: number) => String(value), formatDuration: formatNanos };
    const faster = mttrSection(mttrPairOf(rows([['ERROR', 30, 60 * NS_H]]), rows([['ERROR', 10, 5 * NS_H]])), words)!;
    expect(faster.id).toBe('mttr');
    expect(faster.headline).toBe('Problems with a named root cause closed 5.5× faster');
    expect(faster.bars?.items.map((item) => item.label)).toEqual(['With a root cause named', 'Without one']);
    expect(faster.bars?.items.map((item) => item.value)).toEqual([0.5, 2.75]);
    expect(faster.narrative.at(-1)).toMatch(/^Method:/);
    expect(faster.narrative[0]).toBe('Of the 30 problems closed in the window, 10 had their root cause named by Dynatrace Intelligence.');
    const slower = mttrSection(mttrPairOf(rows([['ERROR', 40, 20 * NS_H]]), rows([['ERROR', 10, 15 * NS_H]])), words)!;
    expect(slower.headline).toMatch(/took 9× longer/);
    expect(slower.assist).toBeUndefined();
    expect(mttrSection(null, words)).toBeNull();
    expect(mttrSection(mttrPairOf(rows([['ERROR', 3, NS_H]]), rows([])), words)).toBeNull();
    // pt-BR, positive and hedged (rule 13).
    const pt = mttrSection(mttrPairOf(rows([['ERROR', 30, 60 * NS_H]]), rows([['ERROR', 10, 5 * NS_H]])), { ...words, t: tPt })!;
    expect(pt.headline).toMatch(/^Problemas com causa raiz nomeada encerraram 5[.,]5× mais rápido$/);
  });
});

describe('A2 · action titles', () => {
  it('a section with a headline takes it as the slide title and its name becomes the kicker; without one the slide reads as before', () => {
    const base = { id: 'problems', title: 'Dynatrace Intelligence', subtitle: 'Detected automatically', narrative: ['n1'], kpis: [{ label: 'Detected', value: '2,606' }] };
    const plain = sectionSlideFromSection(base, { assistLabel: 'Assist', findingsLabel: 'Key findings' });
    expect(plain.title).toBe('Dynatrace Intelligence');
    expect(plain.subtitle).toBe('Detected automatically');
    const acted = sectionSlideFromSection({ ...base, headline: '2,606 problems detected, 97% already closed, 2.1 h each on average' }, { assistLabel: 'Assist', findingsLabel: 'Key findings' });
    expect(acted.title).toBe('2,606 problems detected, 97% already closed, 2.1 h each on average');
    expect(acted.subtitle).toBe('Dynatrace Intelligence');
    expect(acted.title.length).toBeLessThanOrEqual(BUDGET.title);
    // A captured subject's slide takes the headline too, the section's name under it.
    const capture = { dataUrl: 'data:image/png;base64,iVBORw0KGgo=', width: 800, height: 450, pins: [] };
    const model = { ...SPEC_MODEL, technical: [{ ...base, headline: '2,606 problems detected, 97% already closed, 2.1 h each on average' }], business: [] };
    const story = buildDeckSpec(model, { profile: 'customer', captures: { problems: capture } }).slides.find((slide) => slide.kind === 'capture');
    expect(story).toMatchObject({ title: '2,606 problems detected, 97% already closed, 2.1 h each on average', subtitle: 'Dynatrace Intelligence' });
  });

  it('builds a screen’s action title from the facts its evidence read, and keeps the neutral title when they were not read', () => {
    const ctx = { locale: 'en', profile: 'se', t, tCount: (key: StringKey, n: number) => t(key, { n: String(n) }), timeZone: 'UTC', numbers: new Map() } as unknown as AnalysisCtx;
    const incident = { eventId: 'e', displayId: 'P-26121017', name: 'Failure rate increase', category: 'ERROR', rootCauseId: 'SERVICE-1', rootCauseName: 'AccountControllerV2', affectedIds: [], startIso: '2026-12-03T22:41:00Z', endIso: '2026-12-04T00:46:00Z', durationNs: 125 * 60_000_000_000, clusters: [], namespaces: [] };
    const slot = (kind: ShotSlot['kind'], extra: Partial<ShotSlot> = {}): ShotSlot => ({ id: `${kind}--x`, kind, layout: 'problems.detail', order: 1, titleText: { key: 'prt.deck.title', params: {} }, chosen: null, alternates: [], omittedReason: null, included: true, probeOnly: false, forced: false, subject: { kind: 'none' }, incident, anchors: [], settleMs: 0, urlTemplateKey: 'k', ...extra });
    expect(actionTitleFor(slot('problem'), null, ctx)).toBe('P-26121017: Dynatrace Intelligence named AccountControllerV2 as the cause, 125 min from start to end');
    expect(actionTitleFor(slot('problem', { incident: { ...incident, endIso: null, durationNs: null } }), null, ctx)).toMatch(/while it was still open$/);
    expect(actionTitleFor(slot('problem', { incident: { ...incident, rootCauseName: null } }), null, ctx)).toBeNull();
    expect(actionTitleFor(slot('root-cause'), null, ctx)).toBeNull();
    const minutes = (values: (number | null)[]) => ({ startIso: '2026-12-03T22:00:00Z', stepMs: 60_000, values });
    const service = { id: 'SERVICE-1', name: 'AccountControllerV2', requests: minutes([100, 100, 50, 50, 50, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100]), failures: minutes([0, 0, 50, 50, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), p90Us: minutes([]), totals: { requests: 4000, failures: 150 } };
    const pack = { shotId: 'root-cause--x', kind: 'root-cause', outcome: 'ok', windows: {}, services: [service], queries: [], security: { open: 575, critical: 18, high: 204, actNow: 0, twoSignals: 3, byTechnology: [] }, logs: { totalErrors: 1200, signatures: [{ signature: 'a', occurrences: 2, origins: 1, topOrigin: null }], incidentLogCount: null } } as unknown as EvidencePack;
    expect(actionTitleFor(slot('root-cause'), pack, ctx)).toBe('AccountControllerV2: 3 min with every request failing, seen from the service that caused it');
    expect(actionTitleFor(slot('failing-service', { chosen: { entityId: 'SERVICE-1', entityName: 'AccountControllerV2', url: '', evidence: 'verified', why: { key: 'prt.deck.title', params: {} } } }), pack, ctx)).toBe('AccountControllerV2: 3.8% of its requests failing, each one with its trace');
    expect(actionTitleFor(slot('vulnerabilities'), pack, ctx)).toBe('575 vulnerabilities in runtime, 18 critical, ranked by what to fix first');
    expect(actionTitleFor(slot('logs-errors'), pack, ctx)).toBe('1,200 error logs read in context, grouped into 1 patterns');
    expect(actionTitleFor(slot('built-slos'), null, ctx)).toBe('The SLOs the PoC agreed, evaluated by the platform itself');
    expect(actionTitleFor(slot('built-dashboard', { chosen: { entityId: 'd1', entityName: 'Environment health and SLOs', url: '', evidence: 'verified', why: { key: 'prt.deck.title', params: {} } } }), null, ctx)).toBe('Environment health and SLOs: a dashboard the PoC built, live on the environment');
    expect(actionTitleFor(slot('custom'), null, ctx)).toBeNull();
  });
});

// ------------------------------------------------------------------ the prints deck's story slides

const IDENTITY: CoverInput = {
  customerName: 'Contoso',
  engagementName: 'Observability PoC',
  seName: 'Ada',
  partnerName: '',
  generatedAtLabel: 'Generated',
  customerLogo: null,
  customerLogoAspect: null,
  partnerLogo: null,
  partnerLogoAspect: null,
  strings: { title: 'Tech Wrapup', partnerLabel: 'With', measured: 'Measured.', confidential: 'CONFIDENTIAL', agendaTitle: 'Agenda' },
};
const JPEG = { dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==', width: 1720, height: 1080, mediaKey: 'k1' };
const shot = (id: string, kind: PrintDeckShot['slot']['kind'], order: number, actionTitle: string | null): PrintDeckShot => ({
  slot: { id, kind, order },
  title: `Screen ${id}`,
  headline: 'The fixed headline',
  actionTitle,
  what: 'What it is.',
  why: 'Why this screen.',
  matters: 'Why it matters to the business.',
  print: { image: JPEG, pins: [], legend: [], focus: null, lupaOn: false, caption: 'caption', alt: `Real Dynatrace screen: Screen ${id}`, approved: true, identityOk: true },
  analysis: null,
  analysisCustomerSafe: null,
});
const SHOTS = [shot('problem--p1', 'problem', 10, 'P-1: Dynatrace Intelligence named svc as the cause, 12 min from start to end'), shot('root--s1', 'root-cause', 20, null), shot('built-slos--x', 'built-slos', 30, 'The SLOs the PoC agreed, evaluated by the platform itself')];
const input = (overrides: Partial<PrintDeckBuildInput> = {}): PrintDeckBuildInput => ({
  profile: 'se',
  identity: IDENTITY,
  customerGeneratedAtLabel: 'Generated',
  coverTitle: 'TIP - Contoso - Real screens',
  seLabel: 'SE',
  watermark: 'SE INTERNAL',
  shots: SHOTS,
  story: null,
  methodology: null,
  labels: printDeckLabels(t),
  ...overrides,
});
const kinds = (spec: DeckSpec) => spec.slides.map((slide) => (slide.kind === 'section' ? `section:${slide.id}` : slide.kind));

describe('the top three dashboards of the PoC Builder in the plan (the owner\'s request of 2026-12-11)', () => {
  it('ranks the register by preference, gates each dashboard by the reads the planner did, takes three, keeps the rest as alternates, and drops what the Document service no longer holds', () => {
    const ref = (id: string, name: string, createdAt: string) => ({ id, name, createdAt, createdBy: null, shared: true });
    const plan = {
      ...EMPTY_POC_PLAN,
      specialtyDashboards: {
        kubernetes: ref('d-k8s', 'Kubernetes', '2026-11-01T00:00:00Z'),
        experience: ref('d-exp', 'Experience', '2026-11-02T00:00:00Z'),
        sre: ref('d-sre', 'SRE', '2026-11-03T00:00:00Z'),
        overview: ref('d-ovw', 'Overview', '2026-11-04T00:00:00Z'),
        security: ref('d-sec', 'Security', '2026-11-05T00:00:00Z'),
        cloud: ref('d-cloud', 'Cloud', '2026-11-06T00:00:00Z'),
      },
    };
    expect(builtScreensOf(plan).dashboards.map((d) => d.specialty)).toEqual(['overview', 'kubernetes', 'experience', 'sre', 'security', 'cloud']);
    expect(builtScreensOf(plan, new Set(['d-sre'])).dashboards.map((d) => d.id)).not.toContain('d-sre');
    const base = plannerInputsFrom({ tenantHost: 'abc12345.apps.dynatrace.com', rcaTop: read(), preferredIncident: null, problemEvents: EV, callers: EV, incidentWindow: null, frontendIds: read(), svcRanking: read(), svcTotals: read(), clusterIds: read(), k8sPressure: read(), posture: read(), capacity: read(), globalWindowLabel: 'last 24 hours', locale: 'en', timeZone: 'UTC', now: Date.parse('2026-12-11T12:00:00Z') });
    const inputs = { ...base, built: builtScreensOf(plan), frontendRows: [{ name: 'www', applicationId: 'APPLICATION-1', frontendId: 'FRONTEND-1', requests: 500 }], services: [{ id: 'SERVICE-1', name: 'svc', requests: 10, failures: 0, ratePct: 0 }], security: { outcome: 'ok' as const, open: 0, critical: 0, actNow: 0 } };
    const fmt = { count: (n: number) => String(n), pct: (n: number) => `${n}%`, ratio: (n: number) => `${n}×`, instant: () => '' } as never;
    const ranked = rankBuiltDashboards(inputs, fmt);
    // No cluster read: kubernetes out; no vulnerability: security out; cloud never gated, last.
    expect(ranked.map((entry) => entry.dashboard.specialty)).toEqual(['overview', 'sre', 'experience', 'cloud']);
    expect(ranked[1]?.why.key).toBe('prt.why.dash.sreServices');
    expect(ranked[2]?.why.params).toMatchObject({ frontends: '1', requests: '500' });
    const shots = buildShotPlan(inputs, [], NO_OVERRIDES).slots.filter((slot) => slot.kind === 'built-dashboard');
    expect(shots.map((slot) => slot.chosen?.entityId)).toEqual(['d-ovw', 'd-sre', 'd-exp']);
    expect(shots.map((slot) => slot.order)).toEqual([11, 12, 13]);
    expect(shots[0]?.alternates.map((alternate) => alternate.entityId)).toEqual(['d-cloud']);
    expect(t(shots[0]!.chosen!.why.key, shots[0]!.chosen!.why.params)).toMatch(/^“Overview”, created on/);
  });
});

describe('A1 / A4 / A6 · the summary, the scoreboard and the findings in the real-prints deck', () => {
  it('without extras the deck is the one of before, and a frame-only deck stays cover and end', () => {
    expect(kinds(buildPrintDeckSpec(input()))).toEqual(['cover', 'agenda', 'print', 'print', 'print', 'end']);
    expect(kinds(buildPrintDeckSpec(input({ shots: [], extras: { criteria: { met: 3, total: 4 } } })))).toEqual(['cover', 'end']);
  });

  it('A2: the print slide takes the action title and moves the screen’s name to the green line; a screen without one keeps its title', () => {
    const spec = buildPrintDeckSpec(input());
    const prints = spec.slides.filter((slide) => slide.kind === 'print');
    expect(prints[0]).toMatchObject({ title: '01 · P-1: Dynatrace Intelligence named svc as the cause, 12 min from start to end', headline: 'Screen problem--p1' });
    expect(prints[1]).toMatchObject({ title: '02 · Screen root--s1', headline: 'The fixed headline' });
    expect(spec.slides[1]).toMatchObject({ kind: 'agenda', items: ['Screen problem--p1', 'Screen root--s1', 'Screen built-slos--x'] });
  });

  it('A1 + A3 + A4: "In short" after the agenda, then the scoreboard, with the criteria, the incident, the MTTR bars and the three messages; the findings after the proof', () => {
    const mttr = mttrPairOf(rows([['ERROR', 30, 60 * NS_H]]), rows([['ERROR', 10, 5 * NS_H]]));
    const objectives = objectivesSection(
      [{ criterion: { id: 'c1', text: 'MTTR under 4 h', metricId: 'problems.mttr', operator: '<=', target: 4 }, metric: { id: 'problems.mttr', unit: 'hours' }, value: 2.1, status: 'met' } as never],
      () => 'MTTR under 4 h',
      (value) => `${value} h`,
      t,
    );
    const findings = findingsSection([{ factId: 'a', label: 'Problems closed', value: '97%', text: 'Closing 97% of problems on its own frees the team.' }], { title: 'What Dynatrace Intelligence noticed', subtitle: 'sub', line: (f) => `${f.text} — ${f.label}: ${f.value}`, mark: 'mark' });
    const spec = buildPrintDeckSpec(input({ extras: { criteria: { met: 3, total: 4 }, objectives, mttr, incident: { displayId: 'P-1', rootName: 'svc', minutes: 12 }, built: 2, findings } }));
    expect(kinds(spec)).toEqual(['cover', 'agenda', 'section:brief', 'section:objectives', 'print', 'print', 'print', 'section:findings', 'end']);
    const brief = spec.slides[2]!;
    expect(brief).toMatchObject({ kind: 'section', title: 'The PoC proved 3 of 4 criteria and named the cause of P-1', subtitle: 'In short' });
    if (brief.kind !== 'section') throw new Error('brief');
    expect(brief.kpis.map((kpi) => [kpi.label, kpi.value])).toEqual([
      ['Criteria met', '3/4'],
      ['The incident, start to end', '12 min'],
      ['Root cause named', 'svc'],
      ['Real screens in this deck', '3'],
      ['What the PoC built', '2'],
    ]);
    expect(brief.findings).toEqual([
      'P-1: Dynatrace Intelligence named svc as the cause, 12 min from start to end',
      'The SLOs the PoC agreed, evaluated by the platform itself',
      'Problems with a named root cause (10 of 30) closed 5.5× faster than the others.',
    ]);
    // The deck's bars are drawn tallest first (`sectionVisual`), so "without" comes before "with" here.
    expect(brief.visual).toMatchObject({ kind: 'bars', items: [{ label: 'Without one', value: 2.75 }, { label: 'With a root cause named', value: 0.5 }] });
    expect(brief.assist[0]).toMatch(/^What we ask next/);
    expect(spec.slides[1]).toMatchObject({ items: ['In short', 'Objectives × what was proven', 'Screen problem--p1', 'Screen root--s1', 'Screen built-slos--x', 'What Dynatrace Intelligence noticed'] });
    expect(spec.slides[3]).toMatchObject({ kind: 'section', id: 'objectives', visual: { kind: 'table' } });
    expect(spec.slides[7]).toMatchObject({ kind: 'section', id: 'findings', findings: ['Closing 97% of problems on its own frees the team. — Problems closed: 97%'] });
  });

  it('the summary alone, from the criteria only, when neither the incident nor the time to close was read', () => {
    const spec = buildPrintDeckSpec(input({ extras: { criteria: { met: 0, total: 2 } } }));
    expect(kinds(spec)[2]).toBe('section:brief');
    expect(spec.slides[2]).toMatchObject({ title: 'The PoC proved 0 of 2 agreed criteria' });
  });
});

const SPEC_MODEL: WrapupModel = {
  customerName: 'Contoso',
  engagementName: 'PoC',
  windowLabel: 'w',
  generatedAtLabel: 'g',
  seName: null,
  dtLogo: '',
  customerLogo: null,
  customerLogoAspect: null,
  partnerName: '',
  partnerLogo: null,
  partnerLogoAspect: null,
  platformLogos: [],
  agenda: [],
  why: [],
  strings: { ...IDENTITY.strings, subtitle: 's', tagline: 't', preparedBy: 'p', whyTitle: 'w', whySubtitle: 'w', assistLabel: 'Assist', technicalDivider: 'Part one', technicalKicker: 'k', businessDivider: 'Part two', businessKicker: 'k', closingTitle: 'c', closingBullets: [], footer: 'f' },
  technical: [],
  business: [],
};

describe('A9 · the deck QA', () => {
  it('flags a cut title, a dense slide, a screen without "why it matters", an analysis figure without a source and a slide without notes', () => {
    const spec = buildPrintDeckSpec(input({ shots: [shot('problem--p1', 'problem', 10, 'x'.repeat(200))] }));
    const long = { ...spec, slides: spec.slides.map((slide) => (slide.kind === 'print' ? { ...slide, title: `${'a'.repeat(80)}…`, matters: undefined } : slide)) };
    const codes = deckQa(long).map((finding) => finding.code);
    expect(codes).toContain('TITLE_CUT');
    expect(codes).toContain('NO_WHY');
    const dense: DeckSpec = {
      profile: 'se',
      confidential: 'c',
      title: 't',
      slides: [{ kind: 'section', id: 's', title: 'ok', subtitle: null, kpis: [], findingsLabel: 'f', findings: Array.from({ length: 7 }, () => 'word '.repeat(30)), assistLabel: 'a', assist: [], visual: null }],
      notes: [{ blocks: [] }],
    };
    expect(deckQa(dense).map((finding) => finding.code).sort()).toEqual(['DENSE_SLIDE', 'NO_NOTES']);
  });

  it('passes the prints deck fixture and the Tech Wrapup of the golden fixture whole', () => {
    const spec = buildPrintDeckSpec(input());
    expect(deckQa(spec)).toEqual([]);
    const model: WrapupModel = { ...SPEC_MODEL, technical: [{ id: 'problems', title: 'Dynatrace Intelligence', headline: '2,606 problems detected, 97% already closed, 2.1 h each on average', narrative: ['one'], kpis: [{ label: 'Detected', value: '2,606' }] }] };
    expect(deckQa(buildDeckSpec(model, { profile: 'customer' }))).toEqual([]);
  });
});

describe('A6 · the findings validated by the facts', () => {
  const facts: DeckFact[] = [
    { id: 'problems.1', label: 'Problems detected', value: '2,606', source: 'problems' },
    { id: 'problems.2', label: 'Problems closed', value: '97%', source: 'problems' },
    { id: 'analysis-01.1', label: 'Duration of P-1', value: '12 min', source: 'Davis · 22/09' },
  ];

  it('keeps a line that cites a fact by id with only that fact’s numbers; drops the rest; at most three, one per fact', () => {
    const answer = [
      'Here are the findings:',
      'FACT=problems.2 | Closing 97% of problems without a rule written frees the operations team.',
      '- FACT=problems.1 | **2,606** problems detected is a volume no team reads by hand; grouping them is the win.',
      'FACT=problems.1 | A second line on the same fact is dropped.',
      'FACT=analysis-01.1 | The incident lasted 45 minutes, which is not the fact.',
      'FACT=nope | A fact that does not exist.',
      'FACT=analysis-01.1 | Twelve minutes (12 min) from start to end shows the cause was named early.',
      'FACT=problems.2 | Fourth.',
    ].join('\n');
    const findings = parseFindings(answer, facts);
    expect(findings.map((finding) => finding.factId)).toEqual(['problems.2', 'problems.1', 'analysis-01.1']);
    expect(findings[1]?.text).toBe('2,606 problems detected is a volume no team reads by hand; grouping them is the win.');
    expect(findings.length).toBeLessThanOrEqual(FINDINGS_MAX);
    expect(parseFindings('No agreed form at all, 2,606 problems.', facts)).toEqual([]);
    expect(numberTokens('97% of 2,606 at 12 min')).toEqual(['97', '2606', '12']);
  });

  it('keeps the three lines of the answer the lab gave on 2026-12-11 (one call through the platform, HTTP 200 in 9.8 s), blank lines between them and all', () => {
    const lab: DeckFact[] = [
      { id: 'problems.1', label: 'Problems detected', value: '2,606', source: 'problems' },
      { id: 'problems.2', label: 'Problems closed', value: '97%', source: 'problems' },
      { id: 'problems.3', label: 'Mean time to resolve', value: '2.1 h', source: 'problems' },
      { id: 'services.1', label: 'Services traced', value: '70', source: 'services' },
      { id: 'security.1', label: 'Open vulnerabilities', value: '575', source: 'security' },
    ];
    const answer =
      "FACT=problems.3 | Mean time to resolve of 2.1 hours demonstrates Dynatrace's ability to accelerate incident response and minimize business impact through rapid problem detection and diagnosis.\n\n" +
      'FACT=security.1 | Open vulnerabilities of 575 identified provides the operations team with critical visibility into security risks, enabling proactive remediation before exploitation.\n\n' +
      'FACT=services.1 | Services traced of 70 shows comprehensive application coverage, allowing the operations team to monitor and optimize end-to-end transaction flows across the entire technology stack.';
    const findings = parseFindings(answer, lab);
    expect(findings.map((finding) => finding.factId)).toEqual(['problems.3', 'security.1', 'services.1']);
    expect(findings.every((finding) => finding.text.length <= 280)).toBe(true); // 3.9.17: 280 (was 220)
  });

  it('redacts tenant text and cuts a long sentence; the prompt lists the facts and the agreed form, in the deck’s language', () => {
    const [finding] = parseFindings(`FACT=problems.2 | ${'97% '.repeat(80)}contact ops@contoso.com`, facts);
    expect(finding?.text.length).toBeLessThanOrEqual(280); // 3.9.17: 280 (was 220)
    expect(finding?.text).not.toContain('ops@contoso.com');
    const prompt = findingsPrompt(facts, 'pt-BR');
    expect(prompt.text).toContain('problems.1: Problems detected = 2,606');
    expect(prompt.instruction).toContain('FACT=<id>[,<id>] | <o que mostra e por que importa, uma ou duas frases> | <o próximo passo, uma frase>'); // 3.9.17
  });

  it('takes the facts from a Tech Wrapup model without the commercial sections, and from a prints deck’s analysis slides', () => {
    const model = {
      opening: [{ id: 'summary', title: 's', narrative: [], kpis: [{ label: '✅ Problems closed', value: '100%' }] }],
      technical: [{ id: 'consumption', title: 'c', narrative: [], kpis: [{ label: 'Scanned', value: '2 TB' }] }],
      business: [{ id: 'roi', title: 'r', narrative: [], kpis: [{ label: 'Exposure', value: 'USD 1,000' }] }],
    };
    expect(factsOfModel(model)).toEqual([{ id: 'summary.1', label: 'Problems closed', value: '100%', source: 'summary', section: 's' }]); // 3.9.17: with its section
    const spec = buildPrintDeckSpec(input({ shots: [{ ...shot('problem--p1', 'problem', 10, null), analysis: { shotId: 'problem--p1', kind: 'problem', headline: null, kpis: [{ label: 'Events', value: { value: 5, display: '5', source: 'davis', queryId: 'ev.problem.events', window: null, collectedAtIso: null, quality: 'exact' }, footer: 'Davis · 22/09' }], visual: null, dql: null, dqlSource: null, findings: [], matters: 'm', reco: [], anomalies: [] } }] }));
    expect(factsOfSpec(spec)).toMatchObject([{ id: 'problem--p1.1', label: 'Events', value: '5', source: 'Davis · 22/09' }]); // 3.9.17: plus the slide's title
  });

  it('never sends money: the executive and commercial sections, and any tile that reads as money, stay out of the facts', () => {
    const model = {
      opening: [],
      technical: [{ id: 'problems', title: 'p', narrative: [], kpis: [{ label: 'Detected', value: '2,606' }, { label: 'Operational cost', value: 'BRL 12,000' }] }],
      business: [{ id: 'executive', title: 'e', narrative: [], kpis: [{ label: 'Entities', value: '1,204' }, { label: 'Cost of problem time', value: 'USD 9,100' }] }],
    };
    expect(factsOfModel(model)).toEqual([{ id: 'problems.1', label: 'Detected', value: '2,606', source: 'problems', section: 'p' }]); // 3.9.17: with its section
  });

  it('shows findings only for the facts and the profile they were asked in: other facts or the other profile start over', async () => {
    recommender.mockResolvedValue({ status: 'SUCCESSFUL', text: 'FACT=problems.2 | Closing 97% of problems frees the team.' });
    const { result, rerender } = renderHook(({ list, profile }: { list: DeckFact[]; profile: 'customer' | 'se' }) => useIntelligenceFindings({ facts: list, locale: 'en', profile }), { initialProps: { list: facts, profile: 'se' as 'customer' | 'se' } });
    await act(async () => {
      result.current.ask();
      await Promise.resolve();
    });
    expect(result.current.kept).toHaveLength(1);
    rerender({ list: facts, profile: 'customer' });
    expect(result.current.kept).toEqual([]);
    expect(result.current.phase).toBe('idle');
    rerender({ list: [{ ...facts[1]!, value: '96%' }], profile: 'se' });
    expect(result.current.findings).toEqual([]);
    rerender({ list: facts, profile: 'se' });
    expect(result.current.kept).toHaveLength(1);
  });

  it('the hook asks only on the click, through the platform’s SDK, once per set of facts; the SE deck starts with every finding ticked, the customer’s with none', async () => {
    recommender.mockResolvedValue({ status: 'SUCCESSFUL', text: 'FACT=problems.2 | Closing 97% of problems frees the team.\nFACT=problems.1 | 2,606 problems grouped.' });
    const { result } = renderHook(() => useIntelligenceFindings({ facts, locale: 'en', profile: 'se' }));
    expect(recommender).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('idle');
    await act(async () => {
      result.current.ask();
      await Promise.resolve();
    });
    expect(recommender).toHaveBeenCalledTimes(1);
    const body = (recommender.mock.calls[0] as [{ body: { context: unknown; annotations: unknown } }])[0].body;
    const context = body.context as { type: string; value: string }[];
    expect(context).toHaveLength(1);
    expect(context[0]?.type).toBe('instruction');
    expect(context[0]?.value).toContain('FACT=<id>[,<id>] | <what it shows and why it matters, one or two sentences> | <the next step, one sentence>'); // 3.9.17
    expect(body.annotations).toMatchObject({ origin_app: 'my.poc.automation' });
    expect(result.current.phase).toBe('done');
    expect(result.current.kept.map((finding) => finding.factId)).toEqual(['problems.2', 'problems.1']);
    act(() => result.current.toggle('problems.1'));
    expect(result.current.kept.map((finding) => finding.factId)).toEqual(['problems.2']);
    // The same facts again: the cache answers, the platform is not asked twice.
    await act(async () => {
      result.current.ask();
      await Promise.resolve();
    });
    expect(recommender).toHaveBeenCalledTimes(1);

    const customer = renderHook(() => useIntelligenceFindings({ facts, locale: 'en', profile: 'customer' }));
    await act(async () => {
      customer.result.current.ask();
      await Promise.resolve();
    });
    expect(customer.result.current.findings).toHaveLength(2);
    expect(customer.result.current.kept).toEqual([]);
  });

  it('a failed call and an answer in another form leave the deck untouched, and say so', async () => {
    recommender.mockRejectedValueOnce(new Error('Authorization token is missing required scope'));
    const failed = renderHook(() => useIntelligenceFindings({ facts, locale: 'en', profile: 'se' }));
    await act(async () => {
      failed.result.current.ask();
      await Promise.resolve();
    });
    expect(failed.result.current.phase).toBe('failed');
    expect(failed.result.current.error).toContain('required scope');
    expect(failed.result.current.kept).toEqual([]);
    recommender.mockResolvedValueOnce({ status: 'SUCCESSFUL', text: 'A paragraph with no FACT lines, 2,606 problems.' });
    const other: DeckFact[] = [{ id: 'x.1', label: 'X', value: '1', source: 'x' }];
    const empty = renderHook(() => useIntelligenceFindings({ facts: other, locale: 'en', profile: 'se' }));
    await act(async () => {
      empty.result.current.ask();
      await Promise.resolve();
    });
    expect(empty.result.current).toMatchObject({ phase: 'done', empty: true, kept: [] });
  });
});
