/**
 * 3.9.20: the rest of the environment's profile, beside its entity model (`queries/entityModel.ts`). The owner, 2026-12-16:
 * "ainda existirá clientes com a licença classic, então o app precisa ter a inteligência de decidir e descobrir". The
 * licence itself is never read — what the environment answers is:
 *
 * - DPS usage (`env.billing.dps`, 0 B, once a session): a usage event in the last 30 days means DPS usage is recorded here;
 *   none means none in 30 days — never "a Classic licence", which no read confirms; a failed read means unknown. Said in
 *   Licensing and Settings only (the SE's and the partner's), never on a page or an export a customer sees (rule 6).
 * - Traces on Grail: not probed (a spans read is not free). The first spans read of the session says it — answered, or
 *   refused by an entitlement the environment lacks (Pulse Assessment's rule) — and Settings shows it from then on.
 *
 * A plain module store, as the entity model's: the probe component writes it, Licensing and Settings read it.
 */

/** What the DPS usage read answered: a usage event, none in 30 days, or no answer (a permission, an outage). */
export type DpsUsage = 'recorded' | 'none' | 'unknown';

/** What the session's first spans read said. */
export type TracesOnGrail = 'answered' | 'not-entitled';

let dpsUsage: DpsUsage | null = null;
let tracesOnGrail: TracesOnGrail | null = null;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

export const getDpsUsage = (): DpsUsage | null => dpsUsage;
export const getTracesOnGrail = (): TracesOnGrail | null => tracesOnGrail;

export function setDpsUsage(next: DpsUsage): void {
  if (dpsUsage === next) return;
  dpsUsage = next;
  notify();
}

/** A spans read answered, or was refused for an entitlement; the first word of the session stands unless it changes. */
export function noteTracesOnGrail(next: TracesOnGrail): void {
  if (tracesOnGrail === next) return;
  tracesOnGrail = next;
  notify();
}

export function subscribeEnvironmentProfile(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 3.9.20: the DPS usage read (`env.billing.dps`) as an answer; `null` while it runs. */
export function dpsUsageOf(outcome: string, records: number): DpsUsage | null {
  if (outcome === 'loading' || outcome === 'deferred') return null;
  if (outcome === 'ok' || outcome === 'scan-limit') return records > 0 ? 'recorded' : 'none';
  if (outcome === 'empty') return 'none';
  return 'unknown';
}

/** Tests only: nothing known yet. */
export function resetEnvironmentProfileForTests(): void {
  dpsUsage = null;
  tracesOnGrail = null;
  notify();
}
