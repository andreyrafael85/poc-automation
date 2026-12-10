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
import { useDashboardBanner, useDashboardLogo } from '../dashboard/dashboardLogo';
import { DASHBOARD_VERSION } from '../dashboard/pocDashboard';
import { KitFold } from './KitFold';
import { browserTimeZone } from './PocAutomationKits';
import { actorLabel } from './ServiceUserPicker';
import { openInWorkflows, parseRecipients, workflowFile } from './pocAutomation';
import { buildImpactWorkflow, IMPACT_ACTOR_POLICY, IMPACT_ITEM, impactLook, type ImpactWords } from './pocImpact';

/**
 * 3.9.8 — the PoC Builder's daily problem-impact report (the Workflows page): the owner's workflow, validated on the lab and
 * built here with the screen's language, the SE's time zone and the service user saved in Settings → Automation. Handed to the
 * Workflows app (its intent, or .json) and saved there by the SE — the app never writes a workflow. The PDF and the dashboard it
 * keeps are written by the workflow on every run, not by a click here (rule 10): they are in neither the register nor the
 * clean-up.
 */

type T = (key: StringKey, values?: Record<string, string>) => string;

/** The workflow's words in the screen's language (the agent answers in it too). */
export function impactWords(t: T, customer: string): ImpactWords {
  return {
    title: t('imp.wf.name', { customer }),
    description: t('imp.wf.description'),
    selectTask: t('imp.wf.selectTask'),
    analyzeTask: t('imp.wf.analyzeTask'),
    buildTask: t('imp.wf.buildTask'),
    sendTask: t('imp.wf.sendTask'),
    prompt: t('imp.wf.prompt', { ...IMPACT_ITEM }),
    noRoot: t('imp.wf.noRoot'),
    dashboardName: t('imp.wf.dashboardName', { customer }),
    pdfName: t('imp.wf.pdfName', { customer }),
    customer,
    headline: t('imp.mail.headline'),
    window: t('imp.mail.window'),
    same: t('imp.mail.same'),
    delta: t('imp.mail.delta'),
    deltaPct: t('imp.mail.deltaPct'),
    colWho: t('imp.mail.colWho'),
    colProblem: t('imp.mail.colProblem'),
    colImpacts: t('imp.mail.colImpacts'),
    colFirst: t('imp.mail.colFirst'),
    colHypothesis: t('imp.mail.colHypothesis'),
    colVerdict: t('imp.mail.colVerdict'),
    colEvidence: t('imp.mail.colEvidence'),
    colName: t('imp.mail.colName'),
    colCategory: t('imp.mail.colCategory'),
    colStatus: t('imp.mail.colStatus'),
    colEntities: t('imp.mail.colEntities'),
    colEntity: t('imp.mail.colEntity'),
    colStart: t('imp.mail.colStart'),
    on: t('imp.mail.on'),
    openInProblems: t('imp.mail.openInProblems'),
    openReport: t('imp.mail.openReport'),
    dashboardFailed: t('imp.mail.dashboardFailed'),
    method: t('imp.mail.method'),
    subject: t('imp.mail.subject', { customer }),
    shortened: t('imp.mail.shortened'),
    groupLine: t('imp.mail.groupLine'),
    whoActs: t('imp.mail.whoActs'),
    notFinished: t('imp.mail.notFinished'),
    rootCause: t('imp.mail.rootCause'),
    confidenceOf: t('imp.mail.confidenceOf'),
    howToFix: t('imp.mail.howToFix'),
    check: t('imp.mail.check'),
    dashHeading: t('imp.mail.dashHeading'),
    dashLead: t('imp.mail.dashLead'),
    kpiProblems: t('imp.mail.kpiProblems'),
    kpiImpacts: t('imp.mail.kpiImpacts'),
    kpiEntities: t('imp.mail.kpiEntities'),
    kpiOpen: t('imp.mail.kpiOpen'),
    chartPerHour: t('imp.mail.chartPerHour'),
    chartCategory: t('imp.mail.chartCategory'),
    chartImpactsPerHour: t('imp.mail.chartImpactsPerHour'),
    chartEntities: t('imp.mail.chartEntities'),
    foundHeading: t('imp.mail.foundHeading'),
    foundLead: t('imp.mail.foundLead'),
    tableAll: t('imp.mail.tableAll'),
    pdfTitle: t('imp.pdf.title'),
    pdfChip: t('imp.pdf.chip'),
    pdfLeadOne: t('imp.pdf.leadOne'),
    pdfLeadMany: t('imp.pdf.leadMany'),
    pdfLeadTeams: t('imp.pdf.leadTeams'),
    pdfDelta: t('imp.pdf.delta'),
    pdfDeltaPct: t('imp.pdf.deltaPct'),
    pdfGroups: t('imp.pdf.groups'),
    pdfChartProblems: t('imp.pdf.chartProblems'),
    pdfChartLine: t('imp.pdf.chartLine'),
    pdfChartNone: t('imp.pdf.chartNone'),
    pdfHours: t('imp.pdf.hours'),
    pdfFixHeading: t('imp.pdf.fixHeading'),
    pdfTeamBox: t('imp.pdf.teamBox'),
    pdfOwns: t('imp.pdf.owns'),
    pdfWrong: t('imp.pdf.wrong'),
    pdfWhyHeading: t('imp.pdf.whyHeading'),
    pdfConfidence: t('imp.pdf.confidence'),
    pdfStillOpen: t('imp.pdf.stillOpen'),
    pdfIdLine: t('imp.pdf.idLine'),
    pdfUsers1: t('imp.pdf.users1'),
    pdfUsersN: t('imp.pdf.usersN'),
    pdfEntities1: t('imp.pdf.entities1'),
    pdfEntitiesN: t('imp.pdf.entitiesN'),
    pdfTimes1: t('imp.pdf.times1'),
    pdfTimesN: t('imp.pdf.timesN'),
    pdfIndexHeading: t('imp.pdf.indexHeading'),
    pdfColProblem: t('imp.pdf.colProblem'),
    pdfColImpacts: t('imp.pdf.colImpacts'),
    pdfColTimes: t('imp.pdf.colTimes'),
    pdfColState: t('imp.pdf.colState'),
    pdfColTeam: t('imp.pdf.colTeam'),
    pdfClosed: t('imp.pdf.closed'),
    pdfOpenOf: t('imp.pdf.openOf'),
    pdfPage: t('imp.pdf.page'),
    pdfDownload: t('imp.pdf.download'),
    pdfHint: t('imp.pdf.hint'),
    pdfFailed: t('imp.pdf.failed'),
    verdict: { confirmed: t('imp.verdict.confirmed'), ruledOut: t('imp.verdict.ruledOut'), inconclusive: t('imp.verdict.inconclusive') },
    kind: { immediate: t('imp.kind.immediate'), permanent: t('imp.kind.permanent'), action: t('imp.kind.action') },
    confidence: { high: t('imp.confidence.high'), medium: t('imp.confidence.medium'), low: t('imp.confidence.low') },
    source: { owner: t('imp.source.owner'), tag: t('imp.source.tag'), agent: t('imp.source.agent'), none: t('imp.source.none') },
  };
}

export const ImpactKit = () => {
  const { t, formatNumber } = useTranslation();
  const { parameters, pocPlan } = useStudio();
  const access = useAccess();
  const customer = parameters.customerName.trim() === '' ? 'PoC' : parameters.customerName.trim();
  const [to, setTo] = useState(access.identity.email || '');
  const [shared, setShared] = useState(true);
  const [dashboard, setDashboard] = useState(true);
  const [pdf, setPdf] = useState(true);
  const [opened, setOpened] = useState(false);
  const recipients = parseRecipients(to);
  const timezone = browserTimeZone();
  // The screen language's thousands separator, as the e-mail writes its counts.
  const thousands = formatNumber(1000).replace(/\d/g, '').startsWith('.') ? '.' : ',';
  // The service user saved in Settings → Automation runs it (it needs the SRE Agent's permissions and the ones below).
  const actor = pocPlan.detectorActor ?? '';
  // 3.9.8: the dashboard as the PoC Builder's — the customer's brand colour and logo (Settings), fixed when the workflow is saved.
  const banner = useDashboardBanner();
  const logo = useDashboardLogo();
  const look = impactLook({ banner, logo });

  const body = () =>
    buildImpactWorkflow(
      {
        recipients: recipients.valid,
        shared,
        dashboard,
        pdf,
        timezone,
        thousands,
        dashboardVersion: DASHBOARD_VERSION,
        ...(actor === '' ? {} : { actor }),
        ...(banner === undefined ? {} : { banner }),
        ...(logo === undefined ? {} : { logo }),
      },
      impactWords(t, customer),
    );
  const download = () => {
    const url = URL.createObjectURL(workflowFile(body()));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'poc-problem-impact-workflow.json';
    link.click();
    URL.revokeObjectURL(url);
  };
  const ready = recipients.valid.length > 0 && recipients.invalid.length === 0;

  return (
    <Panel pad="roomy" data-testid="builder-impact-kit">
      <Stack gap="group">
        {/* 3.9.9 (the owner: the kit needed a scroll bar): what is read once folds away; the choices stay in sight. */}
        <div className="pvs-kitfolds">
          <KitFold title={t('kit.fold.how')} testId="builder-impact-how">
            <Text className="pvs-caption">{t('imp.kit.what')}</Text>
            <ol className="pvs-doc-steps" data-testid="builder-impact-steps">
              <li>{t('imp.kit.step1', { timezone })}</li>
              <li>{t('imp.kit.step2')}</li>
              <li>{t('imp.kit.step3')}</li>
              <li>{t('imp.kit.step4')}</li>
            </ol>
            <Text className="pvs-caption">{t('imp.kit.impacts')}</Text>
          </KitFold>
          <KitFold title={t('kit.fold.actor')} testId="builder-impact-needs">
            <Text className="pvs-caption">{t('imp.kit.needs.body')}</Text>
            <CodeSnippet showLineNumbers={false} size="condensed">
              <CodeSnippet.ActionsMenu>
                <CodeSnippet.Copy />
              </CodeSnippet.ActionsMenu>
              {IMPACT_ACTOR_POLICY}
            </CodeSnippet>
          </KitFold>
        </div>
        <Text className="pvs-caption" data-testid="builder-impact-actor" data-state={actor === '' ? 'none' : 'saved'}>
          <strong>{t('sre.kit.actor.title')}:</strong> {actor === '' ? t('sre.kit.actor.none') : t('sre.kit.actor.saved', { name: actorLabel(actor, pocPlan.detectorActorName) })}{' '}
          <Link href="/settings?tab=automation" data-testid="builder-impact-actor-settings">
            {t('sre.kit.actor.open')}
          </Link>
        </Text>
        <Stack gap="tight">
          <Text className="pvs-label">{t('builder.wf.to')}</Text>
          <TextInput value={to} onChange={setTo} aria-label={t('builder.wf.to')} data-testid="builder-impact-to" />
          {recipients.invalid.length > 0 && <Text className="pvs-caption">{t('imp.kit.invalid', { list: recipients.invalid.join(', ') })}</Text>}
          {recipients.invalid.length === 0 && recipients.valid.length === 0 && <Text className="pvs-caption">{t('imp.kit.noTo')}</Text>}
        </Stack>
        <Stack gap="tight">
          <Checkbox value={pdf} onChange={(value) => setPdf(value === true)} data-testid="builder-impact-pdf">
            {t('imp.kit.pdf')}
          </Checkbox>
          <Checkbox value={dashboard} onChange={(value) => setDashboard(value === true)} data-testid="builder-impact-dashboard">
            {t('imp.kit.dashboard')}
          </Checkbox>
          {/* Shared by default, like the SRE Agent: the PDF and the dashboard follow it (private when the workflow is). */}
          <Checkbox value={shared} onChange={(value) => setShared(value === true)} data-testid="builder-impact-shared">
            {t('builder.wf.shared')}
          </Checkbox>
        </Stack>
        {!shared && (pdf || dashboard) && (
          <Text className="pvs-caption" data-testid="builder-impact-private">
            {t('imp.kit.private')}
          </Text>
        )}
        {dashboard && (
          <KitFold title={t('kit.fold.options')}>
            <Text className="pvs-caption" data-testid="builder-impact-look" data-logo={look.logo === '' ? (look.logoLeftOut ? 'too-large' : 'none') : 'yes'} data-banner={banner === undefined ? 'default' : 'customer'}>
              {t(look.logo !== '' ? 'imp.kit.look' : look.logoLeftOut ? 'imp.kit.lookLogoLarge' : 'imp.kit.lookNoLogo')}
            </Text>
            <Text className="pvs-caption">{t('builder.wf.why')}</Text>
          </KitFold>
        )}
        <Cluster>
          <Button
            variant="emphasized"
            onClick={() => {
              openInWorkflows(body());
              setOpened(true);
            }}
            disabled={!ready}
            data-testid="builder-impact-open"
          >
            {t('builder.wf.open')}
          </Button>
          <Button onClick={download} disabled={!ready} data-testid="builder-impact-download">
            {t('builder.wf.download')}
          </Button>
        </Cluster>
        {opened && (
          <MessageContainer variant="primary">
            <MessageContainer.Title>{t('builder.wf.opened.title')}</MessageContainer.Title>
            <MessageContainer.Description>{t('imp.kit.opened')}</MessageContainer.Description>
          </MessageContainer>
        )}
      </Stack>
    </Panel>
  );
};
