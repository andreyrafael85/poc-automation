import React, { useState } from 'react';
import { Button } from '@dynatrace/strato-components/buttons';
import { MessageContainer } from '@dynatrace/strato-components/content';
import { Checkbox } from '@dynatrace/strato-components/forms';
import { Heading, Paragraph, Text } from '@dynatrace/strato-components/typography';
import { useStudio } from '../../config/StudioContext';
import { Cluster, Panel, Stack } from '../../engine';
import type { StringKey } from '../../i18n/strings';
import { useTranslation } from '../../i18n/useTranslation';
import { adoptFound, findOnTenant, type FoundItem } from './pocAdopt';

const DOCUMENT_TYPES = new Set<FoundItem['type']>(['dashboard', 'notebook', 'launchpad']);

type Phase = { kind: 'idle' } | { kind: 'looking' } | { kind: 'found'; items: FoundItem[] } | { kind: 'done'; n: number } | { kind: 'failed'; reason: string };

/**
 * 3.9.13: "Recover the register" on the PoC Builder's Register — what the Builder created and the register no longer holds
 * (the app reinstalled, its App State gone) is found on the environment by the marks the kits leave, listed for the SE to
 * tick, and written back into the register. Nothing is created or removed on the tenant here.
 */
export const RecoverRegister = () => {
  const { t, formatNumber, formatDay } = useTranslation();
  const { pocPlan, setPocPlan } = useStudio();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const look = async () => {
    setPhase({ kind: 'looking' });
    try {
      const items = await findOnTenant(pocPlan);
      // A document is matched by its name alone (somebody else's dashboard may carry a kit's name): it starts unticked.
      setPicked(new Set(items.filter((item) => !DOCUMENT_TYPES.has(item.type)).map((item) => item.key)));
      setPhase({ kind: 'found', items });
    } catch (error) {
      setPhase({ kind: 'failed', reason: String(error instanceof Error ? error.message : error).slice(0, 200) });
    }
  };

  const add = (items: FoundItem[]) => {
    const chosen = items.filter((item) => picked.has(item.key));
    setPocPlan(adoptFound(pocPlan, chosen));
    setPhase({ kind: 'done', n: chosen.length });
  };

  const toggle = (key: string) => {
    const next = new Set(picked);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setPicked(next);
  };

  return (
    <Panel pad="roomy" data-testid="builder-recover" data-phase={phase.kind}>
      <Stack gap="group">
        <Stack gap="tight">
          <Heading level={5} as="h3">
            {t('rec.title')}
          </Heading>
          <Paragraph className="pvs-prose">{t('rec.body')}</Paragraph>
        </Stack>
        {phase.kind === 'found' && phase.items.length > 0 && (
          <Stack gap="tight" data-testid="builder-recover-list">
            <Text className="pvs-label">{t('rec.found', { n: formatNumber(phase.items.length) })}</Text>
            {phase.items.map((item) => (
              <Checkbox key={item.key} value={picked.has(item.key)} onChange={() => toggle(item.key)} data-testid={`builder-recover-item-${item.key}`}>
                {t(`builder.ledger.${item.type}` as StringKey, { name: item.ref.name })}
                {item.ref.createdAt !== '' ? ` · ${formatDay(item.ref.createdAt)}` : ''}
                {DOCUMENT_TYPES.has(item.type) ? ` · ${item.ref.shared ? t('builder.ledger.shared') : t('builder.ledger.private')} · ${t('rec.byName')}` : ''}
              </Checkbox>
            ))}
          </Stack>
        )}
        {phase.kind === 'found' && phase.items.length === 0 && (
          <Text className="pvs-caption" data-testid="builder-recover-none">
            {t('rec.none')}
          </Text>
        )}
        <Cluster>
          <Button onClick={() => void look()} disabled={phase.kind === 'looking'} data-testid="builder-recover-look">
            {phase.kind === 'looking' ? t('rec.looking') : t('rec.look')}
          </Button>
          {phase.kind === 'found' && phase.items.length > 0 && (
            <Button variant="accent" color="primary" onClick={() => add(phase.items)} disabled={picked.size === 0} data-testid="builder-recover-go">
              {t('rec.add', { n: formatNumber(picked.size) })}
            </Button>
          )}
        </Cluster>
        {phase.kind === 'done' && (
          <MessageContainer variant="success">
            <MessageContainer.Title>{t('rec.added', { n: formatNumber(phase.n) })}</MessageContainer.Title>
          </MessageContainer>
        )}
        {phase.kind === 'failed' && (
          <MessageContainer variant="critical">
            <MessageContainer.Title>{t('rec.failed', { reason: phase.reason })}</MessageContainer.Title>
          </MessageContainer>
        )}
        <Text className="pvs-caption">{t('rec.monitors')}</Text>
      </Stack>
    </Panel>
  );
};
