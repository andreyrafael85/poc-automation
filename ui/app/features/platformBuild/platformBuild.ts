import { documentsClient } from '@dynatrace-sdk/client-document';

/**
 * F-11 (3.8.5; docs/v3.4/PROPOSTA-3.4.md §C8): what the customer has built on the platform — dashboards, notebooks and
 * launchpads — read from the Document service with the app's declared `document:documents:read`. The service lists what
 * the signed-in user can see (their own and what was shared with them), so the counts say "visible to you". People are
 * counted, never named; the documents this PoC created (its register) are counted apart.
 */

export const BUILT_TYPES = ['dashboard', 'notebook', 'launchpad'] as const;
export type BuiltType = (typeof BUILT_TYPES)[number];

export interface BuiltDocument {
  id: string;
  name: string;
  type: BuiltType;
  owner: string;
  isPrivate: boolean;
  createdMs: number | null;
  modifiedMs: number | null;
}

const PAGE = 1000;
const MAX_PAGES = 3;

const time = (value: unknown): number | null => {
  const ms = value instanceof Date ? value.getTime() : typeof value === 'string' ? Date.parse(value) : Number.NaN;
  return Number.isFinite(ms) ? ms : null;
};

/** The dashboards, notebooks and launchpads the user can see; null when the service refused. */
export async function listBuiltDocuments(): Promise<BuiltDocument[] | null> {
  try {
    const out: BuiltDocument[] = [];
    let pageKey: string | undefined;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const list = await documentsClient.listDocuments({
        filter: `type in ('dashboard', 'notebook', 'launchpad')`,
        pageSize: PAGE,
        ...(pageKey === undefined ? {} : { pageKey }),
      });
      for (const doc of list.documents ?? []) {
        if (!(BUILT_TYPES as readonly string[]).includes(doc.type)) continue;
        const info = (doc as { modificationInfo?: { createdTime?: unknown; lastModifiedTime?: unknown } }).modificationInfo;
        out.push({
          id: doc.id,
          name: doc.name,
          type: doc.type as BuiltType,
          owner: doc.owner,
          isPrivate: doc.isPrivate,
          createdMs: time(info?.createdTime),
          modifiedMs: time(info?.lastModifiedTime),
        });
      }
      pageKey = (list as { nextPageKey?: string }).nextPageKey;
      if (pageKey === undefined) break;
    }
    return out;
  } catch {
    return null;
  }
}

export interface BuiltSummary {
  total: number;
  byType: Record<BuiltType, number>;
  shared: number;
  owners: number;
  /** Created since the PoC's start date (null without a start date). */
  sinceStart: number | null;
  /** Modified in the last 30 days. */
  active30d: number;
  /** Created by this PoC (its register), counted apart. */
  byPoc: number;
  /** The most recently modified, not the PoC's own (a list). */
  recent: BuiltDocument[];
}

const DAY_MS = 24 * 3600 * 1000;
export const RECENT_SHOWN = 10;

export function summariseBuilt(docs: readonly BuiltDocument[], pocIds: ReadonlySet<string>, startDate: string | null, now: number = Date.now()): BuiltSummary {
  const customer = docs.filter((doc) => !pocIds.has(doc.id));
  const start = startDate === null ? Number.NaN : Date.parse(`${startDate}T00:00:00.000Z`);
  const byType = { dashboard: 0, notebook: 0, launchpad: 0 } as Record<BuiltType, number>;
  for (const doc of customer) byType[doc.type] += 1;
  return {
    total: customer.length,
    byType,
    shared: customer.filter((doc) => !doc.isPrivate).length,
    owners: new Set(customer.map((doc) => doc.owner)).size,
    sinceStart: Number.isFinite(start) ? customer.filter((doc) => doc.createdMs !== null && doc.createdMs >= start).length : null,
    active30d: customer.filter((doc) => doc.modifiedMs !== null && doc.modifiedMs >= now - 30 * DAY_MS).length,
    byPoc: docs.length - customer.length,
    recent: [...customer].sort((a, b) => (b.modifiedMs ?? 0) - (a.modifiedMs ?? 0)).slice(0, RECENT_SHOWN),
  };
}
