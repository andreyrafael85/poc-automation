import type { StringKey } from '../../i18n/strings';
import type { Translation } from '../../i18n/useTranslation';
import { criteriaScore, type CriterionResult } from '../../models/criteria';
import type { PocPlan, SloKind } from '../../models/pocPlan';
import { ROAD_WEIGHT, type Road, type RoadEvent } from '../../models/pocRoad';
import { criterionText, type PulseLatestState } from '../../pulse-assessment/summary';
import { formatBytes } from '../../utils/time';
import { horizonFor, ownerFor, type Horizon } from '../opportunities/ActionPlan';
import type { Insight } from '../insights/deriveInsights';
import { createdItems, type CreatedItem } from '../builder/PocAutomationKits';
import type { WrapupKpi, WrapupSection } from './deck';
import { PRODUCT_LOGOS } from './productLogos';
import type { ExecutiveInput } from './spec';

/**
 * 3.9.5 — the Tech Wrapup's new sections (the owner's approval of proposal v10, decisions D6 and D7, 2026-12-03): an
 * executive summary that opens the deck, what the PoC built, the PoC's SLOs, the road of the PoC, the platform's maturity
 * as Pulse read it and the next 30-60-90 days. Each one is built only from what the app already reads — the executive
 * page's own figures, the success criteria as the Criteria panel judges them, the PoC Builder's register, the road of the
 * PoC Timeline, the latest Pulse reading (read only through `pulse-assessment/summary`, docs/PULSE.md) and the 30-60-90
 * plan of Opportunities — with no new query, and nothing estimated (rule 8): a section with nothing to show is null, and
 * leaves the deck by itself. No money in any of them (rule 6).
 */

export interface SectionText {
  t: Translation['t'];
  formatNumber: Translation['formatNumber'];
  formatDay: Translation['formatDay'];
}

/** The section ids this file builds, in the order the deck shows them (`DECK_SECTION_IDS` places them). */
export const POC_SECTION_IDS = ['summary', 'road', 'built', 'slos', 'pulse', 'plan'] as const;

// ------------------------------------------------------------------ executive summary

/**
 * The executive summary that opens the deck (after the cover and the agenda): the executive page's three headline figures
 * (only those measured), the success-criteria verdict as the Criteria panel computes it, and the first next step. Null when
 * none of them has anything to say.
 */
export function summarySection(executive: ExecutiveInput | null, criteria: readonly CriterionResult[], text: SectionText): WrapupSection | null {
  const { t, formatNumber } = text;
  const figures = (executive?.rings ?? []).filter((ring) => ring.value !== null).slice(0, 3);
  const score = criteria.length > 0 ? criteriaScore(criteria) : null;
  const step = executive?.steps[0] ?? null;
  if (figures.length === 0 && score === null && step === null) return null;
  const kpis: WrapupKpi[] = figures.map((ring) => ({ label: ring.label, value: ring.display }));
  if (score !== null) {
    kpis.push({
      label: t('tw.sum.k.criteria'),
      value: `${formatNumber(score.met)}/${formatNumber(score.total)}`,
      status: score.met === score.total ? 'good' : score.met === 0 ? 'bad' : 'warn',
    });
  }
  const narrative: string[] = [];
  if (executive?.verdict != null) narrative.push(executive.verdict.text);
  for (const ring of figures) if (ring.answer !== undefined) narrative.push(ring.answer);
  if (score !== null) narrative.push(t('tw.sum.i.criteria', { met: formatNumber(score.met), total: formatNumber(score.total) }));
  if (step !== null) narrative.push(t('tw.sum.i.next', { title: step.title }));
  return {
    id: 'summary',
    title: t('tw.sum.title'),
    subtitle: t('tw.sum.subtitle'),
    logo: PRODUCT_LOGOS.platform,
    narrative,
    kpis,
    ...(step === null ? {} : { assist: [t('tw.sum.assist.next', { title: step.title, body: step.body })] }),
  };
}

// ------------------------------------------------------------------ what the PoC built

type BuiltGroup = 'dashboards' | 'documents' | 'slos' | 'monitors' | 'detectors' | 'guardians' | 'pipeline';

const GROUP_OF: Record<CreatedItem['type'], BuiltGroup> = {
  dashboard: 'dashboards',
  notebook: 'documents',
  launchpad: 'documents',
  slo: 'slos',
  monitor: 'monitors',
  browserMonitor: 'monitors',
  detector: 'detectors',
  guardian: 'guardians',
  pipeline: 'pipeline',
};

const GROUP_ORDER: readonly BuiltGroup[] = ['dashboards', 'slos', 'guardians', 'monitors', 'detectors', 'documents', 'pipeline'];

/** Where each kind opens on the platform (the app's name, never an address on a slide). */
const WHERE: Record<CreatedItem['type'], StringKey> = {
  dashboard: 'tw.built.where.dashboard',
  notebook: 'tw.built.where.notebook',
  launchpad: 'tw.built.where.launchpad',
  slo: 'tw.built.where.slo',
  monitor: 'tw.built.where.monitor',
  browserMonitor: 'tw.built.where.monitor',
  detector: 'tw.built.where.detector',
  guardian: 'tw.built.where.guardian',
  pipeline: 'tw.built.where.pipeline',
};

export interface BuiltSection {
  section: WrapupSection;
  /** "name — link", one per item with a link, for the SE profile's speaker notes only (never on a slide). */
  links: string[];
}

/** "What the PoC built": the PoC Builder's register as counts per kind and a short list. Null when the PoC created nothing. */
export function builtSection(plan: PocPlan, text: SectionText, options: { se: boolean; docLink?: (id: string) => string | null }): BuiltSection | null {
  const { t, formatNumber, formatDay } = text;
  const items = options.docLink === undefined ? createdItems(plan) : createdItems(plan, options.docLink);
  if (items.length === 0) return null;
  const counts = new Map<BuiltGroup, number>();
  for (const item of items) counts.set(GROUP_OF[item.type], (counts.get(GROUP_OF[item.type]) ?? 0) + 1);
  const kpis: WrapupKpi[] = GROUP_ORDER.filter((group) => (counts.get(group) ?? 0) > 0).map((group) => ({
    label: t(`tw.built.k.${group}` as StringKey),
    value: formatNumber(counts.get(group) ?? 0),
  }));
  const dated = items
    .map((item) => ({ item, ms: Date.parse(item.ref.createdAt) }))
    .sort((a, b) => (Number.isFinite(a.ms) ? a.ms : Infinity) - (Number.isFinite(b.ms) ? b.ms : Infinity));
  const days = dated.map((entry) => entry.ms).filter((ms) => Number.isFinite(ms));
  const narrative = [t('tw.built.n1', { n: formatNumber(items.length) }), t('tw.built.n2')];
  if (days.length > 0) narrative.push(t('tw.built.i.span', { first: formatDay(Math.min(...days)), last: formatDay(Math.max(...days)) }));
  // Three columns (the deck's tables give the first one half the width): the name, the kind, where it opens.
  const rows = dated.map(({ item }) => [item.ref.name.trim() === '' ? '—' : item.ref.name, t(`builder.clean.type.${item.type}` as StringKey), t(WHERE[item.type])]);
  const links = options.se
    ? dated.flatMap(({ item }) => (item.link === null || item.link === '' ? [] : [t('tw.built.note.link', { name: item.ref.name, url: item.link })]))
    : [];
  return {
    section: {
      id: 'built',
      title: t('tw.built.title'),
      subtitle: t('tw.built.subtitle'),
      logo: PRODUCT_LOGOS.appengine,
      highlight: { value: formatNumber(items.length), caption: t('tw.built.title') },
      narrative,
      kpis,
      table: { title: t('tw.built.table'), headers: [t('tw.built.h.name'), t('tw.built.h.kind'), t('tw.built.h.where')], rows },
      assist: [t(options.se ? 'tw.built.assist.se' : 'tw.built.assist.customer')],
    },
    links,
  };
}

// ------------------------------------------------------------------ the PoC's SLOs

const FLEET: ReadonlySet<SloKind> = new Set<SloKind>(['hostCpu', 'hostMemory', 'k8sRestarts']);

/**
 * The SLOs the PoC created, each with its target. The app reads no evaluated SLO status (the SLO service is only listed, by
 * id and name, in Coverage's operations panel), so the status column says where it is read — the SLO app — and never shows
 * a status nobody measured (rule 8). Null when the PoC created no SLO.
 */
export function slosSection(plan: PocPlan, targets: Readonly<Record<SloKind, { target: number }>>, text: SectionText): WrapupSection | null {
  const { t, formatNumber } = text;
  const slos = plan.slos ?? [];
  if (slos.length === 0) return null;
  const fleet = slos.filter((slo) => FLEET.has(slo.kind)).length;
  const services = new Set(slos.filter((slo) => !FLEET.has(slo.kind) && slo.serviceId !== '').map((slo) => slo.serviceId)).size;
  const kpis: WrapupKpi[] = [
    { label: t('tw.slos.k.total'), value: formatNumber(slos.length) },
    { label: t('tw.slos.k.services'), value: formatNumber(services) },
    { label: t('tw.slos.k.fleet'), value: formatNumber(fleet) },
  ];
  return {
    id: 'slos',
    title: t('tw.slos.title'),
    subtitle: t('tw.slos.subtitle'),
    logo: PRODUCT_LOGOS.davis,
    narrative: [t('tw.slos.n1'), t('tw.slos.n2', { services: formatNumber(slos.length - fleet), fleet: formatNumber(fleet) })],
    kpis,
    table: {
      title: t('tw.slos.table'),
      headers: [t('tw.slos.h.name'), t('tw.slos.h.target'), t('tw.slos.h.status')],
      rows: slos.map((slo) => [
        slo.name.trim() === '' ? t(`builder.slo.kind.${slo.kind}` as StringKey) : slo.name,
        t('tw.slos.target', { target: formatNumber(targets[slo.kind].target) }),
        t('tw.slos.status'),
      ]),
    },
    assist: [t('tw.slos.assist')],
  };
}

// ------------------------------------------------------------------ the road of the PoC

const DAY_MS = 86_400_000;
/** The rows the slide's table holds (`BUDGET.tableRows`): the rest go to the speaker notes. */
export const ROAD_SLIDE_ROWS = 6;

export interface RoadSection {
  section: WrapupSection;
  /** Every milestone as one line, for the speaker notes. */
  lines: string[];
}

/** What a milestone tells, as the road's card words it — a count, a size, or the day itself. */
function roadValue(event: RoadEvent, text: SectionText, todayMs: number): string {
  const { t, formatNumber } = text;
  if (event.kind === 'kickoff') return t('tw.road.kickoff');
  if (event.kind === 'today') return t('tw.road.today');
  if (event.kind === 'end') return t(event.day < todayMs ? 'road.end.done' : 'road.end.value');
  if (event.value === null) return t(`road.${event.kind}.value` as StringKey);
  if (event.kind === 'logs') return t('road.logs.value', { n: formatBytes(event.value) });
  return t(`road.${event.kind}.value` as StringKey, { n: formatNumber(event.value) });
}

function roadTitle(event: RoadEvent, n: number, text: SectionText, todayMs: number): string {
  const { t, formatNumber } = text;
  if (event.kind === 'today') return t('road.today.title', { n: formatNumber(n) });
  if (event.kind === 'end' && event.day < todayMs) return t('road.end.doneTitle');
  return t(`road.${event.kind}.title` as StringKey);
}

/**
 * The road of the PoC (`pocRoad`, the PoC Timeline's own choice) as a timeline slide: the day, the date, the milestone and
 * what it tells. Up to six on the slide — the kick-off, today and the end, and between them the heaviest milestones in
 * date order —, every one in the speaker notes. Null before the PoC starts.
 */
export function roadSection(road: Road, startDate: string, text: SectionText, now: Date = new Date()): RoadSection | null {
  const { t, formatNumber, formatDay } = text;
  if (road.events.length === 0 || road.todayN === null) return null;
  const start = Date.parse(`${startDate}T00:00:00.000Z`);
  const todayMs = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  const nOf = (event: RoadEvent) => Math.round((event.day - start) / DAY_MS) + 1;
  const fixed = road.events.filter((event) => event.kind === 'kickoff' || event.kind === 'today' || event.kind === 'end');
  const middle = road.events.filter((event) => !fixed.includes(event));
  const weight = (event: RoadEvent) => (event.kind in ROAD_WEIGHT ? ROAD_WEIGHT[event.kind as keyof typeof ROAD_WEIGHT] : 0);
  const room = Math.max(0, ROAD_SLIDE_ROWS - fixed.length);
  const chosen = new Set([...middle].sort((a, b) => weight(b) - weight(a) || a.day - b.day).slice(0, room));
  const shown = road.events.filter((event) => fixed.includes(event) || chosen.has(event));
  // Two columns (message and figure, as the deck's tables lay them out): the milestone and what it tells, then when.
  const row = (event: RoadEvent) => [
    t('tw.road.cell', { title: roadTitle(event, nOf(event), text, todayMs), value: roadValue(event, text, todayMs) }),
    t('tw.road.when', { n: formatNumber(nOf(event)), date: formatDay(event.day) }),
  ];
  const lines = road.events.map((event) =>
    t('tw.road.note.line', { n: formatNumber(nOf(event)), date: formatDay(event.day), title: roadTitle(event, nOf(event), text, todayMs), value: roadValue(event, text, todayMs) }),
  );
  const day = road.total === null ? road.todayN : Math.min(road.todayN, road.total);
  const kpis: WrapupKpi[] = [
    {
      label: t('tw.road.k.day'),
      value: road.total === null ? formatNumber(day) : t('tw.road.k.dayOf', { n: formatNumber(day), total: formatNumber(road.total) }),
    },
    { label: t('tw.road.k.milestones'), value: formatNumber(road.events.length) },
  ];
  const built = road.events.filter((event) => event.built).length;
  if (built > 0) kpis.push({ label: t('tw.road.k.built'), value: formatNumber(built) });
  const narrative = [t('tw.road.n1')];
  const hidden = road.events.length - shown.length;
  if (hidden > 0) narrative.push(t('tw.road.i.more', { n: formatNumber(hidden) }));
  return {
    section: {
      id: 'road',
      title: t('tw.road.title'),
      subtitle: t('tw.road.subtitle'),
      logo: PRODUCT_LOGOS.platform,
      narrative,
      kpis,
      table: {
        title: t('tw.road.table'),
        headers: [t('tw.road.h.milestone'), t('tw.road.h.when')],
        rows: shown.map(row),
      },
    },
    lines,
  };
}

// ------------------------------------------------------------------ platform maturity (Pulse)

/** Pulse's language for a locale of the app. */
export function pulseLang(locale: Translation['locale']): 'en' | 'pt' | 'es' {
  return locale === 'pt-BR' ? 'pt' : locale === 'es' ? 'es' : 'en';
}

/**
 * The platform's maturity as the latest Pulse reading has it (rule 15: Pulse judges, the deck only shows): the overall
 * score and its three parts, the score by capability (lowest first, Pulse's order) and each capability's next step — the
 * first criterion it does not meet, in Pulse's order of the work. Null without a reading.
 */
export function pulseSection(state: PulseLatestState, lang: 'en' | 'pt' | 'es', text: SectionText & { formatDateTime: Translation['formatDateTime'] }): WrapupSection | null {
  const { t, formatNumber } = text;
  if (state.state !== 'ok') return null;
  const latest = state.latest;
  const pct = (value: number) => `${formatNumber(value)}%`;
  const kpis: WrapupKpi[] = [{ label: t('tw.pulse.k.overall'), value: pct(latest.totalScore) }];
  if (latest.coverage !== null) kpis.push({ label: t('tw.pulse.k.coverage'), value: pct(latest.coverage) });
  if (latest.utilization !== null) kpis.push({ label: t('tw.pulse.k.utilization'), value: pct(latest.utilization) });
  if (latest.adoption !== null) kpis.push({ label: t('tw.pulse.k.adoption'), value: pct(latest.adoption) });
  kpis.push({ label: t('tw.pulse.k.capabilities'), value: formatNumber(latest.capabilities.length) });
  const stepOf = (capability: (typeof latest.capabilities)[number]): string | null => {
    const first = capability.findings[0];
    if (first === undefined) return null;
    const words = criterionText(first.id, lang, { label: first.label });
    return words.action !== '' ? words.action : words.label;
  };
  const narrative = [t('tw.pulse.n1', { when: text.formatDateTime(latest.timestamp) })];
  if (latest.previous !== null && latest.previous.totalScore !== latest.totalScore) {
    narrative.push(t('tw.pulse.i.change', { before: pct(latest.previous.totalScore), now: pct(latest.totalScore) }));
  }
  const growing = latest.capabilities.filter((capability) => capability.findings.length > 0).slice(0, 3);
  if (growing.length > 0) narrative.push(t('tw.pulse.i.room', { names: growing.map((capability) => capability.name).join(', ') }));
  const assist = growing.flatMap((capability) => {
    const step = stepOf(capability);
    return step === null ? [] : [t('tw.pulse.assist.step', { capability: capability.name, step })];
  });
  return {
    id: 'pulse',
    title: t('tw.pulse.title'),
    subtitle: t('tw.pulse.subtitle'),
    logo: PRODUCT_LOGOS.platform,
    highlight: { value: pct(latest.totalScore), caption: t('tw.pulse.k.overall') },
    narrative,
    kpis,
    table: {
      title: t('tw.pulse.table'),
      headers: [t('tw.pulse.h.capabilityNext'), t('tw.pulse.h.score')],
      rows: latest.capabilities.map((capability) => [
        t('tw.pulse.cell', { capability: capability.name, step: stepOf(capability) ?? t('tw.pulse.allMet') }),
        pct(capability.score),
      ]),
    },
    ...(assist.length > 0 ? { assist } : {}),
  };
}

// ------------------------------------------------------------------ the next 30-60-90 days

const HORIZON_KEY: Record<Horizon, StringKey> = { h1: 'roadmap.h1', h2: 'roadmap.h2', h3: 'roadmap.h3' };
const HORIZONS: readonly Horizon[] = ['h1', 'h2', 'h3'];

/**
 * The 30-60-90 action plan of Opportunities (the same insights, filtered for the audience, placed in the same horizons by
 * `horizonFor`): the actions per horizon, each with its suggested owner by role. Null when the plan has no action.
 */
export function planSection(insights: readonly Insight[], text: SectionText): { section: WrapupSection; owners: string[] } | null {
  const { t, formatNumber } = text;
  if (insights.length === 0) return null;
  const by = (horizon: Horizon) => insights.filter((insight) => horizonFor(insight) === horizon);
  const kpis: WrapupKpi[] = HORIZONS.map((horizon) => ({ label: t(HORIZON_KEY[horizon]), value: formatNumber(by(horizon).length) }));
  // Two columns (the action needs the width); each action's suggested owner goes to the speaker notes.
  const rows = HORIZONS.flatMap((horizon) => by(horizon).map((insight) => [insight.title, t(HORIZON_KEY[horizon])]));
  const owners = HORIZONS.flatMap((horizon) => by(horizon).map((insight) => t('tw.plan.note.owner', { horizon: t(HORIZON_KEY[horizon]), title: insight.title, owner: t(ownerFor(insight)) })));
  const assist = HORIZONS.flatMap((horizon) => {
    const first = by(horizon)[0];
    return first === undefined ? [] : [t('tw.plan.assist.first', { horizon: t(HORIZON_KEY[horizon]), title: first.title })];
  });
  const section: WrapupSection = {
    id: 'plan',
    title: t('tw.plan.title'),
    subtitle: t('tw.plan.subtitle'),
    logo: PRODUCT_LOGOS.automation,
    narrative: [
      t('tw.plan.n1'),
      t('tw.plan.i.count', { h1: formatNumber(by('h1').length), h2: formatNumber(by('h2').length), h3: formatNumber(by('h3').length) }),
    ],
    kpis,
    table: { title: t('tw.plan.table'), headers: [t('tw.plan.h.action'), t('tw.plan.h.horizon')], rows },
    ...(assist.length > 0 ? { assist } : {}),
  };
  return { section, owners };
}
