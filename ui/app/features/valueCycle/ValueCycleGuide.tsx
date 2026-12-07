import React, { useMemo } from 'react';

import { Accordion, Chip } from '@dynatrace/strato-components/content';
import { Select } from '@dynatrace/strato-components/forms';
import { Flex } from '@dynatrace/strato-components/layouts';
import { DataTable, type DataTableColumnDef } from '@dynatrace/strato-components/tables';
import { ExternalLink, Heading, Link, Strong, Text } from '@dynatrace/strato-components/typography';
import { Link as RouterLink } from 'react-router-dom';

import { Panel, Stack } from '../../engine';
import type { StringKey } from '../../i18n/strings';
import { useTranslation } from '../../i18n/useTranslation';
import { criterionText } from '../../pulse-assessment/summary';
import { AUTONOMY_RUNGS, LINK_KEY, RUNG_KEY, type AutonomyRung, type CycleLink } from '../assessment/valueCycleModel';
import { FRAMEWORK_STAGES } from './framework';
import { useGuide } from './useGuide';
import { rungsOf, type StageState, type StepReading, type StepState } from './guide';

/**
 * Next release — the Value cycle page: the owner's Autonomous Value Cycle framework (CVA_Framework_PT_detalhado.pdf) as the
 * guide of a Dynatrace PoC or pilot. Where the PoC is (the six stages and the autonomy ladder), the next steps to advance,
 * and the framework stage by stage with every step's state. Measured steps come from the latest Pulse Assessment reading
 * and the PoC's own plan; the rest is declared with the customer and never shown as done.
 *
 * Two audiences: the SE and the partner see the whole guide; the customer (executive mode) sees where the PoC is, the
 * ladder and the value event of each stage — not the internal steps. On paper it is the PoC's action plan.
 */

const STEP_CHIP: Record<StepState, { color: 'success' | 'neutral' | 'primary' | 'warning'; key: StringKey }> = {
  done: { color: 'success', key: 'cva.state.done' },
  pending: { color: 'warning', key: 'cva.state.pending' },
  declared: { color: 'neutral', key: 'cva.state.declared' },
  unknown: { color: 'neutral', key: 'cva.state.unknown' },
};
const STAGE_CHIP: Record<StageState, { color: 'success' | 'primary' | 'neutral'; key: StringKey; customer: StringKey }> = {
  done: { color: 'success', key: 'cva.stage.done', customer: 'cva.customer.reached' },
  active: { color: 'primary', key: 'cva.stage.active', customer: 'cva.customer.progress' },
  ahead: { color: 'neutral', key: 'cva.stage.ahead', customer: 'cva.customer.next' },
};
const STAGE_NUMBER: Record<CycleLink, string> = { foundation: '00', context: '01', cause: '02', impact: '03', action: '04', prevention: '05' };

interface Row {
  id: string;
  reading: StepReading;
}

interface Props {
  /** The customer's view (executive mode): where the PoC is and the value events, no internal steps. */
  customerView: boolean;
  /** The autonomy target agreed with the customer. */
  target: AutonomyRung | null;
  /** Present for the SE and the partner: they agree the target here. */
  onTarget?: (rung: AutonomyRung | null) => void;
}

export const ValueCycleGuide = ({ customerView, target, onTarget }: Props) => {
  const { t, locale, formatNumber, formatDateTime } = useTranslation();
  const { guide, pulse } = useGuide();
  const lang = locale === 'pt-BR' ? 'pt' : locale === 'es' ? 'es' : 'en';
  const rungs = useMemo(() => rungsOf(guide), [guide]);
  const reached = new Set(rungs);

  const stageName = (stage: CycleLink) => `${STAGE_NUMBER[stage]} ${t(LINK_KEY[stage].name)}`;
  // Sentence case for texts reused from the cycle, where they continue a sentence.
  const sentence = (text: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  // A share reads as a percentage; a count (people, pipelines configured) only says whether it is there.
  const value = (reading: StepReading) =>
    reading.measured === null
      ? '—'
      : reading.measured.ratio
        ? `${formatNumber(Math.floor(reading.measured.value * 10) / 10)}%`
        : reading.state === 'done'
          ? '✓'
          : formatNumber(reading.measured.value);
  const source = (reading: StepReading) =>
    reading.source === 'pulse' && reading.measured !== null
      ? t('cva.source.pulse', { criteria: criterionText(reading.measured.id, lang, { label: reading.measured.label }).label })
      : reading.source === 'poc'
        ? t('cva.source.poc')
        : reading.source === 'declared'
          ? t('cva.source.declared')
          : '';
  const stateChip = (reading: StepReading) => (
    <span title={source(reading) || undefined}>
      <Chip color={STEP_CHIP[reading.state].color} variant="accent" size="condensed">
        {t(STEP_CHIP[reading.state].key)}
      </Chip>
    </span>
  );
  const stepText = (reading: StepReading) => (
    <Flex flexDirection="column" gap={2}>
      <Text>{t(reading.step.text)}</Text>
      <Flex gap={8} flexWrap="wrap">
        <Text className="pvs-caption">{stageName(reading.step.stage)}</Text>
        {reading.step.exit && <Text className="pvs-caption">{t('cva.label.exitStep')}</Text>}
        {reading.step.track !== null && <Text className="pvs-caption">{t(`cva.track.${reading.step.track}` as StringKey)}</Text>}
        {reading.step.route !== undefined && (
          <Link as={RouterLink} to={reading.step.route} className="pvs-caption">
            {t('cva.evidence')}
          </Link>
        )}
        {!customerView && reading.step.builder !== undefined && reading.state !== 'done' && (
          <Link as={RouterLink} to={`/builder?kit=${reading.step.builder}`} className="pvs-caption" data-testid={`cva-builder-${reading.step.id}`}>
            {t('cva.builder.create')}
          </Link>
        )}
        {reading.step.doc !== null && (
          <ExternalLink href={reading.step.doc} className="pvs-caption">
            {t('cva.doc')}
          </ExternalLink>
        )}
      </Flex>
    </Flex>
  );

  const columns = useMemo<DataTableColumnDef<Row>[]>(
    () => [
      { id: 'step', header: t('cva.guide.col.step'), accessor: 'id', minWidth: 280, width: '3fr', cell: ({ rowData }: { rowData: Row }) => <DataTable.DefaultCell>{stepText(rowData.reading)}</DataTable.DefaultCell> },
      { id: 'who', header: t('cva.guide.col.who'), accessor: 'id', minWidth: 120, width: '1fr', cell: ({ rowData }: { rowData: Row }) => <DataTable.DefaultCell>{t(`cva.owner.${rowData.reading.step.owner}` as StringKey)}</DataTable.DefaultCell> },
      { id: 'measured', header: t('cva.guide.col.measured'), accessor: 'id', minWidth: 80, width: 90, alignment: 'right', cell: ({ rowData }: { rowData: Row }) => <DataTable.DefaultCell>{value(rowData.reading)}</DataTable.DefaultCell> },
      { id: 'status', header: t('cva.guide.col.status'), accessor: 'id', minWidth: 110, width: 120, cell: ({ rowData }: { rowData: Row }) => <DataTable.DefaultCell>{stateChip(rowData.reading)}</DataTable.DefaultCell> },
    ],
    [t, lang, formatNumber, customerView], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // 3.9.8: on paper a step not read yet says so; "Run Pulse" is an instruction for whoever uses the app.
  const printState = (reading: Row['reading']) => t(reading.state === 'unknown' ? 'cva.state.unknownPrint' : STEP_CHIP[reading.state].key);

  const current = guide.stages.find((stage) => stage.state === 'active');
  const nextRows: Row[] = guide.next.map((reading) => ({ id: reading.step.id, reading }));
  const readAt = pulse.state === 'ok' ? pulse.latest.timestamp : null;

  // ------------------------------------------------------------------ where the PoC is (every audience)
  const where = (
    <Panel as="section" pad="roomy" data-testid="cva-where" data-print-section>
      <Stack gap="group">
        <Heading level={3} as="h2">
          {t('cva.guide.where')}
        </Heading>
        {/* The six stages, each with its state written and, for the SE, its exit criterion in numbers. */}
        <ol className="pvs-cva-stages" data-testid="cva-stages">
          {guide.stages.map((stage) => (
            <li key={stage.stage} data-state={stage.state}>
              <Text>
                <Strong>{stageName(stage.stage)}</Strong>
              </Text>
              <Chip color={STAGE_CHIP[stage.state].color} variant={stage.state === 'active' ? 'emphasized' : 'accent'} size="condensed">
                {t(customerView ? STAGE_CHIP[stage.state].customer : STAGE_CHIP[stage.state].key)}
              </Chip>
              {!customerView && stage.exit.measured > 0 && (
                <Text className="pvs-caption" title={t('cva.stage.progressTip')}>
                  {t('cva.stage.progress', { done: formatNumber(stage.exit.done), total: formatNumber(stage.exit.measured) })}
                </Text>
              )}
            </li>
          ))}
        </ol>
        {current !== undefined && (
          <Text data-testid="cva-current">
            <Strong>{t('cva.guide.current', { stage: stageName(current.stage) })}</Strong>
            {!customerView && (
              <>
                {' · '}
                {t('cva.guide.exitProgress', {
                  done: formatNumber(current.exit.done),
                  total: formatNumber(current.exit.measured),
                  declared: formatNumber(current.exit.declared),
                })}
              </>
            )}
          </Text>
        )}
        {/* The autonomy ladder: a rung counts when the stage that proves it met its exit criterion. */}
        <Flex flexDirection="column" gap={4} data-testid="cva-ladder">
          <Text title={t('cva.ladder.tip')}>
            <Strong>{t('cva.ladder.title')}</Strong>
          </Text>
          <Flex gap={4} flexWrap="wrap">
            {AUTONOMY_RUNGS.map((rung) => (
              <Chip key={rung} color={reached.has(rung) ? 'success' : 'neutral'} variant={target === rung ? 'emphasized' : 'accent'} size="condensed">
                {target === rung ? `${t(RUNG_KEY[rung])} · ${t('cycle.ladder.targetTag')}` : t(RUNG_KEY[rung])}
              </Chip>
            ))}
          </Flex>
          <Text className="pvs-caption" data-testid="cycle-ladder-reading">
            {rungs.length === 0 ? t('cva.ladder.none') : t('cycle.ladder.reached', { rung: t(RUNG_KEY[rungs[rungs.length - 1] ?? 'observe']) })}
            {target !== null && <> {t('cycle.ladder.target', { rung: t(RUNG_KEY[target]) })}</>}
          </Text>
          {onTarget !== undefined && (
            <Flex className="pvs-cva-target" alignItems="center" gap={8} data-print-hide>
              <Text id="cva-target-label">{t('cva.target.label')}</Text>
              <Select
                value={target ?? 'none'}
                onChange={(picked) => onTarget(typeof picked === 'string' && picked !== 'none' ? (picked as AutonomyRung) : null)}
                aria-labelledby="cva-target-label"
                data-testid="cycle-target"
              >
                <Select.Content>
                  <Select.Option value="none">{t('cycle.ladder.pickNone')}</Select.Option>
                  {AUTONOMY_RUNGS.map((rung) => (
                    <Select.Option key={rung} value={rung}>
                      {t(RUNG_KEY[rung])}
                    </Select.Option>
                  ))}
                </Select.Content>
              </Select>
            </Flex>
          )}
        </Flex>
        {/* 3.9.8: a word to whoever runs the app, not to the reader of the printed document. */}
        {!guide.measured && !customerView && (
          <div data-print-hide>
            <Text className="pvs-caption">{t('cva.noPulse')}</Text>
          </div>
        )}
        {readAt !== null && !customerView && <Text className="pvs-caption">{t('cva.readAt', { at: formatDateTime(readAt) })}</Text>}
      </Stack>
    </Panel>
  );

  // ------------------------------------------------------------------ the customer's view: the value event of each stage
  if (customerView) {
    return (
      <Stack gap="section">
        {where}
        <Panel as="section" pad="roomy" data-testid="cva-values" data-print-section>
          <Stack gap="group">
            <Heading level={3} as="h2">
              {t('cva.customer.values')}
            </Heading>
            <ul className="pvs-cva-values">
              {guide.stages.map((stage) => (
                <li key={stage.stage}>
                  <Chip color={STAGE_CHIP[stage.state].color} variant="accent" size="condensed">
                    {t(STAGE_CHIP[stage.state].customer)}
                  </Chip>
                  <Text>
                    <Strong>{stageName(stage.stage)}</Strong>
                    {' · '}
                    {sentence(t(LINK_KEY[stage.stage].value))}
                  </Text>
                </li>
              ))}
            </ul>
          </Stack>
        </Panel>
      </Stack>
    );
  }

  // ------------------------------------------------------------------ the SE's and the partner's guide
  const stageFacts = (def: (typeof FRAMEWORK_STAGES)[number]) => (
    <dl className="pvs-cva-facts">
      {(
        [
          ['cva.label.objective', def.objective],
          ['cva.label.prerequisites', def.prerequisites],
          ['cva.label.exit', def.exit],
          ['cva.label.value', LINK_KEY[def.id].value],
          ['cva.label.alone', def.alone],
        ] as [StringKey, StringKey][]
      ).map(([label, text]) => (
        <div key={label}>
          <dt>
            <Text className="pvs-caption">{t(label)}</Text>
          </dt>
          <dd>
            <Text>{sentence(t(text))}</Text>
          </dd>
        </div>
      ))}
    </dl>
  );

  return (
    <Stack gap="section">
      {where}

      <Panel as="section" pad="roomy" data-testid="cva-next" data-print-section>
        <Stack gap="group">
          <Heading level={3} as="h2">
            {t('cva.guide.next')}
          </Heading>
          {/* 3.9.8: on paper the steps are a plain list — the platform's table kept its screen height and its last row ran
              out of the card, across the page's foot. */}
          <div data-print-hide>
            <DataTable data={nextRows} columns={columns} fullWidth defaultLineWrap variant={{ rowSeparation: 'zebraStripes', verticalDividers: false }} />
          </div>
          <ul className="pvs-print-only pvs-cva-printsteps" data-testid="cva-next-print">
            {nextRows.map(({ reading }) => (
              <li key={reading.step.id}>
                <Text>
                  {t(reading.step.text)} — {t(`cva.owner.${reading.step.owner}` as StringKey)} · {printState(reading)}
                  {reading.measured !== null ? ` · ${value(reading)}` : ''}
                </Text>
              </li>
            ))}
          </ul>
        </Stack>
      </Panel>

      <Panel as="section" pad="roomy" data-testid="cva-guide">
        <Stack gap="group">
          <Heading level={3} as="h2">
            {t('cva.guide.stages')}
          </Heading>
          <Text className="pvs-caption">{t('cva.waves')}</Text>
          {/* On screen one stage at a time; on paper every stage, open (below). */}
          <div data-print-hide>
            <Accordion>
              {FRAMEWORK_STAGES.map((def) => {
                const stage = guide.stages.find((entry) => entry.stage === def.id);
                if (stage === undefined) return null;
                const rows = (owner: 'dt' | 'ps') => stage.steps.filter((reading) => reading.step.owner === owner).map((reading) => ({ id: reading.step.id, reading }));
                return (
                  <Accordion.Section key={def.id} id={`cva-stage-${def.id}`}>
                    <Accordion.SectionLabel>{`${stageName(def.id)} · ${t(STAGE_CHIP[stage.state].key)}`}</Accordion.SectionLabel>
                    <Accordion.SectionContent>
                      <Stack gap="group">
                        {stageFacts(def)}
                        {(['dt', 'ps'] as const).map((owner) => (
                          <Stack key={owner} gap="tight">
                            <Text>
                              <Strong>{t(`cva.owner.${owner}` as StringKey)}</Strong>
                            </Text>
                            <DataTable
                              data={rows(owner)}
                              columns={columns.filter((column) => column.id !== 'who')}
                              fullWidth
                              defaultLineWrap
                              variant={{ rowSeparation: 'zebraStripes', verticalDividers: false }}
                            />
                          </Stack>
                        ))}
                      </Stack>
                    </Accordion.SectionContent>
                  </Accordion.Section>
                );
              })}
            </Accordion>
          </div>
          <div className="pvs-print-only" data-testid="cva-print">
            {FRAMEWORK_STAGES.map((def) => {
              const stage = guide.stages.find((entry) => entry.stage === def.id);
              if (stage === undefined) return null;
              return (
                <section key={def.id} data-print-atom>
                  <Heading level={4} as="h3">{`${stageName(def.id)} · ${t(STAGE_CHIP[stage.state].key)}`}</Heading>
                  {stageFacts(def)}
                  <ul className="pvs-cva-printsteps">
                    {stage.steps.map((reading) => (
                      <li key={reading.step.id}>
                        <Text>
                          {t(reading.step.text)} — {t(`cva.owner.${reading.step.owner}` as StringKey)} · {printState(reading)}
                          {reading.measured !== null ? ` · ${value(reading)}` : ''}
                        </Text>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </Stack>
      </Panel>
    </Stack>
  );
};
