import React from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { MessageContainer } from '@dynatrace/strato-components/content';
import { Checkbox } from '@dynatrace/strato-components/forms';
import { Heading, Paragraph, Strong, Text } from '@dynatrace/strato-components/typography';

import { Cluster, Stack } from '../../../engine';
import { useTranslation } from '../../../i18n/useTranslation';
import { IntelligenceMark } from '../../../components/IntelligenceMark';
import type { IntelligenceControls } from './useIntelligenceFindings';

/**
 * 3.9.14 (the TIP skill absorbed, item A6): the panel that asks Dynatrace Intelligence for three findings over the deck's
 * figures — on a click, never on a render — and lists the answer with a box per finding (ticked, it enters the deck). The
 * sentence is the AI's, shown as written and marked; the figure beside it is the app's.
 */
export const IntelligencePanel = ({ controls, profile, testId = 'deck-intel' }: { controls: IntelligenceControls; profile: 'customer' | 'se'; testId?: string }) => {
  const { t } = useTranslation();
  const { phase, findings, included, error, empty, ask, toggle, factCount, kept, report } = controls;
  return (
    <Stack gap="tight" data-testid={testId} data-phase={phase} data-kept={kept.length}>
      <Cluster gap="tight" align="center">
        <Heading level={6} as="h4">
          {t('deck.intel.title')}
        </Heading>
        <IntelligenceMark />
      </Cluster>
      <Paragraph className="pvs-prose">{t('deck.intel.lead', { count: String(factCount) })}</Paragraph>
      <Cluster gap="group" align="center">
        <Button variant="emphasized" onClick={ask} disabled={phase === 'busy' || factCount === 0} data-testid={`${testId}-ask`}>
          {phase === 'busy' ? t('deck.intel.busy') : phase === 'done' ? t('deck.intel.again') : t('deck.intel.ask')}
        </Button>
        {factCount === 0 && <Text className="pvs-caption">{t('deck.intel.noFacts')}</Text>}
        {phase === 'done' && findings.length > 0 && (
          <Text className="pvs-caption" data-testid={`${testId}-kept`}>
            {t('deck.intel.kept', { n: String(kept.length), total: String(findings.length) })}
          </Text>
        )}
      </Cluster>
      {phase === 'failed' && error !== null && (
        <MessageContainer variant="warning">
          <MessageContainer.Title>{t('deck.intel.failed', { reason: error })}</MessageContainer.Title>
        </MessageContainer>
      )}
      {phase === 'done' && empty && <Text className="pvs-caption">{t('deck.intel.empty')}</Text>}
      {/* 3.9.17: how many findings the answer gave and why some were left out — the owner saw two and could not tell why. */}
      {phase === 'done' && report !== undefined && report.lines > 0 && (
        <Text className="pvs-caption" data-testid={`${testId}-answered`}>
          {t('deck.intel.answered', { lines: String(report.lines), kept: String(findings.length) })}
          {report.dropped.number > 0 ? ` ${t('deck.intel.droppedNumber', { n: String(report.dropped.number) })}` : ''}
          {report.dropped.unknownFact > 0 ? ` ${t('deck.intel.droppedFact', { n: String(report.dropped.unknownFact) })}` : ''}
        </Text>
      )}
      {findings.length > 0 && (
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }} data-testid={`${testId}-list`}>
          {findings.map((finding) => (
            <li key={finding.factId} data-fact={finding.factId}>
              <Checkbox name={`intel-${finding.factId}`} value={included.has(finding.factId)} onChange={() => toggle(finding.factId)}>
                <Stack gap="tight">
                  <Text>
                    {finding.text} — <Strong>{finding.label}</Strong>: {finding.value}
                    {finding.also !== undefined && (
                      <>
                        {' · '}
                        <Strong>{finding.also.label}</Strong>: {finding.also.value}
                      </>
                    )}
                  </Text>
                  {finding.next !== undefined && <Text className="pvs-caption">{t('deck.intel.next', { next: finding.next })}</Text>}
                </Stack>
              </Checkbox>
            </li>
          ))}
          {profile === 'customer' && (
            <li>
              <Text className="pvs-caption">{t('deck.intel.customerNote')}</Text>
            </li>
          )}
        </ul>
      )}
    </Stack>
  );
};
