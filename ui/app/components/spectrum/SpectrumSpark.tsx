import React from 'react';

import { Sparkline } from '@dynatrace/strato-components/charts';
import Colors from '@dynatrace/strato-design-tokens/colors';

import { useQuietPlotSvgs, WhenSized } from '../../engine/strato/mode';

/** The spark's height, as the app's SVG drew it (`viewBox` 120 × 34). */
const H = 34;
const HOUR = 3_600_000;

export interface SpectrumSparkProps {
  /** The series behind a number, oldest first. Two points or more, or nothing is drawn. */
  points: readonly number[];
  /** What the line shows, for assistive technology (already translated). Without one it is decoration. */
  label?: string;
}

/**
 * A sparkline under a number (3.2.1 `KpiHero`, shared from 3.2.3 by `ValueCard`).
 *
 * Next release (Strato): the platform's `Sparkline` (area variant) in place of the app's SVG, in the one hue the app's
 * marks already use (Categorical Vivid 01). The points keep their order and their values; the platform scales the line
 * to its own range, so a flat series stays a line, never a zero. Not rendered in the Tech Wrapup captures (only
 * bundle-coupled through `spectrum/index.ts`), so no capture guard is needed.
 */
export const SpectrumSpark = ({ points, label }: SpectrumSparkProps) => {
  const plot = React.useRef<HTMLDivElement>(null);
  useQuietPlotSvgs(plot);
  if (points.length < 2) return null;
  const data = { name: label ?? '', datapoints: points.map((value, index) => ({ start: new Date(index * HOUR), end: new Date((index + 1) * HOUR), value })) };
  return (
    <div
      ref={plot}
      // Next release (Strato): the same block as before (`.pvs-kpi__spark`: full width, 38 px), now holding the platform's chart.
      className="pvs-kpi__spark pvs-sspark"
      data-pvs-chart="spark"
      role={label === undefined ? undefined : 'img'}
      aria-label={label}
      aria-hidden={label === undefined ? true : undefined}
    >
      <WhenSized>
        <Sparkline data={data} variant="area" height={H} color={Colors.Charts.CategoricalVivid.Color01.Default} gapPolicy="gap" />
      </WhenSized>
    </div>
  );
};
