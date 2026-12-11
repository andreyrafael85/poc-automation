import { approvalBlockers, approve, revoke } from '../prints/capture/approval';
import { LOGS_LAYOUTS } from '../prints/evidence/windows';
import { IDENTITY_KEY, insideZone, LAYOUTS, type Zone } from '../prints/plan/pinTemplates';
import type { LayoutKey, PrintAsset, PrintRecord, ShotSlot } from '../prints/types';
import { AUTO_FALLBACK, AUTO_LAYOUT, contentComplete } from './autoPlan';
import { versionAtLeast } from './lensClient';

/**
 * Deck Screen Auto (2026-12-05): how far a capture goes with no one — the screens the tab approves by itself, and why each
 * other one waits for the SE.
 *
 * A screen is approved here only when every check a person would make is already answered by the capture:
 *   - it landed on the planned app (`landing`);
 *   - the layout's identity label was found in its zone (`identity`) — for Logs that is "ERROR" in the result rows, so a query
 *     that did not run or came back empty never counts;
 *   - its content is complete (at least 2 of 3 of the labels asked for), so an empty or half-loaded screen waits;
 *   - it shows no free text (the log messages), unless the SE chose to show the messages with their sensitive words masked.
 * Then the masks the lens suggested are applied — word by word: IPs, addresses, host names with their port, e-mails, ids,
 * tokens and secrets — and the print is approved with Real proof's own `approve()`, bound to its image and masks. In this tab
 * only, never saved.
 *
 * 0.2.4 (the owner, 2026-12-05: "o mascaramento da tela do log ficou muito grande … mascarando somente palavras chaves que
 * podem ser prejudiciais e IPs, nao a parte inteira"): the whole message column is no longer masked; the SE's option now
 * means "show the messages, with the lens's word masks".
 */

export type WaitReason = 'not-captured' | 'landing' | 'identity' | 'incomplete' | 'free-text' | 'hidden' | 'loading' | 'old-lens' | 'no-data' | 'cropped' | 'not-found';

/**
 * 0.2.8 (the owner's Windows run of the lens 0.2.7: 3 of 9 pictures taken before their charts had loaded, while every label —
 * the panels' titles — was already there): a screen the lens says was still loading when its picture was taken (a loader in
 * view, or no content of its app, at the end of its wait) is never approved alone; it waits for a look.
 */
export const STILL_LOADING_WARNING = 'still_loading';
/** 3.9.14 (lens 0.3.2): the page showed a platform panel with "No data available" — an empty chart beside every label. */
export const NO_DATA_WARNING = 'no_data';
/** 3.9.14 (lens 0.3.3): the page was the platform's "not found" page — a dashboard or document the plan names no longer exists. */
export const NOT_FOUND_WARNING = 'not_found';
/**
 * 3.9.14: the lens did not find where the platform's content starts and cropped the picture at 200 px (the owner's run of
 * 2026-12-11, with the navigation collapsed to its 48 px rail: every screen lost 152 px of content on the left, and the
 * tab approved all 22). Such a picture waits for a look; a 0.3.2 lens reads the rail and no longer writes this warning.
 */
export const CROPPED_WARNING = 'navigation edge not detected; cropped at 200 px';

/**
 * 3.9.8 (the review before the release): the lens's engine waits for a screen to finish loading only since 1.4.2 (the lens
 * 0.2.8). A package from an earlier lens (engine 1.3.0 to 1.4.1 — the 0.2.4 the app 3.9.7 handed out is 1.3.4) may hold a
 * picture taken before its charts were drawn, with every label already there and no warning to say so: such a screen is
 * never approved alone, it waits for a look, and the tab asks for the lens to be updated. Other capture engines (below
 * 1.3.0) keep their own rules.
 */
export const LENS_ENGINE_SINCE = '1.3.0';
export const LOADING_WAIT_ENGINE = '1.4.2';

/** True when the print came from a lens that did not yet wait for the page to finish loading. */
export function fromLensBeforeTheWait(record: Pick<PrintRecord, 'source' | 'companion'>): boolean {
  if (record.source !== 'companion' || record.companion === null) return false;
  const version = record.companion.version;
  return versionAtLeast(version, LENS_ENGINE_SINCE) && !versionAtLeast(version, LOADING_WAIT_ENGINE);
}

export type AutoDecision = { state: 'approved'; masksApplied: number } | { state: 'waiting'; reasons: WaitReason[] };

/** Layouts whose screen carries free text (the log messages): approved with no one only on the SE's option. */
export const FREE_TEXT_LAYOUTS: ReadonlySet<LayoutKey> = LOGS_LAYOUTS;

/**
 * 3.9.8: labels a screen is never approved without, besides the count of labels: on Logs in Patterns, the chart's own legend,
 * which shows only once the chart is drawn (the owner's 3.9.7 run caught it empty). A missing one waits as "incomplete"; it
 * does not make the tab fall back to the query screen (Patterns is there, its chart was slow).
 */
export const REQUIRED_LABELS: Readonly<Partial<Record<LayoutKey, readonly string[]>>> = { 'logs.patterns': ['chart'] };

export interface AutoOptions {
  /** The SE chose to show the log messages with their sensitive words masked, so the Logs screens may be approved too. */
  maskFreeText: boolean;
  /**
   * 0.2.6: the screens the discreet capture kept from the background while the page said it was hidden. Their labels may all
   * be in the page while a chart is not drawn yet, so they wait for a look — the test of the discreet capture.
   */
  hidden?: ReadonlySet<string>;
}

/**
 * The labels of a slot the print shows where its layout expects them: a label counts only when one of its hits lies in the
 * zone of a pin on that label (the identity zone for the identity). A word that also appears elsewhere — a banner, a facet —
 * does not make a screen complete. A label with no zone in the layout counts wherever it was found.
 */
export function labelsInZone(slot: Pick<ShotSlot, 'anchors'>, record: Pick<PrintRecord, 'anchors' | 'layout'>): number {
  const layout = LAYOUTS[record.layout];
  const zonesOf = (key: string): Zone[] => {
    const zones = layout.pins.flatMap((pin) => (pin.anchor !== null && pin.anchor.key === key ? [pin.anchor.zone] : []));
    if (key === IDENTITY_KEY && layout.identity !== null) zones.push(layout.identity.zone);
    return zones;
  };
  let found = 0;
  for (const key of new Set(slot.anchors.map((anchor) => anchor.key))) {
    const zones = zonesOf(key);
    const hits = record.anchors.filter((anchor) => anchor.key === key);
    if (hits.some((hit) => zones.length === 0 || zones.some((zone) => insideZone(hit.rect, zone)))) found += 1;
  }
  return found;
}

/** What the tab decides for one planned screen, before approving anything. */
export function decide(slot: ShotSlot, record: PrintRecord | undefined, options: AutoOptions): AutoDecision {
  if (record === undefined) return { state: 'waiting', reasons: ['not-captured'] };
  const reasons: WaitReason[] = [];
  if (record.source === 'companion' && record.landing !== 'ok') reasons.push('landing');
  if (record.identity === 'none') reasons.push('identity');
  const missingRequired = (REQUIRED_LABELS[record.layout] ?? []).some((key) => !labelsInZone({ anchors: slot.anchors.filter((anchor) => anchor.key === key) }, record));
  if (missingRequired || !contentComplete(labelsInZone(slot, record), new Set(slot.anchors.map((anchor) => anchor.key)).size)) reasons.push('incomplete');
  if (FREE_TEXT_LAYOUTS.has(record.layout) && !options.maskFreeText) reasons.push('free-text');
  if (options.hidden?.has(slot.id) === true) reasons.push('hidden');
  if (record.warnings.includes(STILL_LOADING_WARNING)) reasons.push('loading');
  if (fromLensBeforeTheWait(record)) reasons.push('old-lens');
  if (record.warnings.includes(NO_DATA_WARNING)) reasons.push('no-data');
  if (record.warnings.includes(CROPPED_WARNING)) reasons.push('cropped');
  if (record.warnings.includes(NOT_FOUND_WARNING)) reasons.push('not-found');
  if (reasons.length > 0) return { state: 'waiting', reasons };
  return { state: 'approved', masksApplied: record.maskSuggestions.length };
}

/** The record ready to approve: the lens's suggested masks applied, word by word. */
export function withAutoMasks(record: PrintRecord): PrintRecord {
  if (record.maskSuggestions.length === 0) return record;
  return { ...record, masks: [...record.masks, ...record.maskSuggestions], maskSuggestions: [] };
}

/**
 * The SE turned the Logs option off again: an approved Logs screen loses its approval and waits for the SE again. Its word
 * masks stay (masking more is the safe direction). Any other screen is returned as it is.
 */
export function withoutFreeTextApproval(record: PrintRecord): PrintRecord {
  if (!FREE_TEXT_LAYOUTS.has(record.layout) || record.approval === null) return record;
  return revoke(record);
}

/**
 * The slots to capture again on the screen used instead: on their first screen, landed on the planned app, and yet without
 * their identity or their labels where the layout expects them — the view is not there on this tenant. Never after a lost
 * session or another page (the landing says so), and never twice for a slot (`tried`).
 */
export function fallbackCandidates(slots: readonly ShotSlot[], records: ReadonlyMap<string, PrintRecord>, tried: ReadonlySet<string>): string[] {
  return slots.flatMap((slot) => {
    if (AUTO_FALLBACK[slot.kind] === undefined || slot.layout !== AUTO_LAYOUT[slot.kind] || tried.has(slot.id)) return [];
    const record = records.get(slot.id);
    if (record === undefined || record.source !== 'companion' || record.landing !== 'ok' || record.layout !== slot.layout) return [];
    const missingIdentity = record.identity === 'none';
    const keys = new Set(slot.anchors.map((anchor) => anchor.key));
    return missingIdentity || !contentComplete(labelsInZone(slot, record), keys.size) ? [slot.id] : [];
  });
}

export interface AutoResult {
  assets: Map<string, PrintAsset>;
  /** Per planned slot id. */
  decisions: Map<string, AutoDecision>;
  approved: number;
}

/**
 * Approves every screen that needs no one, in place of the SE's review of each; leaves the others as they are, with their
 * reasons. A screen already approved stays approved (and counts as such).
 */
export async function autoApprove(slots: readonly ShotSlot[], assets: ReadonlyMap<string, PrintAsset>, options: AutoOptions, nowIso?: string): Promise<AutoResult> {
  const next = new Map(assets);
  const bySlot = new Map([...assets.values()].map((asset) => [asset.record.slotId, asset]));
  const decisions = new Map<string, AutoDecision>();
  let approved = 0;
  for (const slot of slots) {
    const asset = bySlot.get(slot.id);
    const decision = decide(slot, asset?.record, options);
    decisions.set(slot.id, decision);
    if (decision.state !== 'approved' || asset === undefined) continue;
    if (asset.record.approval !== null) {
      approved += 1;
      continue;
    }
    const masked = withAutoMasks(asset.record);
    // Real proof's own rule has the last word: a blocker left (other than the checklist, which this tab answers) stops it.
    if (approvalBlockers(masked, true).length > 0) {
      decisions.set(slot.id, { state: 'waiting', reasons: ['identity'] });
      continue;
    }
    next.set(asset.record.id, { ...asset, record: await approve(masked, nowIso) });
    approved += 1;
  }
  return { assets: next, decisions, approved };
}
