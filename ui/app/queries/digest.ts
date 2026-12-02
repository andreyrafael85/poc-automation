import type { GrailRecord } from '../utils/records';
import { num, str } from '../utils/records';
import { assumed } from '../config/assumptions';
import { CAUSE_NOT_NAMED } from './catalog';

/**
 * "Metrics first" phase 2 (3.8.5, docs/v3.4/CONSUMO-DO-APP.md §11.4): one read of the problems of the last 7 days
 * (`prob.digest`, one row per problem record, duplicates excluded) feeds six panels that each read the same table on
 * their own before. Each function below gives exactly what its catalog query returns — the same filters, the same
 * groups, the same order — from those rows, so no number on screen changes. When the digest stops at its row limit, a
 * panel reads its own query as before (`useCatalogQuery`). Only counts, sums, averages and maxima: a percentile would not
 * match Grail's to the last digit, so `prob.mttx` keeps its own read.
 */

export const DIGEST_SOURCE = 'prob.digest' as const;

const SIX_HOURS_NS = 6 * 3600 * 1_000_000_000;

interface DigestRow {
  name: string;
  category: string;
  status: string;
  startNs: number | null;
  openNs: number | null;
  rcaId: string | null;
  rcaName: string | null;
  affected: readonly string[];
}

function nsOf(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/.exec(value);
  if (match === null) return null;
  const ms = Date.parse(`${match[1]}Z`);
  if (!Number.isFinite(ms)) return null;
  const fraction = (match[2] ?? '').padEnd(9, '0');
  return ms * 1_000_000 + Number(fraction);
}

/** A timestamp in nanoseconds written as Grail writes one ("2026-11-21T12:00:00.000000000Z"). */
export function grailTimestamp(ns: number): string {
  const ms = Math.floor(ns / 1_000_000);
  const iso = new Date(ms).toISOString().slice(0, 19);
  const rest = String(Math.round(ns - ms * 1_000_000)).padStart(6, '0');
  const millis = String(ms % 1000).padStart(3, '0');
  return `${iso}.${millis}${rest}Z`;
}

function rowsOf(records: readonly GrailRecord[]): DigestRow[] {
  return records.map((record) => {
    const affected = record['affected'];
    return {
      name: str(record, 'name') ?? '',
      category: str(record, 'category') ?? '',
      status: str(record, 'status') ?? '',
      startNs: nsOf(record['start']),
      openNs: num(record, 'openNs'),
      rcaId: str(record, 'rcaId'),
      rcaName: str(record, 'rcaName'),
      affected: Array.isArray(affected) ? affected.filter((value): value is string => typeof value === 'string') : [],
    };
  });
}

function groupCount<T>(rows: readonly T[], key: (row: T) => string): Map<string, { sample: T; count: number }> {
  const out = new Map<string, { sample: T; count: number }>();
  for (const row of rows) {
    const k = key(row);
    const current = out.get(k);
    if (current === undefined) out.set(k, { sample: row, count: 1 });
    else current.count += 1;
  }
  return out;
}

function exposure(rows: readonly DigestRow[]): GrailRecord[] {
  const open = rows.filter((row) => row.status === 'ACTIVE');
  const values = open.map((row) => row.openNs).filter((value): value is number => value !== null);
  const total = values.reduce((sum, value) => sum + value, 0);
  return [
    {
      activeProblems: open.length,
      totalOpenNs: values.length === 0 ? null : total,
      avgOpenNs: values.length === 0 ? null : total / values.length,
      oldestOpenNs: values.length === 0 ? null : Math.max(...values),
    },
  ];
}

type Derive = (rows: readonly DigestRow[]) => GrailRecord[];

const DERIVE: Readonly<Record<string, Derive>> = {
  'prob.summary': (rows) =>
    [...groupCount(rows, (row) => `${row.category}\u0000${row.status}`).values()]
      .map(({ sample, count }) => ({ 'event.category': sample.category, 'event.status': sample.status, problems: count }))
      .sort((a, b) => b.problems - a.problems),
  'prob.timeline': (rows) =>
    [...groupCount(rows.filter((row) => row.startNs !== null), (row) => String(Math.floor((row.startNs ?? 0) / SIX_HOURS_NS) * SIX_HOURS_NS)).entries()]
      .map(([bin, { count }]) => ({ interval: grailTimestamp(Number(bin)), problems: count, binNs: Number(bin) }))
      .sort((a, b) => a.binNs - b.binNs)
      .map(({ interval, problems }) => ({ interval, problems })),
  'prob.exposure': (rows) => exposure(rows),
  'prob.exposure.rca': (rows) => exposure(rows.filter((row) => row.rcaId !== null)),
  'prob.recurrent.total': (rows) => {
    const recurring = assumed('problems.recurring.pattern');
    const candidate = assumed('problems.recurring.candidate');
    const groups = [...groupCount(rows, (row) => `${row.name}\u0000${row.category}\u0000${row.rcaName ?? CAUSE_NOT_NAMED}`).values()].map((group) => group.count);
    return [
      {
        patterns: groups.filter((count) => count >= recurring).length,
        candidates: groups.filter((count) => count >= candidate).length,
        recurringVolume: groups.filter((count) => count >= recurring).reduce((sum, count) => sum + count, 0),
        allVolume: groups.reduce((sum, count) => sum + count, 0),
        worst: groups.length === 0 ? null : Math.max(...groups),
      },
    ];
  },
  'prob.topentities.total': (rows) => {
    const expanded = rows.flatMap((row) => row.affected);
    return [{ entities: new Set(expanded).size, problems: expanded.length }];
  },
};

/** The catalog queries the digest answers. */
export const DIGEST_IDS: ReadonlySet<string> = new Set(Object.keys(DERIVE));

/** What `id` returns, from the digest's rows; null when `id` is not one the digest answers. */
export function fromDigest(id: string, records: readonly GrailRecord[]): GrailRecord[] | null {
  const derive = DERIVE[id];
  return derive === undefined ? null : derive(rowsOf(records));
}
