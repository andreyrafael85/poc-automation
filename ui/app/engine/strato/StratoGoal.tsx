import React from 'react';

import { MeterBarChart } from '@dynatrace/strato-components/charts';
import Colors from '@dynatrace/strato-design-tokens/colors';

import { WhenSized } from './mode';

/**
 * 3.6.0 (v6, the goal bar of wave 2): a value against its review line — a track, the value's fill in its status tone
 * (within the line, up to the attention line, above it) and a mark at the line. The line is the assumptions registry's
 * (a convention of this app, never an agreed target, said so in its label). A value not measured draws nothing (rule 8).
 */
export interface StratoGoalProps {
  value: number | null;
  /** The review line (within it is good). */
  line: number;
  /** A second, higher line (above it is critical); optional. */
  attention?: number;
  /** What the bar measures, for assistive technology. */
  name: string;
  /** The text read aloud and shown under the bar ("1 % line (convention)"). */
  lineLabel: string;
}

export type GoalTone = 'good' | 'warning' | 'critical';

/** The tone of a value against its lines. */
export function goalTone(value: number, line: number, attention?: number): GoalTone {
  if (value <= line) return 'good';
  if (attention === undefined || value <= attention) return 'warning';
  return 'critical';
}

/** The bar's scale: the larger of the value and the top line, with room above. */
export function goalScale(value: number, line: number, attention?: number): number {
  return Math.max(value, attention ?? line * 2) * 1.1;
}

/**
 * Next release (Strato): the fill's colour per tone, the same status tokens `v6.css` gave `.pvs-sgoal[data-tone]`.
 */
const GOAL_COLOR: Record<GoalTone, string> = {
  good: Colors.Charts.Status.Ideal.Default,
  warning: Colors.Charts.Status.Warning.Default,
  critical: Colors.Charts.Status.Critical.Default,
};

/**
 * Next release (Strato): the platform's `MeterBarChart` in place of the app's track and fill — the same scale
 * (`goalScale`), the same tone (`goalTone`), the review line (and the attention line, when there is one) as the
 * platform's threshold indicators. The spoken label and the line's words under the bar are unchanged. Not rendered in
 * the Tech Wrapup captures (only bundle-coupled through `engine/strato/index.ts`), so no capture guard is needed.
 */
export const StratoGoal = ({ value, line, attention, name, lineLabel }: StratoGoalProps) => {
  if (value === null || !Number.isFinite(value) || !(line > 0)) return null;
  const scale = goalScale(value, line, attention);
  const tone = goalTone(value, line, attention);
  return (
    <div className="pvs-sgoal" role="img" aria-label={`${name}: ${lineLabel}`} data-pvs-chart="goal" data-tone={tone}>
      <WhenSized className="pvs-sgoal__meter">
        <MeterBarChart value={Math.min(value, scale)} min={0} max={scale} size="size8" color={GOAL_COLOR[tone]} name={name}>
          <MeterBarChart.ThresholdIndicator value={line} color={Colors.Text.Neutral.Default} name={lineLabel} />
          {attention !== undefined && <MeterBarChart.ThresholdIndicator value={attention} color={Colors.Charts.Status.Critical.Default} />}
          <MeterBarChart.Toolbar hidden />
        </MeterBarChart>
      </WhenSized>
      <span className="pvs-sgoal__label" aria-hidden="true">
        {lineLabel}
      </span>
    </div>
  );
};
