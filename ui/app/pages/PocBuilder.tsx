import React, { useEffect, useMemo, useRef, useState } from 'react';

import { getDocumentLink } from '@dynatrace-sdk/navigation';
import { Button } from '@dynatrace/strato-components/buttons';
import { Checkbox, TextInput, ToggleButtonGroup } from '@dynatrace/strato-components/forms';
import { Modal } from '@dynatrace/strato-components/overlays';
import { Heading, Link, Paragraph, Text } from '@dynatrace/strato-components/typography';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChartCollectionIcon,
  CheckmarkIcon,
  DynatraceIntelligenceSignetIcon,
  DocumentStackIcon,
  ExternalLinkIcon,
  FlowIcon,
  HomeIcon,
  ListIcon,
  ServiceLevelObjectivesIcon,
  SiteReliabilitySignetIcon,
  SyntheticMonitoringSignetIcon,
  AutomationsSignetIcon,
} from '@dynatrace/strato-icons';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';

import { SectionIntro } from '../components/SectionIntro';
import { useAccess } from '../config/AccessContext';
import { useStudio } from '../config/StudioContext';
import { Stack } from '../engine';
import { SPECIALTY_BLUEPRINTS, SPECIALTY_IDS, type SpecialtyId } from '../features/dashboard/blueprints';
import { DashboardLogoContext, shrinkLogo } from '../features/dashboard/dashboardLogo';
import { SpecialtyCard, useDashboardEvidence, useSpecialtyCreator } from '../features/dashboard/SpecialtyDashboards';
import { CapacityKit } from '../features/builder/CapacityKit';
import { GuardianKit } from '../features/builder/GuardianKit';
import { TokenKit } from '../features/builder/TokenKit';
import { CleanupPanel, createdItems, MonitorKit, SloKit, WeeklyKit, WorkflowKit, type CreatedItem } from '../features/builder/PocAutomationKits';
import { SreAgentKit } from '../features/builder/SreAgentKit';
import { FirstDayKit } from '../features/builder/FirstDayKit';
import { ImpactKit } from '../features/builder/ImpactKit';
import { AnomalyKit, OpenPipelineKit } from '../features/builder/PocSettingsKits';
import { listSlos, wholeSloIds } from '../features/builder/pocAutomation';
import { PocDocumentKit } from '../features/builder/PocDocumentKit';
import { RecoverRegister } from '../features/builder/RecoverRegister';
import { PartnerTour } from '../features/v7/PartnerTour';
import { Bar, Crumbs, PillNav, type Crumb, type PillItem } from '../features/v9/PillNav';
import type { StringKey } from '../i18n/strings';
import { useTranslation } from '../i18n/useTranslation';
import { CUT_SLO_ID } from '../models/pocPlan';
import { CYCLE_CODE, STORY_STAGES, type StoryStageId } from '../config/navigation';
import { useFieldTarget } from '../utils/fieldTarget';
import '../features/v7/v7.css';
import '../features/v8/v8.css';

/**
 * 3.6.6 — the PoC builder; 3.8.5 — its v7 form (the owner approved the v7 proposal, parts A and B, for 3.8.5:
 * docs/v3.4/design/proposta-visual/v7-configuracoes-e-builder.html). The same kits, the same rules — each kit creates
 * only on the SE's click after its confirmation (rule 10) — now found by what they achieve: five objectives (show the
 * environment, measure and assure, detect and notify, test the experience, organise the data) and the inventory of what the
 * PoC created. A recommended path shows the order that usually works and the next step; each kit card says its result, its
 * product, what has to be ready and what it reads, and opens its own form in a side panel. Part B: the starter pack (the
 * recommended dashboards, one confirmation), the partner's first-visit tour and the inventory as a timeline. Never in
 * executive mode (`EXECUTIVE_HIDDEN_ROUTES`).
 */

/**
 * 3.8.6 — v8.7 (the owner approved the v8.7 proposal, docs/v3.4/design/proposta-visual/v87-configuracoes-builder-linha-do-tempo.html):
 * the kits found by the Dynatrace feature they build, in a side menu with the platform's own icons (the objectives of
 * 3.8.5 hid the features' names). The same kits and rules: each creates only on the SE's click after its confirmation.
 *
 * 3.8.7 — v9 (the owner approved the v9 proposal, docs/v3.4/design/proposta-visual/v9-builder-e-configuracoes.html): the
 * features in a row of pill menus on top, an overview first (six figures from the PoC plan and the next steps), each menu a
 * whole page (cards or a list, a search, the state), and each kit on a page of its own with the way back above it — the side
 * panel left. No new query, no new scope; the kits and their confirmations are the same.
 */
type Feature = 'dashboards' | 'documents' | 'slos' | 'workflows' | 'synthetic' | 'anomaly' | 'guardian' | 'openpipeline' | 'inventory';
export const FEATURES: readonly Feature[] = ['dashboards', 'documents', 'slos', 'workflows', 'synthetic', 'anomaly', 'guardian', 'openpipeline', 'inventory'];
const FEATURE_ICON: Record<Feature, React.ComponentType> = {
  dashboards: ChartCollectionIcon,
  documents: DocumentStackIcon,
  slos: ServiceLevelObjectivesIcon,
  workflows: AutomationsSignetIcon,
  synthetic: SyntheticMonitoringSignetIcon,
  anomaly: DynatraceIntelligenceSignetIcon,
  guardian: SiteReliabilitySignetIcon,
  openpipeline: FlowIcon,
  inventory: ListIcon,
};

type Tone = 'ok' | 'warn' | 'info';

interface KitCard {
  key: string;
  feature: Exclude<Feature, 'inventory'>;
  title: string;
  product: string;
  why: string;
  done: boolean;
  doneLabel: string;
  prereqs: { tone: Tone; label: string }[];
  cost: string;
  render: () => React.ReactNode;
}

function documentLink(id: string): string | null {
  try {
    return getDocumentLink(id);
  } catch {
    return null;
  }
}

/** The recommended starter pack: the dashboards most PoCs open with. */
// 3.9.14 (the owner's order of 2026-12-11): the pack carries the three dashboards the Tech Wrapup Auto deck shows first
// (`DASHBOARD_PREFERENCE`: the environment's health and SLOs, operation and reliability, the digital experience), then AIOps and Cloud.
export const STARTER_PACK: readonly SpecialtyId[] = ['overview', 'sre', 'experience', 'aiops', 'cloud'];

type Page = 'home' | Feature;
type View = 'cards' | 'list';
type StateFilter = 'all' | 'created' | 'todo';

/** The recommended order: the first steps not done are offered on the overview, the first as the next one. */
const PATH = ['dash-overview', 'slos', 'detectors', 'guardians', 'browser', 'dash-aiops'] as const;

export const PocBuilder = () => {
  const { t, formatNumber } = useTranslation();
  const { parameters, pocPlan, setPocPlan } = useStudio();
  const access = useAccess();
  const evidence = useDashboardEvidence();
  const [includeLogo, setIncludeLogo] = useState(true);
  const [logoSrc, setLogoSrc] = useState<string | null>(null);
  // 3.8.7 (v9): the page the pill menu shows — the overview, a feature, or one kit on a page of its own.
  // 3.9.1: `?kit=<feature>` opens that feature's page (the setup guide's "Fill in · A dashboard" lands on the dashboards).
  // 3.9.5 (proposal v10, item 3): `?kit=<feature>&item=<kit>` also opens that kit's window over its feature's page.
  const location = useLocation();
  const navigate = useNavigate();
  const [asked] = useState(() => kitFromSearch(location.search === '' ? window.location.search : location.search));
  const [page, setPage] = useState<Page>(asked.page);
  useFieldTarget();
  const [open, setOpen] = useState<string | null>(asked.open);
  const [view, setView] = useState<View>('cards');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StateFilter>('all');
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    void shrinkLogo(parameters.customerLogoDataUrl).then((src) => {
      if (live) setLogoSrc(src);
    });
    return () => {
      live = false;
    };
  }, [parameters.customerLogoDataUrl]);

  // 3.7.2: the SLO ids 3.6.9–3.7.1 kept cut are made whole once, from the platform's SLO list. Only the SE writes the plan.
  const cutSlos = (pocPlan.slos ?? []).some((slo) => slo.id.length === CUT_SLO_ID);
  useEffect(() => {
    if (!cutSlos || !access.canBuild) return;
    let live = true;
    void listSlos()
      .then((onEnvironment) => {
        const whole = wholeSloIds(pocPlan.slos ?? [], onEnvironment);
        if (live && whole.changed) setPocPlan({ ...pocPlan, slos: whole.refs });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [cutSlos, access.canBuild, pocPlan, setPocPlan]);

  // A new page starts at its top (the pages are long; the kit's form used to open in a side panel) — not on the first
  // render, so the page opens where the platform puts it and the keyboard starts at "Skip to content".
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) {
      moved.current = true;
      return;
    }
    top.current?.scrollIntoView?.({ block: 'start' });
    // 3.9.5: a kit opens in a window over its feature's page, so opening or closing it keeps the page where it was.
  }, [page]);

  const customer = parameters.customerName.trim();
  const logo = includeLogo && logoSrc !== null ? { src: logoSrc, alt: customer === '' ? t('builder.logo.alt') : customer } : undefined;
  // 3.9.8: the SE and the partner let in create (until 3.9.7 the SE alone).
  const canCreate = access.canBuild;
  const created = (n: number) => t('v7.kit.created', { n: formatNumber(n) });

  const cards: KitCard[] = useMemo(() => {
    const logoChip = { tone: (logoSrc === null ? 'info' : 'ok') as Tone, label: t(logoSrc === null ? 'v7.pre.logoNone' : 'v7.pre.logo') };
    const dashboards: KitCard[] = SPECIALTY_IDS.map((id) => {
      const ref = pocPlan.specialtyDashboards?.[id] ?? null;
      return {
        key: `dash-${id}`,
        feature: 'dashboards',
        title: t(`dash3.${id}.name` as StringKey),
        product: t('v7.product.dashboard', { n: formatNumber(SPECIALTY_BLUEPRINTS[id].sections.length) }),
        why: t(`dash3.${id}.audience` as StringKey),
        done: ref !== null,
        doneLabel: t('builder.kit.created'),
        prereqs: id === 'overview' ? [logoChip, { tone: (pocPlan.slos ?? []).length > 0 ? 'ok' : 'info', label: t('v7.pre.slos') }] : [logoChip],
        cost: t('v7.cost.dashboard'),
        render: () => <SpecialtyCard key={id} id={id} evidence={evidence} />,
      };
    });
    const actor = pocPlan.detectorActor !== undefined;
    const url = parameters.customerUrl.trim() !== '';
    const email = access.identity.email !== '';
    const emailChip = { tone: (email ? 'ok' : 'warn') as Tone, label: t('v7.pre.email') };
    const urlChip = { tone: (url ? 'ok' : 'warn') as Tone, label: t('v7.pre.url') };
    return [
      ...dashboards,
      { key: 'notebook', feature: 'documents', title: t('v7.kit.notebook.title'), product: t('v7.product.notebook'), why: t('v7.kit.notebook.why'), done: pocPlan.notebook !== undefined, doneLabel: t('builder.kit.created'), prereqs: [logoChip], cost: t('v7.cost.notebook'), render: () => <PocDocumentKit type="notebook" /> },
      { key: 'launchpad', feature: 'documents', title: t('v7.kit.launchpad.title'), product: t('v7.product.launchpad'), why: t('v7.kit.launchpad.why'), done: pocPlan.launchpad !== undefined, doneLabel: t('builder.kit.created'), prereqs: [logoChip], cost: t('v7.cost.dashboard'), render: () => <PocDocumentKit type="launchpad" /> },
      { key: 'slos', feature: 'slos', title: t('v7.kit.slos.title'), product: t('v7.product.slos'), why: t('v7.kit.slos.why'), done: (pocPlan.slos ?? []).length > 0, doneLabel: created((pocPlan.slos ?? []).length), prereqs: [], cost: t('v7.cost.slos'), render: () => <SloKit /> },
      { key: 'guardians', feature: 'guardian', title: t('v7.kit.guardians.title'), product: t('v7.product.guardians'), why: t('v7.kit.guardians.why'), done: (pocPlan.guardians ?? []).length > 0, doneLabel: created((pocPlan.guardians ?? []).length), prereqs: [{ tone: (pocPlan.slos ?? []).length > 0 ? 'ok' : 'info', label: t('v7.pre.slos') }], cost: t('v7.cost.guardians'), render: () => <GuardianKit /> },
      { key: 'detectors', feature: 'anomaly', title: t('v7.kit.detectors.title'), product: t('v7.product.detectors'), why: t('v7.kit.detectors.why'), done: (pocPlan.detectors ?? []).length > 0, doneLabel: created((pocPlan.detectors ?? []).length), prereqs: [{ tone: actor ? 'ok' : 'warn', label: t('v7.pre.actor') }], cost: t('v7.cost.metrics'), render: () => <AnomalyKit /> },
      { key: 'triage', feature: 'workflows', title: t('v7.kit.triage.title'), product: t('v7.product.triage'), why: t('v7.kit.triage.why'), done: false, doneLabel: '', prereqs: [emailChip], cost: t('v7.cost.triage'), render: () => <WorkflowKit /> },
      // 3.9.5 (proposal v10, item 5): the SRE Agent — Dynatrace Intelligence's incident agent on every analysed problem.
      { key: 'sre', feature: 'workflows', title: t('sre.kit.title'), product: t('sre.kit.product'), why: t('sre.kit.why'), done: false, doneLabel: '', prereqs: [{ tone: 'info', label: t('sre.pre.agentic') }], cost: t('sre.kit.cost'), render: () => <SreAgentKit /> },
      // 3.9.8: the owner's daily problem-impact report — the SRE Agent on the groups that reached the most users and entities.
      { key: 'impact', feature: 'workflows', title: t('imp.kit.title'), product: t('imp.kit.product'), why: t('imp.kit.why'), done: false, doneLabel: '', prereqs: [emailChip, { tone: 'info', label: t('sre.pre.agentic') }], cost: t('imp.kit.cost'), render: () => <ImpactKit /> },
      // 3.9.9: the first day of the PoC as a PDF for the customer — what Dynatrace discovered and analysed in 24 hours.
      { key: 'firstday', feature: 'workflows', title: t('fdk.title'), product: t('fdk.product'), why: t('fdk.why'), done: false, doneLabel: '', prereqs: [emailChip], cost: t('fdk.cost'), render: () => <FirstDayKit /> },
      { key: 'weekly', feature: 'workflows', title: t('v7.kit.weekly.title'), product: t('v7.product.weekly'), why: t('v7.kit.weekly.why'), done: false, doneLabel: '', prereqs: [emailChip], cost: t('v7.cost.weekly'), render: () => <WeeklyKit /> },
      { key: 'capacity', feature: 'workflows', title: t('v7.kit.capacity.title'), product: t('v7.product.capacity'), why: t('v7.kit.capacity.why'), done: false, doneLabel: '', prereqs: [emailChip], cost: t('v7.cost.metrics'), render: () => <CapacityKit /> },
      { key: 'tokens', feature: 'workflows', title: t('v7.kit.tokens.title'), product: t('v7.product.tokens'), why: t('v7.kit.tokens.why'), done: false, doneLabel: '', prereqs: [emailChip], cost: t('v7.cost.none'), render: () => <TokenKit /> },
      { key: 'browser', feature: 'synthetic', title: t('v7.kit.browser.title'), product: t('v7.product.browser'), why: t('v7.kit.browser.why'), done: (pocPlan.monitors ?? []).some((monitor) => monitor.type === 'BROWSER'), doneLabel: t('builder.kit.created'), prereqs: [urlChip], cost: t('v7.cost.synthetic'), render: () => <MonitorKit type="BROWSER" /> },
      { key: 'http', feature: 'synthetic', title: t('v7.kit.http.title'), product: t('v7.product.http'), why: t('v7.kit.http.why'), done: (pocPlan.monitors ?? []).some((monitor) => monitor.type !== 'BROWSER'), doneLabel: t('builder.kit.created'), prereqs: [urlChip], cost: t('v7.cost.synthetic'), render: () => <MonitorKit /> },
      { key: 'pipeline', feature: 'openpipeline', title: t('v7.kit.pipeline.title'), product: t('v7.product.pipeline'), why: t('v7.kit.pipeline.why'), done: pocPlan.pipeline !== undefined, doneLabel: t('builder.kit.created'), prereqs: [], cost: t('v7.cost.pipeline'), render: () => <OpenPipelineKit /> },
    ];
  }, [t, formatNumber, pocPlan, parameters.customerUrl, access.identity.email, logoSrc, evidence]); // eslint-disable-line react-hooks/exhaustive-deps

  const register = createdItems(pocPlan, documentLink);
  const done = cards.filter((card) => card.done).length;
  const tracked = cards.filter((card) => card.doneLabel !== '').length;
  const openCard = open === null ? null : cards.find((card) => card.key === open && card.feature === page) ?? null;
  const ownCards = openCard === null ? [] : cards.filter((card) => card.feature === openCard.feature);
  const openIndex = openCard === null ? -1 : ownCards.indexOf(openCard);

  // 3.9.5: the address follows the page and the open kit (replaced, never pushed), so a reload opens the same window.
  const openKey = openCard?.key ?? null;
  useEffect(() => {
    const search = searchFor(location.search, page, openKey);
    if (search !== location.search) void navigate({ pathname: location.pathname, search, hash: location.hash }, { replace: true });
  }, [page, openKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const path = PATH.flatMap((key) => {
    const card = cards.find((item) => item.key === key);
    return card === undefined || card.done ? [] : [card];
  });
  const next = path[0] ?? null;

  const go = (target: Page) => {
    setOpen(null);
    setPage(target);
    setQuery('');
    setFilter('all');
  };
  const openKit = (key: string) => {
    const card = cards.find((item) => item.key === key);
    if (card !== undefined) setPage(card.feature);
    setOpen(key);
  };
  /** What the menu counts beside each feature: created of offered where a kit can be created, else the kits. */
  const countOf = (item: Feature): string => {
    if (item === 'inventory') return formatNumber(register.length);
    const own = cards.filter((card) => card.feature === item);
    const tracking = own.filter((card) => card.doneLabel !== '');
    if (item === 'slos') return formatNumber((pocPlan.slos ?? []).length);
    if (item === 'synthetic') return formatNumber((pocPlan.monitors ?? []).length);
    if (item === 'anomaly') return formatNumber((pocPlan.detectors ?? []).length);
    if (item === 'guardian') return `${formatNumber((pocPlan.guardians ?? []).length)}/5`;
    if (tracking.length === 0) return formatNumber(own.length);
    return `${formatNumber(tracking.filter((card) => card.done).length)}/${formatNumber(tracking.length)}`;
  };
  const pills: PillItem[] = [
    { id: 'home', label: t('v9.home'), icon: HomeIcon, testId: 'builder-feature-home' },
    ...FEATURES.map((item) => ({
      id: item,
      label: t(`v8.feature.${item}` as StringKey),
      icon: FEATURE_ICON[item],
      n: countOf(item),
      feature: item,
      testId: `builder-feature-${item}`,
      sepBefore: item === 'inventory',
    })),
  ];

  const crumbs: Crumb[] = [{ label: t('nav.builder'), onClick: page === 'home' ? undefined : () => go('home'), testId: 'builder-crumb-home' }];
  if (page !== 'home') crumbs.push({ label: t(`v8.feature.${page}` as StringKey), testId: 'builder-crumb-feature' });

  const kitCardView = (card: KitCard, isNext = false, onHome = false) => (
    <KitCardView key={card.key} card={card} isNext={isNext} onHome={onHome} onOpen={() => openKit(card.key)} />
  );

  return (
    <DashboardLogoContext.Provider value={logo}>
      <Stack gap="section">
        <SectionIntro titleKey="builder.title" questionKey="builder.question" takeawayKey="builder.takeaway" />

        <PartnerTour page="builder" />

        <div ref={top} className="pvs-v9-head-block">
          <Stack gap="group">
            <Crumbs items={crumbs} label={t('v9.crumbs')} />
            <PillNav items={pills} current={page} onSelect={(id) => go(id as Page)} label={t('v8.menu.builder')} testId="builder-menu" />
          </Stack>
        </div>

        {page === 'home' ? (
          <Stack gap="section" data-testid="builder-home">
            <Stack gap="group">
              <div className="pvs-v9-title">
                <div>
                  <Heading level={3} as="h2">
                    {t('v9.home.title')}
                  </Heading>
                  <Text className="pvs-caption">{t('v9.home.body')}</Text>
                </div>
                <div className="pvs-v9-logo" data-testid="builder-logo">
                  {logoSrc === null ? (
                    <Text className="pvs-caption">
                      {t('builder.logo.none')}{' '}
                      <Link as={RouterLink} to="/settings">
                        {t('builder.logo.toSettings')}
                      </Link>
                    </Text>
                  ) : (
                    <>
                      <img src={logoSrc} alt={customer === '' ? t('builder.logo.alt') : customer} />
                      <Checkbox value={includeLogo} onChange={(value) => setIncludeLogo(value === true)} data-testid="builder-logo-include">
                        {t('v8.logo.include')}
                      </Checkbox>
                    </>
                  )}
                </div>
              </div>
              <HomeKpis
                done={done}
                tracked={tracked}
                dashboards={SPECIALTY_IDS.filter((id) => pocPlan.specialtyDashboards?.[id] !== undefined).length}
                packDone={STARTER_PACK.every((id) => pocPlan.specialtyDashboards?.[id] !== undefined)}
                slos={(pocPlan.slos ?? []).length}
                workflows={cards.filter((card) => card.feature === 'workflows').length}
                email={access.identity.email !== ''}
                monitors={(pocPlan.monitors ?? []).length}
                url={parameters.customerUrl.trim() !== ''}
                guardians={(pocPlan.guardians ?? []).length}
                onGo={go}
              />
            </Stack>
            <Stack gap="group" data-testid="builder-next">
              <div className="pvs-v9-title">
                <div>
                  <Heading level={4} as="h3">
                    {t('v9.next.title')}
                  </Heading>
                  <Text className="pvs-caption">{t('v9.next.caption')}</Text>
                </div>
              </div>
              {next === null ? (
                <Text className="pvs-caption">{t('v8.next.none')}</Text>
              ) : (
                <ul className="pvs-v9-cards">{path.slice(0, 3).map((card, index) => kitCardView(card, index === 0, true))}</ul>
              )}
            </Stack>
            {!canCreate && <Text className="pvs-caption">{t('builder.seOnly')}</Text>}
          </Stack>
        ) : page === 'inventory' ? (
          <Stack gap="group" data-feature="inventory">
            <FeatureTitle feature="inventory" count={register.length} />
            <Inventory register={register} canCreate={canCreate} />
          </Stack>
        ) : (
          <FeaturePage
            feature={page}
            cards={cards.filter((card) => card.feature === page)}
            canCreate={canCreate}
            view={view}
            onView={setView}
            query={query}
            onQuery={setQuery}
            filter={filter}
            onFilter={setFilter}
            nextKey={next?.key ?? null}
            render={kitCardView}
            onOpen={openKit}
          />
        )}
        {/* 3.9.5 (proposal v10, item 3): the kit opens in a large window over its feature's page, which stays where it was. */}
        <KitModal
          card={openCard}
          canCreate={canCreate}
          onClose={() => setOpen(null)}
          prev={openIndex > 0 ? ownCards[openIndex - 1] ?? null : null}
          next={openIndex >= 0 ? ownCards[openIndex + 1] ?? null : null}
          onGo={openKit}
        />
      </Stack>
    </DashboardLogoContext.Provider>
  );
};

/** The title of a feature page: its name, where the customer sees what it creates, and how many kits it holds. */
const FeatureTitle = ({ feature, count }: { feature: Feature; count: number }) => {
  const { t, formatNumber } = useTranslation();
  const Icon = FEATURE_ICON[feature];
  return (
    <div className="pvs-v9-title" data-feature={feature}>
      <div>
        <Heading level={3} as="h2">
          <span className="pvs-v9-pill__icon" aria-hidden="true" style={{ marginRight: 8, verticalAlign: 'middle' }}>
            <Icon />
          </span>
          {t(`v8.feature.${feature}` as StringKey)}
        </Heading>
        <Text className="pvs-caption">
          {t(`v8.where.${feature}` as StringKey)}
          {feature === 'inventory' ? '' : ` · ${t('v9.kits', { n: formatNumber(count) })}`}
        </Text>
      </div>
    </div>
  );
};

/** v9: the six figures of the overview — each measured from the PoC plan, each opening its page. */
const HomeKpis = (props: {
  done: number;
  tracked: number;
  dashboards: number;
  packDone: boolean;
  slos: number;
  workflows: number;
  email: boolean;
  monitors: number;
  url: boolean;
  guardians: number;
  onGo: (page: Page) => void;
}) => {
  const { t, formatNumber } = useTranslation();
  const n = formatNumber;
  const items: { id: Page; label: string; icon: React.ComponentType; value: number; unit: string; chip?: { tone: Tone; label: string }; bar?: number; go: string }[] = [
    { id: 'inventory', label: t('v9.kpi.items'), icon: CheckmarkIcon, value: props.done, unit: t('v9.kpi.of', { total: n(props.tracked) }), bar: props.tracked, go: t('v9.kpi.inventory') },
    {
      id: 'dashboards',
      label: t('v8.feature.dashboards'),
      icon: ChartCollectionIcon,
      value: props.dashboards,
      unit: t('v9.kpi.of', { total: n(SPECIALTY_IDS.length) }),
      chip: props.packDone ? { tone: 'ok', label: t('v9.kpi.packDone') } : undefined,
      bar: SPECIALTY_IDS.length,
      go: t('v9.kpi.open', { name: t('v8.feature.dashboards') }),
    },
    { id: 'slos', label: t('v8.feature.slos'), icon: ServiceLevelObjectivesIcon, value: props.slos, unit: t('v9.kpi.measuring'), go: t('v9.kpi.open', { name: t('v8.feature.slos') }) },
    {
      id: 'workflows',
      label: t('v8.feature.workflows'),
      icon: AutomationsSignetIcon,
      value: props.workflows,
      unit: t('v9.kpi.toWorkflows'),
      chip: props.email ? undefined : { tone: 'warn', label: t('v9.kpi.noEmail') },
      go: t('v9.kpi.open', { name: t('v8.feature.workflows') }),
    },
    {
      id: 'synthetic',
      label: t('v9.kpi.monitors'),
      icon: SyntheticMonitoringSignetIcon,
      value: props.monitors,
      unit: t('v9.kpi.monitorsUnit'),
      chip: props.url ? undefined : { tone: 'warn', label: t('v9.kpi.noUrl') },
      go: t('v9.kpi.open', { name: t('v8.feature.synthetic') }),
    },
    { id: 'guardian', label: t('v9.kpi.guardians'), icon: SiteReliabilitySignetIcon, value: props.guardians, unit: t('v9.kpi.of', { total: n(5) }), bar: 5, go: t('v9.kpi.open', { name: t('v9.kpi.guardians') }) },
  ];
  return (
    <ul className="pvs-v9-kpis" data-testid="builder-summary" aria-label={t('builder.count', { n: n(props.done), total: n(props.tracked) })}>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <li key={item.id} className="pvs-v9-kpi" data-feature={item.id === 'inventory' ? undefined : item.id} data-testid={`builder-kpi-${item.id}`}>
            <span className="pvs-v9-kpi__label">
              <Icon />
              {item.label}
            </span>
            <span className="pvs-v9-kpi__value">
              <span>
                <b>{n(item.value)}</b>
                <span className="pvs-v9-kpi__unit">{item.unit}</span>
              </span>
              {item.chip !== undefined && (
                <span className="pvs-v7-chip" data-tone={item.chip.tone}>
                  {item.chip.label}
                </span>
              )}
            </span>
            {item.bar !== undefined && <Bar n={item.value} total={item.bar} label={`${item.label}: ${n(item.value)} ${item.unit}`} />}
            <span className="pvs-v9-kpi__foot">
              <Button variant="default" onClick={() => props.onGo(item.id)} data-testid={`builder-go-${item.id}`}>
                {item.go}
                <Button.Suffix>
                  <ArrowRightIcon />
                </Button.Suffix>
              </Button>
            </span>
          </li>
        );
      })}
    </ul>
  );
};

/** v9: one kit as a card — its icon, what it is for, its state and the button to its own page. */
/**
 * 3.9.1 (the owner: "deixar claro o framework no app"): the stage of the Autonomous Value Cycle each feature's kits carry
 * out (features/valueCycle/framework.ts — the same mapping as its steps' `builder` field); the inventory has none.
 */
const CYCLE_STAGE_OF: Partial<Record<Feature, StoryStageId>> = {
  documents: 'foundation',
  dashboards: 'cvaContext',
  openpipeline: 'cvaContext',
  anomaly: 'cause',
  synthetic: 'impact',
  workflows: 'action',
  slos: 'prevention',
  guardian: 'prevention',
};

/** "02 · Cause": the code and the name the menu gives the stage (config/navigation.ts, one source). */
const useCycleChip = () => {
  const { t } = useTranslation();
  return (feature: Feature): string | null => {
    const id = CYCLE_STAGE_OF[feature];
    const stage = id === undefined ? undefined : STORY_STAGES.find((item) => item.id === id);
    return id === undefined || stage === undefined ? null : `${CYCLE_CODE[id] ?? ''} · ${t(stage.labelKey)}`;
  };
};

const KitCardView = ({ card, isNext, onHome, onOpen }: { card: KitCard; isNext: boolean; onHome: boolean; onOpen: () => void }) => {
  const { t } = useTranslation();
  const Icon = FEATURE_ICON[card.feature];
  const needs = card.prereqs.some((pre) => pre.tone === 'warn');
  const id = card.key.startsWith('dash-') ? card.key.slice(5) : card.key;
  const cycle = useCycleChip()(card.feature);
  return (
    <li data-testid={onHome ? `builder-path-${id}` : `builder-kit-${id}`}>
      <div className="pvs-v9-card" data-feature={card.feature} data-created={card.done ? 'true' : 'false'} data-next={isNext ? 'true' : undefined}>
        <div className="pvs-v9-card__top">
          <b>{card.title}</b>
          <span className="pvs-v9-icon" aria-hidden="true">
            <Icon />
          </span>
        </div>
        <span className="pvs-v9-card__why">{card.why}</span>
        <span className="pvs-v9-card__meta">
          {cycle !== null && (
            <span className="pvs-v7-chip" data-tone="cycle" title={t('builder.cva.label')} data-testid={`builder-cycle-${id}`}>
              {cycle}
            </span>
          )}
          <span>{card.product}</span>
          {card.done ? (
            <span className="pvs-v7-chip" data-tone="ok">
              {card.doneLabel}
            </span>
          ) : (
            <span className="pvs-v7-chip" data-tone={needs ? 'warn' : isNext ? 'edge' : undefined}>
              {needs ? t('v8.kit.needs') : isNext ? t('v7.path.next') : t('builder.kit.ready')}
            </span>
          )}
        </span>
        <span className="pvs-v9-card__go">
          <Button
            variant={isNext ? 'accent' : 'emphasized'}
            color={isNext ? 'primary' : 'neutral'}
            onClick={onOpen}
            data-testid={isNext && onHome ? 'builder-next-open' : onHome ? `builder-path-open-${id}` : card.key.startsWith('dash-') ? `builder-details-${id}` : `builder-open-${id}`}
          >
            {card.done ? t('v9.kit.update') : t('v9.kit.see')}
          </Button>
        </span>
      </div>
    </li>
  );
};

/** v9: a feature's page — cards or a list, a search and the state, the starter pack on the dashboards. */
const FeaturePage = (props: {
  feature: Exclude<Feature, 'inventory'>;
  cards: KitCard[];
  canCreate: boolean;
  view: View;
  onView: (view: View) => void;
  query: string;
  onQuery: (query: string) => void;
  filter: StateFilter;
  onFilter: (filter: StateFilter) => void;
  nextKey: string | null;
  render: (card: KitCard, isNext?: boolean) => React.ReactNode;
  onOpen: (key: string) => void;
}) => {
  const { t } = useTranslation();
  const q = props.query.trim().toLowerCase();
  const shown = props.cards.filter(
    (card) =>
      (props.filter === 'all' || (props.filter === 'created') === card.done) &&
      (q === '' || `${card.title} ${card.why} ${card.product}`.toLowerCase().includes(q)),
  );
  const Icon = FEATURE_ICON[props.feature];
  return (
    <Stack gap="group" id={`builder-page-${props.feature}`} data-feature={props.feature} data-testid={`builder-page-${props.feature}`}>
      <FeatureTitle feature={props.feature} count={props.cards.length} />
      {props.feature === 'dashboards' && props.canCreate && <StarterPack />}
      <div className="pvs-v9-tools">
        <ToggleButtonGroup name="pvs-builder-view" value={props.view} onChange={(value: string) => props.onView(value as View)} aria-label={t('v9.view.aria')} data-testid="builder-view">
          <ToggleButtonGroup.Item value="cards">{t('v9.view.cards')}</ToggleButtonGroup.Item>
          <ToggleButtonGroup.Item value="list">{t('v9.view.list')}</ToggleButtonGroup.Item>
        </ToggleButtonGroup>
        <span className="pvs-v9-tools__search">
          <TextInput value={props.query} onChange={(value) => props.onQuery(value.slice(0, 60))} placeholder={t('v9.search')} aria-label={t('v9.search')} data-testid="builder-search" />
        </span>
        <span className="pvs-v9-tools__grow" />
        <ToggleButtonGroup name="pvs-builder-filter" value={props.filter} onChange={(value: string) => props.onFilter(value as StateFilter)} aria-label={t('v9.filter.aria')} data-testid="builder-filter">
          <ToggleButtonGroup.Item value="all">{t('v9.filter.all')}</ToggleButtonGroup.Item>
          <ToggleButtonGroup.Item value="created">{t('v9.filter.created')}</ToggleButtonGroup.Item>
          <ToggleButtonGroup.Item value="todo">{t('v9.filter.todo')}</ToggleButtonGroup.Item>
        </ToggleButtonGroup>
      </div>
      {shown.length === 0 ? (
        <Text className="pvs-caption">{q === '' ? t('v9.filter.none') : t('v9.search.none', { q: props.query.trim() })}</Text>
      ) : props.view === 'cards' ? (
        <ul className="pvs-v9-cards" data-feature={props.feature}>
          {shown.map((card) => props.render(card, card.key === props.nextKey))}
        </ul>
      ) : (
        <table className="pvs-v9-list" data-testid="builder-list">
          <thead>
            <tr>
              <th scope="col">{t('v9.list.kit')}</th>
              <th scope="col">{t('v9.kit.product')}</th>
              <th scope="col">{t('v9.list.state')}</th>
              <th scope="col">
                <span className="pvs-sr-only">{t('v9.list.open')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((card) => {
              const id = card.key.startsWith('dash-') ? card.key.slice(5) : card.key;
              const needs = card.prereqs.some((pre) => pre.tone === 'warn');
              return (
                <tr key={card.key} data-testid={`builder-row-${id}`}>
                  <td>
                    <span className="pvs-v9-list__name" data-feature={card.feature}>
                      <span className="pvs-v9-icon" aria-hidden="true">
                        <Icon />
                      </span>
                      <span>
                        <b>{card.title}</b>
                        <small>{card.why}</small>
                      </span>
                    </span>
                  </td>
                  <td>{card.product}</td>
                  <td>
                    <span className="pvs-v7-chip" data-tone={card.done ? 'ok' : needs ? 'warn' : undefined}>
                      {card.done ? card.doneLabel : needs ? t('v8.kit.needs') : t('builder.kit.ready')}
                    </span>
                  </td>
                  <td>
                    <Button variant="default" onClick={() => props.onOpen(card.key)} data-testid={`builder-row-open-${id}`}>
                      {card.done ? t('v9.kit.update') : t('v9.kit.see')}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {!props.canCreate && <Text className="pvs-caption">{t('builder.seOnly')}</Text>}
    </Stack>
  );
};

/**
 * 3.9.5 (proposal v10, item 3, decision D3 — docs/v3.4/design/proposta-visual/v10-melhorias-3.9.4.html#popup): a kit opens
 * in a large window over its feature's page (a page of its own in 3.8.7–3.9.4), so the SE never loses the place. On top the
 * way it was reached, the kit's icon, name and state; the kit's form on the left — the same kit components and confirmations
 * — and what it is on the right; at the foot Close, the previous and the next kit of the feature. Esc closes it; on a phone
 * it takes the whole screen. The overview and the inventory stay pages.
 */
const KitModal = ({
  card,
  canCreate,
  onClose,
  prev,
  next,
  onGo,
}: {
  card: KitCard | null;
  canCreate: boolean;
  onClose: () => void;
  prev: KitCard | null;
  next: KitCard | null;
  onGo: (key: string) => void;
}) => {
  const { t } = useTranslation();
  if (card === null) return <Modal show={false} title="" onDismiss={onClose} size="large" />;
  const Icon = FEATURE_ICON[card.feature];
  const needs = card.prereqs.some((pre) => pre.tone === 'warn');
  const state = card.done ? card.doneLabel : needs ? t('v8.kit.needs') : t('builder.kit.ready');
  return (
    <Modal
      show
      size="large"
      onDismiss={onClose}
      className="pvs-v9-kitmodal"
      data-testid="builder-kit-modal"
      title={
        <div className="pvs-v9-mhead" data-feature={card.feature}>
          <span className="pvs-v9-mhead__crumb">
            {t('nav.builder')} / {t(`v8.feature.${card.feature}` as StringKey)}
          </span>
          <span className="pvs-v9-mhead__name">
            <span className="pvs-v9-icon" aria-hidden="true">
              <Icon />
            </span>
            <Heading level={4} as="h2">
              {card.title}
            </Heading>
            <span className="pvs-v7-chip" data-tone={card.done ? 'ok' : needs ? 'warn' : undefined} data-testid="builder-kit-state">
              {state}
            </span>
          </span>
        </div>
      }
      footer={
        <nav className="pvs-v9-mfoot" aria-label={t('v9.kit.footNav')} data-testid="builder-kit-foot">
          <Button variant="default" onClick={onClose} data-testid="builder-sheet-close">
            {t('builder.modal.close')}
          </Button>
          <span className="pvs-v9-mfoot__grow" />
          {prev !== null && (
            <Button variant="default" onClick={() => onGo(prev.key)} aria-label={t('builder.modal.prevName', { name: prev.title })} data-testid="builder-kit-prev">
              <Button.Prefix>
                <ArrowLeftIcon />
              </Button.Prefix>
              {t('builder.modal.prev')}
            </Button>
          )}
          {next !== null && (
            <Button variant="default" onClick={() => onGo(next.key)} data-testid="builder-kit-next">
              {t('v9.kit.next', { name: next.title })}
              <Button.Suffix>
                <ArrowRightIcon />
              </Button.Suffix>
            </Button>
          )}
        </nav>
      }
    >
      <div key={card.key} className="pvs-v9-page pvs-v9-page--modal" data-testid="builder-kit-page" data-kit={card.key} data-feature={card.feature}>
        <div className="pvs-v9-page__main">
          <Text className="pvs-caption">{card.why}</Text>
          {canCreate ? card.render() : <Text className="pvs-caption">{t('builder.seOnly')}</Text>}
        </div>
        <aside className="pvs-v9-side" aria-label={t('v9.kit.about')} data-testid="builder-kit-about">
          <div className="pvs-v9-box">
            <Text>
              <strong>{t('v9.kit.about')}</strong>
            </Text>
            <dl>
              <dt>{t('v9.kit.product')}</dt>
              <dd className="pvs-v7-kit__product">{card.product}</dd>
              <dt>{t('v9.kit.reads')}</dt>
              <dd>{card.cost}</dd>
              <dt>{t('v9.kit.where')}</dt>
              <dd>{t(`v8.where.${card.feature}` as StringKey)}</dd>
              <dt>{t('v9.list.state')}</dt>
              <dd>
                <span className="pvs-v7-chip" data-tone={card.done ? 'ok' : needs ? 'warn' : undefined}>
                  {state}
                </span>
              </dd>
            </dl>
          </div>
          <div className="pvs-v9-box">
            <Text>
              <strong>{t('v9.kit.pre')}</strong>
            </Text>
            {card.prereqs.length === 0 ? (
              <Text className="pvs-caption">{t('v9.kit.preNone')}</Text>
            ) : (
              <div className="pvs-v9-chips">
                {card.prereqs.map((pre) => (
                  <span key={pre.label} className="pvs-v7-chip" data-tone={pre.tone}>
                    {pre.tone === 'ok' ? '✓ ' : pre.tone === 'warn' ? '! ' : ''}
                    {pre.label}
                  </span>
                ))}
              </div>
            )}
            {needs && (
              <Link as={RouterLink} to="/settings?tab=plan" onClick={onClose}>
                {t('v7.pre.fix')}
              </Link>
            )}
          </div>
        </aside>
      </div>
    </Modal>
  );
};

/** 3.9.5: what the address asks for — a feature's page (`?kit=<feature>`) and, over it, one kit's window (`&item=<kit>`). */
export function kitFromSearch(search: string): { page: Page; open: string | null } {
  const params = new URLSearchParams(search);
  const kit = params.get('kit') ?? '';
  const page: Page = (FEATURES as readonly string[]).includes(kit) ? (kit as Feature) : 'home';
  const item = (params.get('item') ?? '').trim();
  if (page === 'home' || page === 'inventory' || !/^[a-z0-9-]{1,40}$/.test(item)) return { page, open: null };
  return { page, open: page === 'dashboards' && !item.startsWith('dash-') ? `dash-${item}` : item };
}

/** A kit's short name in the address (`overview` for the `dash-overview` card), as its test ids name it. */
export const kitParam = (key: string): string => (key.startsWith('dash-') ? key.slice(5) : key);

/** The address for a page and an open kit, every other parameter kept (the language, a field to land on). */
export function searchFor(search: string, page: Page, openKey: string | null): string {
  const params = new URLSearchParams(search);
  if (page === 'home') params.delete('kit');
  else params.set('kit', page);
  if (openKey === null) params.delete('item');
  else params.set('item', kitParam(openKey));
  const out = params.toString();
  return out === '' ? '' : `?${out}`;
}

/** v7-B: the recommended dashboards not created yet, created after one confirmation. */
const StarterPack = () => {
  const { t, formatNumber } = useTranslation();
  const { pocPlan } = useStudio();
  const create = useSpecialtyCreator();
  const missing = STARTER_PACK.filter((id) => pocPlan.specialtyDashboards?.[id] === undefined);
  const [phase, setPhase] = useState<'idle' | 'confirm' | 'busy' | 'done'>('idle');
  const [shared, setShared] = useState(true);
  const [result, setResult] = useState<{ created: SpecialtyId[]; failed: SpecialtyId[] } | null>(null);
  if (missing.length === 0 && phase !== 'done') return <Text className="pvs-caption">{t('v7.pack.all')}</Text>;
  return (
    <div className="pvs-v7-pack" data-testid="builder-pack">
      <div className="pvs-v7-pack__what">
        <Text>
          <strong>{t('v7.pack.title')}</strong>
        </Text>
        <Text className="pvs-caption">{t('v7.pack.what', { list: missing.map((id) => t(`dash3.${id}.name` as StringKey)).join(' · ') })}</Text>
      </div>
      {phase === 'done' && result !== null ? (
        <Text data-testid="builder-pack-result">{t(result.failed.length === 0 ? 'v7.pack.done' : 'v7.pack.partial', { n: formatNumber(result.created.length), failed: formatNumber(result.failed.length) })}</Text>
      ) : (
        <Button variant="emphasized" disabled={phase === 'busy'} onClick={() => setPhase('confirm')} data-testid="builder-pack-create">
          {phase === 'busy' ? t('v7.pack.busy') : t('v7.pack.create', { n: formatNumber(missing.length) })}
        </Button>
      )}
      <Modal show={phase === 'confirm'} title={t('v7.pack.confirm.title')} onDismiss={() => setPhase('idle')} data-testid="builder-pack-confirm">
        <Stack gap="group">
          <Paragraph>{t('v7.pack.confirm.body', { n: formatNumber(missing.length) })}</Paragraph>
          <ul>
            {missing.map((id) => (
              <li key={id}>{t(`dash3.${id}.name` as StringKey)}</li>
            ))}
          </ul>
          <Checkbox value={shared} onChange={(value) => setShared(value === true)} data-testid="builder-pack-shared">
            {t('v7.pack.shared')}
          </Checkbox>
          <div className="pvs-v7-row">
            <Button onClick={() => setPhase('idle')}>{t('v7.pack.cancel')}</Button>
            <Button
              variant="emphasized"
              onClick={() => {
                setPhase('busy');
                void create(missing, shared).then((outcome) => {
                  setResult(outcome);
                  setPhase('done');
                });
              }}
              data-testid="builder-pack-go"
            >
              {t('v7.pack.go', { n: formatNumber(missing.length) })}
            </Button>
          </div>
        </Stack>
      </Modal>
    </div>
  );
};

/** v7-B: the inventory as a timeline — what the PoC created, by day, newest first — and the clean-up. */
const Inventory = ({ register, canCreate }: { register: CreatedItem[]; canCreate: boolean }) => {
  const { t, formatDateTime, formatDay } = useTranslation();
  const days = useMemo(() => {
    const sorted = [...register].sort((a, b) => (b.ref.createdAt || '').localeCompare(a.ref.createdAt || ''));
    const groups = new Map<string, CreatedItem[]>();
    for (const item of sorted) {
      const day = item.ref.createdAt === '' ? '' : item.ref.createdAt.slice(0, 10);
      groups.set(day, [...(groups.get(day) ?? []), item]);
    }
    return [...groups.entries()];
  }, [register]);
  return (
    <Stack gap="group">
      <Stack gap="tight">
        <Heading level={4} as="h2">
          {t('builder.ledger.title')}
        </Heading>
        <Paragraph className="pvs-prose">{t('builder.ledger.body')}</Paragraph>
      </Stack>
      {canCreate && register.length > 0 && <CleanupPanel />}
      {register.length === 0 ? (
        <Text className="pvs-muted">{t('builder.ledger.none')}</Text>
      ) : (
        <ol className="pvs-v7-timeline" data-testid="builder-ledger">
          {days.map(([day, items]) => (
            <li key={day || 'undated'}>
              <span className="pvs-v7-timeline__day">{day === '' ? '—' : formatDay(day)}</span>
              <ol className="pvs-ledger">
                {items.map((item) => (
                  <li key={item.key} className="pvs-ledger__row">
                    <span className="pvs-ledger__when">{item.ref.createdAt === '' ? '—' : formatDateTime(item.ref.createdAt)}</span>
                    <span className="pvs-ledger__what">{t(`builder.ledger.${item.type}` as StringKey, { name: item.ref.name })}</span>
                    <span className="pvs-ledger__who">
                      {item.ref.shared ? t('builder.ledger.shared') : t('builder.ledger.private')}
                      {item.ref.createdBy === null || item.ref.createdBy === undefined ? '' : ` · ${item.ref.createdBy}`}
                    </span>
                    {item.link !== null && (
                      <Link href={item.link} target="_blank" rel="noopener noreferrer">
                        {t('builder.kit.open')} <ExternalLinkIcon />
                      </Link>
                    )}
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ol>
      )}
      {canCreate && register.length === 0 && <CleanupPanel />}
      {/* 3.9.13: what the Builder created and the register lost (a reinstall) can be brought back from the environment. */}
      {canCreate && <RecoverRegister />}
      <Text className="pvs-caption">{t('builder.ledger.next')}</Text>
    </Stack>
  );
};
