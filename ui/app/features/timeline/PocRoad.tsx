import React, { useState } from 'react';

import { Text } from '@dynatrace/strato-components/typography';
import {
  CalendarIcon,
  ChartCollectionIcon,
  CheckmarkIcon,
  DynatraceIntelligenceSignetIcon,
  DocumentStackIcon,
  FlowIcon,
  HostsIcon,
  PlayIcon,
  ServiceLevelObjectivesIcon,
  SiteReliabilitySignetIcon,
  SyntheticMonitoringSignetIcon,
  TimelineEventIcon,
  AutomationsSignetIcon,
} from '@dynatrace/strato-icons';

import type { StringKey } from '../../i18n/strings';
import { useTranslation } from '../../i18n/useTranslation';
import { pocRoad, type RoadEvent, type RoadInput, type RoadKind } from '../../models/pocRoad';
import { formatBytes } from '../../utils/time';
import './road.css';
import { truncPct } from '../../utils/truncPct';
import { Explain } from '../../components/Explain';

/**
 * 3.8.6 — the road of the PoC (the owner approved the v8.7 proposal): the PoC from its kick-off to its planned end, at
 * most ten milestones as numbered pins on their day — measured moments above the road, what the PoC Builder created below
 * — the problems that began each day as bars beneath, and the same milestones as cards of one size, in order, under it.
 * The choice is `pocRoad` (models/pocRoad.ts); this only draws it.
 */

const ICON: Record<RoadKind, React.ComponentType> = {
  kickoff: PlayIcon,
  today: CheckmarkIcon,
  end: CalendarIcon,
  firstRoot: DynatraceIntelligenceSignetIcon,
  firstAutomation: AutomationsSignetIcon,
  dashboards: ChartCollectionIcon,
  slos: ServiceLevelObjectivesIcon,
  monitors: SyntheticMonitoringSignetIcon,
  detectors: DynatraceIntelligenceSignetIcon,
  guardians: SiteReliabilitySignetIcon,
  pipeline: FlowIcon,
  documents: DocumentStackIcon,
  rum: HostsIcon,
  turn: TimelineEventIcon,
  closed100: CheckmarkIcon,
  closed1000: CheckmarkIcon,
  fastest: CheckmarkIcon,
  peak: TimelineEventIcon,
  logs: FlowIcon,
  quiet: TimelineEventIcon,
  closed10000: CheckmarkIcon,
  mostRoot: DynatraceIntelligenceSignetIcon,
  under1h: CheckmarkIcon,
  rumPeak: HostsIcon,
  automationPeak: AutomationsSignetIcon,
  quietWeek: TimelineEventIcon,
};

/** A colour family per kind (the platform's categorical palette: identity, never a status). */
const TONE: Record<RoadKind, string> = {
  kickoff: 'c2',
  today: 'edge',
  end: 'faint',
  firstRoot: 'c8',
  firstAutomation: 'c6',
  dashboards: 'c1',
  slos: 'c2',
  monitors: 'c4',
  detectors: 'c8',
  guardians: 'c2',
  pipeline: 'c5',
  documents: 'c5',
  rum: 'c5',
  turn: 'c6',
  closed100: 'c2',
  closed1000: 'c2',
  fastest: 'c2',
  peak: 'c4',
  logs: 'c5',
  quiet: 'c6',
  closed10000: 'c2',
  mostRoot: 'c8',
  under1h: 'c2',
  rumPeak: 'c5',
  automationPeak: 'c6',
  quietWeek: 'c6',
};

const W = 900;
const H = 262;
const X0 = 30;
const X1 = W - 30;
const ROAD_Y = 126;
const BARS_BASE = 240;
const BARS_H = 44;
/** Two pins closer than this (in drawing units) stack instead of touching. */
const PIN_GAP = 34;

export interface PocRoadProps extends Omit<RoadInput, 'now'> {
  /** What the kick-off card tells (Day 0's hosts), already worded. */
  kickoffValue: string;
  /** What today's card tells (the latest MTTR against the first days), already worded. */
  todayValue: string;
}

export const PocRoad = ({ kickoffValue, todayValue, ...input }: PocRoadProps) => {
  const { t, formatNumber, formatDay } = useTranslation();
  const [hot, setHot] = useState<number | null>(null);
  const road = pocRoad(input);
  if (road.events.length === 0 || road.todayN === null) return null;

  const start = Date.parse(`${input.startDate}T00:00:00.000Z`);
  const lastDay = Math.max(...road.events.map((event) => event.day), ...input.days.map((entry) => entry.day));
  const spanDays = Math.max(1, Math.round((lastDay - start) / 86_400_000));
  const xOf = (day: number) => X0 + (Math.round((day - start) / 86_400_000) / spanDays) * (X1 - X0);
  const todayMs = Math.floor(Date.now() / 86_400_000) * 86_400_000;
  const peak = Math.max(1, ...input.days.map((entry) => entry.opened));
  const colW = (X1 - X0) / Math.max(1, spanDays);
  const nOf = (event: RoadEvent) => Math.round((event.day - start) / 86_400_000) + 1;

  const valueOf = (event: RoadEvent): string => {
    if (event.kind === 'kickoff') return kickoffValue;
    if (event.kind === 'today') return todayValue;
    if (event.kind === 'end') return t(event.day < todayMs ? 'road.end.done' : 'road.end.value');
    if (event.value === null) return t(`road.${event.kind}.value` as StringKey);
    if (event.kind === 'logs') return t('road.logs.value', { n: formatBytes(event.value) });
    return t(`road.${event.kind}.value` as StringKey, { n: formatNumber(event.value) });
  };
  const titleOf = (event: RoadEvent): string =>
    event.kind === 'today' ? t('road.today.title', { n: formatNumber(nOf(event)) }) : event.kind === 'end' && event.day < todayMs ? t('road.end.doneTitle') : t(`road.${event.kind}.title` as StringKey);

  // A pin takes the lowest level of its side where no pin already sits within a pin's width (same or nearby days stack).
  const placed: { built: boolean; x: number; level: number }[] = [];
  const pins = road.events.map((event, index) => {
    const x = xOf(event.day);
    let level = 0;
    while (placed.some((pin) => pin.built === event.built && pin.level === level && Math.abs(pin.x - x) < PIN_GAP)) level += 1;
    placed.push({ built: event.built, x, level });
    return { event, n: index + 1, x, y: event.built ? ROAD_Y + 24 + level * 30 : ROAD_Y - 22 - level * 30 };
  });
  const todayX = xOf(todayMs);
  const total = road.total;
  const toGo = total === null ? null : total - road.todayN;
  const share = total === null ? null : Math.min(100, truncPct((Math.min(road.todayN, total) / total) * 100));

  return (
    <div className="pvs-road" data-testid="poc-road">
      <div className="pvs-road__head">
        <span className="pvs-road__big" data-testid="poc-road-day">
          {t('tl.jrn.day', { n: formatNumber(Math.min(road.todayN, total ?? road.todayN)) })}
        </span>
        {total !== null && <span className="pvs-road__of">{t('tl.jrn.of', { total: formatNumber(total) })}</span>}
        {toGo !== null && (
          <span className="pvs-v7-chip">{toGo > 1 ? t('tl.jrn.toGo', { n: formatNumber(toGo) }) : toGo === 1 ? t('tl.jrn.toGoOne') : t('tl.jrn.ended')}</span>
        )}
        {share !== null && (
          <span className="pvs-v7-chip" data-tone="edge">
            {t('tl.jrn.share', { pct: `${formatNumber(share)}%` })}
          </span>
        )}
        {total === null && <span className="pvs-v7-chip">{t('tl.jrn.noEnd')}</span>}
      </div>

      <div className="pvs-road__stage">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('road.aria', { n: formatNumber(road.events.length) })}>
          {input.days.map((entry) => {
            const h = Math.max(2, (entry.opened / peak) * BARS_H);
            return <rect key={entry.day} className="pvs-road__bar" x={xOf(entry.day) - colW * 0.35} y={BARS_BASE - h} width={Math.max(2, colW * 0.7)} height={h} rx={2} />;
          })}
          <text className="pvs-road__axis" x={X0} y={BARS_BASE + 16}>
            {t('road.bars')}
          </text>
          <line className="pvs-road__ahead" x1={X0} x2={X1} y1={ROAD_Y} y2={ROAD_Y} />
          <line className="pvs-road__done" x1={X0} x2={Math.min(X1, todayX)} y1={ROAD_Y} y2={ROAD_Y} />
          {/* The stems first, then the dots and numbers over them, so a stem never crosses a number below it. */}
          {pins.map(({ event, n, x, y }) => (
            <g key={`stem-${event.kind}-${n}`} className="pvs-road__pin" data-tone={TONE[event.kind]}>
              <line x1={x} x2={x} y1={ROAD_Y} y2={y} />
            </g>
          ))}
          {pins.map(({ event, n, x, y }) => (
            <g key={`${event.kind}-${n}`} className="pvs-road__pin" data-tone={TONE[event.kind]} data-hot={hot === n ? 'true' : undefined}>
              <circle className="pvs-road__dot" cx={x} cy={ROAD_Y} r={3.5} />
              <circle className="pvs-road__num" cx={x} cy={y} r={hot === n ? 15 : 12} />
              <text x={x} y={y + 4} textAnchor="middle">
                {n}
              </text>
            </g>
          ))}
          {todayX <= X1 && <circle className="pvs-road__today" cx={todayX} cy={ROAD_Y} r={8} />}
        </svg>
      </div>

      <ol className="pvs-road__cards" aria-label={t('road.cards')}>
        {pins.map(({ event, n }) => {
          const Icon = ICON[event.kind];
          return (
            <li
              key={`${event.kind}-${n}`}
              className="pvs-road__card"
              data-tone={TONE[event.kind]}
              data-kind={event.kind}
              data-state={event.kind === 'today' ? 'now' : event.kind === 'end' && event.day > todayMs ? 'ahead' : undefined}
              data-hot={hot === n ? 'true' : undefined}
              onMouseEnter={() => setHot(n)}
              onMouseLeave={() => setHot(null)}
              data-testid={`poc-road-card-${event.kind}`}
            >
              <span className="pvs-road__n" aria-hidden="true">
                {n}
              </span>
              <span className="pvs-road__meta">
                <span className="pvs-road__icon" aria-hidden="true">
                  <Icon />
                </span>
                {t('tl.jrn.day', { n: formatNumber(nOf(event)) })} · {formatDay(event.day)}
                {event.kind === 'kickoff' || event.kind === 'today' || event.kind === 'end' ? '' : ` · ${t(event.built ? 'road.built' : 'road.measured')}`}
              </span>
              <b>{titleOf(event)}</b>
              <span className="pvs-road__value">{valueOf(event)}</span>
            </li>
          );
        })}
      </ol>
      <Text className="pvs-caption"><Explain text={t('road.legend')} /></Text>
    </div>
  );
};
