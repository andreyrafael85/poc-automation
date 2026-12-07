import JSZip from 'jszip';

import { blobBytes } from '../prints/capture/imageBytes';
import { extractEntry } from '../prints/capture/zipImport';
import { COMPANION_ZIP_RULES, inspectZipDirectory, ZIP_NAME, type ZipRules } from '../prints/capture/zipDirectory';

/**
 * Deck Screen Auto (a test tab, 2026-12-05): the lens's package carries, besides the manifest and the pictures, a
 * `diagnostics.json` (frames, sessions, timings, what it found) that the Real proof import does not allow — its file-name
 * rule is a guard and stays as it is. So the tab takes the diagnostics out first, with the same order of checks as the
 * import: the archive's own directory before any byte is read (the companion's rules plus that one name, capped at
 * 256 KB), then the entry read through `extractEntry`, capped at the size its directory declared. A package without it is
 * handed on untouched; one the directory check refuses too, so the import refuses it with its own reason.
 */

const DIAGNOSTICS = 'diagnostics.json';
export const DIAGNOSTICS_MAX_BYTES = 256 * 1024;

const LENS_ZIP_RULES: ZipRules = {
  ...COMPANION_ZIP_RULES,
  names: new RegExp(`${ZIP_NAME.source}|^${DIAGNOSTICS.replace('.', '\\.')}$`),
  maxBytesFor: (name) => (name === DIAGNOSTICS ? DIAGNOSTICS_MAX_BYTES : (COMPANION_ZIP_RULES.maxBytesFor?.(name) ?? COMPANION_ZIP_RULES.maxEntryBytes)),
};

export interface LensPackage {
  /** What the Real proof import reads. */
  zip: Blob;
  /** The lens's diagnostics, as data (never rendered as markup); null when the package had none. */
  diagnostics: unknown;
  /**
   * The address each screen was captured from (the manifest's `requestedUrl`, by shot id) — 0.2.4: the tab reads a screen on
   * the layout of what was really opened (Logs in Patterns, or its query screen). Data only, never followed.
   */
  requested: Readonly<Record<string, string>>;
  /** 0.2.6: what a discreet capture did (from the diagnostics), or null for a capture with the window in front. */
  discreet: DiscreetSummary | null;
}

/** Why a picture of the discreet capture was taken again with the window in front. */
export type DiscreetReason = 'timeout' | 'blank' | 'stale' | 'check-differs' | 'gave-up';
const DISCREET_REASONS: readonly DiscreetReason[] = ['timeout', 'blank', 'stale', 'check-differs', 'gave-up'];
/** 0.2.7: where the lens's window worked in the background (the first place, tried in this order, that painted). */
export type DiscreetPlacement = 'behind' | 'edge' | 'small' | 'minimized';
const PLACEMENTS: readonly DiscreetPlacement[] = ['behind', 'edge', 'small', 'minimized'];

/**
 * 0.2.6 (a test of the lens): the discreet capture's own account — how many pictures were kept from the background and how
 * many were taken again in front (and why), the comparison of one screen in the background and in front, and the screens
 * kept from the background while the page said it was hidden (those wait for a look in the tab, never approved alone).
 */
export interface DiscreetSummary {
  windowAtStart: string | null;
  background: number;
  front: number;
  reasons: Partial<Record<DiscreetReason, number>>;
  check: { id: string; diffPct: number | null; same: boolean | null } | null;
  hidden: string[];
  /** 0.2.7: where the window worked in the background; null for a 0.2.6 lens or when no place painted. */
  placement: DiscreetPlacement | null;
  /** 0.2.7: the screen from which the rest was taken in front, after a background picture took too long. */
  gaveUpAt: string | null;
}

const MAX_SHOTS_SUMMARY = 64;
const count = (value: unknown): number => (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_SHOTS_SUMMARY ? value : 0);
const SHOT_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** The discreet summary of a package's diagnostics, every field checked (the diagnostics are data from outside the app). */
export function discreetOf(diagnostics: unknown): DiscreetSummary | null {
  if (!isRecord(diagnostics) || diagnostics.mode !== 'discreet' || !isRecord(diagnostics.discreet)) return null;
  const d = diagnostics.discreet;
  const reasons: Partial<Record<DiscreetReason, number>> = {};
  if (isRecord(d.reasons)) for (const reason of DISCREET_REASONS) if (count(d.reasons[reason]) > 0) reasons[reason] = count(d.reasons[reason]);
  const check =
    isRecord(d.check) && typeof d.check.id === 'string' && SHOT_ID.test(d.check.id)
      ? {
          id: d.check.id,
          diffPct: typeof d.check.diffPct === 'number' && Number.isFinite(d.check.diffPct) && d.check.diffPct >= 0 && d.check.diffPct <= 100 ? d.check.diffPct : null,
          same: typeof d.check.same === 'boolean' ? d.check.same : null,
        }
      : null;
  const hidden = Array.isArray(d.hidden) ? d.hidden.filter((id): id is string => typeof id === 'string' && SHOT_ID.test(id)).slice(0, MAX_SHOTS_SUMMARY) : [];
  const placement = PLACEMENTS.find((place) => place === d.placement) ?? null;
  const gaveUpAt = isRecord(d.gaveUp) && typeof d.gaveUp.at === 'string' && SHOT_ID.test(d.gaveUp.at) ? d.gaveUp.at : null;
  return {
    windowAtStart: typeof d.windowAtStart === 'string' && /^[a-z]{1,16}$/.test(d.windowAtStart) ? d.windowAtStart : null,
    background: count(d.background),
    front: count(d.front),
    reasons,
    check,
    hidden,
    placement,
    gaveUpAt,
  };
}

const MANIFEST = 'manifest.json';
const MAX_SHOTS = 64;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function requestedOf(manifest: unknown): Record<string, string> {
  const out = Object.create(null) as Record<string, string>;
  const shots = isRecord(manifest) && Array.isArray(manifest.shots) ? manifest.shots.slice(0, MAX_SHOTS) : [];
  for (const shot of shots) {
    if (!isRecord(shot) || typeof shot.id !== 'string' || typeof shot.requestedUrl !== 'string') continue;
    if (shot.id.length > 64 || shot.requestedUrl.length > 4096) continue;
    out[shot.id] = shot.requestedUrl;
  }
  return out;
}

export async function withoutLensExtras(file: Blob): Promise<LensPackage> {
  const bytes = await blobBytes(file);
  const inspection = inspectZipDirectory(bytes, LENS_ZIP_RULES);
  if (!inspection.ok) return { zip: file, diagnostics: null, requested: {}, discreet: null };
  const diagnosticsEntry = inspection.entries.find((item) => item.name === DIAGNOSTICS);
  const manifestEntry = inspection.entries.find((item) => item.name === MANIFEST);
  if (diagnosticsEntry === undefined && manifestEntry === undefined) return { zip: file, diagnostics: null, requested: {}, discreet: null };
  const zip = await JSZip.loadAsync(bytes);
  const readJson = async (entry: (typeof inspection.entries)[number]): Promise<unknown> => {
    try {
      return JSON.parse(new TextDecoder().decode(await extractEntry(zip, entry))) as unknown;
    } catch {
      return null;
    }
  };
  const requested = manifestEntry === undefined ? {} : requestedOf(await readJson(manifestEntry));
  if (diagnosticsEntry === undefined) return { zip: file, diagnostics: null, requested, discreet: null };
  const diagnostics = await readJson(diagnosticsEntry);
  zip.remove(DIAGNOSTICS);
  const out = await zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType: 'application/zip' });
  return { zip: out, diagnostics, requested, discreet: discreetOf(diagnostics) };
}
