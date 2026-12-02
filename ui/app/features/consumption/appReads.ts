import { ALL_QUERIES } from '../../queries/catalog';
import { num, str, type GrailRecord } from '../../utils/records';

/**
 * 3.8.5 — the app's consumption, layer 3: what the tenant recorded of this app's own queries (`app.query.daily`,
 * `app.query.top`, both 0 B). Pure helpers: the days read and the heaviest queries matched to the catalog. Data read only:
 * scanned bytes are load, not the bill, so nothing here is priced or projected.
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
