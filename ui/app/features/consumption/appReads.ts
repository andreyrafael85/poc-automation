import { ALL_QUERIES } from '../../queries/catalog';
import { num, str, type GrailRecord } from '../../utils/records';

/**
 * 3.8.5 — the app's consumption, layer 3: what the tenant recorded of this app's own queries (`app.query.daily`,
 * `app.query.top`, both 0 B). Pure helpers: the days read, the heaviest queries matched to the catalog, and the projection
 * of layer 5 (GiB only here; money only in Licensing, rule 6).
 */

export interface DayRead {
  dayMs: number;
  queries: number;
  readBytes: number;
}

export function dayReads(records: readonly GrailRecord[]): DayRead[] {
  return records
    .map((record) => ({ dayMs: Date.parse((str(record, 'day') ?? '').replace(/\.(\d{3})\d*Z$/, '.$1Z')), queries: num(record, 'queries') ?? 0, readBytes: num(record, 'readBytes') ?? 0 }))
    .filter((row) => Number.isFinite(row.dayMs))
    .sort((a, b) => a.dayMs - b.dayMs);
}

const squash = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The catalog id whose text the query runs, when one does exactly (a template or a dashboard tile has none). */
export function catalogIdOf(queryString: string): string | null {
  const text = squash(queryString);
  for (const entry of ALL_QUERIES) if (entry.params === undefined && squash(entry.dql) === text) return entry.id;
  return null;
}

export interface TopRead {
  id: string | null;
  table: string;
  runs: number;
  readBytes: number;
  text: string;
}

export function topReads(records: readonly GrailRecord[]): TopRead[] {
  return records.map((record) => {
    const text = str(record, 'query_string') ?? '';
    return { id: catalogIdOf(text), table: str(record, 'table') ?? '', runs: num(record, 'runs') ?? 0, readBytes: num(record, 'readBytes') ?? 0, text };
  });
}

const DAY_MS = 24 * 3600 * 1000;

export interface ReadProjection {
  /** GiB read in the 30 days, and per day over the last 7 days with reads (the recent pace). */
  totalGiB: number;
  dailyGiB: number | null;
  /** Days left in the PoC (from its end date), and the GiB they would read at that pace. */
  daysLeft: number | null;
  restGiB: number | null;
  /** The same pace on a tenant `factor` times larger. */
  factor: number;
  scaledDailyGiB: number | null;
}

export function readProjection(days: readonly DayRead[], endDate: string | null, factor: number, now: number = Date.now()): ReadProjection {
  const totalGiB = days.reduce((sum, day) => sum + day.readBytes, 0) / 1024 ** 3;
  const recent = days.filter((day) => day.dayMs >= now - 7 * DAY_MS && day.queries > 0);
  const dailyGiB = recent.length === 0 ? null : recent.reduce((sum, day) => sum + day.readBytes, 0) / 1024 ** 3 / recent.length;
  const end = endDate === null ? Number.NaN : Date.parse(`${endDate}T23:59:59.999Z`);
  const daysLeft = Number.isFinite(end) ? Math.max(0, Math.ceil((end - now) / DAY_MS)) : null;
  return {
    totalGiB,
    dailyGiB,
    daysLeft,
    restGiB: dailyGiB === null || daysLeft === null ? null : dailyGiB * daysLeft,
    factor,
    scaledDailyGiB: dailyGiB === null ? null : dailyGiB * factor,
  };
}
