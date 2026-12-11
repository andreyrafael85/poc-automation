import type { GrailRecord } from '../../utils/records';
import { decimal } from '../../utils/activeLocale';
import type { WrapupSection } from './deck';
import type { QueryLike } from './model';

/**
 * 3.9.14 (the TIP skill absorbed, item A3): the mean time to close WITH a root cause named by Dynatrace Intelligence
 * against WITHOUT one — "the strongest proof of value, the one the customer always asks for". Both sides come from reads
 * the deck already does (`prob.mttx`, every closed problem; `prob.mttx.rca`, the closed problems with a named root cause;
 * the same pinned window): "without" is the difference of the two sums, never a third read. Means only — percentiles do not
 * subtract. A remainder that is not a positive count leaves "without" out, and the sentence that compares the two sides is
 * written only over a base of at least `MIN_BASE` problems on each side, from the direction read (a cause named is not
 * assumed faster: noise that closes by itself may close sooner).
 */

export interface MttrSide {
  problems: number;
  totalNs: number;
  /** Null without a problem. */
  mttrNs: number | null;
}

export interface MttrPair {
  all: MttrSide;
  rca: MttrSide;
  /** `all` minus `rca`; null when the remainder is not a positive count or time. */
  without: MttrSide | null;
}

/** The smallest base a comparison sentence is written over. */
export const MTTR_MIN_BASE = 5;

const NS_PER_HOUR = 3_600_000_000_000;

const num = (record: GrailRecord | undefined, field: string): number | null => {
  const value = record?.[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
};

function side(records: readonly GrailRecord[]): MttrSide {
  let problems = 0;
  let totalNs = 0;
  for (const record of records) {
    problems += num(record, 'problems') ?? 0;
    totalNs += num(record, 'totalNs') ?? 0;
  }
  return { problems, totalNs, mttrNs: problems > 0 ? totalNs / problems : null };
}

/** The pair from the two reads' records; null unless both answered with at least one closed problem in all. */
export function mttrPairOf(all: readonly GrailRecord[] | null, rca: readonly GrailRecord[] | null): MttrPair | null {
  if (all === null || rca === null) return null;
  const every = side(all);
  const named = side(rca);
  if (every.problems <= 0) return null;
  const restProblems = every.problems - named.problems;
  const restNs = every.totalNs - named.totalNs;
  const without = restProblems > 0 && restNs >= 0 ? { problems: restProblems, totalNs: restNs, mttrNs: restNs / restProblems } : null;
  return { all: every, rca: named, without };
}

/** The pair from two query results as the deck model holds them (`ok` = outcome 'ok', as `buildWrapupModel` reads it). */
export function mttrPairFrom(all: QueryLike | undefined, rca: QueryLike | undefined): MttrPair | null {
  const ok = (query: QueryLike | undefined): readonly GrailRecord[] | null => (query !== undefined && query.outcome === 'ok' ? query.records : null);
  return mttrPairOf(ok(all), ok(rca));
}

export const nsToHours = (ns: number): number => ns / NS_PER_HOUR;

/** "5.5" or "9": a ratio with one decimal, none when it is whole. */
export function ratioText(ratio: number): string {
  const rounded = Math.round(ratio * 10) / 10;
  return decimal(rounded, Number.isInteger(rounded) ? 0 : 1);
}

/** How the two sides compare: the ratio of the slower side over the faster one, and which one is faster. */
export type MttrDirection = 'rca' | 'without' | 'same';

/** A ratio within this of 1 reads as "the same time", not as "1× faster". */
export const MTTR_SAME_BAND = 0.05;

export function mttrComparison(pair: MttrPair): { faster: MttrDirection; ratio: number } | null {
  const named = pair.rca;
  const rest = pair.without;
  if (rest === null || named.mttrNs === null || rest.mttrNs === null) return null;
  if (named.problems < MTTR_MIN_BASE || rest.problems < MTTR_MIN_BASE) return null;
  if (named.mttrNs <= 0 || rest.mttrNs <= 0) return null;
  const ratio = named.mttrNs <= rest.mttrNs ? rest.mttrNs / named.mttrNs : named.mttrNs / rest.mttrNs;
  if (Math.abs(ratio - 1) < MTTR_SAME_BAND) return { faster: 'same', ratio: 1 };
  return named.mttrNs <= rest.mttrNs ? { faster: 'rca', ratio } : { faster: 'without', ratio };
}

export interface MttrWords {
  t: (key: MttrKey, params?: Record<string, string>) => string;
  formatNumber: (value: number) => string;
  formatDuration: (ns: number) => string;
}

export type MttrKey =
  | 'tw.mttr.title'
  | 'tw.mttr.subtitle'
  | 'tw.mttr.act.faster'
  | 'tw.mttr.act.slower'
  | 'tw.mttr.act.same'
  | 'tw.mttr.act.only'
  | 'tw.mttr.k.withRca'
  | 'tw.mttr.k.withoutRca'
  | 'tw.mttr.k.every'
  | 'tw.mttr.k.named'
  | 'tw.mttr.bars'
  | 'tw.mttr.bar.with'
  | 'tw.mttr.bar.without'
  | 'tw.mttr.n.counts'
  | 'tw.mttr.n.faster'
  | 'tw.mttr.n.slower'
  | 'tw.mttr.n.same'
  | 'tw.mttr.n.method'
  | 'tw.mttr.assist';

/**
 * The deck section "Time to close: with a root cause named × without one": two bars in hours, the counts and the method
 * line. Null without a pair, or when no problem with a named root cause closed in the window (nothing to compare).
 */
export function mttrSection(pair: MttrPair | null, words: MttrWords): WrapupSection | null {
  if (pair === null || pair.rca.mttrNs === null) return null;
  const { t, formatNumber, formatDuration } = words;
  const comparison = mttrComparison(pair);
  const x = comparison === null ? '' : ratioText(comparison.ratio);
  const headline =
    comparison === null
      ? t('tw.mttr.act.only', { named: formatNumber(pair.rca.problems), mttr: formatDuration(pair.rca.mttrNs) })
      : comparison.faster === 'rca'
        ? t('tw.mttr.act.faster', { x })
        : comparison.faster === 'same'
          ? t('tw.mttr.act.same', { mttr: formatDuration(pair.rca.mttrNs) })
          : t('tw.mttr.act.slower', { x });
  const kpis: WrapupSection['kpis'] = [
    { label: t('tw.mttr.k.named'), value: formatNumber(pair.rca.problems), emoji: '🎯' },
    { label: t('tw.mttr.k.withRca'), value: formatDuration(pair.rca.mttrNs), emoji: '⏱️', status: 'good' },
  ];
  if (pair.without?.mttrNs != null) kpis.push({ label: t('tw.mttr.k.withoutRca'), value: formatDuration(pair.without.mttrNs), emoji: '⏳' });
  if (pair.all.mttrNs !== null) kpis.push({ label: t('tw.mttr.k.every'), value: formatDuration(pair.all.mttrNs), emoji: '📊' });
  const bars: WrapupSection['bars'] = {
    title: t('tw.mttr.bars'),
    items: [
      { label: t('tw.mttr.bar.with'), value: Math.round(nsToHours(pair.rca.mttrNs) * 100) / 100 },
      ...(pair.without?.mttrNs != null ? [{ label: t('tw.mttr.bar.without'), value: Math.round(nsToHours(pair.without.mttrNs) * 100) / 100 }] : []),
    ],
  };
  const narrative = [
    t('tw.mttr.n.counts', { named: formatNumber(pair.rca.problems), every: formatNumber(pair.all.problems) }),
    ...(comparison === null
      ? []
      : [t(comparison.faster === 'rca' ? 'tw.mttr.n.faster' : comparison.faster === 'same' ? 'tw.mttr.n.same' : 'tw.mttr.n.slower', { x, with: formatDuration(pair.rca.mttrNs), without: formatDuration(pair.without?.mttrNs ?? 0) })]),
    t('tw.mttr.n.method'),
  ];
  return {
    id: 'mttr',
    title: t('tw.mttr.title'),
    headline,
    subtitle: t('tw.mttr.subtitle'),
    narrative,
    kpis,
    bars,
    assist: comparison !== null && comparison.faster === 'rca' ? [t('tw.mttr.assist')] : undefined,
  };
}
