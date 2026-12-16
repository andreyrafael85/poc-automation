/**
 * 3.9.19: how `smartscape-compare.mjs` tells whether a read and its Smartscape twin answer alike (the review of the internal
 * library's pull request 107). Until 3.9.18 each column was compared as a sorted list of its own values, so two rows that
 * swapped their values between two entities — `{serviceId: A, requests: 10}, {serviceId: B, requests: 20}` against the
 * same ids with the counts swapped — read as "same". Now whole rows are compared too, with the record counts; the
 * per-column report stays, to say which column differs (some twins differ by design, e.g. an id in another form).
 */

/** A value as text, so rows compare by value; null and missing read alike. */
export const norm = (v) => (v === null || v === undefined ? '∅' : typeof v === 'object' ? JSON.stringify(v) : String(v));

/** Columns whose value differs between two runs by construction (a timeseries' own frame), never compared. */
const SKIPPED = new Set(['timeframe', 'interval']);

/** One row as text over the given columns, in a fixed column order. */
const rowKey = (row, cols) => JSON.stringify(cols.map((col) => norm(row[col])));

/**
 * The comparison of two answers: the columns only one side has, per column whether its values match as a whole list, the
 * record counts, and whether the rows match whole (the values of a record kept together).
 */
export function compare(a, b) {
  const colsA = new Set(a.flatMap((r) => Object.keys(r)));
  const colsB = new Set(b.flatMap((r) => Object.keys(r)));
  const onlyA = [...colsA].filter((c) => !colsB.has(c));
  const onlyB = [...colsB].filter((c) => !colsA.has(c));
  const shared = [...colsA].filter((c) => colsB.has(c) && !SKIPPED.has(c)).sort();
  const same = [];
  const differ = [];
  for (const col of shared) {
    const va = a.map((r) => norm(r[col])).sort().join('|');
    const vb = b.map((r) => norm(r[col])).sort().join('|');
    (va === vb ? same : differ).push(col);
  }
  const rowsA = a.map((r) => rowKey(r, shared)).sort();
  const rowsB = b.map((r) => rowKey(r, shared)).sort();
  const rowsSame = rowsA.length === rowsB.length && rowsA.every((key, i) => key === rowsB[i]);
  return { onlyA, onlyB, same, differ, counts: [a.length, b.length], rowsSame };
}

/**
 * The verdict of one pair: an error, columns that differ, record counts that differ, values that differ in a column, rows
 * that pair the same values differently (`rows-differ`), or the same answer.
 */
export function verdict(classic, twin, diff) {
  if (classic.error || twin.error) return 'error';
  if (diff.onlyA.length || diff.onlyB.length) return 'fields-differ';
  if (diff.counts[0] !== diff.counts[1]) return 'count-differs';
  if (diff.differ.length) return 'values-differ';
  if (!diff.rowsSame) return 'rows-differ';
  return 'same';
}
