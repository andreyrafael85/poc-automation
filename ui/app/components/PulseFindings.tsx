import React, { useMemo } from 'react';

import { Flex } from '@dynatrace/strato-components/layouts';
import { DataTable, type DataTableColumnDef } from '@dynatrace/strato-components/tables';
import { Heading, Link, Text } from '@dynatrace/strato-components/typography';
import { Link as RouterLink } from 'react-router-dom';

import { useTranslation } from '../i18n/useTranslation';
import { criterionText, usePulseLatest } from '../pulse-assessment/summary';

interface Row {
  capability: string;
  route: string;
  score: number;
  finding: string;
  value: string;
  tier: string;
  more: number;
}

const TIER_LABEL: Record<string, string> = { foundation: 'Foundation', bestPractice: 'Best practice', excellence: 'Excellence' };

/**
 * Next release (request: "precisamos reportar finds de cada capacidade"): the findings of every capability of the
 * last Pulse Assessment reading — for each one, the first criterion it does not meet in Pulse's order of the work
 * (Foundation, then Best practice, then Excellence), its measured value and how many more are open. Read from Pulse's
 * saved history (no Grail query); each row opens the capability in the Assessment stage.
 */
export const PulseFindings = () => {
  const { t, locale, formatNumber } = useTranslation();
  const result = usePulseLatest();
  const lang = locale === 'pt-BR' ? 'pt' : locale === 'es' ? 'es' : 'en';

  const rows = useMemo<Row[]>(() => {
    if (result.state !== 'ok') return [];
    return result.latest.capabilities.map((capability) => {
      const first = capability.findings[0];
      const shown =
        first === undefined
          ? null
          : first.ratio
            ? `${formatNumber(Math.floor(first.value * 10) / 10)}%`
            : formatNumber(first.value);
      return {
        capability: capability.name,
        route: `/pulse/capability/${encodeURIComponent(capability.name.replace(/\//g, '~'))}`,
        score: capability.score,
        finding: first === undefined ? t('pulse.findings.allMet') : criterionText(first.id, lang, { label: first.label }).label,
        value: shown ?? '—',
        tier: first === undefined ? '—' : (TIER_LABEL[first.tier] ?? first.tier),
        more: Math.max(0, capability.findings.length - 1),
      };
    });
  }, [result, lang, t, formatNumber]);

  const columns = useMemo<DataTableColumnDef<Row>[]>(
    () => [
      {
        id: 'capability',
        header: t('pulse.findings.capability'),
        accessor: 'capability',
        minWidth: 200,
        cell: ({ rowData }: { rowData: Row }) => (
          <DataTable.DefaultCell>
            <Link as={RouterLink} to={rowData.route}>
              {rowData.capability}
            </Link>
          </DataTable.DefaultCell>
        ),
      },
      {
        id: 'score',
        header: t('pulse.findings.score'),
        accessor: 'score',
        minWidth: 90,
        alignment: 'right',
        cell: ({ rowData }: { rowData: Row }) => <DataTable.DefaultCell>{`${formatNumber(rowData.score)}%`}</DataTable.DefaultCell>,
      },
      { id: 'finding', header: t('pulse.findings.finding'), accessor: 'finding', minWidth: 260 },
      { id: 'value', header: t('pulse.findings.value'), accessor: 'value', minWidth: 90, alignment: 'right' },
      { id: 'tier', header: t('pulse.findings.tier'), accessor: 'tier', minWidth: 120 },
      {
        id: 'more',
        header: t('pulse.findings.more'),
        accessor: 'more',
        minWidth: 90,
        alignment: 'right',
        cell: ({ rowData }: { rowData: Row }) => <DataTable.DefaultCell>{formatNumber(rowData.more)}</DataTable.DefaultCell>,
      },
    ],
    [t, formatNumber],
  );

  if (result.state === 'loading') return null;
  return (
    <Flex flexDirection="column" gap={12} data-testid="cc-pulse-findings">
      <Heading level={4} as="h2">
        {t('pulse.findings.title')}
      </Heading>
      {result.state === 'ok' ? (
        <>
          <Text>{t('pulse.findings.caption')}</Text>
          <DataTable data={rows} columns={columns} fullWidth variant={{ rowSeparation: 'zebraStripes', verticalDividers: false }} />
        </>
      ) : (
        <Text>{t('pulse.summary.none')}</Text>
      )}
    </Flex>
  );
};
