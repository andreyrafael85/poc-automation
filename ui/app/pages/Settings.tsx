import React, { useEffect, useRef, useState } from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { Chip, MessageContainer } from '@dynatrace/strato-components/content';
import { Checkbox, NumberInputV2, TextArea, TextInput } from '@dynatrace/strato-components/forms';
import { Divider } from '@dynatrace/strato-components/layouts';
import { Heading, Paragraph, Text } from '@dynatrace/strato-components/typography';
import { ArrowLeftIcon } from '@dynatrace/strato-icons';

import { AccessSettings } from '../components/AccessSettings';
import { NewPocPanel, PersistenceNotice } from '../components/PersistenceNotice';
import { PocTransferPanel } from '../components/PocTransfer';
import { SectionIntro } from '../components/SectionIntro';
import { AssumptionsList } from '../components/AssumptionsList';
import { useAccess } from '../config/AccessContext';
import { safeWebUrl } from '../config/persistence';
import { useStudio } from '../config/StudioContext';
import { BRAND_COLOR, BRAND_TONES, type BrandTone } from '../design/palette';
import { ServiceUserPicker } from '../features/builder/ServiceUserPicker';
import { Callout, Cluster, Figure, Grid, Panel, Stack } from '../engine';
import '../engine/page-d.css';
import type { StringKey } from '../i18n/strings';
import { useTranslation, type Translation } from '../i18n/useTranslation';
import {
  EMPTY_DOWNTIME_INPUTS,
  formatMoney,
  suggestDowntimeRate,
  type DowntimeInputs,
} from '../models/cost';
import type { PillarId } from '../models/pillars';
import { parsePocPlan, type PocPlan } from '../models/pocPlan';
import { PocPlanEditor } from '../features/pocPlan/PocPlanEditor';
import { BudgetSettings } from '../features/consumption/ConsumptionLayers';
import { normaliseRateCard } from '../models/licensing';
import { type ReadinessItem } from '../engine/chart/ReadinessList';
import { STEP_LABEL, useReadiness, type ReadinessKey } from '../features/setup/readiness';
import { CustomerPreview, railSteps, ReadinessBadge, SettingsOverview, SettingsRail, stepState, ToolCards, TOOLS, type RailStep, type SettingsPage } from '../features/v7/SettingsRail';
import { Crumbs, type Crumb } from '../features/v9/PillNav';
import '../features/v8/v8.css';
import { PartnerTour } from '../features/v7/PartnerTour';
import '../features/v7/v7.css';
import { useFieldTarget } from '../utils/fieldTarget';
import { ALLOWED_LOGO_TYPES, MAX_LOGO_BYTES, isSafeImageDataUrl, validateLogo } from '../utils/logo';

/**
 * Engagement parameters.
 *
 * These exist so the app can be reused across engagements without any customer
 * detail being compiled into the bundle. From 3.2 they are kept on the tenant (see
 * `useTenantPersistence`); "New PoC" is what clears them, so the next presentation cannot
 * inherit a customer's branding by accident.
 *
 * The hourly rate is the one input that changes what numbers appear. It is
 * always labelled as an operator assumption, never as environment data.
 *
 * ## Tabs
 *
 * One draft and one Apply/Discard span every tab — the customer, cost, partner and rate-card
 * tabs and the pillar choices. Each tab is `keepMounted`, so
 * switching away hides a panel instead of unmounting it — the same "hidden but
 * still mounted" behaviour the page always had, now with Strato's keyboard model
 * and `aria-selected` wiring instead of hand-built pills.
 */

/** A labelled form control. The label is what the control's `aria-labelledby` points at. */
const Field = ({ id, label, children }: { id: string; label: string; children: React.ReactNode }) => (
  <Stack gap="tight">
    <Text id={id}>{label}</Text>
    {children}
  </Stack>
);

/**
 * The words for a refused logo.
 *
 * `validateLogo` (kept as is, with its tests) decides *whether* a file is
 * acceptable and returns an English `reason`. The reader of this page may not
 * read English, so the page says it in the active language: it names the same
 * four refusals from the same file facts, and falls back to the model's own
 * reason for anything it does not recognise.
 */
function logoRejection(file: File, fallbackReason: string, t: Translation['t']): string {
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) return t('settings.logo.err.svg');
  if (!(ALLOWED_LOGO_TYPES as readonly string[]).includes(file.type)) {
    return t('settings.logo.err.format', {
      type: file.type === '' ? t('settings.logo.err.unknownType') : file.type,
    });
  }
  if (file.size > MAX_LOGO_BYTES) {
    return t('settings.logo.err.size', {
      size: Math.round(file.size / 1024),
      max: MAX_LOGO_BYTES / 1024,
    });
  }
  if (file.size === 0) return t('settings.logo.err.empty');
  return fallbackReason;
}

/**
 * The tab `/settings?tab=…` opens: the PoC plan is the second, after "Customer & engagement". 3.6.6: the dashboards left
 * for the PoC builder; the old address `?tab=dashboards` is sent there by the router (`App.tsx`).
 */
// 3.7.7: the wizard opens the tab where each readiness step is done.
// 3.8.5 (v7-A): the preparation rail's steps and tools; the old tab names still open their step.
// 3.8.7 (v9): the overview opens first; the tools have a page of their own.
type SettingsStep = SettingsPage;
const SETTINGS_STEP_OF: Readonly<Record<string, SettingsStep>> = {
  overview: 'overview',
  tools: 'tools',
  customer: 'customer',
  plan: 'plan',
  automation: 'automation',
  cost: 'value',
  rate: 'value',
  value: 'value',
  partner: 'partner',
  prerequisites: 'partner',
  access: 'partner',
  assumptions: 'assumptions',
  budget: 'budget',
  move: 'move',
};

/** 3.8.5 (v7-A): a step of the rail — kept mounted, as the tabs were, so every draft survives a step change. */
const RailSection = ({ id, step, children }: { id: RailStep; step: SettingsStep; children: React.ReactNode }) => (
  <div hidden={id !== step} data-step={id}>
    {children}
  </div>
);

const SettingsForm = ({ imported, onImported }: { imported: string | null; onImported: (customer: string) => void }) => {
  const { parameters, setParameters, costModel, setCostModel, rateCard, setRateCard, selectedPillars, togglePillar, pocPlan, setPocPlan, persistence } =
    useStudio();
  const { t, formatNumber } = useTranslation();
  // Read once, on mount, from the address: no router needed (the page also renders outside one).
  const access = useAccess();
  const [step, setStep] = useState<SettingsStep>(() => {
    const tab = new URLSearchParams(window.location.search).get('tab') ?? '';
    return SETTINGS_STEP_OF[tab] ?? 'overview';
  });
  // A "Fill in" link names the exact field (`field=`): the page opens on its step and puts the cursor in it.
  useFieldTarget();
  const topRef = useRef<HTMLDivElement>(null);

  const [customerName, setCustomerName] = useState(parameters.customerName);
  const [engagementName, setEngagementName] = useState(parameters.engagementName);
  // 3.7.3: the customer's main web address — the first HTTP monitor the PoC Builder offers.
  const [customerUrl, setCustomerUrl] = useState(parameters.customerUrl);
  const customerUrlInvalid = customerUrl.trim() !== '' && safeWebUrl(customerUrl) === '';
  const [scopeDescription, setScopeDescription] = useState(parameters.scopeDescription);
  const [pocDescription, setPocDescription] = useState(parameters.pocDescription);
  const [logo, setLogo] = useState<string | null>(parameters.customerLogoDataUrl);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [dropOver, setDropOver] = useState(false);
  const [brandTone, setBrandTone] = useState<BrandTone>(parameters.brandTone);
  // 3.9.5 (proposal v10, item 1): the stored 'default' reads as "No colour (Dynatrace default)".
  const brandToneLabel = (tone: BrandTone): string =>
    tone === 'default' ? t('v395a.brand.none') : t(`settings.brand.${tone}` as StringKey);
  const [partnerName, setPartnerName] = useState(parameters.partnerName);
  const [partnerLogo, setPartnerLogo] = useState<string | null>(parameters.partnerLogoDataUrl);
  const [partnerLogoError, setPartnerLogoError] = useState<string | null>(null);

  const [rate, setRate] = useState<string>(
    costModel.ratePerHour === null ? '' : String(costModel.ratePerHour),
  );
  const [currencyLabel, setCurrencyLabel] = useState(costModel.currencyLabel);
  const [rateBasis, setRateBasis] = useState(costModel.rateBasis);
  const [downtimeRate, setDowntimeRate] = useState<string>(
    costModel.downtimeRatePerHour === null ? '' : String(costModel.downtimeRatePerHour),
  );
  const [downtimeBasis, setDowntimeBasis] = useState(costModel.downtimeBasis);
  const [builder, setBuilder] = useState<DowntimeInputs>(EMPTY_DOWNTIME_INPUTS);
  // The rate card and the pillars are part of the same draft as every other tab: nothing here
  // reaches the reports until Apply, and Discard puts it all back. (They used to commit on
  // every keystroke, so "one Apply for every tab" was not true of two of the four.)
  const [rateCardDraft, setRateCardDraft] = useState(rateCard);
  const [pillarDraft, setPillarDraft] = useState<readonly PillarId[]>(selectedPillars);
  // The PoC plan (3.2.5) joins the same draft. The dashboard reference is not part of it: the
  // dashboard is created or updated by its own button, at once.
  const [planDraft, setPlanDraft] = useState<PocPlan>(pocPlan);

  const fileInput = useRef<HTMLInputElement>(null);
  const partnerFileInput = useRef<HTMLInputElement>(null);

  // 3.9.11 (the owner: after "Apply all changes" the bar still said "Unsaved changes"): a draft is compared as it will be
  // saved — the texts trimmed, the URL made safe, the plan normalised —, so what Apply stores never reads as a change.
  const detailsDirty =
    customerName.trim() !== parameters.customerName ||
    engagementName.trim() !== parameters.engagementName ||
    safeWebUrl(customerUrl).trim() !== parameters.customerUrl ||
    scopeDescription.trim() !== parameters.scopeDescription ||
    pocDescription.trim() !== parameters.pocDescription ||
    logo !== parameters.customerLogoDataUrl ||
    brandTone !== parameters.brandTone ||
    partnerName.trim() !== parameters.partnerName ||
    partnerLogo !== parameters.partnerLogoDataUrl;

  const parsedRate = rate.trim() === '' ? null : Number(rate);
  const rateIsValid = parsedRate === null || (Number.isFinite(parsedRate) && parsedRate > 0);
  const parsedDowntime = downtimeRate.trim() === '' ? null : Number(downtimeRate);
  const downtimeIsValid =
    parsedDowntime === null || (Number.isFinite(parsedDowntime) && parsedDowntime > 0);
  const suggestion = suggestDowntimeRate(builder, currencyLabel, { t });
  const costDirty =
    (parsedDowntime !== null && parsedDowntime > 0 ? parsedDowntime : null) !== costModel.downtimeRatePerHour ||
    downtimeBasis.trim() !== costModel.downtimeBasis ||
    (parsedRate !== null && parsedRate > 0 ? parsedRate : null) !== costModel.ratePerHour ||
    currencyLabel.trim() !== costModel.currencyLabel ||
    rateBasis.trim() !== costModel.rateBasis;

  const normalisedDraft = normaliseRateCard(rateCardDraft);
  const rateCardDirty =
    normalisedDraft.enabled !== rateCard.enabled ||
    normalisedDraft.currencyLabel !== rateCard.currencyLabel ||
    normalisedDraft.usdToLocalRate !== rateCard.usdToLocalRate;
  const pillarsDirty =
    pillarDraft.length !== selectedPillars.length || pillarDraft.some((id) => !selectedPillars.includes(id));

  // 3.8.1: the service user and the account are saved by their own panel, never by Apply. 3.9.11: both sides normalised as
  // `setPocPlan` stores them (on a new install the stored plan gained keys the draft lacked, so it never read as saved).
  const planShape = (plan: PocPlan): string =>
    JSON.stringify({ ...parsePocPlan(JSON.parse(JSON.stringify(plan))), dashboard: null, detectorActor: undefined, detectorActorName: undefined, accountUuid: undefined, consumption: undefined });
  const planDirty = planShape(planDraft) !== planShape(pocPlan);
  // A manual criterion is nothing but its words, and a PoC cannot end before it starts.
  const planValid =
    (planDraft.startDate === null || planDraft.endDate === null || planDraft.endDate >= planDraft.startDate) &&
    planDraft.criteria.every((criterion) => criterion.metric !== 'manual' || criterion.text.trim() !== '');

  const anyDirty = detailsDirty || costDirty || rateCardDirty || pillarsDirty || planDirty;
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    if (anyDirty) setJustSaved(false);
  }, [anyDirty]);
  const savedWords =
    persistence.status === 'saving'
      ? t('settings.saved.saving')
      : persistence.status === 'forbidden' || persistence.status === 'error' || persistence.status === 'conflict'
        ? t('persist.header.problem')
        : persistence.status === 'off'
          ? t('settings.saved.session')
          : t('settings.saved.tenant');

  const resetDetails = () => {
    setCustomerName(parameters.customerName);
    setEngagementName(parameters.engagementName);
    setCustomerUrl(parameters.customerUrl);
    setScopeDescription(parameters.scopeDescription);
    setPocDescription(parameters.pocDescription);
    setLogo(parameters.customerLogoDataUrl);
    setLogoError(null);
    setBrandTone(parameters.brandTone);
    setPartnerName(parameters.partnerName);
    setPartnerLogo(parameters.partnerLogoDataUrl);
    setPartnerLogoError(null);
  };

  const resetCost = () => {
    setRate(costModel.ratePerHour === null ? '' : String(costModel.ratePerHour));
    setCurrencyLabel(costModel.currencyLabel);
    setRateBasis(costModel.rateBasis);
    setDowntimeRate(
      costModel.downtimeRatePerHour === null ? '' : String(costModel.downtimeRatePerHour),
    );
    setDowntimeBasis(costModel.downtimeBasis);
  };

  const resetRateCardAndPillars = () => {
    setRateCardDraft(rateCard);
    setPillarDraft(selectedPillars);
    setPlanDraft(pocPlan);
  };

  /**
   * Commits every section.
   *
   * The two rates are independent: a customer who knows their engineering cost
   * but not their downtime cost supplies one and leaves the other blank, and
   * both outcomes are saved. Neither field gates the other.
   */
  const applyAll = () => {
    setParameters({
      customerName,
      engagementName,
      scopeDescription,
      pocDescription,
      customerLogoDataUrl: logo,
      brandTone,
      partnerName,
      partnerLogoDataUrl: partnerLogo,
      customerUrl: safeWebUrl(customerUrl),
    });
    setCostModel({
      ratePerHour: parsedRate,
      currencyLabel,
      rateBasis,
      downtimeRatePerHour: parsedDowntime,
      downtimeBasis,
    });
    setRateCard(rateCardDraft);
    // `togglePillar` flips membership, so toggle exactly the ones that differ.
    const changed = new Set<PillarId>([
      ...pillarDraft.filter((id) => !selectedPillars.includes(id)),
      ...selectedPillars.filter((id) => !pillarDraft.includes(id)),
    ]);
    changed.forEach((id) => togglePillar(id));
    // 3.8.5: the consumption budget and the economy mode are saved by their own buttons; Apply keeps them as saved.
    setPocPlan({ ...planDraft, dashboard: pocPlan.dashboard, detectorActor: pocPlan.detectorActor, detectorActorName: pocPlan.detectorActorName, accountUuid: pocPlan.accountUuid, consumption: pocPlan.consumption });
    // 3.9.11: the bar says so (with the tenant's own state: saving, saved, or why not).
    setJustSaved(true);
  };

  /**
   * Reads a chosen logo file into state. The customer and partner logos follow the
   * same two gates — the model's `validateLogo`, then a check that the produced
   * data URL really is a raster image before it is ever placed in an `img` src.
   */
  const pickLogo = (
    event: React.ChangeEvent<HTMLInputElement> | { target: { files: FileList | File[] | null } },
    input: React.RefObject<HTMLInputElement>,
    setImage: (value: string) => void,
    setError: (value: string | null) => void,
  ) => {
    setError(null);
    const file = event.target.files?.[0];
    if (!file) return;

    const validation = validateLogo({ type: file.type, size: file.size, name: file.name });
    if (!validation.ok) {
      setError(logoRejection(file, validation.reason, t));
      if (input.current !== null) input.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (result === null || !isSafeImageDataUrl(result)) {
        setError(t('settings.logo.err.notRaster'));
        return;
      }
      setImage(result);
    };
    reader.onerror = () => setError(t('settings.logo.err.read'));
    reader.readAsDataURL(file);
  };

  const suggestedPerHour = suggestion.totalPerHour;

  // 3.3.21 — what the story and the exports take from this page, from what is saved (not the draft):
  // each item ticked or still to fill in, with the tab where it is set. The dashboard is the SE's
  // (only they create it); the hourly cost is commercial, so it is listed only where commercial data
  // is visible — the line says "set", never the rate.
  // 3.7.7: the same steps the first-run wizard counts (features/setup/readiness.ts), so the two never disagree.
  const prepared = useReadiness();
  const STEP_WHERE: Record<ReadinessKey, StringKey> = {
    customer: 'settings.tab.customer',
    logo: 'settings.tab.customer',
    description: 'settings.tab.customer',
    dates: 'settings.tab.plan',
    criteria: 'settings.tab.plan',
    dashboard: 'nav.builder',
    serviceUser: 'settings.tab.plan',
    rate: 'settings.tab.cost',
  };
  const readiness: ReadinessItem[] = prepared.steps.map((step) => ({ key: step.key, label: t(STEP_LABEL[step.key]), where: t(STEP_WHERE[step.key]), done: step.done }));
  // 3.8.6 (v8.7): the step panel's header and footer follow the menu's order.
  const steps = railSteps(access);
  const stepIndex = steps.indexOf(step as RailStep);
  const nextStep: RailStep | null = stepIndex >= 0 && stepIndex < steps.length - 1 ? (steps[stepIndex + 1] ?? null) : null;
  const current = stepIndex >= 0 ? stepState(step as RailStep, readiness) : { state: 'optional' as const, open: 0 };
  const stepTitleKey: StringKey =
    stepIndex >= 0 ? (`v7.set.step.${step}` as StringKey) : (`v7.set.tool.${step === 'assumptions' ? 'assumptions' : step === 'budget' ? 'budget' : 'move'}` as StringKey);
  const canSave = rateIsValid && downtimeIsValid && planValid;
  const isTool = TOOLS.includes(step as RailStep);
  const prevPage: SettingsStep = isTool ? 'tools' : stepIndex > 0 ? (steps[stepIndex - 1] as SettingsStep) : 'overview';
  const goTo = (target: SettingsStep) => {
    setStep(target);
    topRef.current?.scrollIntoView?.({ block: 'start' });
  };
  const crumbs: Crumb[] = [{ label: t('nav.settings'), onClick: step === 'overview' ? undefined : () => goTo('overview'), testId: 'settings-crumb-home' }];
  if (isTool) crumbs.push({ label: t('v7.set.tools'), onClick: () => goTo('tools'), testId: 'settings-crumb-tools' });
  if (step !== 'overview') crumbs.push({ label: step === 'tools' ? t('v7.set.tools') : t(stepTitleKey) });

  return (
    <Stack gap="section">
      <SectionIntro
        titleKey="settings.title"
        questionKey="settings.question"
        takeawayKey="settings.takeaway"
      />

      {/* 3.8.5 (v7-A): one status line in place of the three panels that came before the first field. */}
      <div className="pvs-v7-row" data-testid="settings-status">
        <PersistenceNotice />
      </div>

      <PartnerTour page="settings" />

      {/* 3.2.6: `/settings?tab=plan` opens the PoC plan (the Timeline's "open Settings" lands there). 3.8.7 (v9): the pill
          menu on top — the overview, the five steps and the tools —, each a whole page. */}
      <div ref={topRef}>
      <Stack gap="group">
        <div className="pvs-v9-headrow">
          <Crumbs items={crumbs} label={t('v9.crumbs')} />
          <ReadinessBadge readiness={readiness} />
        </div>
        <SettingsRail step={step} onStep={goTo} readiness={readiness} />
      </Stack>
      </div>

      {step === 'overview' && <SettingsOverview readiness={readiness} onStep={goTo} />}
      {step === 'tools' && <ToolCards onStep={goTo} prefix="settings-step" />}

      <div hidden={step === 'overview' || step === 'tools'} data-testid="settings-panel" data-step={step}>
      <Stack gap="group">
        <div className="pvs-v9-title">
          <div>
            <Text className="pvs-caption">{stepIndex >= 0 ? t('v8.set.stepOf', { n: formatNumber(stepIndex + 1), total: formatNumber(steps.length) }) : t('v8.set.tool')}</Text>
            <Heading level={3} as="h2">
              {t(stepTitleKey)}
            </Heading>
          </div>
          {stepIndex >= 0 && (
            <span className="pvs-v7-chip" data-tone={current.state === 'done' ? 'ok' : current.state === 'todo' ? 'warn' : undefined}>
              {current.state === 'done' ? t('v7.set.state.ready') : current.state === 'todo' ? t('v7.set.state.todo', { n: formatNumber(current.open) }) : t('v7.set.state.optional')}
            </span>
          )}
        </div>
        <div className="pvs-v9-page">
        <div className="pvs-v9-page__main pvs-v7-set__main">
        {/* ------------------------------------------------ customer identity */}
        <RailSection id="customer" step={step}>
          <Panel pad="roomy">
            <Stack gap="group" className="pvs-d-form pvs-v7-form">
              <Heading level={4} as="h2">
                {t('settings.customer.heading')}
              </Heading>
              <div className="pvs-v7-fields">

              <Field id="customer-name-label" label={t('settings.customer.name')}>
                <TextInput
                  value={customerName}
                  onChange={setCustomerName}
                  placeholder={t('settings.customer.namePlaceholder')}
                  aria-labelledby="customer-name-label"
                />
              </Field>

              <div className="pvs-v7-cell">
              <Field id="customer-url-label" label={t('settings.customer.url')}>
                <TextInput
                  value={customerUrl}
                  onChange={setCustomerUrl}
                  placeholder={t('settings.customer.urlPlaceholder')}
                  aria-labelledby="customer-url-label"
                />
              </Field>
              {customerUrlInvalid ? (
                <Text className="pvs-caption">{t('settings.customer.urlInvalid')}</Text>
              ) : (
                <Text className="pvs-caption" data-testid="settings-url-use">
                  {t('settings.customer.urlUse')}
                </Text>
              )}
              </div>

              <Field id="engagement-name-label" label={t('settings.engagement.name')}>
                <TextInput
                  value={engagementName}
                  onChange={setEngagementName}
                  placeholder={t('settings.engagement.placeholder')}
                  aria-labelledby="engagement-name-label"
                />
              </Field>

              <Field id="poc-description-label" label={t('settings.poc.description')}>
                <TextArea
                  value={pocDescription}
                  onChange={setPocDescription}
                  placeholder={t('settings.poc.placeholder')}
                  aria-labelledby="poc-description-label"
                  rows={3}
                />
              </Field>

              <Field id="scope-label" label={t('settings.scope.label')}>
                <TextArea
                  value={scopeDescription}
                  onChange={setScopeDescription}
                  placeholder={t('settings.scope.placeholder')}
                  aria-labelledby="scope-label"
                  rows={3}
                />
              </Field>

              </div>
            </Stack>
          </Panel>
          {/* 3.8.5 (v7-A): the brand colour and the logo as two tiles side by side. */}
          <div className="pvs-v7-tiles">
          <Panel pad="roomy">
            <Stack gap="group" className="pvs-v7-form">
              {/* ----------------------------------------------- brand accent */}
              <Stack gap="tight">
                <Heading level={5} as="h3">
                  {t('settings.brand.heading')}
                </Heading>
                <Paragraph>{t('settings.brand.body')}</Paragraph>
                <Cluster>
                  {/* 3.8.5 (v7-A): the tones as swatches; the name shows on hover and to assistive technology. */}
                  <div className="pvs-v7-swatches" role="group" aria-label={t('settings.brand.preview')}>
                    {BRAND_TONES.map((tone) => {
                      const selected = brandTone === tone;
                      const label = brandToneLabel(tone);
                      // 3.9.5 (proposal v10, item 1): 'default' is the absence of a colour — an empty dashed square,
                      // never a coloured swatch that would read as a choice.
                      const none = tone === 'default';
                      return (
                        <button
                          key={tone}
                          type="button"
                          className="pvs-v7-swatch"
                          data-none={none ? 'true' : undefined}
                          aria-checked={selected}
                          role="radio"
                          aria-label={label}
                          title={label}
                          onClick={() => setBrandTone(tone)}
                          style={none ? undefined : { backgroundColor: BRAND_COLOR[tone] }}
                          data-testid={`settings-brand-${tone}`}
                        />
                      );
                    })}
                  </div>
                  <Text data-testid="settings-tone-name">{brandToneLabel(brandTone)}</Text>
                </Cluster>
                {brandTone === 'default' && <Text className="pvs-caption">{t('v395a.brand.noneNote')}</Text>}
                <Cluster>
                  <Text>{t('settings.brand.preview')}</Text>
                  <Chip color="neutral" variant="emphasized" size="condensed">
                    <span className="pvs-d-choice">
                      {brandTone !== 'default' && (
                        <span
                          className="pvs-d-swatch"
                          data-shape="dot"
                          aria-hidden="true"
                          style={{ backgroundColor: BRAND_COLOR[brandTone] }}
                        />
                      )}
                      {customerName === '' ? t('settings.brand.placeholder') : customerName}
                    </span>
                  </Chip>
                </Cluster>
              </Stack>

              </Stack>
          </Panel>
          <Panel pad="roomy">
            <Stack gap="group" className="pvs-v7-form">
              {/* ------------------------------------------------------ logo */}
              <Stack gap="tight">
                <Text id="logo-label">{t('settings.logo.label')}</Text>
                <Paragraph>{t('settings.logo.help', { max: MAX_LOGO_BYTES / 1024 })}</Paragraph>

                {/* 3.8.5 (v7-A): a drop zone around the same file input — drag a logo in, or click to choose one. */}
                <label
                  className="pvs-v7-drop"
                  data-over={dropOver ? 'true' : 'false'}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDropOver(true);
                  }}
                  onDragLeave={() => setDropOver(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDropOver(false);
                    pickLogo({ target: { files: event.dataTransfer.files } }, fileInput, setLogo, setLogoError);
                  }}
                  data-testid="settings-logo-drop"
                >
                  <Text className="pvs-v7-drop__text">{t('v7.set.drop')}</Text>
                  <input
                    ref={fileInput}
                    type="file"
                    className="pvs-file-input"
                    accept={ALLOWED_LOGO_TYPES.join(',')}
                    onChange={(event) => pickLogo(event, fileInput, setLogo, setLogoError)}
                    aria-labelledby="logo-label"
                  />
                </label>

                {logoError !== null && (
                  <MessageContainer variant="critical">
                    <MessageContainer.Title>{t('settings.logo.rejected')}</MessageContainer.Title>
                    <MessageContainer.Description>{logoError}</MessageContainer.Description>
                  </MessageContainer>
                )}

                {logo !== null && (
                  <Stack gap="tight">
                    <Text>{t('settings.logo.preview')}</Text>
                    <img
                      className="pvs-d-logo"
                      src={logo}
                      alt={
                        customerName === ''
                          ? t('settings.logo.alt.customer')
                          : t('settings.logo.alt.customerNamed', { name: customerName })
                      }
                    />
                    <Cluster>
                      <Button
                        onClick={() => {
                          setLogo(null);
                          setLogoError(null);
                          if (fileInput.current !== null) fileInput.current.value = '';
                        }}
                      >
                        {t('settings.logo.remove')}
                      </Button>
                    </Cluster>
                  </Stack>
                )}
              </Stack>
            </Stack>
          </Panel>
          </div>
        </RailSection>
        {/* ------------------------------------------------ PoC plan (3.2.5) */}
        <RailSection id="plan" step={step}>
          <Stack gap="section">
            <PocPlanEditor draft={planDraft} onChange={setPlanDraft} pillars={pillarDraft} onPillarsChange={setPillarDraft} />
          </Stack>
        </RailSection>

        {/* 3.8.5 (v7-A): the service user that runs the PoC's anomaly detectors, a step of its own ("Automation"). */}
        <RailSection id="automation" step={step}>
          {access.canWork ? (
            // `service-user-field`: where the setup guide's "Fill in · Service user" lands (utils/fieldTarget.ts).
            <div id="service-user-field">
              <ServiceUserPicker onSaved={(patch) => setPlanDraft((draft) => ({ ...draft, ...patch }))} />
            </div>
          ) : (
            <Text className="pvs-caption">{t('builder.seOnly')}</Text>
          )}
        </RailSection>
        {/* 3.8.5: the optional budget of the app's consumption (layer 4), saved by its own button — a tool of the rail. */}
        <RailSection id="budget" step={step}>
          <BudgetSettings />
        </RailSection>
        {/* 3.6.6: the dashboards moved to the PoC builder (/builder), the page of what the PoC creates on the tenant. */}

        {/* --------------------------------------------------- cost model */}
        {/* Rates and the price table are commercial: hidden unless "Commercial data" is on. */}
        {access.commercialVisible && (
<RailSection id="value" step={step}>
          <Panel pad="roomy">
            <Stack gap="group" className="pvs-d-form">
              <Heading level={4} as="h2">
                {t('settings.cost.heading')}
              </Heading>

              {/* The rate is the operator's assumption, not something measured. */}
              <Callout kind="assumption" title={t('settings.cost.warnTitle')}>
                <Stack gap="tight">
                  <Paragraph>{t('settings.cost.warnBody1')}</Paragraph>
                  <Paragraph>{t('settings.cost.warnBody2')}</Paragraph>
                </Stack>
              </Callout>

              <Grid min={200}>
                <Field id="rate-label" label={t('settings.cost.rate')}>
                  <NumberInputV2
                    value={parsedRate}
                    onChange={(value) => setRate(value === null ? '' : String(value))}
                    min={0}
                    placeholder={t('settings.cost.ratePlaceholder')}
                    aria-labelledby="rate-label"
                  />
                </Field>

                <Field id="currency-label" label={t('settings.cost.currency')}>
                  <TextInput
                    value={currencyLabel}
                    onChange={setCurrencyLabel}
                    placeholder={t('p.settings.currencyPlaceholder')}
                    aria-labelledby="currency-label"
                  />
                </Field>
              </Grid>

              <Field id="basis-label" label={t('settings.cost.basis')}>
                <TextArea
                  value={rateBasis}
                  onChange={setRateBasis}
                  placeholder={t('settings.cost.basisPlaceholder')}
                  aria-labelledby="basis-label"
                  rows={2}
                />
              </Field>

              {(!rateIsValid || !downtimeIsValid) && (
                <MessageContainer variant="critical">
                  <MessageContainer.Title>{t('settings.cost.invalid')}</MessageContainer.Title>
                  <MessageContainer.Description>
                    {t('p.settings.rateInvalid')}
                  </MessageContainer.Description>
                </MessageContainer>
              )}

              {/* ------------------------------------------- downtime rate */}
              <Divider />

              <Stack gap="tight">
                <Heading level={5} as="h3">
                  {t('settings.downtime.heading')}
                </Heading>
                <Paragraph>{t('settings.downtime.body')}</Paragraph>

                <Grid min={200}>
                  <Field id="downtime-rate-label" label={t('settings.downtime.rate')}>
                    <NumberInputV2
                      value={parsedDowntime}
                      onChange={(value) => setDowntimeRate(value === null ? '' : String(value))}
                      min={0}
                      placeholder={t('settings.downtime.ratePlaceholder')}
                      aria-labelledby="downtime-rate-label"
                    />
                  </Field>
                </Grid>

                <Field id="downtime-basis-label" label={t('settings.downtime.basis')}>
                  <TextArea
                    value={downtimeBasis}
                    onChange={setDowntimeBasis}
                    placeholder={t('settings.downtime.basisPlaceholder')}
                    aria-labelledby="downtime-basis-label"
                    rows={2}
                  />
                </Field>
              </Stack>

              {/* --------------------------- guided downtime-rate builder */}
              <Panel pad="compact">
                <Stack gap="group">
                  <Stack gap="tight">
                    <Heading level={5} as="h3">
                      {t('settings.builder.heading')}
                    </Heading>
                    <Paragraph>{t('settings.builder.body')}</Paragraph>
                  </Stack>

                  <Heading level={6} as="h4">
                    {t('settings.builder.revenueHeading')}
                  </Heading>
                  <Grid min={190}>
                    {(
                      [
                        ['annualRevenue', 'settings.builder.annualRevenue'],
                        ['operatingHoursPerYear', 'settings.builder.operatingHours'],
                        ['revenueSharePct', 'settings.builder.revenueShare'],
                      ] as const
                    ).map(([field, labelKey]) => (
                      <Field key={field} id={`builder-${field}`} label={t(labelKey)}>
                        <NumberInputV2
                          value={builder[field]}
                          onChange={(value) => setBuilder((current) => ({ ...current, [field]: value }))}
                          min={0}
                          aria-labelledby={`builder-${field}`}
                        />
                      </Field>
                    ))}
                  </Grid>

                  <Heading level={6} as="h4">
                    {t('settings.builder.productivityHeading')}
                  </Heading>
                  <Grid min={190}>
                    {(
                      [
                        ['employeesAffected', 'settings.builder.employees'],
                        ['loadedHourlyWage', 'settings.builder.wage'],
                        ['productivityLossPct', 'settings.builder.lossPct'],
                      ] as const
                    ).map(([field, labelKey]) => (
                      <Field key={field} id={`builder-${field}`} label={t(labelKey)}>
                        <NumberInputV2
                          value={builder[field]}
                          onChange={(value) => setBuilder((current) => ({ ...current, [field]: value }))}
                          min={0}
                          aria-labelledby={`builder-${field}`}
                        />
                      </Field>
                    ))}
                  </Grid>

                  {suggestedPerHour === null ? (
                    <Text>{t('settings.builder.empty')}</Text>
                  ) : (
                    <Stack gap="tight">
                      {/* A suggestion built from typed numbers: an estimate, drawn as one. */}
                      <Panel pad="compact" evidence="projection">
                        <Stack gap="tight">
                          <Text className="pvs-label">{t('settings.builder.suggested')}</Text>
                          <Figure value={formatMoney(suggestedPerHour, currencyLabel)} size="md" />
                          {suggestion.steps.map((step) => (
                            <Text key={step} className="pvs-caption">
                              {step}
                            </Text>
                          ))}
                        </Stack>
                      </Panel>
                      <Cluster>
                        <Button
                          onClick={() => {
                            setDowntimeRate(String(Math.round(suggestedPerHour)));
                            setDowntimeBasis(suggestion.steps.join(' · '));
                          }}
                        >
                          {t('settings.builder.use')}
                        </Button>
                      </Cluster>
                    </Stack>
                  )}

                  <Callout kind="estimate" title={t('callout.estimate')}>
                    {t('settings.builder.caveat')}
                  </Callout>
                </Stack>
              </Panel>

              {/* Why the declared scope is shown verbatim — kept beside the cost
                 reasoning: both are about giving the customer numbers they can trust. */}
              <Callout kind="note" title={t('p.settings.verbatimTitle')}>
                {t('p.settings.verbatimBody')}
              </Callout>
            </Stack>
          </Panel>
        </RailSection>
)}

        {/* -------------------------------------------------------- partner */}
        <RailSection id="partner" step={step}>
          <Panel pad="roomy">
            <Stack gap="group" className="pvs-d-form">
              <Stack gap="tight">
                <Heading level={4} as="h2">
                  {t('settings.partner.heading')}
                </Heading>
                <Paragraph>{t('settings.partner.body')}</Paragraph>
              </Stack>

              <Field id="partner-name-label" label={t('settings.partner.name')}>
                <TextInput
                  value={partnerName}
                  onChange={setPartnerName}
                  placeholder={t('settings.partner.namePlaceholder')}
                  aria-labelledby="partner-name-label"
                />
              </Field>

              <Stack gap="tight">
                <Text id="partner-logo-label">{t('settings.partner.logo')}</Text>
                <Paragraph>{t('settings.logo.help', { max: MAX_LOGO_BYTES / 1024 })}</Paragraph>

                <input
                  ref={partnerFileInput}
                  type="file"
                  className="pvs-file-input"
                  accept={ALLOWED_LOGO_TYPES.join(',')}
                  onChange={(event) =>
                    pickLogo(event, partnerFileInput, setPartnerLogo, setPartnerLogoError)
                  }
                  aria-labelledby="partner-logo-label"
                />

                {partnerLogoError !== null && (
                  <MessageContainer variant="critical">
                    <MessageContainer.Title>{t('settings.logo.rejected')}</MessageContainer.Title>
                    <MessageContainer.Description>{partnerLogoError}</MessageContainer.Description>
                  </MessageContainer>
                )}

                {partnerLogo !== null && (
                  <Stack gap="tight">
                    <Text>{t('settings.logo.preview')}</Text>
                    <img
                      className="pvs-d-logo"
                      src={partnerLogo}
                      alt={
                        partnerName === ''
                          ? t('settings.logo.alt.partner')
                          : t('settings.logo.alt.partnerNamed', { name: partnerName })
                      }
                    />
                    <Cluster>
                      <Button
                        onClick={() => {
                          setPartnerLogo(null);
                          setPartnerLogoError(null);
                          if (partnerFileInput.current !== null) partnerFileInput.current.value = '';
                        }}
                      >
                        {t('settings.logo.remove')}
                      </Button>
                    </Cluster>
                  </Stack>
                )}
              </Stack>
            </Stack>
          </Panel>
        </RailSection>

        {/* ------------------------------------------------------ rate card (3.9.5: SEs only, @dynatrace.com) */}
        {access.pricesVisible && (
<RailSection id="value" step={step}>
          <Panel pad="roomy">
            <Stack gap="group" className="pvs-d-form">
              <Stack gap="tight">
                <Heading level={4} as="h2">
                  {t('settings.rate.title')}
                </Heading>
                <Paragraph>{t('settings.rate.body')}</Paragraph>
              </Stack>
              <Checkbox
                value={rateCardDraft.enabled}
                onChange={() => setRateCardDraft({ ...rateCardDraft, enabled: !rateCardDraft.enabled })}
              >
                <Text>{t('settings.rate.enable')}</Text>
              </Checkbox>
              {rateCardDraft.enabled && (
                <Stack gap="tight">
                  <Text className="pvs-caption">{t('settings.rate.convertHint')}</Text>
                  <Grid min={200}>
                    <Field id="rate-currency-label" label={t('settings.rate.currency')}>
                      <TextInput
                        value={rateCardDraft.currencyLabel}
                        onChange={(value) => setRateCardDraft({ ...rateCardDraft, currencyLabel: value })}
                        placeholder={t('settings.rate.currencyPlaceholder')}
                        aria-labelledby="rate-currency-label"
                      />
                    </Field>
                    <Field id="rate-fx-label" label={t('settings.rate.fx')}>
                      <NumberInputV2
                        value={rateCardDraft.usdToLocalRate}
                        onChange={(value) => setRateCardDraft({ ...rateCardDraft, usdToLocalRate: value })}
                        min={0}
                        placeholder={t('settings.rate.fxPlaceholder')}
                        aria-labelledby="rate-fx-label"
                      />
                    </Field>
                  </Grid>
                </Stack>
              )}
              <Callout kind="estimate" title={t('callout.estimate')}>
                {t('settings.rate.disclaimer')}
              </Callout>
            </Stack>
          </Panel>
        </RailSection>
)}
        {/* 3.9.1: the Prerequisites guide (3.4.13) lives in its own section, Bring your data (/data). */}
        <RailSection id="assumptions" step={step}>
          <AssumptionsList />
        </RailSection>
        {access.canManageAccess && (
<RailSection id="partner" step={step}>
            <AccessSettings />
          </RailSection>
)}
        {/* 3.3.6: export the PoC to a file, or import one (the app's new id starts empty). SE only. 3.8.5: a tool of the rail. */}
        <RailSection id="move" step={step}>
          <Stack gap="section">
            <Callout kind="note" title={t('settings.session.title')}>
              <Stack gap="tight">
                <Paragraph>{t('settings.session.body')}</Paragraph>
                <Paragraph>{t('settings.session.why')}</Paragraph>
              </Stack>
            </Callout>
            {access.canManageAccess && <PocTransferPanel imported={imported} onImported={onImported} />}
            <NewPocPanel />
          </Stack>
        </RailSection>
        </div>
        <aside className="pvs-v9-side" aria-label={t('v9.set.side')}>
          {(step === 'customer' || step === 'plan') && (
            <CustomerPreview
              name={customerName}
              engagement={engagementName}
              scope={scopeDescription}
              logo={logo}
              brandTone={brandTone}
              startDate={planDraft.startDate}
              endDate={planDraft.endDate}
              criteria={planDraft.criteria.length}
            />
          )}
          {step !== 'overview' && step !== 'tools' && (
            <div className="pvs-v9-box" data-testid="settings-why">
              <Text>
                <strong>{t('v9.set.why')}</strong>
              </Text>
              <Text className="pvs-caption">{t(`v9.set.why.${step}` as StringKey)}</Text>
            </div>
          )}
        </aside>
        </div>
      </Stack>
      </div>

      {/* One Apply/Discard for the whole page. 3.8.7 (v9): a bar at the bottom of every step and tool — the previous page,
          discard, save, and save and go to the next step —, and on the overview only when something is unsaved. */}
      {(anyDirty || (step !== 'overview' && step !== 'tools')) && (
        <div className="pvs-v9-savebar" data-dirty={anyDirty ? 'true' : 'false'} data-testid="settings-savebar">
          {step !== 'overview' && step !== 'tools' && (
            <Button variant="default" onClick={() => goTo(prevPage)} data-testid="settings-prev">
              <Button.Prefix>
                <ArrowLeftIcon />
              </Button.Prefix>
              {prevPage === 'overview' ? t('v9.home') : prevPage === 'tools' ? t('v7.set.tools') : t(`v7.set.step.${prevPage}` as StringKey)}
            </Button>
          )}
          <Text className="pvs-caption pvs-v9-savebar__grow" title={t('settings.independent')}>
            {!anyDirty && justSaved && (
              <strong className="pvs-v9-savebar__saved" data-testid="settings-saved" data-status={persistence.status} role="status">
                {savedWords}{' '}
              </strong>
            )}
            {anyDirty ? t('v7.set.unsaved') : justSaved ? '' : t('settings.willSave.neutral')}
            {anyDirty && access.commercialVisible && (parsedRate !== null || parsedDowntime !== null)
              ? ` · ${t('settings.willSave', {
                  rate: parsedRate === null ? t('settings.willSave.none') : formatMoney(parsedRate, currencyLabel),
                  downtime: parsedDowntime === null ? t('settings.willSave.none') : formatMoney(parsedDowntime, currencyLabel),
                })}`
              : ''}
          </Text>
          <Button
            variant="emphasized"
            color="neutral"
            disabled={!anyDirty}
            data-testid="settings-discard"
            onClick={() => {
              resetDetails();
              resetCost();
              resetRateCardAndPillars();
            }}
          >
            {t('settings.discard')}
          </Button>
          {/* 3.7.4 (the owner: in dark mode the buttons were hard to see): a filled primary button to save. */}
          <Button variant={nextStep === null ? 'accent' : 'emphasized'} color="primary" disabled={!anyDirty || !canSave} onClick={applyAll} data-testid="settings-apply-all">
            {t('settings.applyAll')}
          </Button>
          {nextStep !== null && (
            <Button
              variant="accent"
              color="primary"
              disabled={anyDirty && !canSave}
              onClick={() => {
                if (anyDirty) applyAll();
                if (nextStep !== null) goTo(nextStep);
              }}
              data-testid="settings-next"
            >
              {t(anyDirty ? 'v9.set.saveNext' : 'v9.set.next', { name: t(`v7.set.step.${nextStep}` as StringKey) })}
            </Button>
          )}
        </div>
      )}
    </Stack>
  );
};

/**
 * The form keeps a draft of its own, so it is re-mounted whenever the configuration is replaced
 * from the tenant (first read, reload, new PoC): otherwise it would keep showing what it mounted
 * with, a moment before the saved values arrived.
 */
export const Settings = () => {
  const { persistence } = useStudio();
  // 3.3.6: an imported PoC also re-mounts the form, so its drafts start from what was imported.
  const [imported, setImported] = useState<{ n: number; customer: string } | null>(null);
  return (
    <SettingsForm
      key={`${persistence.epoch}-${imported?.n ?? 0}`}
      imported={imported?.customer ?? null}
      onImported={(customer) => setImported((current) => ({ n: (current?.n ?? 0) + 1, customer }))}
    />
  );
};
