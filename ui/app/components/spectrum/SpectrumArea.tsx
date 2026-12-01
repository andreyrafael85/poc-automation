import React from 'react';

import { TimeseriesChart, type Timeseries } from '@dynatrace/strato-components/charts';
import Colors from '@dynatrace/strato-design-tokens/colors';

import { paletteFor } from '../../design/palette';
import { usePrintWidth, useQuietPlotSvgs, useStratoMode, WhenSized } from '../../engine/strato/mode';
import { niceCeiling, seriesStats, type SeriesPoint } from '../../models/series';
import { type SpectrumFamily } from './family';

export interface SpectrumAreaProps {
  points: readonly SeriesPoint[];
  /**
   * Next release (Strato): kept for the call sites. The areas were already drawn in one hue (Categorical Vivid 01,
   * `v6.css` `:root .pvs-area.pvs-area[data-spectrum]`), so the platform's area takes that colour whatever the family
   * (`paletteFor('category')[0]`, the same token).
   */
  family?: SpectrumFamily;
  /** What the chart shows (already translated). The summary of the series is appended for assistive technology. */
  label: string;
  /** Formats a value with its unit ("1.2k req", "184 ms", "0.42%"): the axis and the tooltip. */
  format: (value: number) => string;
  /**
   * Formats the start of a bin for the tooltip ("Sat 04/10 14:00").
   * Next release (Strato): kept for the call sites; the platform's time axis and tooltip format the time themselves.
   */
  formatTime: (ms: number) => string;
  /** Formats an axis tick. Next release (Strato): kept for the call sites; the platform's time axis formats its ticks. */
  formatTick?: (ms: number) => string;
  /** Spoken summary, e.g. "peak {peak} at {time}" (already translated, with the values filled in). */
  summary?: string;
  /** Plot height in px. */
  height?: number;
  /**
   * 3.3.7: horizontal reference lines drawn over the series — the window's mean, a PoC criterion, a review line. A
   * reference is never data: it carries its own words. Next release (Strato): drawn as the platform's threshold
   * indicators (a goal in the warning tone, a mean in the neutral one), each with its label.
   */
  references?: readonly AreaReference[];
}

export interface AreaReference {
  value: number;
  /** What the line is ("Mean of the window: 32"), already translated. */
  label: string;
  /** `goal` for a target or criterion, `mean` for a statistic of the series itself. */
  kind?: 'goal' | 'mean';
}

/** The length of a bin: the smallest step between two consecutive points (a missing bin never widens it). */
function binLength(points: readonly SeriesPoint[]): number {
  let step = Number.POSITIVE_INFINITY;
  for (let index = 1; index < points.length; index += 1) {
    const gap = (points[index] as SeriesPoint).t - (points[index - 1] as SeriesPoint).t;
    if (gap > 0) step = Math.min(step, gap);
  }
  return Number.isFinite(step) ? step : 3_600_000;
}

/** The measured bins as a platform series; a missing bin is left out, so the chart draws a gap, never a zero. Pure. */
export function toAreaSeries(name: string, points: readonly SeriesPoint[]): Timeseries {
  const step = binLength(points);
  return {
    name,
    datapoints: points
      .map((point, index) => ({ point, next: points[index + 1] }))
      .filter((entry): entry is { point: SeriesPoint & { v: number }; next: SeriesPoint | undefined } => entry.point.v !== null)
      .map(({ point, next }) => ({ start: new Date(point.t), end: new Date(next === undefined ? point.t + step : next.t), value: point.v })),
  };
}

/**
 * A time series as an area (3.2.3, wave V4): one chart per unit, so requests, failures and response time never share
 * an axis.
 *
 * Next release (Strato): the platform's `TimeseriesChart` (area variant) in place of the app's SVG — the axis from zero
 * to a round number (still `niceCeiling`, raised to reach every reference), a missing bin a gap (`gapPolicy` 'gap'),
 * the crosshair and tooltip on screen; no toolbar, zoom or pan in a capture or a print. The block announces what it
 * shows, its summary and its references to assistive technology, as before. Not rendered in the Tech Wrapup captures
 * (only bundle-coupled through `spectrum/index.ts`), so no capture guard is needed.
 */
export const SpectrumArea = ({ points, label, format, summary, height = 168, references = [] }: SpectrumAreaProps) => {
  const mode = useStratoMode();
  const still = mode !== 'screen';
  const plot = React.useRef<HTMLDivElement>(null);
  useQuietPlotSvgs(plot);
  const fixedWidth = usePrintWidth(plot, 600);
  const stats = seriesStats(points);
  if (points.length < 2 || stats.max === null) return null;

  const top = niceCeiling(Math.max(stats.max, ...references.map((reference) => reference.value)));
  const spoken = `${label}. ${summary ?? ''} ${references.map((reference) => reference.label).join('. ')}`.trim();
  const drawnHeight = mode === 'print' ? Math.min(height, 220) : height;

  return (
    // Next release (Strato): the block keeps the spoken label as a data attribute; the chart itself carries it as its name.
    // `--pvs-area-h` is still set (the old `.pvs-area` grid in `spectrum.css` reads it) so no stylesheet variable dangles.
    <div ref={plot} className="pvs-sarea" data-pvs-chart="area" data-label={spoken} style={{ '--pvs-area-h': `${drawnHeight}px` } as React.CSSProperties}>
      <WhenSized minHeight={drawnHeight}>
        <TimeseriesChart
          data={[toAreaSeries(label, points)]}
          variant="area"
          height={drawnHeight}
          width={fixedWidth}
          colorPalette={paletteFor('category').slice(0, 1)}
          gapPolicy="gap"
          curve="smooth"
          pointsDisplay="never"
          aria-label={spoken}
        >
          <TimeseriesChart.YAxis min={0} max={top} formatter={format} />
          <TimeseriesChart.Legend hidden />
          <TimeseriesChart.Tooltip variant="single" />
          {references.map((reference) => (
            <TimeseriesChart.ThresholdIndicator
              key={`ref-${reference.label}`}
              data={{ value: reference.value }}
              color={(reference.kind ?? 'goal') === 'mean' ? Colors.Text.Neutral.Subdued : Colors.Charts.Status.Warning.Default}
              label={reference.label}
            />
          ))}
          {still && <TimeseriesChart.Toolbar hidden />}
          {still && <TimeseriesChart.Zoom disabled />}
          {still && <TimeseriesChart.Pan disabled />}
        </TimeseriesChart>
      </WhenSized>
    </div>
  );
};
