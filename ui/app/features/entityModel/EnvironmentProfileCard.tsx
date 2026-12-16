import React from 'react';

import { Heading, Text } from '@dynatrace/strato-components/typography';
import { AccountIcon, SmartscapeIcon, TracesIcon } from '@dynatrace/strato-icons';

import { Stack } from '../../engine';
import { useDpsUsage, useEntityModelReason, useEntityModelState, useTracesOnGrail } from '../../hooks/useEntityModel';
import type { StringKey } from '../../i18n/strings';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * 3.9.20: Settings → overview, "This environment": what the app found here by itself, in reads of 0 B — the entity model
 * and why, whether DPS usage was recorded in the last 30 days, and Traces on Grail once a spans read said it. It decides by
 * what the environment answers, never by its licence (the owner, 2026-12-16). The SE's and the partner's: Settings is
 * never a customer's page.
 */
export const EnvironmentProfileCard = () => {
  const { t } = useTranslation();
  const state = useEntityModelState();
  const reason = useEntityModelReason();
  const dps = useDpsUsage();
  const traces = useTracesOnGrail();
  const checking = state === 'detecting' || reason === null;
  const rows: { id: string; icon: React.ReactNode; label: StringKey; value: string; why: string | null; state: string }[] = [
    {
      id: 'model',
      icon: <SmartscapeIcon />,
      label: 'env.profile.model',
      value: checking ? t('env.profile.checking') : t(state === 'smartscape' ? 'env.profile.model.smartscape' : 'env.profile.model.classic'),
      why: checking ? null : t(`env.profile.why.${reason}` as StringKey),
      state: checking ? 'checking' : (reason ?? 'checking'),
    },
    {
      id: 'dps',
      icon: <AccountIcon />,
      label: 'env.profile.dps',
      value: dps === null ? t('env.profile.checking') : t(`env.profile.dps.${dps}` as StringKey),
      why: dps === 'none' ? t('env.profile.dps.noneWhy') : null,
      state: dps ?? 'checking',
    },
    {
      id: 'traces',
      icon: <TracesIcon />,
      label: 'env.profile.traces',
      value: traces === null ? t('env.profile.traces.later') : t(`env.profile.traces.${traces}` as StringKey),
      why: null,
      state: traces ?? 'later',
    },
  ];
  return (
    <Stack gap="group" data-testid="settings-environment">
      <div className="pvs-v9-title">
        <div>
          <Heading level={4} as="h3">
            {t('env.profile.title')}
          </Heading>
          <Text className="pvs-caption">{t('env.profile.body')}</Text>
        </div>
      </div>
      <ul className="pvs-v9-kpis">
        {rows.map((row) => (
          <li key={row.id} className="pvs-v9-kpi" data-testid={`settings-environment-${row.id}`} data-state={row.state}>
            <span className="pvs-v9-kpi__label">
              {row.icon}
              <strong>{t(row.label)}</strong>
            </span>
            <Text>{row.value}</Text>
            {row.why !== null && <Text className="pvs-caption">{row.why}</Text>}
          </li>
        ))}
      </ul>
    </Stack>
  );
};
