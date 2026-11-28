import React, { useEffect, useMemo, useState } from 'react';

import { getDocumentLink } from '@dynatrace-sdk/navigation';
import { Button } from '@dynatrace/strato-components/buttons';
import { Checkbox } from '@dynatrace/strato-components/forms';
import { Modal, Sheet } from '@dynatrace/strato-components/overlays';
import { Heading, Link, Paragraph, Text } from '@dynatrace/strato-components/typography';
import {
  ChartCollectionIcon,
  DynatraceIntelligenceSignetIcon,
  DocumentStackIcon,
  ExternalLinkIcon,
  FlowIcon,
  ListIcon,
  ServiceLevelObjectivesIcon,
  SiteReliabilitySignetIcon,
  SyntheticMonitoringSignetIcon,
  AutomationsSignetIcon,
} from '@dynatrace/strato-icons';
import { Link as RouterLink } from 'react-router-dom';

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
import { AnomalyKit, OpenPipelineKit } from '../features/builder/PocSettingsKits';
import { listSlos, wholeSloIds } from '../features/builder/pocAutomation';
import { PocDocumentKit } from '../features/builder/PocDocumentKit';
import { PartnerTour } from '../features/v7/PartnerTour';
import type { StringKey } from '../i18n/strings';
import { useTranslation } from '../i18n/useTranslation';
import { CUT_SLO_ID } from '../models/pocPlan';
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
export const STARTER_PACK: readonly SpecialtyId[] = ['overview', 'sre', 'aiops', 'cloud'];

export const PocBuilder = () => {
  const { t, formatNumber } = useTranslation();
  const { parameters, pocPlan, setPocPlan } = useStudio();
  const access = useAccess();
  const evidence = useDashboardEvidence();
  const [includeLogo, setIncludeLogo] = useState(true);
  const [logoSrc, setLogoSrc] = useState<string | null>(null);
  const [feature, setFeature] = useState<Feature>('dashboards');
  const [open, setOpen] = useState<string | null>(null);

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
    if (!cutSlos || !access.canManageAccess) return;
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
  }, [cutSlos, access.canManageAccess, pocPlan, setPocPlan]);

  const customer = parameters.customerName.trim();
  const logo = includeLogo && logoSrc !== null ? { src: logoSrc, alt: customer === '' ? t('builder.logo.alt') : customer } : undefined;
  const canCreate = access.canManageAccess;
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
  const openCard = open === null ? null : cards.find((card) => card.key === open) ?? null;
  const featureCards = feature === 'inventory' ? [] : cards.filter((card) => card.feature === feature);

  // The recommended order: the first step not done is the next one, offered in the top line.
  const path = ['dash-overview', 'slos', 'detectors', 'guardians', 'browser', 'dash-aiops'].flatMap((key) => {
    const card = cards.find((item) => item.key === key);
    return card === undefined ? [] : [card];
  });
  const next = path.find((step) => !step.done) ?? null;
  const openKit = (key: string) => {
    const card = cards.find((item) => item.key === key);
    if (card !== undefined) setFeature(card.feature);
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
  const Icon = FEATURE_ICON[feature];

  return (
    <DashboardLogoContext.Provider value={logo}>
      <Stack gap="section">
        <SectionIntro titleKey="builder.title" questionKey="builder.question" takeawayKey="builder.takeaway" />

        <PartnerTour page="builder" />

        <div className="pvs-v8-topline" data-testid="builder-summary">
          <Text className="pvs-v8-topline__count">
            <strong>{t('v8.created', { n: formatNumber(done), total: formatNumber(tracked) })}</strong>
          </Text>
          <div className="pvs-v8-meter" role="img" aria-label={t('builder.count', { n: formatNumber(done), total: formatNumber(tracked) })}>
            <span style={{ width: `${tracked === 0 ? 0 : Math.round((done / tracked) * 100)}%` }} />
          </div>
          {next !== null ? (
            <div className="pvs-v8-next" data-testid="builder-next">
              <span className="pvs-v7-chip" data-tone="edge">
                {t('v7.path.next')}
              </span>
              <Text>{next.title}</Text>
              <Button variant="emphasized" color="primary" onClick={() => openKit(next.key)} data-testid="builder-next-open">
                {t('v8.next.open')}
              </Button>
            </div>
          ) : (
            <Text className="pvs-caption">{t('v8.next.none')}</Text>
          )}
          <div className="pvs-v8-logo" data-testid="builder-logo">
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

        <div className="pvs-v8-bld">
          <nav className="pvs-v8-nav" aria-label={t('v8.menu.builder')} data-testid="builder-menu">
            {FEATURES.map((item) => {
              const ItemIcon = FEATURE_ICON[item];
              return (
                <React.Fragment key={item}>
                  {item === 'inventory' && <span className="pvs-v8-nav__sep" aria-hidden="true" />}
                  <button
                    type="button"
                    className="pvs-v8-nav__item"
                    data-feature={item}
                    aria-current={feature === item ? 'page' : undefined}
                    onClick={() => setFeature(item)}
                    data-testid={`builder-feature-${item}`}
                  >
                    <span className="pvs-v8-nav__icon" aria-hidden="true">
                      <ItemIcon />
                    </span>
                    <span className="pvs-v8-nav__label">{t(`v8.feature.${item}` as StringKey)}</span>
                    <span className="pvs-v8-nav__n">{countOf(item)}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </nav>

          <Stack gap="group">
            <div className="pvs-v8-head" data-feature={feature}>
              <Heading level={3} as="h2">
                {t(`v8.feature.${feature}` as StringKey)}
              </Heading>
              <Text className="pvs-caption">{t(`v8.where.${feature}` as StringKey)}</Text>
            </div>
            {feature === 'inventory' ? (
              <Inventory register={register} canCreate={canCreate} />
            ) : (
              <>
                {feature === 'dashboards' && canCreate && <StarterPack />}
                <ul className="pvs-v8-kits" data-feature={feature}>
                  {featureCards.map((card) => (
                    <li key={card.key} data-testid={card.key.startsWith('dash-') ? `builder-kit-${card.key.slice(5)}` : `builder-kit-${card.key}`}>
                      <button
                        type="button"
                        className="pvs-v8-kit"
                        data-feature={card.feature}
                        onClick={() => setOpen(card.key)}
                        data-created={card.done ? 'true' : 'false'}
                        data-testid={card.key.startsWith('dash-') ? `builder-details-${card.key.slice(5)}` : `builder-open-${card.key}`}
                      >
                        <span className="pvs-v8-kit__icon" aria-hidden="true">
                          <Icon />
                        </span>
                        <span className="pvs-v8-kit__text">
                          <b>{card.title}</b>
                          <span>{card.why}</span>
                        </span>
                        {card.done ? (
                          <span className="pvs-v7-chip" data-tone="ok">
                            {card.doneLabel}
                          </span>
                        ) : (
                          <span className="pvs-v7-chip" data-tone={card.prereqs.some((pre) => pre.tone === 'warn') ? 'warn' : undefined}>
                            {card.prereqs.some((pre) => pre.tone === 'warn') ? t('v8.kit.needs') : t('builder.kit.ready')}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
                {!canCreate && <Text className="pvs-caption">{t('builder.seOnly')}</Text>}
              </>
            )}
          </Stack>
        </div>

        <Sheet show={openCard !== null && canCreate} title={openCard?.title ?? ''} onDismiss={() => setOpen(null)} actions={<Button onClick={() => setOpen(null)} data-testid="builder-sheet-close">{t('builder.kit.close')}</Button>} data-testid="builder-sheet">
          {openCard !== null && (
            <Stack gap="group">
              <Text className="pvs-v7-kit__product">{openCard.product}</Text>
              <Text className="pvs-caption">
                {openCard.why} · {openCard.cost}
              </Text>
              {openCard.prereqs.length > 0 && (
                <div className="pvs-v7-kit__pre">
                  {openCard.prereqs.map((pre) => (
                    <span key={pre.label} className="pvs-v7-chip" data-tone={pre.tone}>
                      {pre.tone === 'ok' ? '✓ ' : pre.tone === 'warn' ? '! ' : ''}
                      {pre.label}
                    </span>
                  ))}
                  {openCard.prereqs.some((pre) => pre.tone === 'warn') && (
                    <Link as={RouterLink} to="/settings?tab=plan">
                      {t('v7.pre.fix')}
                    </Link>
                  )}
                </div>
              )}
              {openCard.render()}
            </Stack>
          )}
        </Sheet>
      </Stack>
    </DashboardLogoContext.Provider>
  );
};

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
      {canCreate && <CleanupPanel />}
      <Text className="pvs-caption">{t('builder.ledger.next')}</Text>
    </Stack>
  );
};
