import { LOCALES } from '../../i18n/locales';
import { translate, type StringKey } from '../../i18n/strings';
import {
  SERVICE_SLO_KINDS,
  SLO_KINDS,
  SPECIALTY_DASHBOARD_IDS,
  MAX_POC_DETECTORS,
  MAX_POC_GUARDIANS,
  MAX_POC_SLOS,
  type PocDashboardRef,
  type PocDetectorRef,
  type PocGuardianRef,
  type PocPlan,
  type PocSloRef,
  type SloKind,
} from '../../models/pocPlan';
import { listBuiltDocuments, type BuiltDocument } from '../platformBuild/platformBuild';
import { GUARDIAN_KINDS, GUARDIAN_SCHEMA } from './pocGuardians';
import { listSlosOnTenant, SLO_TAG } from './pocAutomation';
import { DETECTOR_SCHEMA, PIPELINE_SCHEMA, PIPELINE_CUSTOM_ID, detectorServiceIds, listSettingsObjects, type DetectorKind } from './pocSettings';

/**
 * 3.9.13 (the owner's validation of 3.9.12: the app was uninstalled from the tenant to test the Hub upload, so its App State —
 * the register among it — started empty while the dashboards, SLOs, guardians, detectors and the pipeline the PoC Builder had
 * created stayed on the environment; "quando se vai tentar criar novos alguns não estão criando"): what the Builder created
 * is recognised on the environment by the marks it leaves — an SLO's `externalId` (`poc-automation-…`), a guardian's tag, a
 * detector's `source`, the pipeline's `customId`, a document's name — and offered back to the register, where the kits show
 * it as created and the clean-up can remove it. Nothing here writes to the tenant: the register is App State. The synthetic
 * monitors cannot be found (listing them needs a read permission the app does not declare).
 */

export type FoundType = 'dashboard' | 'notebook' | 'launchpad' | 'slo' | 'detector' | 'pipeline' | 'guardian';

export interface FoundItem {
  /** The register key the item takes (`createdItems`): `dash-<id>`, `notebook`, `launchpad`, `slo-<id>`, `det-<id>`, `pipeline`, `grd-<id>`. */
  key: string;
  type: FoundType;
  /** The specialty dashboard id (`overview`, `sre`, …) for a dashboard. */
  specialty?: string;
  ref: PocDashboardRef | PocSloRef | PocDetectorRef | PocGuardianRef;
}

/** What the tenant answered, as the pure matcher reads it. */
export interface TenantObjects {
  slos: readonly { id: string; name: string; externalId: string }[];
  guardians: readonly { objectId: string; value: Record<string, unknown> }[];
  detectors: readonly { objectId: string; value: Record<string, unknown> }[];
  pipelines: readonly { objectId: string; value: Record<string, unknown> }[];
  documents: readonly BuiltDocument[];
}

/** The texts a name can start with, in every language the app writes (the customer's part of the name is left open). */
export interface NamePatterns {
  /** Per specialty dashboard id: the names its kit gives (every language, and the overview's former name). */
  dashboards: Readonly<Record<string, readonly string[]>>;
  notebook: readonly string[];
  launchpad: readonly string[];
  /** Per guardian kind: "PoC Automation · <kind> (" in every language. */
  guardians: Readonly<Record<string, readonly string[]>>;
}

const SENTINEL = '\u0000';

/** The name prefixes the kits write, rendered in every language (pure but for the dictionary). */
export function namePatterns(): NamePatterns {
  const dashboards: Record<string, string[]> = {};
  for (const id of SPECIALTY_DASHBOARD_IDS) {
    dashboards[id] = [...new Set(LOCALES.map((locale) => translate(`dash3.${id}.name` as StringKey, locale)))];
  }
  // 3.7.7 renamed the overview; a dashboard created before keeps the former name.
  dashboards['overview'] = [...(dashboards['overview'] ?? []), 'Environment overview and SLOs', 'Visão geral do ambiente e SLOs'];
  const guardians: Record<string, string[]> = {};
  for (const kind of GUARDIAN_KINDS) {
    guardians[kind] = [
      ...new Set(LOCALES.map((locale) => translate('grd.name', locale, { kind: translate(`grd.kind.${kind}` as StringKey, locale), customer: SENTINEL }).split(SENTINEL)[0] ?? '')),
    ].filter((prefix) => prefix.trim() !== '');
  }
  return {
    dashboards,
    notebook: [...new Set(LOCALES.map((locale) => translate('builder.notebook.name', locale)))],
    launchpad: [...new Set(LOCALES.map((locale) => translate('builder.launchpad.name', locale)))],
    guardians,
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const iso = (ms: number | null): string => (ms === null ? '' : new Date(ms).toISOString());

/** A document named by a kit: its base name alone, or followed by " — <customer>" (`dash3.defaultName`). */
export function nameMatches(name: string, bases: readonly string[]): boolean {
  return nameMatchRank(name, bases) > 0;
}

/**
 * 3.9.14 (the owner's lab, 2026-12-11: a notebook "Poc Automation - Investigação da PoC — acme" was not found, because
 * the name began with a prefix of his own): how well a document's name matches a kit's — 2 when it is the kit's name, alone
 * or followed by " — <customer>" / " - <customer>" (the Builder's own form); 1 when the kit's name sits anywhere in it, as a
 * whole, case apart; 0 otherwise. The recovery offers the best rank first; a document found by a loose match starts
 * unticked, as every document does.
 */
export function nameMatchRank(name: string, bases: readonly string[]): 0 | 1 | 2 {
  const trimmed = name.trim();
  if (bases.some((base) => trimmed === base || trimmed.startsWith(`${base} — `) || trimmed.startsWith(`${base} - `))) return 2;
  const lower = trimmed.toLowerCase();
  return bases.some((base) => base.trim() !== '' && lower.includes(base.trim().toLowerCase())) ? 1 : 0;
}

/** The newest of some documents; undefined when there is none. */
const newest = <T extends { createdMs?: number | null }>(docs: readonly T[]): T | undefined => [...docs].sort((a, b) => (b.createdMs ?? 0) - (a.createdMs ?? 0))[0];

/** The newest document of the best rank among those named by a kit; undefined when none is. */
function bestNamed<T extends { name: string; createdMs?: number | null }>(candidates: readonly T[], bases: readonly string[]): T | undefined {
  const ranked = candidates.map((candidate) => ({ candidate, rank: nameMatchRank(candidate.name, bases) })).filter((item) => item.rank > 0);
  const top = Math.max(0, ...ranked.map((item) => item.rank));
  return newest(ranked.filter((item) => item.rank === top).map((item) => item.candidate));
}

/** The kind and service of an SLO the Builder created, from its `externalId`; null for any other SLO. Pure. */
export function sloFromExternalId(externalId: string): { kind: SloKind; serviceId: string } | null {
  const prefix = `${SLO_TAG}-`;
  if (!externalId.startsWith(prefix)) return null;
  const rest = externalId.slice(prefix.length);
  for (const kind of SLO_KINDS) {
    if ((SERVICE_SLO_KINDS as readonly string[]).includes(kind)) {
      const head = `${kind}-`;
      if (rest.startsWith(head)) {
        const serviceId = rest.slice(head.length).toUpperCase();
        return /^SERVICE-[0-9A-F]{16}$/.test(serviceId) ? { kind, serviceId } : null;
      }
    } else if (rest === kind) {
      return { kind, serviceId: '' };
    }
  }
  return null;
}

/** The golden signal a detector's query watches. Pure. */
export function detectorKindOf(query: string): DetectorKind {
  if (query.includes('failure_count')) return 'failureRate';
  if (query.includes('response_time')) return 'responseTime';
  return 'traffic';
}

const queryOf = (value: Record<string, unknown>): string => {
  const analyzer = isRecord(value['analyzer']) ? value['analyzer'] : null;
  const input = analyzer !== null && Array.isArray(analyzer['input']) ? (analyzer['input'] as unknown[]) : [];
  const entry = input.find((item) => isRecord(item) && item['key'] === 'query.expression');
  return isRecord(entry) ? textOf(entry['value']) : '';
};

/** Everything on the environment the Builder created that the register does not hold. Pure. */
export function matchFound(plan: PocPlan, objects: TenantObjects, names: NamePatterns): FoundItem[] {
  const known = new Set<string>();
  if (plan.dashboard) known.add(plan.dashboard.id);
  for (const ref of Object.values(plan.specialtyDashboards ?? {})) if (ref) known.add(ref.id);
  if (plan.notebook) known.add(plan.notebook.id);
  if (plan.launchpad) known.add(plan.launchpad.id);
  for (const ref of [...(plan.slos ?? []), ...(plan.detectors ?? []), ...(plan.guardians ?? [])]) known.add(ref.id);
  if (plan.pipeline) known.add(plan.pipeline.id);
  const out: FoundItem[] = [];

  // Documents: the newest of each kit's name, so a duplicate left by an older run is not adopted twice.
  const docRef = (doc: BuiltDocument): PocDashboardRef => ({ id: doc.id, name: doc.name, createdAt: iso(doc.createdMs), createdBy: null, shared: !doc.isPrivate });
  const takenSpecialties = new Set(Object.keys(plan.specialtyDashboards ?? {}).filter((id) => plan.specialtyDashboards?.[id]));
  for (const id of SPECIALTY_DASHBOARD_IDS) {
    if (takenSpecialties.has(id)) continue;
    const doc = bestNamed(objects.documents.filter((candidate) => candidate.type === 'dashboard' && !known.has(candidate.id)), names.dashboards[id] ?? []);
    if (doc !== undefined) {
      known.add(doc.id);
      out.push({ key: `dash-${id}`, type: 'dashboard', specialty: id, ref: docRef(doc) });
    }
  }
  if (!plan.notebook) {
    const doc = bestNamed(objects.documents.filter((candidate) => candidate.type === 'notebook' && !known.has(candidate.id)), names.notebook);
    if (doc !== undefined) out.push({ key: 'notebook', type: 'notebook', ref: docRef(doc) });
  }
  if (!plan.launchpad) {
    const doc = bestNamed(objects.documents.filter((candidate) => candidate.type === 'launchpad' && !known.has(candidate.id)), names.launchpad);
    if (doc !== undefined) out.push({ key: 'launchpad', type: 'launchpad', ref: docRef(doc) });
  }

  // SLOs: by the externalId the Builder gives them.
  const sloTaken = new Set((plan.slos ?? []).map((slo) => `${slo.kind}|${slo.serviceId}`));
  for (const slo of objects.slos) {
    const parsed = sloFromExternalId(slo.externalId);
    if (parsed === null || known.has(slo.id) || sloTaken.has(`${parsed.kind}|${parsed.serviceId}`)) continue;
    sloTaken.add(`${parsed.kind}|${parsed.serviceId}`);
    const ref: PocSloRef = { id: slo.id, name: slo.name, createdAt: '', createdBy: null, shared: true, kind: parsed.kind, serviceId: parsed.serviceId };
    out.push({ key: `slo-${slo.id}`, type: 'slo', ref });
  }

  // Guardians: the tag, then the kind by the name the kit writes.
  const guardianTaken = new Set((plan.guardians ?? []).map((guardian) => guardian.kind));
  for (const object of objects.guardians) {
    const tags = Array.isArray(object.value['tags']) ? (object.value['tags'] as unknown[]) : [];
    if (!tags.includes(SLO_TAG) || known.has(object.objectId)) continue;
    const name = textOf(object.value['name']);
    const kind = GUARDIAN_KINDS.find((candidate) => (names.guardians[candidate] ?? []).some((prefix) => name.startsWith(prefix)));
    if (kind === undefined || guardianTaken.has(kind)) continue;
    guardianTaken.add(kind);
    const ref: PocGuardianRef = { id: object.objectId, name, createdAt: '', createdBy: null, shared: true, kind };
    out.push({ key: `grd-${object.objectId}`, type: 'guardian', ref });
  }

  // Detectors: the source the Builder writes; the signal from the query, the service when it watches one.
  for (const object of objects.detectors) {
    if (textOf(object.value['source']) !== `PoC Automation (${SLO_TAG})` || known.has(object.objectId)) continue;
    const query = queryOf(object.value);
    const ids = detectorServiceIds(query);
    const kind = detectorKindOf(query);
    const ref: PocDetectorRef = { id: object.objectId, name: textOf(object.value['title']), createdAt: '', createdBy: null, shared: true, kind, ...(ids.length === 1 ? { serviceId: ids[0] } : {}) };
    out.push({ key: `det-${object.objectId}`, type: 'detector', ref });
  }

  // The pipeline: its fixed customId.
  if (!plan.pipeline) {
    const object = objects.pipelines.find((candidate) => textOf(candidate.value['customId']) === PIPELINE_CUSTOM_ID && !known.has(candidate.objectId));
    if (object !== undefined) {
      out.push({ key: 'pipeline', type: 'pipeline', ref: { id: object.objectId, name: textOf(object.value['displayName']), createdAt: '', createdBy: null, shared: true } });
    }
  }
  return out;
}

/** The plan with the chosen items in its register (the kits' limits kept). Pure. */
export function adoptFound(plan: PocPlan, items: readonly FoundItem[]): PocPlan {
  const next: PocPlan = { ...plan, specialtyDashboards: { ...(plan.specialtyDashboards ?? {}) } };
  const slos = [...(plan.slos ?? [])];
  const detectors = [...(plan.detectors ?? [])];
  const guardians = [...(plan.guardians ?? [])];
  for (const item of items) {
    if (item.type === 'dashboard' && item.specialty !== undefined) next.specialtyDashboards = { ...next.specialtyDashboards, [item.specialty]: item.ref };
    else if (item.type === 'notebook') next.notebook = item.ref;
    else if (item.type === 'launchpad') next.launchpad = item.ref;
    else if (item.type === 'slo' && slos.length < MAX_POC_SLOS) slos.push(item.ref as PocSloRef);
    else if (item.type === 'detector' && detectors.length < MAX_POC_DETECTORS) detectors.push(item.ref as PocDetectorRef);
    else if (item.type === 'guardian' && guardians.length < MAX_POC_GUARDIANS) guardians.push(item.ref as PocGuardianRef);
    else if (item.type === 'pipeline') next.pipeline = item.ref;
  }
  if (slos.length > 0) next.slos = slos;
  if (detectors.length > 0) next.detectors = detectors;
  if (guardians.length > 0) next.guardians = guardians;
  if (Object.keys(next.specialtyDashboards ?? {}).length === 0) delete next.specialtyDashboards;
  return next;
}

/** Reads the environment (SLOs, the three settings schemas, the documents); a read that fails answers empty, never throws. */
export async function readTenantObjects(): Promise<TenantObjects> {
  const quiet = async <T,>(read: () => Promise<T>, empty: T): Promise<T> => {
    try {
      return await read();
    } catch {
      return empty;
    }
  };
  const [slos, guardians, detectors, pipelines, documents] = await Promise.all([
    quiet(listSlosOnTenant, []),
    quiet(() => listSettingsObjects(GUARDIAN_SCHEMA), []),
    quiet(() => listSettingsObjects(DETECTOR_SCHEMA), []),
    quiet(() => listSettingsObjects(PIPELINE_SCHEMA), []),
    quiet(async () => (await listBuiltDocuments()) ?? [], []),
  ]);
  return { slos, guardians, detectors, pipelines, documents };
}

/** What is on the environment and not in the register. */
export async function findOnTenant(plan: PocPlan): Promise<FoundItem[]> {
  return matchFound(plan, await readTenantObjects(), namePatterns());
}
