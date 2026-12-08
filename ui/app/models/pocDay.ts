/**
 * 3.9.10 (proposal v13, option A — the owner's choice of 2026-12-08): the line under the customer's name in the header,
 * read from the PoC plan's dates and today's date. Pure; dates are `YYYY-MM-DD`, compared as calendar days (UTC).
 * Nothing is said without a start date; a day is never estimated.
 */
export type PocDay =
  | { kind: 'day'; day: number; total: number | null }
  | { kind: 'before'; start: string }
  | { kind: 'after'; end: string };

const DAY_MS = 86_400_000;
const dayOf = (iso: string): number => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

export function pocDay(startDate: string | null, endDate: string | null, todayIso: string): PocDay | null {
  if (startDate === null) return null;
  const start = dayOf(startDate);
  const today = dayOf(todayIso);
  if (!Number.isFinite(start) || !Number.isFinite(today)) return null;
  if (today < start) return { kind: 'before', start: startDate };
  const end = endDate === null ? null : dayOf(endDate);
  if (end !== null && Number.isFinite(end) && today > end) return { kind: 'after', end: endDate as string };
  const total = end === null || !Number.isFinite(end) ? null : Math.round((end - start) / DAY_MS) + 1;
  return { kind: 'day', day: Math.round((today - start) / DAY_MS) + 1, total };
}

/** Today as `YYYY-MM-DD` in the viewer's own calendar (the plan's dates are the SE's calendar days). */
export function localToday(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
