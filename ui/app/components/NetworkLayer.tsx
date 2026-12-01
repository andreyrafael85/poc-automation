import React from 'react';

import { Heading, Text } from '@dynatrace/strato-components/typography';
import { NetworkIcon } from '@dynatrace/strato-icons';

import { useQueryScope } from '../config/StudioContext';
import { Panel, Stack } from '../engine';
import { StratoKpi, StratoKpiRow } from '../engine/strato';
import { useCatalogQuery } from '../hooks/useCatalogQuery';
import { useSummaryFact } from '../hooks/useSummaryFact';
import { useTranslation } from '../i18n/useTranslation';
import { num } from '../utils/records';

/**
 * Next release (request: rede "dentro de infra"): the network layer on the Infrastructure page — SNMP devices and
 * interfaces with how many report, and the flow records stored. One catalog read (`infra.network`, 0 B). With no
 * network monitored the panel says so: the gap is shown, never hidden.
 */
export const NetworkLayer = () => {
  const scope = useQueryScope();
  const { t, formatNumber } = useTranslation();
  const factFrom = useSummaryFact();
  const network = useCatalogQuery('infra.network', scope);
  const record = network.outcome === 'ok' ? network.records[0] : undefined;
  const value = (field: string) => (record === undefined ? null : (num(record, field) ?? 0));
  const devices = value('devices');
  const interfaces = value('interfaces');
  const flows = value('flowRecords');
  // No network row at all (the catalog reads it as empty) or every figure zero: the environment has no network layer.
  const empty = network.outcome === 'empty' || (devices === 0 && interfaces === 0 && flows === 0);

  return (
    <Panel pad="roomy" data-testid="infra-network">
      <Stack gap="group">
        <Heading level={4} as="h2">
          {t('network.title')}
        </Heading>
        {empty ? (
          <Text>{t('network.none')}</Text>
        ) : (
          <StratoKpiRow min={180} valueCap={28}>
            <StratoKpi
              size="sm"
              label={t('network.devices')}
              badge={<NetworkIcon />}
              fact={factFrom(network, devices)}
              value={devices}
              formatter={(n) => formatNumber(n)}
              caption={t('network.devicesDetail', { reporting: formatNumber(value('devicesReporting') ?? 0) })}
            />
            <StratoKpi
              size="sm"
              label={t('network.interfaces')}
              fact={factFrom(network, interfaces)}
              value={interfaces}
              formatter={(n) => formatNumber(n)}
              caption={t('network.interfacesDetail', { reporting: formatNumber(value('interfacesReporting') ?? 0) })}
            />
            <StratoKpi
              size="sm"
              label={t('network.flows')}
              fact={factFrom(network, flows)}
              value={flows}
              formatter={(n) => formatNumber(n)}
              caption={t('network.flowsDetail')}
            />
          </StratoKpiRow>
        )}
      </Stack>
    </Panel>
  );
};
