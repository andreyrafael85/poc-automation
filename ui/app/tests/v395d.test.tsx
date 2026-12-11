import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import { SLO_TARGETS } from '../features/builder/PocAutomationKits';
import type { Insight } from '../features/insights/deriveInsights';
import { DECK_SECTION_IDS, TEXT_SECTION_IDS } from '../features/wrapup/model';
import { buildNeutralTemplate } from '../features/wrapup/neutralTemplate';
import { builtSection, planSection, pulseSection, roadSection, slosSection, summarySection, type SectionText } from '../features/wrapup/pocSections';
import { patchTemplate } from '../features/wrapup/pptxTemplate';
import { buildDeckSpec, type DeckSpecOptions, type ExecutiveInput } from '../features/wrapup/spec';
import type { WrapupModel } from '../features/wrapup/deck';
import { buildPrintDeckSpec, printDeckCoverTitle, printDeckLabels, type PrintDeckShot } from '../features/wrapup/prints/deck/buildPrintDeckSpec';
import { printLayout } from '../features/wrapup/prints/deck/printGeometry';
import type { PrintSlide } from '../features/wrapup/prints/deck/slides';
import { NO_OVERRIDES, buildShotPlan } from '../features/wrapup/prints/plan/planner';
import { builtScreensOf, plannerInputsFrom, type CatalogRead } from '../features/wrapup/prints/plan/usePlannerInputs';
import type { EvidenceQueryResult } from '../features/wrapup/prints/types';
import { KIND_TEXT_KEY } from '../features/wrapup/prints/constants';
import { translate, type StringKey } from '../i18n/strings';
import type { CriterionResult } from '../models/criteria';
import { EMPTY_POC_PLAN, type PocPlan } from '../models/pocPlan';
import { pocRoad } from '../models/pocRoad';
import type { PulseLatestState } from '../pulse-assessment/summary';
import { CLEAN_QUALITY } from '../queries/grailMetadata';
import { setActiveLocaleTag } from '../utils/activeLocale';

/**
 * 3.9.5 — item 6 of proposal v10 (the owner approved every new slide and the golden re-pin, D6 and D7, 2026-12-03): the
 * Tech Wrapup's new sections — the executive summary, what the PoC built, the PoC's SLOs, the road of the PoC, Pulse and the
 * next 30-60-90 days —, the speaker notes on every slide, and the real-proofs deck's screens of what the PoC created, its
 * business sentence per print and its cover with both logos.
 */

const t = (key: StringKey, params?: Readonly<Record<string, string | number>>) => translate(key, 'en', params);
const TEXT: SectionText = {
  t,
  formatNumber: (value, options) => value.toLocaleString('en-GB', options),
  formatDay: (day) => new Date(typeof day === 'number' ? day : Date.parse(day)).toISOString().slice(0, 10),
};
const MONEY = /[$€£]|\bUSD\b|\bBRL\b|\bEUR\b|\bcost\b|\bprice\b|\bDPS\b/i;
const all = (value: unknown) => JSON.stringify(value);

const ref = (id: string, name: string, createdAt: string) => ({ id, name, createdAt, createdBy: null, shared: true });
const PLAN: PocPlan = {
  ...EMPTY_POC_PLAN,
  startDate: '2026-11-01',
  endDate: '2026-11-30',
  specialtyDashboards: { overview: ref('dash-overview', 'Environment health and SLOs', '2026-11-03T10:00:00.000Z'), sre: ref('dash-sre', 'SRE', '2026-11-04T10:00:00.000Z') },
  slos: [
    { ...ref('slo-1', 'Availability - svc-a', '2026-11-05T10:00:00.000Z'), kind: 'availability', serviceId: 'SERVICE-0000000000000001' },
    { ...ref('slo-2', 'Host CPU', '2026-11-05T11:00:00.000Z'), kind: 'hostCpu', serviceId: '' },
  ],
  guardians: [{ ...ref('grd-1', 'Guardian SLOs', '2026-11-06T10:00:00.000Z'), kind: 'slos' }],
};

const EXECUTIVE: ExecutiveInput = {
  title: 'The PoC on one page',
  subtitle: 'Three questions',
  verdict: { text: 'Stable — resolution times are reasonable.', tone: 'good' },
  rings: [
    { label: 'Categories with telemetry', value: 88, display: '88%', answer: '695 entities monitored.' },
    { label: 'Problems closed', value: 100, display: '100%', answer: '7,693 problems detected.' },
    { label: 'Services under 1% failures', value: null, display: '—', answer: 'Not measured in this window.' },
  ],
  numbers: [],
  stepsTitle: 'Next steps',
  steps: [{ title: 'Investigate svc-catalog-01', body: 'Open the failing requests.' }],
  note: 'Every figure is read from the tenant.',
};

const criterion = (status: CriterionResult['status']): CriterionResult => ({ status }) as unknown as CriterionResult;

beforeAll(() => setActiveLocaleTag('en-GB'));

// ------------------------------------------------------------------ the new sections

describe('the executive summary opens the deck', () => {
  it('carries the measured headline figures, the criteria verdict and the first next step', () => {
    const section = summarySection(EXECUTIVE, [criterion('met'), criterion('met'), criterion('not-met')], TEXT);
    expect(section?.id).toBe('summary');
    // The ring that was not measured is left out, never shown as a number.
    expect(section?.kpis?.map((kpi) => kpi.value)).toEqual(['88%', '100%', '2/3']);
    expect(section?.narrative.join(' ')).toContain('2 of the 3 success criteria');
    expect(section?.narrative.join(' ')).toContain('Investigate svc-catalog-01');
  });

  it('leaves the deck when nothing is measured, agreed or recommended', () => {
    const empty: ExecutiveInput = { ...EXECUTIVE, rings: EXECUTIVE.rings.map((ring) => ({ ...ring, value: null })), steps: [], verdict: null };
    expect(summarySection(empty, [], TEXT)).toBeNull();
    expect(summarySection(null, [], TEXT)).toBeNull();
  });
});

describe('what the PoC built', () => {
  it('counts the register by kind and lists the items, with the links only for the SE', () => {
    const se = builtSection(PLAN, TEXT, { se: true, docLink: (id) => `https://example.invalid/ui/document/${id}` });
    expect(se?.section.kpis?.map((kpi) => `${kpi.label}=${kpi.value}`)).toEqual(['Dashboards=2', 'SLOs=2', 'Guardians=1']);
    expect(se?.section.table?.rows).toHaveLength(5);
    expect(se?.links.length).toBeGreaterThan(0);
    const customer = builtSection(PLAN, TEXT, { se: false, docLink: (id) => `https://example.invalid/ui/document/${id}` });
    expect(customer?.links).toEqual([]);
    // No address ever lands on a slide: the table names the app each item opens in.
    expect(all(customer?.section)).not.toContain('https://');
  });

  it('leaves the deck when the PoC created nothing', () => {
    expect(builtSection(EMPTY_POC_PLAN, TEXT, { se: true })).toBeNull();
  });
});

describe('the PoC SLOs', () => {
  it('lists each SLO with its target and says where its status is read, never a status nobody measured', () => {
    const section = slosSection(PLAN, SLO_TARGETS, TEXT);
    expect(section?.table?.rows).toEqual([
      ['Availability - svc-a', '≥ 99%', 'In the SLO app'],
      ['Host CPU', '≥ 95%', 'In the SLO app'],
    ]);
    expect(section?.kpis?.map((kpi) => kpi.value)).toEqual(['2', '1', '1']);
    expect(slosSection(EMPTY_POC_PLAN, SLO_TARGETS, TEXT)).toBeNull();
  });
});

describe('the road of the PoC', () => {
  const now = new Date('2026-11-12T12:00:00.000Z');
  const road = pocRoad({ startDate: '2026-11-01', endDate: '2026-11-30', days: [], signals: [], rum: [], pocPlan: PLAN, now });

  it('draws the milestones as a timeline, every one in the notes', () => {
    const section = roadSection(road, '2026-11-01', TEXT, now);
    expect(section?.section.id).toBe('road');
    const rows = section?.section.table?.rows ?? [];
    expect(rows.length).toBeGreaterThan(2);
    expect(rows.length).toBeLessThanOrEqual(6);
    expect(rows[0]).toEqual(['Kick-off — The PoC begins', 'Day 1 · 2026-11-01']);
    expect(rows.some((row) => (row[0] ?? '').startsWith('Dashboards created'))).toBe(true);
    expect(section?.lines).toHaveLength(road.events.length);
    expect(section?.section.kpis?.[0]?.value).toBe('12 of 30');
  });

  it('leaves the deck before the PoC starts', () => {
    const before = pocRoad({ startDate: '2026-12-01', endDate: null, days: [], signals: [], rum: [], pocPlan: PLAN, now });
    expect(roadSection(before, '2026-12-01', TEXT, now)).toBeNull();
  });
});

describe('the platform maturity, as Pulse read it', () => {
  const ok: PulseLatestState = {
    state: 'ok',
    latest: {
      timestamp: '2026-11-20T10:00:00.000Z',
      totalScore: 72,
      coverage: 80,
      utilization: 66,
      adoption: 70,
      capabilities: [
        { name: 'Logs', score: 41, findings: [{ id: 'logs.unknown-criterion', label: 'Logs with trace context', value: 12, ratio: true, tier: 'foundation' }] },
        { name: 'Infrastructure', score: 95, findings: [] },
      ],
      previous: { timestamp: '2026-11-10T10:00:00.000Z', totalScore: 64, coverage: 70, utilization: 60, adoption: 62 },
      series: [],
      criteria: {},
    },
  };

  it('shows the overall score, the score by capability and the next step from Pulse', () => {
    const section = pulseSection(ok, 'en', { ...TEXT, formatDateTime: (iso) => iso });
    expect(section?.id).toBe('pulse');
    expect(section?.kpis?.[0]).toEqual({ label: 'Overall score', value: '72%' });
    expect(section?.table?.rows).toEqual([
      ['Logs — Logs with trace context', '41%'],
      ['Infrastructure — Every criterion met', '95%'],
    ]);
    expect(section?.narrative.join(' ')).toContain('64%');
  });

  it('leaves the deck without a Pulse reading', () => {
    for (const state of [{ state: 'none' }, { state: 'loading' }, { state: 'error' }] as PulseLatestState[]) {
      expect(pulseSection(state, 'en', { ...TEXT, formatDateTime: (iso) => iso })).toBeNull();
    }
  });
});

describe('the next 30-60-90 days', () => {
  const insight = (id: string, category: Insight['category'], effort: Insight['effort']): Insight =>
    ({ id, title: `Action ${id}`, category, effort, impact: 'high', observation: '', evidence: [], subject: '', consequence: '', recommendation: '', confidence: 'high', dependencies: '', drilldown: '' });

  it('places each action in its horizon, as the 30-60-90 tab does', () => {
    const plan = planSection([insight('a', 'security', 'high'), insight('b', 'reliability', 'medium'), insight('c', 'capacity', 'high')], TEXT);
    expect(plan?.section.kpis?.map((kpi) => kpi.value)).toEqual(['1', '1', '1']);
    expect(plan?.section.table?.rows).toEqual([
      ['Action a', '0–30 days'],
      ['Action b', '31–60 days'],
      ['Action c', '61–90 days'],
    ]);
    // Each action's suggested owner, by role, goes to the speaker notes.
    expect(plan?.owners).toHaveLength(3);
    expect(planSection([], TEXT)).toBeNull();
  });
});

describe('the new sections in the deck', () => {
  it('are deck sections, text only (no capture of their own), Pulse right after the Assessment', () => {
    for (const id of ['summary', 'road', 'built', 'slos', 'pulse', 'plan'] as const) {
      expect(DECK_SECTION_IDS).toContain(id);
      expect(TEXT_SECTION_IDS).toContain(id);
    }
    expect(DECK_SECTION_IDS[0]).toBe('summary');
    expect(DECK_SECTION_IDS.indexOf('pulse')).toBe(DECK_SECTION_IDS.indexOf('assessment') + 1);
    expect(DECK_SECTION_IDS.at(-1)).toBe('plan');
  });

  it('never shows money in the customer profile', () => {
    const sections = [
      summarySection(EXECUTIVE, [criterion('met')], TEXT),
      builtSection(PLAN, TEXT, { se: false })?.section,
      slosSection(PLAN, SLO_TARGETS, TEXT),
      roadSection(pocRoad({ startDate: '2026-11-01', endDate: '2026-11-30', days: [], signals: [], rum: [], pocPlan: PLAN, now: new Date('2026-11-12T12:00:00.000Z') }), '2026-11-01', TEXT, new Date('2026-11-12T12:00:00.000Z'))?.section,
    ];
    for (const section of sections) expect(all(section)).not.toMatch(MONEY);
  });
});

// ------------------------------------------------------------------ speaker notes

const NOTES: NonNullable<DeckSpecOptions['notes']> = {
  readingLabel: 'The reading',
  pointsLabel: 'What to say',
  questionLabel: 'Question for the customer',
  moreLabel: 'More',
  questions: { summary: 'Which figure would carry the decision?' },
  fallbackQuestion: 'How does this compare?',
  cover: 'Open with who is in the room.',
  agenda: (count) => `Walk the ${count} topics.`,
  divider: (kicker) => `A pause: ${kicker}.`,
  end: 'Agree on the next meeting.',
  extra: { built: ['Environment health and SLOs — https://example.invalid/x'] },
};

// A 4 × 2 PNG (the fixture of deckFingerprint.test.ts): high-entropy bytes, not a secret.
// eslint-disable-next-line noSecrets/no-secrets
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAYAAAB/qH1jAAAAEUlEQVR42mNk+M9QzwABjDAGACM8Au8Wy10JAAAAAElFTkSuQmCC';

function model(): WrapupModel {
  const summary = summarySection(EXECUTIVE, [criterion('met')], TEXT);
  const built = builtSection(PLAN, TEXT, { se: true });
  return {
    customerName: 'Contoso',
    engagementName: 'Observability PoC',
    windowLabel: 'last 24 hours',
    generatedAtLabel: 'Generated',
    seName: 'Ada',
    dtLogo: PNG,
    customerLogo: PNG,
    customerLogoAspect: 2,
    partnerName: 'Acme',
    partnerLogo: PNG,
    partnerLogoAspect: 3,
    platformLogos: [],
    agenda: [],
    why: [],
    strings: {
      title: 'Tech Wrapup — What Dynatrace discovered',
      subtitle: '',
      tagline: '',
      preparedBy: '',
      agendaTitle: 'Agenda',
      whyTitle: '',
      whySubtitle: '',
      assistLabel: 'Recommendation',
      partnerLabel: 'Delivered with',
      technicalDivider: 'Part one',
      technicalKicker: 'PoC results',
      businessDivider: 'Part two',
      businessKicker: 'Business value',
      closingTitle: '',
      closingBullets: [],
      footer: '',
      measured: 'Measured live.',
      confidential: 'Confidential.',
    },
    ...(summary === null ? {} : { opening: [summary] }),
    technical: [{ id: 'problems', title: 'Problems', narrative: ['2,606 problems detected'] }],
    business: built === null ? [] : [built.section],
  };
}

describe('speaker notes on every slide', () => {
  const spec = () => buildDeckSpec(model(), { profile: 'se', executive: EXECUTIVE, notes: NOTES });

  it('opens on the executive summary, after the agenda and before the executive page', () => {
    expect(spec().slides.map((slide) => (slide.kind === 'section' ? `section:${slide.id}` : slide.kind)).slice(0, 4)).toEqual(['cover', 'agenda', 'section:summary', 'executive']);
  });

  it('gives every slide its reading, what to say and a question for the customer', () => {
    const built = spec();
    expect(built.notes).toHaveLength(built.slides.length);
    for (const notes of built.notes ?? []) {
      expect(notes.blocks.length).toBeGreaterThan(0);
      expect(notes.blocks.some((block) => block.label === 'Question for the customer')).toBe(true);
    }
    const summaryIndex = built.slides.findIndex((slide) => slide.kind === 'section' && slide.id === 'summary');
    expect(built.notes?.[summaryIndex]?.blocks.find((block) => block.label === 'Question for the customer')?.lines).toEqual(['Which figure would carry the decision?']);
    const builtIndex = built.slides.findIndex((slide) => slide.kind === 'section' && slide.id === 'built');
    expect(built.notes?.[builtIndex]?.blocks.find((block) => block.label === 'More')?.lines[0]).toContain('https://example.invalid/x');
  });

  it('writes a notes page for every slide of the .pptx, on the corporate and on the neutral template', async () => {
    const built = spec();
    const corporate = new Uint8Array(readFileSync(join(process.cwd(), 'ui/assets/techwrapup-brand-template.pptx')));
    for (const template of [corporate, await buildNeutralTemplate()]) {
      const zip = await patchTemplate(built, template, { dtLogo: PNG, seName: 'Ada' });
      const types = (await zip.file('[Content_Types].xml')?.async('string')) ?? '';
      expect(zip.file('ppt/notesMasters/notesMaster1.xml')).not.toBeNull();
      expect((await zip.file('ppt/presentation.xml')?.async('string')) ?? '').toContain('notesMasterIdLst');
      // PowerPoint (stricter than LibreOffice) needs the master typed, related from the presentation and from every notes page.
      expect(types).toContain('notesMaster+xml');
      expect((await zip.file('ppt/_rels/presentation.xml.rels')?.async('string')) ?? '').toContain('notesMasters/notesMaster1.xml');
      const masterRels = (await zip.file('ppt/notesMasters/_rels/notesMaster1.xml.rels')?.async('string')) ?? '';
      const theme = /Target="\.\.\/theme\/(theme\w+\.xml)"/.exec(masterRels)?.[1];
      expect(theme, 'the notes master has its theme').toBeDefined();
      expect(zip.file(`ppt/theme/${theme ?? ''}`)).not.toBeNull();
      for (let n = 1; n <= built.slides.length; n += 1) {
        const notes = (await zip.file(`ppt/notesSlides/notesSlide${n}.xml`)?.async('string')) ?? '';
        expect(notes, `notes of slide ${n}`).toContain('<p:ph type="body" idx="1"/>');
        expect((await zip.file(`ppt/slides/_rels/slide${n}.xml.rels`)?.async('string')) ?? '').toContain(`notesSlides/notesSlide${n}.xml`);
        expect((await zip.file(`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`)?.async('string')) ?? '').toContain(`../slides/slide${n}.xml`);
        expect((await zip.file(`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`)?.async('string')) ?? '').toContain('../notesMasters/notesMaster1.xml');
        expect(types).toContain(`/ppt/notesSlides/notesSlide${n}.xml`);
      }
      // The package still opens as a whole: every part the content types name is in it.
      const named = [...types.matchAll(/PartName="\/([^"]+)"/g)].map((match) => match[1] ?? '');
      for (const part of named) expect(zip.file(part), part).not.toBeNull();
    }
  });

  it('writes no notes when the deck was built without them (the real-proofs deck, the golden variants)', async () => {
    const plain = buildDeckSpec(model(), { profile: 'customer' });
    expect(plain.notes).toBeUndefined();
    const corporate = new Uint8Array(readFileSync(join(process.cwd(), 'ui/assets/techwrapup-brand-template.pptx')));
    const zip = await patchTemplate(plain, corporate, { dtLogo: PNG, seName: null });
    expect(Object.keys(zip.files).some((name) => name.startsWith('ppt/notesSlides/'))).toBe(false);
  });

  it('records the re-pin of the golden, ordered by the owner', () => {
    expect(readFileSync(join(process.cwd(), 'ui/app/tests/deckFingerprint.test.ts'), 'utf8')).toContain('3.9.5 — owner’s approval of proposal v10 (D6/D7), 2026-12-03');
  });
});

// ------------------------------------------------------------------ the real-proofs deck

const read = (records: Record<string, unknown>[] = []): CatalogRead => ({ outcome: 'ok', records });
const evidence = (): EvidenceQueryResult => ({ request: null, outcome: 'ok', records: [], quality: CLEAN_QUALITY, readAtIso: null });
const plannerInputs = (plan: PocPlan) => ({
  ...plannerInputsFrom({
    tenantHost: 'abc12345.apps.dynatrace.com',
    rcaTop: read(),
    preferredIncident: null,
    problemEvents: evidence(),
    callers: evidence(),
    incidentWindow: null,
    frontendIds: read(),
    svcRanking: read(),
    svcTotals: read(),
    clusterIds: read(),
    k8sPressure: read(),
    posture: read(),
    capacity: read(),
    globalWindowLabel: 'last 24 hours',
    locale: 'en',
    timeZone: 'UTC',
    now: Date.parse('2026-11-12T12:00:00.000Z'),
  }),
  built: builtScreensOf(plan),
});

describe('the shot planner proposes the screens of what the PoC created', () => {
  it('a created dashboard, the SLO app and the workflow runs, each with its reason and no DQL evidence', () => {
    const plan = buildShotPlan(plannerInputs(PLAN), [], NO_OVERRIDES);
    const of = (kind: string) => plan.slots.find((slot) => slot.kind === kind);
    expect(of('built-dashboard')?.chosen?.url).toBe('https://abc12345.apps.dynatrace.com/ui/apps/dynatrace.dashboards/dashboard/dash-overview');
    // 3.9.14: each dashboard on a slot of its own (up to three), gated by the reads the planner did: these inputs read no
    // problem and no service, so the SRE dashboard stays out (nothing to show), and the overview has no alternate left.
    expect(plan.slots.filter((slot) => slot.kind === 'built-dashboard').map((slot) => slot.chosen?.entityId)).toEqual(['dash-overview']);
    expect(of('built-dashboard')?.alternates).toEqual([]);
    expect(of('built-slos')?.chosen?.url).toBe('https://abc12345.apps.dynatrace.com/ui/apps/dynatrace.service.level.objectives/');
    expect(of('built-workflows')?.chosen?.url).toBe('https://abc12345.apps.dynatrace.com/ui/apps/dynatrace.automations/executions');
    for (const kind of ['built-dashboard', 'built-slos', 'built-workflows']) {
      const slot = of(kind);
      expect(slot?.layout).toBe('free');
      expect(slot?.subject).toEqual({ kind: 'none' });
      expect(t(slot?.chosen?.why.key ?? 'prt.title.custom', slot?.chosen?.why.params)).not.toMatch(/\{\w+\}/);
    }
    // Verified addresses join the batch; the workflow runs wait for a probe (the app never knows a workflow was saved).
    expect(of('built-dashboard')?.included).toBe(true);
    expect(of('built-workflows')?.probeOnly).toBe(true);
    // Before the SE's own screens.
    expect(of('built-workflows')?.order).toBeLessThan(16);
  });

  it('proposes none of them when the PoC Builder created nothing', () => {
    const plan = buildShotPlan(plannerInputs(EMPTY_POC_PLAN), [], NO_OVERRIDES);
    expect(plan.slots.some((slot) => slot.kind.startsWith('built-'))).toBe(false);
  });
});

describe('the real-proofs deck', () => {
  const pt = (key: StringKey, params?: Readonly<Record<string, string | number>>) => translate(key, 'pt-BR', params);
  const image = { dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==', width: 1720, height: 1080, mediaKey: 'k1' };
  const shot = (pins: number, matters: string): PrintDeckShot => ({
    slot: { id: 'problem--p-1', kind: 'problem', order: 1 },
    title: 'P-1',
    headline: 'Headline',
    what: 'What it is.',
    why: 'Why this screen.',
    matters,
    print: {
      image,
      pins: Array.from({ length: pins }, (_, index) => ({ n: index + 1, x: 0.1 + index * 0.15, y: 0.3, label: `Pin ${index + 1}` })),
      legend: Array.from({ length: pins }, (_, index) => `Pin ${index + 1}: reading`),
      notes: [],
      focus: null,
      lupaOn: false,
      caption: 'Caption',
      alt: 'Alt',
      approved: true,
      identityOk: true,
    },
    analysis: null,
    analysisCustomerSafe: null,
  });
  const deck = (shots: PrintDeckShot[], logos: boolean) =>
    buildPrintDeckSpec({
      profile: 'customer',
      identity: {
        customerName: 'Contoso',
        engagementName: 'PoC',
        seName: 'Ada',
        partnerName: 'Acme',
        generatedAtLabel: 'Gerado',
        customerLogo: logos ? PNG : null,
        customerLogoAspect: logos ? 2 : null,
        partnerLogo: logos ? PNG : null,
        partnerLogoAspect: logos ? 3 : null,
        strings: { title: 'Tech Wrapup', partnerLabel: 'Entregue com', measured: 'Medido.', confidential: 'CONFIDENCIAL', agendaTitle: 'Agenda' },
      },
      customerGeneratedAtLabel: 'Gerado',
      coverTitle: printDeckCoverTitle(pt, 'Contoso'),
      seLabel: 'SE',
      watermark: 'SE',
      shots,
      story: null,
      methodology: null,
      labels: printDeckLabels(pt),
    });
  const printOf = (spec: ReturnType<typeof deck>) => spec.slides.find((slide): slide is PrintSlide => slide.kind === 'print');

  it('gives every kind of screen a business sentence, in each language', () => {
    for (const suffix of Object.values(KIND_TEXT_KEY)) {
      for (const locale of ['en', 'pt-BR', 'es'] as const) {
        const key = `prt.biz.${suffix}` as StringKey;
        expect(translate(key, locale), `${key} ${locale}`).not.toBe(key);
      }
    }
  });

  it('draws the business sentence whole under the legend when it fits, and leaves it out rather than cut', () => {
    const sentence = pt('prt.biz.problem');
    expect(printOf(deck([shot(3, sentence)], false))?.matters).toEqual({ label: pt('prt.deck.matters'), text: sentence });
    // Six rows of legend leave no room: the sentence is not cut, it stays out.
    expect(printLayout({ pins: 6, zoom: false }).matters).toBeNull();
    // 3.9.8 (the owner: "Por que importa" on every screen slide): pins the app placed give way to it, the first ones kept…
    const computed = printOf(deck([shot(6, sentence)], false));
    expect(computed?.matters).toEqual({ label: pt('prt.deck.matters'), text: sentence });
    expect(computed?.legend.length).toBeLessThan(6);
    expect(computed?.legend[0]).toBe('Pin 1: reading');
    // …while pins the SE placed or edited are never dropped behind their back: then the sentence stays out, never cut.
    const own = shot(6, sentence);
    const edited = printOf(deck([{ ...own, print: own.print === null ? null : { ...own.print, edited: true } }], false));
    expect(edited?.matters).toBeUndefined();
    expect(edited?.legend).toHaveLength(6);
  });

  it('opens on a cover with the customer’s and the partner’s logos when they are set', () => {
    const cover = deck([shot(3, 'x')], true).slides[0];
    expect(cover?.kind).toBe('cover');
    if (cover?.kind !== 'cover') return;
    expect(cover.customerLogo).toBe(PNG);
    expect(cover.partnerLogo).toBe(PNG);
    expect(cover.partnerLine).toContain('Acme');
    const bare = deck([shot(3, 'x')], false).slides[0];
    expect(bare?.kind === 'cover' ? [bare.customerLogo, bare.partnerLogo] : null).toEqual([null, null]);
  });
});
