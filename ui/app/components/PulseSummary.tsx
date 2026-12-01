import React from 'react';

import { CategoricalBarChart, MeterBarChart, TimeseriesChart } from '@dynatrace/strato-components/charts';
import { Flex } from '@dynatrace/strato-components/layouts';
import { Heading, Link, Text } from '@dynatrace/strato-components/typography';
import { Link as RouterLink } from 'react-router-dom';

import { paletteFor } from '../design/palette';
import { Panel } from '../engine';
import { useTranslation } from '../i18n/useTranslation';
import { scoreBand, usePulseLatest, type PulseReading } from '../pulse-assessment/summary';

/**
 * Next release (requests: "não podemos ter este conflito aqui com o Pulse", "adicionar gráfico resumido das
 * capacidades", "resumo de adoção e utilização", "resumo de evolução"): the Overview's summary of Pulse Assessment —
 * the overall score and its change, the score by capability, the three parts of the score (coverage, utilization,
 * adoption) and their change, and the score over the last readings. Read-only from Pulse's saved history (a few small
 * documents): no Grail query, nothing re-run here, the same numbers as the Assessment stage.
 */
export const PulseSummary = () => {
  const { t, formatNumber, formatDateTime } = useTranslation();
  const result = usePulseLatest();
  const pct = (value: number) => `${formatNumber(value)}%`;

  /** The previous reading's value when it differs ("antes 66%"); nothing when unchanged or on a first reading. */
  const change = (now: number | null, before: number | null | undefined): string | null => {
    if (now === null || before === null || before === undefined || now === before) return null;
    return t('pulse.summary.before', { value: pct(before) });
  };

  return (
    <Panel pad="roomy" data-testid="cc-pulse-summary">
      <Flex flexDirection="column" gap={16}>
        <Heading level={4} as="h2">
          {t('pulse.summary.title')}
        </Heading>
        {result.state === 'loading' && <Text>{t('shell.loadingSectionText')}</Text>}
        {(result.state === 'none' || result.state === 'error') && <Text>{t('pulse.summary.none')}</Text>}
        {result.state === 'ok' && (() => {
          const latest = result.latest;
          const previous = latest.previous;
          const overallChange = change(latest.totalScore, previous?.totalScore);
          const parts: { key: keyof Pick<PulseReading, 'coverage' | 'utilization' | 'adoption'>; label: string }[] = [
            { key: 'coverage', label: t('pulse.summary.coverage') },
            { key: 'utilization', label: t('pulse.summary.utilization') },
            { key: 'adoption', label: t('pulse.summary.adoption') },
          ];
          return (
            <>
              <Text>
                {t('pulse.summary.overall', { score: formatNumber(latest.totalScore), when: formatDateTime(latest.timestamp) })}
                {overallChange !== null && previous !== null && ` (${t('pulse.summary.since', { change: overallChange, when: formatDateTime(previous.timestamp) })})`}
                .
              </Text>
              <Flex gap={32} flexWrap="wrap" alignItems="flex-start">
                {/* Every capability, lowest first, in Pulse's own band colours: the same reading as the Capabilities page. */}
                <Flex flexDirection="column" gap={8} style={{ flex: '2 1 420px', minWidth: 0 }}>
                  <Text textStyle="small">{t('pulse.summary.chart')}</Text>
                  <CategoricalBarChart
                    data={latest.capabilities.map((capability) => ({
                      category: capability.name,
                      value: capability.score,
                      color: scoreBand(capability.score).token,
                    }))}
                    layout="horizontal"
                    // The shared palette the app's charts declare; each bar's own colour is Pulse's band for its score.
                    colorPalette={paletteFor('magnitude')}
                    height={latest.capabilities.length * 28 + 48}
                    aria-label={t('pulse.summary.chart')}
                  >
                    <CategoricalBarChart.Legend hidden />
                    <CategoricalBarChart.CategoryAxis maxSize={220} />
                    <CategoricalBarChart.ValueAxis min={0} max={100} formatter={(value: number) => pct(value)} />
                  </CategoricalBarChart>
                </Flex>
                <Flex flexDirection="column" gap={16} style={{ flex: '1 1 280px', minWidth: 0 }}>
                  {/* The three parts of the score — coverage, utilization and adoption — as Pulse's Evolution reads them. */}
                  <Flex flexDirection="column" gap={8}>
                    <Text textStyle="small">{t('pulse.summary.parts')}</Text>
                    {parts.map(({ key, label }) => {
                      const value = latest[key];
                      if (value === null) return null;
                      const partChange = change(value, previous?.[key]);
                      return (
                        <MeterBarChart key={key} value={value} min={0} max={100} color={scoreBand(value).token} formatter={(v: number) => pct(v)}>
                          <MeterBarChart.Label>{label}</MeterBarChart.Label>
                          <MeterBarChart.Value>{partChange === null ? pct(value) : `${pct(value)} · ${partChange}`}</MeterBarChart.Value>
                        </MeterBarChart>
                      );
                    })}
                  </Flex>
                  {/* The overall score over the last readings. */}
                  {latest.series.length > 1 && (
                    <Flex flexDirection="column" gap={8}>
                      <Text textStyle="small">{t('pulse.summary.evolution', { count: formatNumber(latest.series.length) })}</Text>
                      <TimeseriesChart
                        data={[
                          {
                            name: t('pulse.summary.overallName'),
                            datapoints: latest.series.map((reading) => ({ start: new Date(reading.timestamp), value: reading.totalScore })),
                          },
                        ]}
                        variant="line"
                        // Readings are hours or days apart: connect them into one line instead of isolated points.
                        gapPolicy="connect"
                        pointsDisplay="always"
                        colorPalette={paletteFor('magnitude')}
                        height={140}
                        aria-label={t('pulse.summary.evolution', { count: formatNumber(latest.series.length) })}
                      >
                        <TimeseriesChart.Legend hidden />
                        <TimeseriesChart.YAxis min={0} max={100} formatter={(value: number) => pct(value)} />
                      </TimeseriesChart>
                    </Flex>
                  )}
                </Flex>
              </Flex>
            </>
          );
        })()}
        <Flex gap={16} flexWrap="wrap">
          <Link as={RouterLink} to="/pulse">
            {t('pulse.summary.open')}
          </Link>
          <Link as={RouterLink} to="/pulse/compare">
            {t('pulse.summary.openEvolution')}
          </Link>
        </Flex>
      </Flex>
    </Panel>
  );
};
