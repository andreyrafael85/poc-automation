import React, { useState } from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { CodeSnippet, MessageContainer } from '@dynatrace/strato-components/content';
import { Checkbox, TextInput } from '@dynatrace/strato-components/forms';
import { Link, Text } from '@dynatrace/strato-components/typography';

import { useAccess } from '../../config/AccessContext';
import { useStudio } from '../../config/StudioContext';
import { Cluster, Panel, Stack } from '../../engine';
import type { StringKey } from '../../i18n/strings';
import { useTranslation } from '../../i18n/useTranslation';
import type { PocPlan } from '../../models/pocPlan';
import { KitFold } from './KitFold';
import { browserTimeZone } from './PocAutomationKits';
import { actorLabel } from './ServiceUserPicker';
import { openInWorkflows, parseRecipients, workflowFile } from './pocAutomation';
import { buildFirstDayWorkflow, FIRSTDAY_ACTOR_POLICY, FIRSTDAY_EXTRA_WORDS, type FirstDayPulse, type FirstDayWords } from './pocFirstDay';
import { criterionText, scoreBand, usePulseLatest, type PulseLatest } from '../../pulse-assessment/summary';
import { pulseLang } from '../wrapup/pocSections';

/**
 * 3.9.9 — the PoC Builder's "First day of the PoC" report (the Workflows page; the owner's order of 2026-12-07): a workflow
 * that reads the first 24 hours and writes them as a PDF with charts for the customer, built here in the screen's language
 * with what this PoC prepared. Handed to the Workflows app (its intent, or .json) and saved there — the app never writes a
 * workflow, and the PDF is written by the workflow on each run: neither is in the register nor in the clean-up (rule 10).
 */

type T = (key: StringKey, values?: Record<string, string>) => string;

const WORD_KEYS = [
  'pdfTitle', 'pdfChip', 'window', 'lead', 'leadPlain', 'kpiEntities', 'kpiEntitiesSub', 'kpiRequests', 'kpiRequestsSub', 'kpiProblems', 'kpiProblemsSub', 'kpiProblemsNone',
  'kpiTech', 'kpiTechSub', 'secSees', 'invHosts', 'invServices', 'invProcesses', 'invClusters', 'invWorkloads', 'invWebApps', 'invMobile', 'invSynthetic', 'secHours',
  'chartRequests', 'chartProblems', 'chartLine', 'chartNone', 'hoursNote', 'secTech', 'techMore', 'techNote', 'secServices', 'colService', 'colRequests', 'colSuccess',
  'colResponse', 'servicesNote', 'secAi', 'aiLead', 'aiDetected', 'aiRooted', 'aiClosed', 'aiMttr', 'aiByCategory', 'aiQuiet', 'secMore', 'boxRum', 'boxRumValue',
  'boxRumSub', 'boxLogs', 'boxLogsValue', 'boxLogsSub', 'boxCloud', 'boxCloudValue', 'boxSec', 'boxSecValue', 'boxSecSub', 'secSetup', 'secNext', 'next1', 'next2', 'next3',
  'method', 'pdfPage', 'factEntities', 'factTech', 'factRequests', 'factProblems', 'factRum', 'factLogs', 'factSecurity', 'subject', 'subjectPlain', 'mailHeading',
  'mailIntro', 'mailPdf', 'pdfTitleLater', 'pdfChipLater', 'subjectLater', 'subjectPlainLater', 'mailHeadingLater', 'mailIntroLater', 'mailHint', 'mailClosing', 'pdfFailed',
] as const;
const BANDS = ['Excellent', 'Good', 'Moderate', 'Low', 'Critical'] as const;
const CATEGORIES = ['AVAILABILITY', 'ERROR', 'SLOWDOWN', 'RESOURCE_CONTENTION', 'CUSTOM_ALERT', 'MONITORING_UNAVAILABLE', 'INFO'] as const;

/** The workflow's words in the screen's language. */
export function firstDayWords(t: T, customer: string): FirstDayWords {
  const words = Object.fromEntries(WORD_KEYS.map((key) => [key, t(`fdw.${key}` as StringKey)])) as Record<(typeof WORD_KEYS)[number], string>;
  const extra = Object.fromEntries(FIRSTDAY_EXTRA_WORDS.map((key) => [key, t(`fdw.${key}` as StringKey)])) as Record<(typeof FIRSTDAY_EXTRA_WORDS)[number], string>;
  return {
    ...words,
    ...extra,
    band: Object.fromEntries(BANDS.map((name) => [name, t(`fdw.band.${name}` as StringKey)])),
    title: t('fdw.wf.name', { customer }),
    description: t('fdw.wf.description'),
    reportTask: t('fdw.wf.reportTask'),
    sendTask: t('fdw.wf.sendTask'),
    pdfName: t('fdw.wf.pdfName', { customer }),
    customer,
    category: Object.fromEntries(CATEGORIES.map((name) => [name, t(`fdw.cat.${name}` as StringKey)])),
  };
}

/** Pulse's own bands, lowest first: read from Pulse (rule 15), so the report never keeps a copy that could drift. Pure. */
export function pulseBands(): FirstDayPulse['bands'] {
  const out: { min: number; label: string; color: string }[] = [];
  for (let score = 0; score <= 100; score += 1) {
    const band = scoreBand(score);
    if (out.length === 0 || out[out.length - 1]?.label !== band.label) out.push({ min: score, label: band.label, color: band.color });
  }
  return out;
}

/** What the workflow carries to show the Pulse reading: the bands and, for the criteria of the latest reading, Pulse's own words in the screen's language. Pure. */
export function firstDayPulse(latest: PulseLatest | null, lang: 'en' | 'pt' | 'es'): FirstDayPulse {
  const criteria = Object.fromEntries(Object.entries(latest?.criteria ?? {}).map(([id, reading]) => [id, criterionText(id, lang, { label: reading.label }).label]));
  return { bands: pulseBands(), criteria };
}

/** What this PoC prepared, as the report's sentences: its dates, its criteria and what the PoC Builder's register holds. Pure. */
export function firstDaySetup(plan: PocPlan, t: T, day: (iso: string) => string, n: (value: number) => string): string[] {
  const out: string[] = [];
  if (plan.startDate !== null && plan.endDate !== null) out.push(t('fdk.set.dates', { start: day(plan.startDate), end: day(plan.endDate) }));
  else if (plan.startDate !== null) out.push(t('fdk.set.start', { start: day(plan.startDate) }));
  if (plan.criteria.length > 0) out.push(t('fdk.set.criteria', { n: n(plan.criteria.length) }));
  const dashboards = Object.values(plan.specialtyDashboards ?? {}).filter((ref) => ref !== undefined).length;
  if (dashboards > 0) out.push(t('fdk.set.dashboards', { n: n(dashboards) }));
  if (plan.notebook !== undefined && plan.launchpad !== undefined) out.push(t('fdk.set.documents'));
  else if (plan.notebook !== undefined) out.push(t('fdk.set.notebook'));
  else if (plan.launchpad !== undefined) out.push(t('fdk.set.launchpad'));
  const count = (list: readonly unknown[] | undefined, key: StringKey) => {
    if (list !== undefined && list.length > 0) out.push(t(key, { n: n(list.length) }));
  };
  count(plan.slos, 'fdk.set.slos');
  count(plan.monitors, 'fdk.set.monitors');
  count(plan.detectors, 'fdk.set.detectors');
  count(plan.guardians, 'fdk.set.guardians');
  if (plan.pipeline !== undefined) out.push(t('fdk.set.pipeline'));
  return out;
}

export const FirstDayKit = () => {
  const { t, formatNumber, formatDay, formatDateTime, locale } = useTranslation();
  const { parameters, pocPlan } = useStudio();
  const access = useAccess();
  const customer = parameters.customerName.trim() === '' ? 'PoC' : parameters.customerName.trim();
  const [to, setTo] = useState(access.identity.email || '');
  const [shared, setShared] = useState(true);
  const [opened, setOpened] = useState(false);
  const pulseState = usePulseLatest();
  const latest = pulseState.state === 'ok' ? pulseState.latest : null;
  const [pulseChoice, setPulseChoice] = useState<boolean | null>(null);
  // On by default once this person has a reading; their own choice wins.
  const withPulse = pulseChoice ?? latest !== null;
  const recipients = parseRecipients(to);
  const timezone = browserTimeZone();
  const thousands = formatNumber(1000).replace(/\d/g, '').startsWith('.') ? '.' : ',';
  const actor = pocPlan.detectorActor ?? '';
  const setup = firstDaySetup(pocPlan, t, (iso) => formatDay(iso), (value) => formatNumber(value));

  const body = () =>
    buildFirstDayWorkflow(
      { recipients: recipients.valid, shared, timezone, thousands, setup, start: pocPlan.startDate, ...(actor === '' ? {} : { actor }), ...(withPulse ? { pulse: firstDayPulse(latest, pulseLang(locale)) } : {}) },
      firstDayWords(t, customer),
    );
  const download = () => {
    const url = URL.createObjectURL(workflowFile(body()));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'poc-first-day-workflow.json';
    link.click();
    URL.revokeObjectURL(url);
  };
  const ready = recipients.valid.length > 0 && recipients.invalid.length === 0;

  return (
    <Panel pad="roomy" data-testid="builder-firstday-kit">
      <Stack gap="group">
        <div className="pvs-kitfolds">
          <KitFold title={t('kit.fold.how')} testId="builder-firstday-how">
            <ol className="pvs-doc-steps" data-testid="builder-firstday-steps">
              <li>{t('fdk.step1')}</li>
              <li>{t('fdk.step2')}</li>
              <li>{t('fdk.step3', { timezone })}</li>
            </ol>
          </KitFold>
          <KitFold title={t('kit.fold.actor')} testId="builder-firstday-needs">
            <Text className="pvs-caption">{t('fdk.needs.body')}</Text>
            <CodeSnippet showLineNumbers={false} size="condensed">
              <CodeSnippet.ActionsMenu>
                <CodeSnippet.Copy />
              </CodeSnippet.ActionsMenu>
              {FIRSTDAY_ACTOR_POLICY}
            </CodeSnippet>
          </KitFold>
        </div>
        <Stack gap="tight" data-testid="builder-firstday-pulse" data-state={pulseState.state} data-on={String(withPulse)}>
          <Checkbox value={withPulse} onChange={(value) => setPulseChoice(value === true)} data-testid="builder-firstday-pulse-on">
            {t('fdk.pulse.label')}
          </Checkbox>
          <Text className="pvs-caption">
            {latest !== null ? t('fdk.pulse.found', { when: formatDateTime(latest.timestamp), score: formatNumber(latest.totalScore) }) : pulseState.state === 'loading' ? t('fdk.pulse.loading') : t('fdk.pulse.none')}{' '}
            <Link href="/pulse/summary">{t('fdk.pulse.open')}</Link>
          </Text>
        </Stack>
        <Text className="pvs-caption" data-testid="builder-firstday-actor" data-state={withPulse ? 'self' : actor === '' ? 'none' : 'saved'}>
          <strong>{t('sre.kit.actor.title')}:</strong>{' '}
          {withPulse ? t('fdk.actor.pulse') : actor === '' ? t('fdk.actor.none') : t('fdk.actor.saved', { name: actorLabel(actor, pocPlan.detectorActorName) })}{' '}
          <Link href="/settings?tab=automation">{t('sre.kit.actor.open')}</Link>
        </Text>
        <Stack gap="tight" data-testid="builder-firstday-setup" data-lines={String(setup.length)}>
          <Text className="pvs-label">{t('fdk.setup.title')}</Text>
          {setup.length === 0 ? (
            <Text className="pvs-caption">{t('fdk.setup.none')}</Text>
          ) : (
            <>
              <ul className="pvs-doc-steps">
                {setup.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <Text className="pvs-caption">{t('fdk.setup.fixed')}</Text>
            </>
          )}
        </Stack>
        <Stack gap="tight">
          <Text className="pvs-label">{t('builder.wf.to')}</Text>
          <TextInput value={to} onChange={setTo} aria-label={t('builder.wf.to')} data-testid="builder-firstday-to" />
          {recipients.invalid.length > 0 && <Text className="pvs-caption">{t('imp.kit.invalid', { list: recipients.invalid.join(', ') })}</Text>}
          {recipients.invalid.length === 0 && recipients.valid.length === 0 && <Text className="pvs-caption">{t('imp.kit.noTo')}</Text>}
        </Stack>
        <Checkbox value={shared} onChange={(value) => setShared(value === true)} data-testid="builder-firstday-shared">
          {t('builder.wf.shared')}
        </Checkbox>
        {!shared && (
          <Text className="pvs-caption" data-testid="builder-firstday-private">
            {t('fdk.private')}
          </Text>
        )}
        <Cluster>
          <Button
            variant="emphasized"
            onClick={() => {
              openInWorkflows(body());
              setOpened(true);
            }}
            disabled={!ready}
            data-testid="builder-firstday-open"
          >
            {t('builder.wf.open')}
          </Button>
          <Button onClick={download} disabled={!ready} data-testid="builder-firstday-download">
            {t('builder.wf.download')}
          </Button>
        </Cluster>
        {opened && (
          <MessageContainer variant="primary">
            <MessageContainer.Title>{t('builder.wf.opened.title')}</MessageContainer.Title>
            <MessageContainer.Description>{t('fdk.opened')}</MessageContainer.Description>
          </MessageContainer>
        )}
      </Stack>
    </Panel>
  );
};
