import React from 'react';

import { XYChart, type ColoredRange } from '@dynatrace/strato-components/charts';
import Colors from '@dynatrace/strato-design-tokens/colors';

import { useQuietPlotSvgs, useStratoMode, WhenSized } from '../strato/mode';
import './chart.css';

export interface HourHeatmapProps {
  /** Weekday (0 = Sunday … 6 = Saturday) × hour (0–23) → count. */
  grid: readonly (readonly number[])[];
  /** The weekday names, Sunday first, already translated. */
  weekdays: readonly string[];
  caption: string;
  /** "{count} actions on {weekday} at {hour}h", already translated by the caller. */
  cellLabel: (count: number, weekday: string, hour: number) => string;
  /** The words at the ends of the legend ("less", "more"). */
  legend: { less: string; more: string };
}

/** Monday first, as a working week reads. */
const ROW_ORDER = [1, 2, 3, 4, 5, 6, 0];

/**
 * Next release (Strato): the five tones of the heat scale (neutral, as 3.7.5 chose), light to dark, and the tone of an
 * hour without activity — design tokens, shared by the chart and the legend so they always match.
 */
const HEAT_LEVELS = [
  Colors.Charts.Sequential.Grey.Color02.Default,
  Colors.Charts.Sequential.Grey.Color03.Default,
  Colors.Charts.Sequential.Grey.Color04.Default,
  Colors.Charts.Sequential.Grey.Color05.Default,
  Colors.Charts.Sequential.Grey.Color06.Default,
];
const HEAT_EMPTY = Colors.Background.Container.Neutral.Subdued;

/** The colour ranges for counts up to `peak`: zero is the empty tone, then five equal steps up to the peak. Pure. */
export function heatRanges(peak: number): ColoredRange[] {
  const top = Math.max(1, peak);
  const step = top / HEAT_LEVELS.length;
  return [
    { from: 0, to: 0, color: HEAT_EMPTY },
    ...HEAT_LEVELS.map((color, index) => ({ from: index === 0 ? Number.MIN_VALUE : index * step, to: (index + 1) * step, color })),
  ];
}

const hourName = (hour: number) => String(hour).padStart(2, '0');

/**
 * When the platform is used (3.4.7, Platform adoption): weekdays × hours of the day as a heat map, one hue from
 * light to dark by the count (a sequential scale, never a rainbow), an hour without activity left neutral. Every
 * cell names its count, weekday and hour on hover, and a table for assistive technology lists every hour with
 * activity, so the colour never carries the number alone.
 *
 * Next release (Strato): the grid is the platform's `XYChart` with a `RectSeries` (hours × weekdays, categorical axes,
 * the count coloured by `heatRanges`) in place of the app's table; the tooltip is the caller's `cellLabel`. The table
 * for assistive technology and the less/more legend are unchanged (the legend's swatches take the chart's tones). The
 * busiest hour is no longer outlined: the platform's rect series has no per-cell outline. Not rendered in the Tech
 * Wrapup captures, so no capture guard is needed.
 */
export const HourHeatmap = ({ grid, weekdays, caption, cellLabel, legend }: HourHeatmapProps) => {
  const mode = useStratoMode();
  const plot = React.useRef<HTMLDivElement>(null);
  useQuietPlotSvgs(plot);
  const peak = Math.max(0, ...grid.flat());
  // Monday first, top to bottom; every hour of every day, an hour without activity a zero (drawn in the empty tone).
  const cells = ROW_ORDER.flatMap((weekday) =>
    Array.from({ length: 24 }, (_, hour) => ({ hour: hourName(hour), day: weekdays[weekday] ?? '', count: grid[weekday]?.[hour] ?? 0 })),
  );
  return (
    <div className="pvs-whenmap-wrap">
      {/* The grid is drawn for the eye; the same counts are in the table below for assistive technology. */}
      <div ref={plot} className="pvs-whenmap-chart" aria-hidden="true" style={{ width: '100%' }}>
        <WhenSized minHeight={220}>
          <XYChart data={cells} height={220}>
            <XYChart.XAxis id="hour" type="categorical" position="bottom" />
            <XYChart.YAxis id="day" type="categorical" position="left" />
            <XYChart.RectSeries xAxisId="hour" yAxisId="day" x0Accessor="hour" y0Accessor="day" valueAccessor="count" colorPalette={heatRanges(peak)} />
            <XYChart.Legend hidden />
            <XYChart.Tooltip>
              {(payload) => {
                const point = payload.rectPayload?.datapoint;
                if (point === undefined) return undefined;
                const weekday = String(point.y0);
                const count = typeof point.value === 'number' ? point.value : Number(point.value);
                return <span>{cellLabel(count, weekday, Number(point.x0))}</span>;
              }}
            </XYChart.Tooltip>
            {mode !== 'screen' && <XYChart.Toolbar hidden />}
          </XYChart>
        </WhenSized>
      </div>
      <div className="pvs-sr-only">
        <table>
          <caption>{caption}</caption>
          <tbody>
            {ROW_ORDER.map((weekday) => (
              <tr key={weekday}>
                <th scope="row">{weekdays[weekday]}</th>
                <td>
                  {(grid[weekday] ?? [])
                    .map((count, hour) => ({ count, hour }))
                    .filter((cell) => cell.count > 0)
                    .map((cell) => cellLabel(cell.count, weekdays[weekday] ?? '', cell.hour))
                    .join('; ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pvs-whenmap__legend" aria-hidden="true">
        <span>{legend.less}</span>
        {HEAT_LEVELS.map((color) => (
          <span key={color} className="pvs-whenmap__swatch" style={{ background: color }} />
        ))}
        <span>{legend.more}</span>
      </div>
    </div>
  );
};
