import React, { useState } from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { MessageContainer } from '@dynatrace/strato-components/content';
import { Checkbox, TextInput } from '@dynatrace/strato-components/forms';
import { Heading, Link, Paragraph, Text } from '@dynatrace/strato-components/typography';

import { useAccess } from '../../config/AccessContext';
import { useStudio } from '../../config/StudioContext';
import { Cluster, Panel, Stack } from '../../engine';
import type { StringKey } from '../../i18n/strings';
import { useTranslation } from '../../i18n/useTranslation';
import { actorLabel } from './ServiceUserPicker';
import { buildSreAgentWorkflow, openInWorkflows, parseRecipients, PROBLEM_DISPLAY_ID, workflowFile, type SreAgentWords } from './pocAutomation';

/**
 * 3.9.5 (proposal v10, item 5, decision D5 — docs/v3.4/design/proposta-visual/v10-melhorias-3.9.4.html#sre): the SRE Agent.
 * When Dynatrace Intelligence opens an analysed problem with a root cause, the workflow notes on the problem that the agent
 * started, the app's triage gathers the root cause, the error logs and the callers, the platform's incident agent
 * (`run-agent`, `dt-system-incident-agent`) investigates from that context, and its reading is written back on the problem
 * (or, when the agent gives none, the reason) and, if the SE wants, e-mailed. The app builds the workflow and hands it to the
 * Workflows app (its intent, or .json), where the SE saves it — the app never writes a workflow, so it is in neither the
 * register nor the clean-up, and no scope of this app is involved.
 *
 * 3.9.6 (the owner's validation of 3.9.5: run as the owner, `run_agent` failed — "Authorization token is missing required scope:
 * ai:operator:execute" — and he asked that the detectors' service user, who already holds it, be the workflow's author): the
 * workflow carries `actor`, the service user saved in Settings → Automation; the policy shown there includes the permission.
 */

type T = (key: StringKey, values?: Record<string, string>) => string;

/** The workflow's words in the screen's language (the agent answers in it too). */
export function sreAgentWords(t: T, customer: string): SreAgentWords {
  return {
    title: t('sre.wf.name', { customer }),
    description: t('sre.wf.description'),
    startName: t('sre.wf.startName'),
    startDescription: t('sre.wf.startDescription'),
    startTask: t('sre.wf.startTask'),
    triageDescription: t('builder.wf.triageTask'),
    agentTask: t('sre.wf.agentTask'),
    agentPrompt: t('sre.wf.prompt', { problem: PROBLEM_DISPLAY_ID }),
    resultName: t('sre.wf.resultName'),
    resultTask: t('sre.wf.resultTask'),
    failureName: t('sre.wf.failureName'),
    failureDescription: t('sre.wf.failureDescription'),
    failureTask: t('sre.wf.failureTask'),
    emailTask: t('builder.wf.task'),
    emailSubject: t('sre.wf.subject'),
    emailHeading: t('sre.wf.heading'),
    triageMissing: t('sre.wf.triageMissing'),
    emailTriageHeading: t('sre.wf.triageHeading'),
  };
}

export const SreAgentKit = () => {
  const { t, locale } = useTranslation();
  const { parameters, pocPlan } = useStudio();
  const access = useAccess();
  const customer = parameters.customerName.trim() === '' ? 'PoC' : parameters.customerName.trim();
  const [to, setTo] = useState(access.identity.email || '');
  const [shared, setShared] = useState(true);
  const [opened, setOpened] = useState(false);
  const recipients = parseRecipients(to);
  // The e-mail is optional: no address means the reading stays on the problem only.
  const blocked = recipients.invalid.length > 0;

  // 3.9.6: the service user saved in Settings → Automation runs the workflow (it needs ai:operator:execute for the agent).
  const actor = pocPlan.detectorActor ?? '';

  const body = () => buildSreAgentWorkflow(sreAgentWords(t, customer), recipients.valid, shared, locale, actor === '' ? undefined : actor);

  const download = () => {
    const url = URL.createObjectURL(workflowFile(body()));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'poc-sre-agent-workflow.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Panel pad="roomy" data-testid="builder-sre-kit">
      <Stack gap="group">
        <Stack gap="tight">
          <Heading level={4} as="h2">
            {t('sre.kit.heading')}
          </Heading>
          <Paragraph className="pvs-prose">{t('sre.kit.what')}</Paragraph>
        </Stack>
        <ol className="pvs-doc-steps" data-testid="builder-sre-steps">
          <li>{t('sre.kit.step1')}</li>
          <li>{t('sre.kit.step2')}</li>
          <li>{t('sre.kit.step3')}</li>
          <li>{t('sre.kit.step4')}</li>
        </ol>
        <MessageContainer variant={actor === '' ? 'warning' : 'neutral'} data-testid="builder-sre-actor" data-state={actor === '' ? 'none' : 'saved'}>
          <MessageContainer.Title>{t('sre.kit.actor.title')}</MessageContainer.Title>
          <MessageContainer.Description>
            {actor === '' ? t('sre.kit.actor.none') : t('sre.kit.actor.saved', { name: actorLabel(actor, pocPlan.detectorActorName) })}{' '}
            <Link href="/settings?tab=automation" data-testid="builder-sre-actor-settings">
              {t('sre.kit.actor.open')}
            </Link>
          </MessageContainer.Description>
        </MessageContainer>
        <MessageContainer variant="neutral" data-testid="builder-sre-needs">
          <MessageContainer.Title>{t('sre.kit.needs.title')}</MessageContainer.Title>
          <MessageContainer.Description>{t('sre.kit.needs.body')}</MessageContainer.Description>
        </MessageContainer>
        <Stack gap="tight">
          <Text className="pvs-label">{t('sre.kit.to')}</Text>
          <TextInput value={to} onChange={setTo} aria-label={t('sre.kit.to')} data-testid="builder-sre-to" />
          <Text className="pvs-caption">{recipients.valid.length === 0 ? t('sre.kit.noMail') : t('sre.kit.withMail')}</Text>
          {blocked && <Text className="pvs-caption">{t('builder.wf.invalid', { list: recipients.invalid.join(', ') })}</Text>}
        </Stack>
        <Checkbox value={shared} onChange={(value) => setShared(value === true)}>
          {t('builder.wf.shared')}
        </Checkbox>
        <Cluster>
          <Button
            variant="emphasized"
            onClick={() => {
              openInWorkflows(body());
              setOpened(true);
            }}
            disabled={blocked}
            data-testid="builder-sre-open"
          >
            {t('builder.wf.open')}
          </Button>
          <Button onClick={download} disabled={blocked} data-testid="builder-sre-download">
            {t('builder.wf.download')}
          </Button>
        </Cluster>
        {opened && (
          <MessageContainer variant="primary">
            <MessageContainer.Title>{t('builder.wf.opened.title')}</MessageContainer.Title>
            <MessageContainer.Description>{t('sre.kit.opened')}</MessageContainer.Description>
          </MessageContainer>
        )}
        <Text className="pvs-caption">{t('builder.wf.why')}</Text>
      </Stack>
    </Panel>
  );
};
