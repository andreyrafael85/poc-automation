import { useSyncExternalStore } from 'react';

/**
 * 3.8.5 — the economy mode and the PoC budget (the app's consumption, layers 2 and 4; docs/v3.4/CONSUMO-DO-APP.md §10).
 *
 * In economy mode, or once the app has read the whole budget the SE set for the PoC, the catalog reads marked
 * `economy: 'on-demand'` (the heavier log, business-event and session reads) wait for a click instead of running on their
 * own; a read released here runs for the rest of the session. The budget's state comes from `BudgetWatcher`, which reads
 * what the tenant recorded of the app's own queries (`app.query.daily`, 0 B). In memory only; nothing here is a number
 * shown as measured.
 */

let released = new Set<string>();
const releaseListeners = new Set<() => void>();

const subscribeReleased = (listener: () => void) => {
  releaseListeners.add(listener);
  return () => releaseListeners.delete(listener);
};
const releasedSnapshot = () => released;

/** Lets one on-demand read run for the rest of the session. */
export function releaseQuery(id: string): void {
  if (released.has(id)) return;
  released = new Set([...released, id]);
  releaseListeners.forEach((listener) => listener());
}

export function resetReleased(): void {
  released = new Set();
  releaseListeners.forEach((listener) => listener());
}

export function useReleasedQueries(): ReadonlySet<string> {
  return useSyncExternalStore(subscribeReleased, releasedSnapshot, releasedSnapshot);
}

/** The budget's state: `none` without a budget or before the app's reads are known. */
export type BudgetLevel = 'none' | 'ok' | 'warn' | 'spent';

export interface BudgetState {
  level: BudgetLevel;
  budgetGiB: number | null;
  usedGiB: number | null;
  pct: number | null;
}

/** The share of the budget at which the app warns (the owner's "avisa a 80 %"). */
export const BUDGET_WARN_SHARE = 0.8;

export function budgetState(budgetGiB: number | null, usedGiB: number | null): BudgetState {
  if (budgetGiB === null || !(budgetGiB > 0) || usedGiB === null || !Number.isFinite(usedGiB)) return { level: 'none', budgetGiB, usedGiB, pct: null };
  const share = usedGiB / budgetGiB;
  return { level: share >= 1 ? 'spent' : share >= BUDGET_WARN_SHARE ? 'warn' : 'ok', budgetGiB, usedGiB, pct: share * 100 };
}

let budget: BudgetState = { level: 'none', budgetGiB: null, usedGiB: null, pct: null };
const budgetListeners = new Set<() => void>();

export function setBudgetState(next: BudgetState): void {
  if (next.level === budget.level && next.usedGiB === budget.usedGiB && next.budgetGiB === budget.budgetGiB) return;
  budget = next;
  budgetListeners.forEach((listener) => listener());
}

const subscribeBudget = (listener: () => void) => {
  budgetListeners.add(listener);
  return () => budgetListeners.delete(listener);
};
const budgetSnapshot = () => budget;

export function useBudgetState(): BudgetState {
  return useSyncExternalStore(subscribeBudget, budgetSnapshot, budgetSnapshot);
}

/** GiB the app read on the tenant since a day (UTC midnight, ms), from `app.query.daily`'s rows; null when unread. */
export function readSince(rows: readonly { dayMs: number; readBytes: number }[] | null, sinceMs: number | null): number | null {
  if (rows === null) return null;
  const from = sinceMs ?? Number.NEGATIVE_INFINITY;
  return rows.filter((row) => row.dayMs >= from).reduce((sum, row) => sum + row.readBytes, 0) / 1024 ** 3;
}
