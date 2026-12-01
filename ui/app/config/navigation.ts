/**
 * Navigation map.
 *
 * The flat list of pages, each with its label. How they are *grouped and ordered*
 * for a viewer is `STORY_STAGES`, below: eleven stages along the arc of a PoC.
 * Sections whose data is unavailable stay in the navigation and declare the gap on
 * the page itself, because hiding them would let a permission problem read as a
 * clean result.
 */

import type { StringKey } from '../i18n/strings';

export interface NavigationSection {
  route: string;
  /** English label, used as the fallback and for tests. */
  label: string;
  /** Translation key. Typed, so a new section without a translation will not compile. */
  labelKey: StringKey;
}

export const NAVIGATION: readonly NavigationSection[] = [
  { route: '/', label: 'Overview', labelKey: 'nav.overview' },
  { route: '/timeline', label: 'PoC timeline', labelKey: 'nav.timeline' },
  { route: '/executive', label: 'Executive summary', labelKey: 'nav.executive' },
  { route: '/coverage', label: 'Value cycle', labelKey: 'nav.valueCycle' },
  { route: '/problems', label: 'Dynatrace Intelligence', labelKey: 'nav.aiInsights' },
  { route: '/rca', label: 'AIOps & RCA', labelKey: 'nav.rca' },
  { route: '/topology', label: 'Topology', labelKey: 'nav.topology' },
  { route: '/services', label: 'Services & tracing', labelKey: 'nav.services' },
  { route: '/infrastructure', label: 'Infrastructure', labelKey: 'nav.infrastructure' },
  { route: '/cloud', label: 'Cloud', labelKey: 'nav.cloud' },
  { route: '/kubernetes', label: 'Kubernetes', labelKey: 'nav.kubernetes' },
  { route: '/technologies', label: 'Technologies', labelKey: 'nav.technologies' },
  { route: '/logs', label: 'Logs & data quality', labelKey: 'nav.logs' },
  { route: '/consumption', label: 'Consumption and events', labelKey: 'nav.consumption' },
  { route: '/licensing', label: 'Licensing', labelKey: 'nav.licensing' },
  { route: '/automation', label: 'Automation', labelKey: 'nav.automation' },
  // 3.7.7: the generative-AI apps of the environment, from the OpenTelemetry GenAI metrics.
  { route: '/ai-observability', label: 'AI Observability', labelKey: 'nav.aiObservability' },
  { route: '/business', label: 'Business events', labelKey: 'nav.business' },
  {
    route: '/security',
    label: 'Security',
    labelKey: 'nav.security',
  },
  {
    route: '/experience',
    label: 'Digital experience',
    labelKey: 'nav.experience',
  },
  { route: '/opportunities', label: 'Opportunities', labelKey: 'nav.opportunities' },
  { route: '/competitor', label: 'Competitor overlap', labelKey: 'nav.competitor' },
  { route: '/report', label: 'SE Report', labelKey: 'nav.report' },
  { route: '/value', label: 'Value & ROI', labelKey: 'nav.roi' },
  { route: '/settings', label: 'Settings', labelKey: 'nav.settings' },
  // Next release (the owner: "depois do Settings… uma sessão 'Traga seus dados'"): getting the data into the tenant.
  { route: '/data', label: 'Bring your data', labelKey: 'nav.data' },
  // 3.6.6: what the SE creates on the tenant for the PoC (dashboards first), one click per kit.
  { route: '/builder', label: 'PoC Builder', labelKey: 'nav.builder' },
  // Next release: Pulse Assessment, one page per Pulse screen, mounted under /pulse (pages/PulseAssessment.tsx).
  { route: '/pulse', label: 'Capabilities', labelKey: 'nav.pulseOverview' },
  { route: '/pulse/summary', label: 'Overall score', labelKey: 'nav.pulseScore' },
  { route: '/pulse/compare', label: 'Evolution', labelKey: 'nav.pulseEvolution' },
];

/**
 * The story of a PoC, in eleven stages. A stage with one page is a plain link in the menu, named after the page.
 *
 * v3.1 reorders and regroups the same 25 pages along the arc a PoC actually
 * follows — context, objectives, coverage, discoveries, evidence, impact, value,
 * recommendations, next steps — so a viewer always knows where they are in the
 * argument. Nothing is added or removed, and no page's logic changes: the stage is
 * orientation only. `stageOf` and the pager are derived from this one table.
 *
 * The split between *Coverage* (what is monitored: inventory) and *Evidence*
 * (how it behaves: golden signals, capacity, restarts, log quality, automation)
 * keeps the first half of the story readable by an executive and puts the detail
 * an engineer will challenge in one place.
 */

export type StoryStageId =
  | 'context'
  | 'objectives'
  // Next release: Pulse Assessment, a stage of its own after the PoC objectives.
  | 'assessment'
  | 'coverage'
  | 'evidence'
  | 'impact'
  | 'value'
  // 3.6.6: the SE's and the partner's own work — Settings and the PoC builder — closes the menu.
  | 'manage'
  | 'recommendations'
  | 'next'
  // Next release (request: "analise o menu… imagine que você é um parceiro e vai começar a executar uma PoC"):
  // the proof the platform reasons and acts, and the result of the PoC, as stages of their own.
  | 'intelligence'
  | 'result'
  // Next release: getting the data in, and evolving the platform from the assessment (the PoC Builder).
  | 'data'
  | 'evolve';

export interface StoryStage {
  id: StoryStageId;
  labelKey: StringKey;
  blurbKey: StringKey;
  /** Routes of this stage, in reading order. */
  routes: readonly string[];
  /** Optional sub-headings inside the stage (each route of `routes` in exactly one group, same order). */
  groups?: readonly { labelKey: StringKey; routes: readonly string[] }[];
}

export const STORY_STAGES: readonly StoryStage[] = [
  // Next release (request: "analise o menu do PoC Automation… imagine que você é um parceiro e vai começar a executar uma
  // PoC"; approved: "sim"). The menu follows the order a partner works in — prepare, read Day 0, gather the evidence the
  // platform collects, prove it reasons and acts, show the result, recommend, size what comes next — while executive
  // mode still tells the customer the story: the first and last stages leave it on their own.
  // History: 3.6.6 put Settings and the builder in a stage of their own at the end; 3.7.9 (the owner) made nine stages.
  // Next release (the owner: Settings, then "Traga seus dados", then the assessment of the platform's autonomy, then the
  // PoC Builder proposing how to evolve from it; approved: "sim"). The data comes in before anything is measured, and the
  // builder follows the assessment it acts on. Context and the objectives follow, then the evidence, unchanged.
  { id: 'manage', labelKey: 'stage.manage', blurbKey: 'stage.manage.blurb', routes: ['/settings'] },
  { id: 'data', labelKey: 'stage.data', blurbKey: 'stage.data.blurb', routes: ['/data'] },
  // Pulse Assessment — every Pulse page stays under Assessment, Evolution included (request: "Evolution não pode sair
  // debaixo de Assessment") — and the Value cycle. The Pulse guide (/pulse/guide) opens from the header's Help menu.
  { id: 'assessment', labelKey: 'stage.assessment', blurbKey: 'stage.assessment.blurb', routes: ['/pulse', '/pulse/summary', '/pulse/compare', '/coverage'] },
  { id: 'evolve', labelKey: 'stage.evolve', blurbKey: 'stage.evolve.blurb', routes: ['/builder'] },
  { id: 'context', labelKey: 'stage.context', blurbKey: 'stage.context.blurb', routes: ['/'] },
  { id: 'objectives', labelKey: 'stage.objectives', blurbKey: 'stage.objectives.blurb', routes: ['/timeline'] },
  {
    id: 'evidence',
    labelKey: 'stage.evidence',
    blurbKey: 'stage.evidence.blurb',
    // The order a deployment is checked: the platform first, then the applications on it and their security.
    routes: [
      '/infrastructure',
      '/kubernetes',
      '/cloud',
      '/topology',
      '/technologies',
      '/services',
      '/logs',
      '/experience',
      '/business',
      '/ai-observability',
      '/security',
    ],
    groups: [
      { labelKey: 'stage.evidence.group.platform', routes: ['/infrastructure', '/kubernetes', '/cloud', '/topology', '/technologies'] },
      // Security sits with the applications it protects: a one-page "Security" heading above "Security" read twice.
      { labelKey: 'stage.evidence.group.applications', routes: ['/services', '/logs', '/experience', '/business', '/ai-observability', '/security'] },
    ],
  },
  // What Dynatrace found on its own, the root cause, and what was automated: the proof once the data is in.
  { id: 'intelligence', labelKey: 'stage.intelligence', blurbKey: 'stage.intelligence.blurb', routes: ['/problems', '/rca', '/automation'] },
  // The closing conversation: the headline for the sponsors and the value. The SE Report closes it: the owner keeps it
  // in front of an executive audience (tests/engine.test.ts).
  { id: 'result', labelKey: 'stage.result', blurbKey: 'stage.result.blurb', routes: ['/executive', '/value', '/report'] },
  {
    id: 'recommendations',
    labelKey: 'stage.recommendations',
    blurbKey: 'stage.recommendations.blurb',
    routes: ['/opportunities'],
  },
  // The SE's and the partner's commercial material: sizing, consumption, the overlap with other tools.
  { id: 'next', labelKey: 'stage.next', blurbKey: 'stage.next.blurb', routes: ['/licensing', '/consumption', '/competitor'] },
];

/** Deep-technical routes hidden when executive mode is on. */
export const EXECUTIVE_HIDDEN_ROUTES: ReadonlySet<string> = new Set([
  // 3.6.6: the page with buttons that write to the tenant is never on screen in front of a customer.
  '/builder',
  // 3.6.8 (owner): executive mode shows the app's features to the customer, never its settings — with the builder gone
  // too, the whole tenth stage leaves the menu.
  '/settings',
  // Next release: getting the data in is the SE's and the partner's work, as Settings.
  '/data',
  // Next release: the overlap with other tools is commercial material; it leaves executive mode with Licensing and Consumption.
  '/competitor',
  '/topology',
  '/services',
  '/infrastructure',
  '/kubernetes',
  '/technologies',
  '/logs',
  '/consumption',
  '/automation',
  '/ai-observability',
  '/business',
  '/security',
  '/experience',
]);

/**
 * Pages that carry licensing, DPS and consumption material. A customer must not see them, in the
 * app or in any export: they are shown only to a Sales Engineer (or a partner let in with the PoC
 * password). The switch that used to gate it was retired in 3.2.6: commercial data is native to
 * those two levels, and executive mode — the presentation mode — is what takes it away.
 */
// Next release: the overlap with other tools joins them — the whole Next steps stage is the SE's and the partner's.
export const SE_ONLY_ROUTES: ReadonlySet<string> = new Set(['/licensing', '/consumption', '/competitor']);

/**
 * What a viewer who is not an SE or a partner may open: the executive view of the PoC, read-only.
 * Everything else asks for the partner password.
 */
export const RESTRICTED_ROUTES: ReadonlySet<string> = new Set(['/', '/executive', '/timeline']);

/** Who is looking: the three things that decide which pages exist for them. */
export interface NavigationAudience {
  executiveMode: boolean;
  /** Licensing, DPS and cost material is switched on (SE or partner only). */
  commercialVisible: boolean;
  /** A viewer without access, in the read-only executive view. */
  restricted: boolean;
}

/** The audience before 3.2: executive mode only, nothing hidden for any other reason. */
const OPEN_AUDIENCE = (executiveMode: boolean): NavigationAudience => ({
  executiveMode,
  commercialVisible: true,
  restricted: false,
});

/** Whether a page is listed for this audience (navigation, story map, pager). */
export function isRouteVisible(route: string, audience: NavigationAudience): boolean {
  if (audience.restricted && !RESTRICTED_ROUTES.has(route)) return false;
  if (audience.executiveMode && EXECUTIVE_HIDDEN_ROUTES.has(route)) return false;
  if (!audience.commercialVisible && SE_ONLY_ROUTES.has(route)) return false;
  return true;
}

/**
 * Whether a page may be *opened* by URL. Executive mode only trims the list, as before; access
 * and commercial data decide who may actually see the page.
 */
export function isRouteBlocked(route: string, audience: Pick<NavigationAudience, 'commercialVisible' | 'restricted'>): boolean {
  if (audience.restricted && !RESTRICTED_ROUTES.has(route)) return true;
  if (!audience.commercialVisible && SE_ONLY_ROUTES.has(route)) return true;
  return false;
}

const SECTION_BY_ROUTE: ReadonlyMap<string, NavigationSection> = new Map(
  NAVIGATION.map((section) => [section.route, section]),
);

/**
 * Addresses that open a page of the menu under another path: the Tech Wrapup tabs of the SE Report. They belong to that
 * page — its stage, and its entry marked in the menu.
 */
export const ROUTE_ALIASES: Readonly<Record<string, string>> = { '/wrapup': '/report', '/wrapup/prints': '/report' };

/** The menu route an address belongs to (an alias resolved, a trailing slash dropped). */
export function menuRouteOf(pathname: string): string {
  const route = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ROUTE_ALIASES[route] ?? route;
}

/** The stage a route belongs to, or `undefined` for a route outside the story. */
export function stageOf(route: string): { stage: StoryStage; position: number } | undefined {
  const page = menuRouteOf(route);
  const index = STORY_STAGES.findIndex((stage) => stage.routes.includes(page));
  const stage = STORY_STAGES[index];
  return stage === undefined ? undefined : { stage, position: index + 1 };
}

/** The navigation entry for a route, if the route is part of the story. */
export function sectionFor(route: string): NavigationSection | undefined {
  return SECTION_BY_ROUTE.get(route);
}

/** Routes in story order, for this audience (a bare boolean means "executive mode, nothing else"). */
export function storyRoutes(audience: boolean | NavigationAudience): string[] {
  const who = typeof audience === 'boolean' ? OPEN_AUDIENCE(audience) : audience;
  return STORY_STAGES.flatMap((stage) => stage.routes).filter((route) => isRouteVisible(route, who));
}

/** The previous and next pages of the story, for the pager at the foot of a page. */
export function storyNeighbours(
  route: string,
  audience: boolean | NavigationAudience,
): { previous: NavigationSection | undefined; next: NavigationSection | undefined } {
  const order = storyRoutes(audience);
  const index = order.indexOf(route);
  if (index === -1) return { previous: undefined, next: undefined };
  const previous = order[index - 1];
  const next = order[index + 1];
  return {
    previous: previous === undefined ? undefined : SECTION_BY_ROUTE.get(previous),
    next: next === undefined ? undefined : SECTION_BY_ROUTE.get(next),
  };
}
