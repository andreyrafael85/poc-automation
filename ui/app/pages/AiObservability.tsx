import React from 'react';

import { DataTable, type DataTableColumnDef } from '@dynatrace/strato-components/tables';
import { Heading, Link, Paragraph, Text } from '@dynatrace/strato-components/typography';
import { AIModelIcon, ExternalLinkIcon } from '@dynatrace/strato-icons';

import { ChartFrame } from '../components/ChartFrame';
import { QueryStateBoundary } from '../components/QueryStateBoundary';
import { DqlDisclosure } from '../components/DqlDisclosure';
import { PageSummary, type SummaryItem } from '../components/PageSummary';
import { SectionIntro } from '../components/SectionIntro';
import { TrendChart } from '../components/TrendChart';
import { BarList } from '../components/viz/BarList';
import { useQueryScope } from '../config/StudioContext';
import { Callout, Panel, Stack } from '../engine';
import { StratoDonut } from '../engine/strato/StratoDonut';
import { StratoTicks } from '../engine/strato/StratoTicks';
import type { StringKey } from '../i18n/strings';
import './aiObservability.css';
import { useCatalogQuery } from '../hooks/useCatalogQuery';
import { useSummaryFact } from '../hooks/useSummaryFact';
import { useTranslation, type Translation } from '../i18n/useTranslation';
import { aiCallRows, aiCallTotals, aiModelCards, aiSpanNames, aiSpanRows, aiTokenRows, aiTotals, tokensByModel, tokensByService, type AiCallRow, type AiSpanRow, type AiTokenRow } from '../models/aiObservability';
import { seriesOf } from '../models/series';
import { getQuery } from '../queries/catalog';
import { platformUrl } from '../utils/deepLinks';

/**
 * 3.7.7 — AI Observability (the owner approved the 3.7.6 proposal): the generative-AI apps of the environment as their
 * OpenTelemetry GenAI metrics report them — tokens in and out, by service and model, over time; the calls and their time.
 * Metrics only (0 B). Tokens, never money (rule 6): a price per token belongs to Licensing, and this page is shown to the
 * customer. Since 3.9.10 the agents, tools and models are also read from the traces (`ai.spans`: a 1:10 sample over 24 h, a
 * list — never a count); the platform's AI Observability app shows each conversation.
 */

export const GENAI_APP_LINK = platformUrl('dynatrace.genai.observability/') ?? '';

// 3.8.0: the names keep their room (3.8.1: the table is across the page again, the counts at their width).
const tokenColumns = (t: Translation['t'], formatNumber: (value: number) => string): DataTableColumnDef<AiTokenRow>[] => [
  { id: 'service', header: t('p.ai.h.service'), accessor: 'service', width: '1.3fr', minWidth: 150 },
  { id: 'model', header: t('p.ai.h.model'), accessor: (row) => row.model ?? t('p.ai.modelNone'), width: '1.2fr', minWidth: 140 },
  {
    id: 'input',
    header: t('p.ai.h.input'),
    accessor: 'input',
    alignment: 'right',
    width: 160,
    cell: ({ rowData }) => <DataTable.DefaultCell>{formatNumber(rowData.input)}</DataTable.DefaultCell>,
  },
  {
    id: 'output',
    header: t('p.ai.h.output'),
    accessor: 'output',
    alignment: 'right',
    width: 160,
    cell: ({ rowData }) => <DataTable.DefaultCell>{formatNumber(rowData.output)}</DataTable.DefaultCell>,
  },
];

const callColumns = (t: Translation['t'], formatNumber: Translation['formatNumber']): DataTableColumnDef<AiCallRow>[] => [
  { id: 'service', header: t('p.ai.h.service'), accessor: 'service', width: '1.2fr' },
  { id: 'model', header: t('p.ai.h.model'), accessor: (row) => row.model ?? t('p.ai.modelNone'), width: '1.2fr' },
  { id: 'error', header: t('p.ai.h.outcome'), accessor: (row) => row.error ?? t('p.ai.noError'), width: '1fr' },
  {
    id: 'calls',
    header: t('p.ai.h.calls'),
    accessor: 'calls',
    alignment: 'right',
    width: 120,
    cell: ({ rowData }) => <DataTable.DefaultCell>{formatNumber(rowData.calls)}</DataTable.DefaultCell>,
  },
  {
    id: 'avg',
    header: t('p.ai.h.avg'),
    accessor: (row) => row.avgSeconds ?? -1,
    alignment: 'right',
    width: 140,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>{rowData.avgSeconds === null ? '—' : t('p.ai.seconds', { n: formatNumber(rowData.avgSeconds, { maximumFractionDigits: 2 }) })}</DataTable.DefaultCell>
    ),
  },
];

/** 3.9.10: a duration in ms or s, as the page reads it; '—' when the span did not report one. */
function duration(t: Translation['t'], formatNumber: Translation['formatNumber'], ms: number | null): string {
  if (ms === null) return '—';
  return ms >= 1000 ? t('p.ai.seconds', { n: formatNumber(ms / 1000, { maximumFractionDigits: 1 }) }) : t('p.ai.spans.ms', { n: formatNumber(ms, { maximumFractionDigits: 0 }) });
}

const spanColumns = (t: Translation['t'], formatNumber: Translation['formatNumber']): DataTableColumnDef<AiSpanRow>[] => {
  const none = t('p.ai.spans.none');
  return [
    { id: 'operation', header: t('p.ai.spans.h.operation'), accessor: (row) => row.operation ?? none, width: 120 },
    {
      id: 'agent',
      header: t('p.ai.spans.h.agentTool'),
      accessor: (row) => (row.agent === null && row.tool === null ? none : [row.agent, row.tool].filter((part) => part !== null).join(' → ')),
      width: '1fr',
      minWidth: 140,
    },
    { id: 'model', header: t('p.ai.h.model'), accessor: (row) => [row.provider, row.model].filter((part) => part !== null).join(' · ') || none, width: '1.2fr', minWidth: 150 },
    { id: 'service', header: t('p.ai.h.service'), accessor: 'service', width: '1fr', minWidth: 130 },
    { id: 'sampled', header: t('p.ai.spans.h.sampled'), accessor: 'sampled', alignment: 'right', width: 110, cell: ({ rowData }) => <DataTable.DefaultCell>{formatNumber(rowData.sampled)}</DataTable.DefaultCell> },
    { id: 'failed', header: t('p.ai.spans.h.failed'), accessor: 'failedPct', alignment: 'right', width: 90, cell: ({ rowData }) => <DataTable.DefaultCell>{`${formatNumber(Math.floor(rowData.failedPct * 10) / 10, { maximumFractionDigits: 1 })}%`}</DataTable.DefaultCell> },
    { id: 'p50', header: 'p50', accessor: (row) => row.p50Ms ?? -1, alignment: 'right', width: 80, cell: ({ rowData }) => <DataTable.DefaultCell>{duration(t, formatNumber, rowData.p50Ms)}</DataTable.DefaultCell> },
    { id: 'p90', header: 'p90', accessor: (row) => row.p90Ms ?? -1, alignment: 'right', width: 80, cell: ({ rowData }) => <DataTable.DefaultCell>{duration(t, formatNumber, rowData.p90Ms)}</DataTable.DefaultCell> },
  ];
};

export const AiObservability = () => {
  const { t, formatNumber } = useTranslation();
  const scope = useQueryScope();
  const tokens = useCatalogQuery('ai.tokens', scope);
  const calls = useCatalogQuery('ai.calls', scope);
  const spans = useCatalogQuery('ai.spans', scope);
  const factFrom = useSummaryFact();

  const rows = aiTokenRows(tokens.records);
  const totals = aiTotals(rows);
  const byModel = tokensByModel(rows);
  const byService = tokensByService(rows);
  const callRows = aiCallRows(calls.records);
  const callTotals = aiCallTotals(callRows);
  const cards = aiModelCards(rows, callRows);
  const spanRows = aiSpanRows(spans.records);
  const spanNames = aiSpanNames(spanRows);
  const read = tokens.outcome === 'ok';
  const callsRead = calls.outcome === 'ok';
  const none = read && rows.length === 0;
  const compact = (value: number) => formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 });
  // Output tokens per thousand sent: how much the models write back for what they are given.
  const ratio = totals.input > 0 ? (1000 * totals.output) / totals.input : null;
  const errorPct = callTotals.calls > 0 ? (100 * callTotals.failed) / callTotals.calls : null;

  // 3.7.8 (the owner: "bem diferente das demais da v6 … poucas informações ricas"): six figures, as the other Evidence pages.
  const headline: SummaryItem[] = [
    { key: 'input', label: t('p.ai.band.input'), fact: factFrom(tokens, read ? totals.input : null), display: read ? compact(totals.input) : undefined, detail: t('p.ai.band.inputDetail') },
    { key: 'output', label: t('p.ai.band.output'), fact: factFrom(tokens, read ? totals.output : null), display: read ? compact(totals.output) : undefined, detail: t('p.ai.band.outputDetail') },
    {
      key: 'ratio',
      label: t('p.ai.band.ratio'),
      fact: factFrom(tokens, read ? ratio : null, { calculation: t('p.ai.band.ratioCalc') }),
      display: ratio === null ? undefined : formatNumber(ratio, { maximumFractionDigits: 0 }),
      detail: t('p.ai.band.ratioDetail'),
    },
    { key: 'services', label: t('p.ai.band.services'), fact: factFrom(tokens, read ? totals.services : null), display: read ? formatNumber(totals.services) : undefined, detail: t('p.ai.band.models', { n: formatNumber(totals.models) }) },
    {
      key: 'calls',
      label: t('p.ai.band.calls'),
      fact: factFrom(calls, callsRead ? callTotals.calls : null),
      display: callsRead ? compact(callTotals.calls) : undefined,
      detail: callTotals.meanSeconds === null ? t('p.ai.band.callsNone') : t('p.ai.band.meanTime', { s: formatNumber(callTotals.meanSeconds, { maximumFractionDigits: 2 }) }),
    },
    {
      key: 'errors',
      label: t('p.ai.band.errors'),
      fact: factFrom(calls, callsRead ? errorPct : null, { calculation: t('p.ai.band.errorsCalc') }),
      display: errorPct === null ? undefined : `${formatNumber(errorPct, { maximumFractionDigits: 2 })}%`,
      detail: t('p.ai.band.errorsDetail', { n: formatNumber(callTotals.failed) }),
    },
  ];

  return (
    <Stack gap="section" data-testid="ai-observability">
      <SectionIntro titleKey="p.ai.title" questionKey="p.ai.question" takeawayKey="p.ai.takeaway" />

      <PageSummary items={headline} footnote={t('p.ai.band.footnote')} />

      {none && (
        <Callout kind="note" title={t('p.ai.none.title')}>
          {t('p.ai.none.body')}
        </Callout>
      )}

      {/* 3.8.1 (the owner: "os tiles estão desproporcionais"): tokens over time across the page; then three panels of one
          height side by side — tokens by model, tokens by service, the models in use —; then the tables across the page. */}
      {!none && (
        <div data-testid="ai-cockpit">
          <Panel as="section" pad="roomy">
            <Stack gap="group">
              <Heading level={3} as="h2">
                {t('p.ai.trend.title')}
              </Heading>
              <TrendChart
                queryId="ai.tokens.trend"
                minWidth={360}
                height={140}
                series={(['input', 'output'] as const).map((kind) => ({
                  key: kind,
                  title: t(kind === 'input' ? 'p.ai.trend.input' : 'p.ai.trend.output'),
                  family: kind === 'input' ? ('blue-turquoise' as const) : ('purple' as const),
                  headline: 'sum' as const,
                  read: (records) => seriesOf(records.find((record) => record['gen_ai.token.type'] === kind), 'tokens'),
                  format: (value: number) => formatNumber(value),
                }))}
              />
            </Stack>
          </Panel>
        </div>
      )}

      {!none && (byModel.length > 0 || byService.length > 0 || cards.length > 0) && (
        <div className="pvs-ai-trio" data-testid="ai-trio" data-models={cards.length > 1 ? 'many' : 'one'}>
          {byModel.length > 0 && (
            <ChartFrame role="magnitude" title={t('p.ai.byModel.title')} caption={t('p.ai.byModel.caption')} provenance={tokens.provenance} evidence={tokens.evidence}>
              <BarList
                role="magnitude"
                ariaLabel={t('p.ai.byModel.title')}
                items={byModel.slice(0, 8).map((row, index) => ({ key: `${row.model ?? 'none'}-${index}`, label: row.model ?? t('p.ai.modelNone'), value: row.tokens, display: compact(row.tokens) }))}
              />
            </ChartFrame>
          )}
          {byService.length > 0 && (
            <ChartFrame role="category" title={t('p.ai.byService.title')} caption={t('p.ai.byService.caption')} provenance={tokens.provenance} evidence={tokens.evidence}>
              <StratoDonut
                slices={byService.slice(0, 6).map((row) => ({ label: row.service, value: row.tokens, display: compact(row.tokens) }))}
                centerValue={compact(totals.input + totals.output)}
                centerLabel={t('p.ai.byService.center')}
                height={180}
                formatter={compact}
                ariaLabel={t('p.ai.byService.title')}
              />
            </ChartFrame>
          )}
          {cards.length > 0 && (
            <Panel as="section" pad="roomy" data-testid="ai-models">
              <Stack gap="group">
                <Heading level={3} as="h2">
                  {t('p.ai.models.title')}
                </Heading>
                <Paragraph className="pvs-caption">{t('p.ai.models.caption')}</Paragraph>
                <div className="pvs-aimodels">
                  {cards.map((card) => (
                    <Panel key={card.model ?? 'none'} as="article" pad="roomy" className="pvs-aimodel">
                      <Stack gap="tight">
                        <span className="pvs-aimodel__head">
                          <AIModelIcon />
                          <Text className="pvs-aimodel__name">{card.model ?? t('p.ai.modelNone')}</Text>
                        </span>
                        <Text className="pvs-aimodel__figure">{compact(card.input + card.output)}</Text>
                        <Text className="pvs-caption">{t('p.ai.models.tokens', { input: compact(card.input), output: compact(card.output) })}</Text>
                        <StratoTicks
                          value={card.share}
                          max={100}
                          ticks={20}
                          name={t('p.ai.models.shareName')}
                          reading={t('p.ai.models.share', { pct: formatNumber(card.share, { maximumFractionDigits: 1 }) })}
                        />
                        <Text className="pvs-caption">{t('p.ai.models.share', { pct: formatNumber(card.share, { maximumFractionDigits: 1 }) })}</Text>
                        <dl className="pvs-aimodel__facts">
                          <dt>{t('p.ai.h.calls')}</dt>
                          <dd>{card.calls === null ? '—' : formatNumber(card.calls)}</dd>
                          <dt>{t('p.ai.h.avg')}</dt>
                          <dd>{card.meanSeconds === null ? '—' : t('p.ai.seconds', { n: formatNumber(card.meanSeconds, { maximumFractionDigits: 2 }) })}</dd>
                          <dt>{t('p.ai.models.errors')}</dt>
                          <dd>{card.calls === null ? '—' : formatNumber(card.failed)}</dd>
                        </dl>
                        <Text className="pvs-caption">{t('p.ai.models.services', { list: card.services.join(', ') })}</Text>
                      </Stack>
                    </Panel>
                  ))}
                </div>
              </Stack>
            </Panel>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <Panel as="section" pad="roomy">
          <Stack gap="group">
            <Heading level={3} as="h2">
              {t('p.ai.table.title')}
            </Heading>
            <Paragraph className="pvs-caption">{t('p.ai.table.caption')}</Paragraph>
            <DataTable data={rows} columns={tokenColumns(t, compact)} sortable fullWidth />
          </Stack>
        </Panel>
      )}

      {callRows.length > 0 && (
        <Panel as="section" pad="roomy" data-testid="ai-tables">
          <Stack gap="group">
            <Heading level={3} as="h2">
              {t('p.ai.calls.title')}
            </Heading>
            <Paragraph className="pvs-caption">{t('p.ai.calls.caption')}</Paragraph>
            <DataTable data={callRows} columns={callColumns(t, formatNumber)} sortable fullWidth />
          </Stack>
        </Panel>
      )}

      <Panel as="section" pad="roomy" data-testid="ai-spans" data-rows={String(spanRows.length)}>
        <Stack gap="group">
          <Heading level={3} as="h2">
            {t('p.ai.spans.title')}
          </Heading>
          <Paragraph className="pvs-caption">{t('p.ai.spans.caption')}</Paragraph>
          <QueryStateBoundary result={spans} emptyMessage={t('p.ai.spans.empty')}>
            {spanNames.agents + spanNames.tools === 0 && <Callout kind="recommendation" title={t('p.ai.spans.noAgentsTitle')}>{t('p.ai.spans.noAgents')}</Callout>}
            <DataTable data={spanRows} columns={spanColumns(t, formatNumber)} sortable fullWidth />
          </QueryStateBoundary>
        </Stack>
      </Panel>

      <Panel as="section" pad="roomy" className="pvs-aideeper">
        <Stack gap="group">
          <Heading level={3} as="h2">
            {t('p.ai.deeper.title')}
          </Heading>
          <Paragraph className="pvs-prose">{t('p.ai.deeper.body')}</Paragraph>
          <ol className="pvs-aideeper__steps" data-own-numbers>
            {(['instrument', 'trace', 'govern'] as const).map((step, index) => (
              <li key={step}>
                <span className="pvs-aideeper__n" aria-hidden="true">
                  {formatNumber(index + 1)}
                </span>
                <span>
                  <Text className="pvs-aideeper__title">{t(`p.ai.deeper.${step}.title` as StringKey)}</Text>
                  <Text className="pvs-caption">{t(`p.ai.deeper.${step}.body` as StringKey)}</Text>
                </span>
              </li>
            ))}
          </ol>
          {GENAI_APP_LINK !== '' && (
            <div>
              <Link href={GENAI_APP_LINK} target="_blank" rel="noopener noreferrer" data-testid="ai-open-app">
                {t('p.ai.deeper.open')} <ExternalLinkIcon />
              </Link>
            </div>
          )}
        </Stack>
      </Panel>

      <DqlDisclosure entries={[getQuery('ai.tokens'), getQuery('ai.tokens.trend'), getQuery('ai.calls'), getQuery('ai.spans')]} />
    </Stack>
  );
};
