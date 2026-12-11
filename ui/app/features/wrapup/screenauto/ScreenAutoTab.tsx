import JSZip from 'jszip';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { Chip, MessageContainer, ProgressBar } from '@dynatrace/strato-components/content';
import { Heading, Paragraph, Text } from '@dynatrace/strato-components/typography';

import { Stack } from '../../../engine';
import { useTranslation } from '../../../i18n/useTranslation';
import { DECK_PRINT_CSS, fileSlug } from '../deckFiles';
import { useExportProfile } from '../exportProfile';
import { readCompanionZip } from '../prints/capture/zipImport';
import { buildShotPlan, NO_OVERRIDES } from '../prints/plan/planner';
import { usePlannerInputs } from '../prints/plan/usePlannerInputs';
import type { LinkCheck, PrintAsset, PrintRecord } from '../prints/types';
import { PrintDeckPanel } from '../prints/ui/PrintDeckPanel';
import { isDeckPrint, titleOf, useApprovals, useBlobSaver } from '../prints/ui/shared';
import { usePrintDeckIdentity } from '../prints/ui/usePrintDeckIdentity';
import { usePrintDeckModel } from '../prints/ui/usePrintDeckModel';
import { useDeckExtras } from '../prints/ui/useDeckExtras';
import { factsOfSpec, findingsSection } from '../intelligence/findings';
import { useIntelligenceFindings } from '../intelligence/useIntelligenceFindings';
import { autoApprove, decide, fallbackCandidates, labelsInZone, withoutFreeTextApproval, type AutoDecision, type WaitReason } from './autoApprove';
import { autoOverrides, autoSlots, contentComplete, fallbackFromCapture, sealOf, shotListJson, toShotList, withAutoScreens } from './autoPlan';
import { LENS_BUNDLE_BINARY, LENS_BUNDLE_FILES, LENS_BUNDLE_VERSION } from './lensBundle.generated';
import { CANCEL_SINCE, defaultMode, DISCREET_DEFAULT_SINCE, DISCREET_SINCE, findLens, versionAtLeast, type CaptureMode, type LensFound } from './lensClient';
import { withoutLensExtras, type DiscreetPlacement, type DiscreetReason, type DiscreetSummary } from './lensPackage';
import { cancelRun, rememberPackage, runInFlight, sessionPackages, startRun, takeFailure, watchRun, type RunListener, type RunView } from './lensSession';
import './screenAuto.css';

/**
 * Report SE → "Deck Screen Auto" (a test tab, 2026-12-05): a deck of real Dynatrace screens with no screenshot taken by hand.
 *
 * 1 · the plan — the same planner as Real proof, every address included (an unchecked one is checked by capturing it);
 * 2 · the capture — the plan goes out to a capture engine (a download, or a `pvs-screenauto:plan` message on this window) and
 *     a capture package (`pvs.capture.manifest.v1` + JPEGs) comes back (a file, or a `pvs-screenauto:package` message), read
 *     by the same import as Real proof, with every guard of it (this tenant only, the customer tenants refused, the
 *     addresses on the allowlist, the hashes);
 * 3 · the checks — landing, the entity's name found on screen, the labels found, the screen's numbers against the DQL;
 * 4 · the deck — the Real proof deck writer, untouched.
 *
 * Isolated on purpose (the owner: "não podemos impactar o app hoje e provas reais"): its prints live in this component's
 * memory only — never `usePrintStore`, never the Document Service.
 *
 * Fase 1 (2026-12-05): when the PoC Automation Lens is in this browser, "Capture with the lens" sends the plan to it and the
 * package comes back on the same connection (`lensClient.ts`): no plan file, no ZIP to carry, and plan, capture and evidence
 * share one moment. The SE may approve, in one click, the screens with no blocker left (`approve()` as Real proof uses it);
 * those approvals live in this tab only, are not saved and never reach Real proof. The manual path stays as the fallback.
 */

const NO_CHECKS: readonly LinkCheck[] = [];

/** How often the tab looks for the lens again while it is not installed. */
const LENS_LOOK_AGAIN_MS = 5_000;

/** A message on this window from the capture engine (the lens, later) — only from this window itself. */
interface PackageMessage {
  type: 'pvs-screenauto:package';
  zip: ArrayBuffer;
}

const isPackageMessage = (data: unknown): data is PackageMessage =>
  typeof data === 'object' && data !== null && (data as { type?: unknown }).type === 'pvs-screenauto:package' && (data as { zip?: unknown }).zip instanceof ArrayBuffer;

type ImportState = { phase: 'waiting' } | { phase: 'reading' } | { phase: 'refused'; reason: string } | { phase: 'done'; captured: number };

type LensState = { phase: 'checking' } | { phase: 'none' } | { phase: 'ready'; lens: LensFound };

type CaptureState = { phase: 'idle' } | RunView | { phase: 'failed'; reason: string };

/** Why the discreet capture took a picture again in front, in words (0.2.6). */
const DISCREET_REASON_KEY: Record<DiscreetReason, 'sa.discreet.reason.timeout' | 'sa.discreet.reason.blank' | 'sa.discreet.reason.stale' | 'sa.discreet.reason.checkDiffers' | 'sa.discreet.reason.gaveUp'> = {
  timeout: 'sa.discreet.reason.timeout',
  blank: 'sa.discreet.reason.blank',
  stale: 'sa.discreet.reason.stale',
  'check-differs': 'sa.discreet.reason.checkDiffers',
  'gave-up': 'sa.discreet.reason.gaveUp',
};
const PLACE_KEY: Record<DiscreetPlacement, 'sa.discreet.place.behind' | 'sa.discreet.place.edge' | 'sa.discreet.place.small' | 'sa.discreet.place.minimized'> = {
  behind: 'sa.discreet.place.behind',
  edge: 'sa.discreet.place.edge',
  small: 'sa.discreet.place.small',
  minimized: 'sa.discreet.place.minimized',
};

/** What the lens said, in words. */
const REFUSAL_KEY = {
  refused: 'sa.lens.refused.consent',
  busy: 'sa.lens.refused.busy',
  disconnected: 'sa.lens.refused.disconnected',
  'no-runtime': 'sa.lens.refused.noRuntime',
  error: 'sa.lens.refused.error',
  cancelled: 'sa.lens.refused.cancelled',
} as const;

/** A screen's outcome as the lens reports it while it works, in words (any other code is shown as it came). */
const STATUS_KEY = { ok: 'sa.lens.status.ok', error: 'sa.lens.status.error', session_lost: 'sa.lens.status.sessionLost', unexpected_page: 'sa.lens.status.unexpectedPage' } as const;

/** The environments the lens can be reached from and may open (its manifest: `https://*.apps.dynatrace.com/*`). */
/**
 * 3.9.10 (the owner asked for Firefox): the lens cannot run there — Firefox implements neither the `debugger` API the lens
 * captures with (Chrome DevTools Protocol) nor `externally_connectable`, the channel this page talks to the lens through
 * (MDN, read on 2026-12-08). Firefox users are pointed to Chrome or Edge, or to the manual tab, instead of an install that
 * cannot work.
 */
export const isFirefox = (agent: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean => /\bFirefox\//.test(agent) && !/\bSeamonkey\//.test(agent);

const lensReachesThisPage = (): boolean => /\.apps\.dynatrace\.com$/.test(window.location.hostname) || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

/** Why a screen waits for the SE, in words. */
const WHY_KEY: Record<WaitReason, 'sa.why.notCaptured' | 'sa.why.landing' | 'sa.why.identity' | 'sa.why.incomplete' | 'sa.why.freeText' | 'sa.why.hidden' | 'sa.why.loading' | 'sa.why.oldLens' | 'sa.why.noData' | 'sa.why.cropped' | 'sa.why.notFound'> = {
  'not-captured': 'sa.why.notCaptured',
  landing: 'sa.why.landing',
  identity: 'sa.why.identity',
  incomplete: 'sa.why.incomplete',
  'free-text': 'sa.why.freeText',
  hidden: 'sa.why.hidden',
  loading: 'sa.why.loading',
  'old-lens': 'sa.why.oldLens',
  'no-data': 'sa.why.noData',
  'not-found': 'sa.why.notFound',
  cropped: 'sa.why.cropped',
};

/** A row's approval: approved (bound to its image and masks), ready (every check answered, not approved yet) or waiting. */
type RowApproval = { state: 'approved'; masks: number } | { state: 'ready' } | { state: 'waiting'; reasons: WaitReason[] };

const rowApproval = (record: PrintRecord | undefined, decision: AutoDecision): RowApproval =>
  record !== undefined && record.approval !== null ? { state: 'approved', masks: record.masks.length } : decision.state === 'approved' ? { state: 'ready' } : { state: 'waiting', reasons: decision.reasons };

/** A file-name stamp for the package: the moment, to the second, in UTC. */
const packageStamp = (): string => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

export const ScreenAutoTab = () => {
  const translation = useTranslation();
  const { t, locale } = translation;
  const profile = useExportProfile();
  const identity = usePrintDeckIdentity();

  const inputs = usePlannerInputs(null);
  const basePlan = useMemo(() => buildShotPlan(inputs, NO_CHECKS, NO_OVERRIDES), [inputs]);
  const overrides = useMemo(() => autoOverrides(basePlan), [basePlan]);
  // Logs in its Patterns view through the Logs app's intent (or, on a tenant without it, its query screen), and the screens
  // the platform changed on layouts of their own (this tab's plan only).
  const rawPlan = useMemo(() => buildShotPlan(inputs, NO_CHECKS, overrides), [inputs, overrides]);
  const [fallback, setFallback] = useState<ReadonlySet<string>>(new Set());
  const plan = useMemo(() => withAutoScreens(rawPlan, fallback), [rawPlan, fallback]);
  const slots = useMemo(() => autoSlots(plan), [plan]);
  const shotList = useMemo(() => toShotList(plan, locale), [plan, locale]);

  const [assets, setAssets] = useState<ReadonlyMap<string, PrintAsset>>(new Map());
  // The last package read (from the lens or a file), as it came: the SE can hand it over when a screen waits (3.9.8).
  const [lastPackage, setLastPackage] = useState<Blob | null>(null);
  const [importState, setImportState] = useState<ImportState>({ phase: 'waiting' });
  // 3.9.14 (lens 0.3.3): the package was captured from another plan than the one on this tab (a plan file kept from days before).
  const [otherPlan, setOtherPlan] = useState(false);
  const records = useMemo(() => [...assets.values()].map((asset) => asset.record), [assets]);
  const bySlot = useMemo(() => new Map(records.map((record) => [record.slotId, record])), [records]);
  const approvals = useApprovals(records);
  // 3.9.14 (the TIP skill absorbed): the criteria and the time to close beyond the screens, and the findings the SE asked for.
  const deckExtras = useDeckExtras();
  const [keptFindings, setKeptFindings] = useState<ReturnType<typeof findingsSection>>(null);
  const extras = useMemo(() => ({ ...deckExtras, findings: keptFindings }), [deckExtras, keptFindings]);
  const model = usePrintDeckModel({ plan, assets, approvals, profile, identity, translation, extras });
  const facts = useMemo(() => factsOfSpec(model.spec), [model.spec]);
  const intelligence = useIntelligenceFindings({ facts, locale, profile });
  const findingsWords = useMemo(
    () => ({ title: t('tw.intel.title'), subtitle: t('tw.intel.subtitle'), line: (finding: { text: string; label: string; value: string }) => t('tw.intel.line', { text: finding.text, label: finding.label, value: finding.value }), mark: t('tw.intel.mark') }),
    [t],
  );
  const keptKey = intelligence.kept.map((finding) => `${finding.factId}|${finding.text}`).join('\n');
  useEffect(() => {
    setKeptFindings(findingsSection(intelligence.kept, findingsWords));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the kept findings are compared by their key, not by identity
  }, [keptKey, findingsWords]);
  const save = useBlobSaver();

  const [lensState, setLensState] = useState<LensState>({ phase: 'checking' });
  const [capture, setCapture] = useState<CaptureState>({ phase: 'idle' });
  const [picked, setPicked] = useState<string>('');
  const [approvedHere, setApprovedHere] = useState<number | null>(null);
  // "No one needed": approve, as soon as the package is read, the screens every check already answers (on by default here).
  const [autoOn, setAutoOn] = useState(true);
  const [maskFreeText, setMaskFreeText] = useState(false);
  // How the lens captures: in the background (the tab's choice for a lens that waits for each screen, 0.2.8 or later) or
  // with its window in front. The person's own choice wins; an older lens captures in front.
  const [chosenMode, setCaptureMode] = useState<CaptureMode | null>(null);
  const captureMode: CaptureMode = chosenMode ?? (lensState.phase === 'ready' ? defaultMode(lensState.lens.version) : 'live');
  // What the import said about the screens that did not come back whole (a lost session, another page, a broken file).
  const [problems, setProblems] = useState<readonly string[]>([]);
  // What the last discreet capture did, and the screens it kept from the background while the page was hidden (they wait).
  const [discreet, setDiscreet] = useState<DiscreetSummary | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const autoRef = useRef({ autoOn, maskFreeText });
  autoRef.current = { autoOn, maskFreeText };
  useEffect(() => {
    let alive = true;
    void findLens().then((lens) => {
      if (alive) setLensState(lens === null ? { phase: 'none' } : { phase: 'ready', lens });
    });
    return () => {
      alive = false;
    };
  }, []);

  // Not installed yet: look again every few seconds, so the tab finds the lens once the SE has loaded it.
  useEffect(() => {
    if (lensState.phase !== 'none') return undefined;
    const timer = setInterval(() => {
      void findLens().then((lens) => {
        if (lens !== null) setLensState({ phase: 'ready', lens });
      });
    }, LENS_LOOK_AGAIN_MS);
    return () => clearInterval(timer);
  }, [lensState.phase]);

  // Back on this page (the lens updated, reloaded or removed meanwhile): look again, unless a capture is in flight.
  useEffect(() => {
    if (lensState.phase === 'checking') return undefined;
    const look = () => {
      if (document.visibilityState !== 'visible' || runInFlight() !== null) return;
      void findLens().then((lens) => {
        if (runInFlight() !== null) return;
        setLensState((previous) => {
          if (lens === null) return previous.phase === 'ready' ? { phase: 'none' } : previous;
          return previous.phase === 'ready' && previous.lens.id === lens.id && previous.lens.version === lens.version ? previous : { phase: 'ready', lens };
        });
      });
    };
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
    return () => {
      window.removeEventListener('focus', look);
      document.removeEventListener('visibilitychange', look);
    };
  }, [lensState.phase]);

  // The app carries the lens: the SE downloads it from here, with nothing to look for (a page cannot install an extension).
  const downloadLens = useCallback(async () => {
    const zip = new JSZip();
    for (const [name, text] of Object.entries(LENS_BUNDLE_FILES)) zip.file(name, text, { createFolders: false });
    for (const [name, data] of Object.entries(LENS_BUNDLE_BINARY)) zip.file(name, data, { base64: true, createFolders: false });
    save(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `pvs-lens-${LENS_BUNDLE_VERSION}.zip`);
  }, [save]);

  // The plan, offered to a capture engine listening on this window (the lens, later), once it is read.
  useEffect(() => {
    if (inputs.loading || shotList.shots.length === 0) return;
    window.postMessage({ type: 'pvs-screenauto:plan', shotList }, window.location.origin);
  }, [inputs.loading, shotList]);

  const latestRawPlan = useRef(rawPlan);
  latestRawPlan.current = rawPlan;
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;
  // The slots already captured again on the screen used instead (once per slot), and those waiting for that capture.
  const triedFallback = useRef(new Set<string>());
  const [pendingFallback, setPendingFallback] = useState<readonly string[]>([]);
  // The slots this tab really captured again (the notice speaks of those only, never of a package that came that way).
  const [retried, setRetried] = useState<ReadonlySet<string>>(new Set());
  const latestAssets = useRef(assets);
  latestAssets.current = assets;
  // `merge`: a package of some screens only ("capture this one") replaces those screens and keeps the others as they are.
  // `fromLens`: the package came from the lens just now, so a screen not there on this tenant can be captured again by itself.
  // `remember`: keep it for when this tab is opened again (the lens's own packages are kept where the capture runs).
  const importPackage = useCallback(
    async (file: Blob, merge = false, fromLens = false, remember = true) => {
      setImportState({ phase: 'reading' });
      try {
        setLastPackage(file);
        // The lens's own diagnostics leave the package first: the import's file-name rule stays as it is.
        const { zip, requested, discreet: discreetRun } = await withoutLensExtras(file);
        // A screen is read on the layout of the address the lens really opened (Logs in Patterns, or its query screen).
        const onFallback = fallbackFromCapture(latestRawPlan.current, fallbackRef.current, requested);
        fallbackRef.current = onFallback;
        setFallback(onFallback);
        const current = withAutoScreens(latestRawPlan.current, onFallback);
        const result = await readCompanionZip(zip, { plan: current, tenantHost: current.tenantHost, existing: new Map(), t });
        if (result.refused !== null) {
          setProblems([]);
          setImportState({ phase: 'refused', reason: t(result.refused.reason, result.refused.params) });
          return;
        }
        if (remember) rememberPackage({ zip: file, merge });
        setProblems(result.report.problems);
        setOtherPlan(result.report.planIdMatch === false);
        // Only prints bound to a planned screen; an orphan has no slot to stand in.
        const orphans = new Set(result.orphanIds);
        const bound = result.assets.filter((asset) => !orphans.has(asset.record.id));
        const arrived = new Set(bound.map((asset) => asset.record.slotId));
        const kept = merge ? [...latestAssets.current.values()].filter((asset) => !arrived.has(asset.record.slotId)) : [];
        let next = new Map([...kept, ...bound].map((asset) => [asset.record.id, asset]));
        // 0.2.6: a screen kept from the background while its page was hidden waits for a look; one captured again replaces it.
        const stillHidden = merge ? [...hiddenRef.current].filter((id) => !arrived.has(id)) : [];
        const nextHidden = new Set([...stillHidden, ...(discreetRun?.hidden ?? [])]);
        hiddenRef.current = nextHidden;
        setHidden(nextHidden);
        if (discreetRun !== null || !merge) setDiscreet(discreetRun);
        if (autoRef.current.autoOn) {
          const auto = await autoApprove(autoSlots(current), next, { maskFreeText: autoRef.current.maskFreeText, hidden: nextHidden });
          next = auto.assets;
          setApprovedHere(auto.approved);
        }
        setAssets(next);
        setImportState({ phase: 'done', captured: next.size });
        // The Patterns view not there (landed on Logs, yet no pattern table): capture that screen again on the query screen.
        const retry = fromLens ? fallbackCandidates(autoSlots(current), new Map([...next.values()].map((asset) => [asset.record.slotId, asset.record])), triedFallback.current) : [];
        if (retry.length > 0) {
          for (const id of retry) triedFallback.current.add(id);
          setRetried(new Set(triedFallback.current));
          const withRetry = new Set([...onFallback, ...retry]);
          fallbackRef.current = withRetry;
          setFallback(withRetry);
          setPendingFallback(retry);
        }
      } catch (error) {
        setImportState({ phase: 'refused', reason: error instanceof Error ? error.message : String(error) });
      }
    },
    [t],
  );

  // Imports run one after the other, in the order the packages came.
  const importQueue = useRef<Promise<void>>(Promise.resolve());
  const queueImport = useCallback(
    (file: Blob, merge: boolean, fromLens: boolean, remember: boolean) => {
      importQueue.current = importQueue.current.then(() => importPackage(file, merge, fromLens, remember));
    },
    [importPackage],
  );
  const queueRef = useRef(queueImport);
  queueRef.current = queueImport;
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin || !isPackageMessage(event.data)) return;
      queueRef.current(new Blob([event.data.zip], { type: 'application/zip' }), false, false, true);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // What the capture tells this tab while it is open; the capture itself lives outside it (`lensSession`), so leaving the tab
  // does not lose it.
  const runListener = useMemo<RunListener>(
    () => ({
      onView: (view) => setCapture(view),
      onPackage: (pkg) => {
        setCapture({ phase: 'idle' });
        queueRef.current(pkg.zip, pkg.merge, true, false);
      },
      onFailure: (reason) => setCapture({ phase: 'failed', reason }),
    }),
    [],
  );
  const stopWatching = useRef<() => void>(() => undefined);
  useEffect(() => () => stopWatching.current(), []);

  // Opened again in the same page session: the screens already read come back (the packages, read again), and a capture
  // still in flight shows its progress here. Once, as soon as the plan is read — the packages bind to its screens.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || inputs.loading) return;
    restored.current = true;
    for (const pkg of [...sessionPackages()]) queueRef.current(pkg.zip, pkg.merge, false, false);
    const view = runInFlight();
    if (view !== null) {
      setCapture(view);
      stopWatching.current = watchRun(runListener);
    } else {
      const reason = takeFailure();
      if (reason !== null) setCapture({ phase: 'failed', reason });
    }
  }, [inputs.loading, runListener]);

  const captureNow = useCallback(
    (only?: readonly string[]) => {
      if (lensState.phase !== 'ready' || runInFlight() !== null) return;
      setApprovedHere(null);
      setCapture({ phase: 'consent' });
      // The mode goes only to a lens that knows it (0.2.6 or later); an older one captures in front.
      const mode = versionAtLeast(lensState.lens.version, DISCREET_SINCE) ? captureMode : undefined;
      startRun(lensState.lens, shotList, { ...(only !== undefined ? { only } : {}), locale, ...(mode !== undefined ? { mode } : {}) }, runListener);
      stopWatching.current = watchRun(runListener);
    },
    [lensState, shotList, locale, captureMode, runListener],
  );

  // The screen used instead, captured as soon as the plan carries its address (the lens may ask for permission again).
  useEffect(() => {
    if (pendingFallback.length === 0 || capture.phase !== 'idle' || lensState.phase !== 'ready') return;
    const ids = pendingFallback;
    setPendingFallback([]);
    captureNow(ids);
  }, [pendingFallback, capture.phase, lensState.phase, captureNow]);

  // The same approval on the SE's click (with "approve on its own" off, or after changing the Logs option): every screen whose
  // checks are all answered, the suggested masks applied — in this tab only.
  const approveConfirmed = useCallback(
    async (options: { maskFreeText: boolean } = { maskFreeText }) => {
      const auto = await autoApprove(slots, assets, { ...options, hidden });
      setAssets(auto.assets);
      setApprovedHere(auto.approved);
    },
    [assets, slots, maskFreeText, hidden],
  );

  const slotTitle = (id: string) => {
    const slot = slots.find((item) => item.id === id);
    return slot === undefined ? id : titleOf(slot, t);
  };

  const fileInput = useRef<HTMLInputElement | null>(null);
  const downloadPlan = () => {
    const name = `pvs-screen-auto-${fileSlug(identity.customer.trim() || 'poc')}-${plan.planId}.json`;
    save(new Blob([shotListJson(shotList)], { type: 'application/json' }), name);
  };

  const rows = slots.map((slot) => {
    const record: PrintRecord | undefined = bySlot.get(slot.id);
    const seal = record === undefined ? null : sealOf(record, model.bundle[slot.id] ?? null);
    // A label counts where its layout expects it (a word found in a banner does not make the screen complete).
    const labelsTotal = new Set(slot.anchors.map((anchor) => anchor.key)).size;
    const labelsFound = record === undefined ? 0 : labelsInZone(slot, record);
    // The SE deck holds every usable print (an unconfirmed one carries its mark); the customer deck waits for approvals.
    const inDeck = record !== undefined && isDeckPrint(record);
    const complete = record !== undefined && contentComplete(labelsFound, labelsTotal);
    const approval = rowApproval(record, decide(slot, record, { maskFreeText, hidden }));
    return { slot, record, seal, labelsTotal, labelsFound, inDeck, complete, approval };
  });
  const inDeck = rows.filter((row) => row.inDeck).length;
  const fellBack = [...fallback].filter((id) => retried.has(id));
  const confirmed = rows.filter((row) => row.record?.identity === 'anchor').length;
  const incomplete = rows.filter((row) => row.record !== undefined && !row.complete).length;
  const sealed = rows.filter((row) => row.seal?.state === 'match').length;
  const approvedRows = rows.filter((row) => row.approval.state === 'approved').length;
  const waitingRows = rows.filter((row) => row.approval.state === 'waiting').length;
  const approvalText = (approval: RowApproval) =>
    approval.state === 'approved'
      ? t('sa.ap.approved', { masks: String(approval.masks) })
      : approval.state === 'ready'
        ? t('sa.ap.ready')
        : t('sa.ap.waiting', { why: approval.reasons.map((reason) => t(WHY_KEY[reason])).join(' · ') });

  return (
    <Stack gap="section" className="pvs-sa" data-testid="sa-tab">
      {/* Printing isolates the deck's slides, as in Real proof (3.9.8: it printed the whole page). */}
      <style>{DECK_PRINT_CSS}</style>
      <Stack gap="tight">
        <Heading level={4} as="h2">
          {t('sa.title')}
        </Heading>
        <Paragraph className="pvs-prose">{t('sa.lead')}</Paragraph>
        <MessageContainer variant="neutral">
          <MessageContainer.Description>{t('sa.isolated')}</MessageContainer.Description>
        </MessageContainer>
      </Stack>

      <section className="pvs-sa__step" aria-labelledby="sa-capture-h" data-testid="sa-capture" data-phase={importState.phase}>
        <Heading level={5} as="h3" id="sa-capture-h">
          {t('sa.step.capture')}
        </Heading>
        <Paragraph className="pvs-prose">{t('sa.capture.body')}</Paragraph>
        <label className="pvs-sa__pick">
          <input type="checkbox" checked={autoOn} onChange={(event) => setAutoOn(event.target.checked)} data-testid="sa-auto" />
          <span>{t('sa.auto.on')}</span>
        </label>
        <div data-testid="sa-lens" data-lens={lensState.phase}>
          {lensState.phase === 'checking' ? (
            <Text>{t('sa.lens.checking')}</Text>
          ) : lensState.phase === 'none' && isFirefox() ? (
            <MessageContainer variant="neutral" data-testid="sa-lens-firefox">
              <MessageContainer.Title>{t('sa.lens.firefox.title')}</MessageContainer.Title>
              <MessageContainer.Description>{t('sa.lens.firefox.body')}</MessageContainer.Description>
            </MessageContainer>
          ) : lensState.phase === 'none' && !lensReachesThisPage() ? (
            <Text data-testid="sa-lens-unsupported">{t('sa.lens.unsupportedHost')}</Text>
          ) : lensState.phase === 'none' ? (
            <Stack gap="tight" data-testid="sa-install">
              <Text>{t('sa.lens.none')}</Text>
              <ol className="pvs-sa__plan pvs-sa__steps">
                <li>
                  <Button variant="emphasized" onClick={() => void downloadLens()} data-testid="sa-lens-download">
                    {t('sa.install.download', { version: LENS_BUNDLE_VERSION })}
                  </Button>
                  <span>{t('sa.install.unzip')}</span>
                </li>
                <li>{t('sa.install.load')}</li>
                <li>{t('sa.install.back')}</li>
              </ol>
            </Stack>
          ) : (
            <Stack gap="tight">
              <Text>{t('sa.lens.found', { version: lensState.lens.version })}</Text>
              {/* A lens before 0.2.8 does not wait for a screen to load: the update is needed. A 0.2.8 or 0.2.9 works as it is:
                  the newer one is offered, in a neutral note. */}
              {!versionAtLeast(lensState.lens.version, LENS_BUNDLE_VERSION) && (
                <MessageContainer variant={versionAtLeast(lensState.lens.version, DISCREET_DEFAULT_SINCE) ? 'neutral' : 'warning'} data-testid="sa-lens-update" data-needed={versionAtLeast(lensState.lens.version, DISCREET_DEFAULT_SINCE) ? 'no' : 'yes'}>
                  <MessageContainer.Title>{t('sa.install.update', { version: LENS_BUNDLE_VERSION, found: lensState.lens.version })}</MessageContainer.Title>
                  <MessageContainer.Description>
                    {t(versionAtLeast(lensState.lens.version, DISCREET_DEFAULT_SINCE) ? 'sa.install.updateOptional' : 'sa.install.updateNeeded')} {t('sa.install.updateHow')}
                  </MessageContainer.Description>
                  <MessageContainer.Actions>
                    <Button variant="default" onClick={() => void downloadLens()} data-testid="sa-lens-update-download">
                      {t('sa.install.download', { version: LENS_BUNDLE_VERSION })}
                    </Button>
                  </MessageContainer.Actions>
                </MessageContainer>
              )}
              <fieldset className="pvs-sa__mode" data-testid="sa-mode">
                <legend>{t('sa.mode.title')}</legend>
                <label className="pvs-sa__pick">
                  <input type="radio" name="sa-mode" checked={captureMode === 'live'} onChange={() => setCaptureMode('live')} data-testid="sa-mode-live" />
                  <span>{t('sa.mode.live')}</span>
                </label>
                <label className="pvs-sa__pick">
                  <input
                    type="radio"
                    name="sa-mode"
                    checked={captureMode === 'discreet'}
                    disabled={!versionAtLeast(lensState.lens.version, DISCREET_SINCE)}
                    onChange={() => setCaptureMode('discreet')}
                    data-testid="sa-mode-discreet"
                  />
                  <span>{t('sa.mode.discreet')}</span>
                </label>
                <Text className="pvs-caption">
                  {versionAtLeast(lensState.lens.version, DISCREET_SINCE) ? t(captureMode === 'discreet' ? 'sa.mode.discreet.how' : 'sa.mode.live.how') : t('sa.mode.needs', { version: DISCREET_SINCE })}
                </Text>
              </fieldset>
              <div className="pvs-sa__actions">
                <Button variant="accent" color="primary" disabled={capture.phase === 'consent' || capture.phase === 'running' || slots.length === 0} onClick={() => captureNow()} data-testid="sa-lens-capture">
                  {t('sa.lens.go', { n: String(slots.length) })}
                </Button>
                <label className="pvs-sa__pick">
                  <span>{t('sa.lens.pick')}</span>
                  <select value={picked} onChange={(event) => setPicked(event.target.value)} data-testid="sa-lens-pick">
                    <option value="">—</option>
                    {slots.map((slot) => (
                      <option key={slot.id} value={slot.id}>
                        {titleOf(slot, t)}
                      </option>
                    ))}
                  </select>
                </label>
                <Button variant="default" disabled={picked === '' || capture.phase === 'consent' || capture.phase === 'running'} onClick={() => captureNow([picked])} data-testid="sa-lens-one">
                  {t('sa.lens.single')}
                </Button>
              </div>
            </Stack>
          )}
          {capture.phase === 'consent' && <Text data-testid="sa-lens-status">{t('sa.lens.consent')}</Text>}
          {/* Only while the lens captures: before that the person answers (or closes) the lens's own permission window. */}
          {capture.phase === 'running' && lensState.phase === 'ready' && versionAtLeast(lensState.lens.version, CANCEL_SINCE) && (
            <div className="pvs-sa__actions">
              <Button variant="default" onClick={() => cancelRun()} data-testid="sa-lens-stop">
                {t('sa.lens.stop')}
              </Button>
              <Text className="pvs-caption">{t('sa.lens.stopHint')}</Text>
            </div>
          )}
          {capture.phase === 'running' && (
            <Stack gap="tight" data-testid="sa-lens-status" data-mode={capture.mode ?? 'live'}>
              {/* 0.2.6: the panel the SE watches while the lens works — in the discreet capture, the only thing on screen. */}
              <ProgressBar
                value={capture.rows.length}
                max={Math.max(1, capture.total)}
                aria-label={t('sa.lens.progress')}
                aria-valuetext={t('sa.lens.running', { n: String(capture.rows.length), total: String(capture.total) })}
              />
              <Text>
                {t(capture.mode === 'discreet' ? 'sa.lens.runningDiscreet' : 'sa.lens.runningLive', {
                  n: String(capture.rows.length),
                  total: String(capture.total),
                  screen: capture.current === null ? '—' : slotTitle(capture.current),
                })}
              </Text>
              <ol className="pvs-sa__plan">
                {capture.rows.map((row) => (
                  <li key={row.id}>
                    <span className="pvs-sa__name">{slotTitle(row.id)}</span>
                    <span>{t('sa.lens.row', { status: row.status in STATUS_KEY ? t(STATUS_KEY[row.status as keyof typeof STATUS_KEY]) : row.status, found: String(row.found), wanted: String(row.wanted), seconds: (row.ms / 1000).toFixed(1) })}</span>
                  </li>
                ))}
              </ol>
            </Stack>
          )}
          {capture.phase === 'failed' && (
            <Text data-testid="sa-lens-status">{t('sa.lens.failed', { reason: capture.reason in REFUSAL_KEY ? t(REFUSAL_KEY[capture.reason as keyof typeof REFUSAL_KEY]) : capture.reason })}</Text>
          )}
        </div>
        <Text>
          {importState.phase === 'waiting'
            ? t('sa.capture.waiting')
            : importState.phase === 'reading'
              ? t('sa.capture.reading')
              : importState.phase === 'refused'
                ? t('sa.capture.refused', { reason: importState.reason })
                : t('sa.capture.done', { n: String(importState.captured), total: String(slots.length) })}
        </Text>
        {importState.phase === 'done' && otherPlan && (
          <MessageContainer variant="warning" data-testid="sa-other-plan">
            <MessageContainer.Title>{t('sa.otherPlan.title')}</MessageContainer.Title>
            <MessageContainer.Description>{t('sa.otherPlan.body')}</MessageContainer.Description>
          </MessageContainer>
        )}
        {importState.phase === 'done' && problems.length > 0 && (
          <ul className="pvs-sa__plan" data-testid="sa-problems">
            {problems.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        {discreet !== null && (
          <Stack
            gap="tight"
            data-testid="sa-discreet"
            data-background={discreet.background}
            data-front={discreet.front}
            data-same={discreet.check === null || discreet.check.same === null ? 'unknown' : String(discreet.check.same)}
            data-window={discreet.windowAtStart ?? 'unknown'}
            data-hidden={hidden.size}
            data-placement={discreet.placement ?? 'none'}
            data-gave-up={discreet.gaveUpAt ?? ''}
          >
            <Text>{t('sa.discreet.summary', { background: String(discreet.background), front: String(discreet.front), total: String(discreet.background + discreet.front) })}</Text>
            {/* 0.2.7: where the window worked in the background, or that no place painted; and where the run gave up. */}
            {discreet.placement !== null && <Text className="pvs-caption">{t('sa.discreet.placement', { where: t(PLACE_KEY[discreet.placement]) })}</Text>}
            {discreet.placement === null && discreet.gaveUpAt !== null && <Text className="pvs-caption">{t('sa.discreet.placementNone')}</Text>}
            {discreet.placement !== null && discreet.gaveUpAt !== null && <Text className="pvs-caption">{t('sa.discreet.gaveUp', { screen: slotTitle(discreet.gaveUpAt) })}</Text>}
            {discreet.front > 0 && (
              <Text className="pvs-caption">
                {t('sa.discreet.why', {
                  reasons: (Object.entries(discreet.reasons) as [DiscreetReason, number][]).map(([reason, n]) => `${t(DISCREET_REASON_KEY[reason])} (${n})`).join(' · '),
                })}
              </Text>
            )}
            {discreet.check !== null && (
              <Text className="pvs-caption">
                {discreet.check.diffPct === null
                  ? t('sa.discreet.checkNone', { screen: slotTitle(discreet.check.id) })
                  : t(discreet.check.same === false ? 'sa.discreet.checkDiffers' : 'sa.discreet.checkSame', {
                      screen: slotTitle(discreet.check.id),
                      pct: discreet.check.diffPct.toLocaleString(locale, { maximumFractionDigits: 2 }),
                    })}
              </Text>
            )}
            {hidden.size > 0 && <Text className="pvs-caption">{t('sa.discreet.hidden', { n: String(hidden.size) })}</Text>}
          </Stack>
        )}
        {lastPackage !== null && (
          <div className="pvs-sa__actions">
            <Button variant="default" onClick={() => save(lastPackage, `pvs-screen-auto-${fileSlug(identity.customer.trim() || 'poc')}-${packageStamp()}.zip`)} data-testid="sa-package">
              {t('sa.package.download')}
            </Button>
            <Text className="pvs-caption">{t('sa.package.why')}</Text>
          </div>
        )}
        <details className="pvs-sa__manual">
          <summary>{t('sa.manual.title')}</summary>
          <Paragraph className="pvs-prose">{t('sa.manual.body')}</Paragraph>
          <div className="pvs-sa__actions">
            <Button variant="default" onClick={downloadPlan} data-testid="sa-shotlist">
              {t('sa.plan.download')}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="application/zip,.zip"
              hidden
              data-testid="sa-import"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file !== undefined) queueImport(file, false, false, true);
              }}
            />
            <Button variant="default" onClick={() => fileInput.current?.click()}>
              {t('sa.capture.import')}
            </Button>
          </div>
        </details>
      </section>

      <section className="pvs-sa__step" aria-labelledby="sa-plan-h" data-testid="sa-plan" data-ready={inputs.loading ? 'false' : 'true'} data-count={slots.length}>
        <Heading level={5} as="h3" id="sa-plan-h">
          {t('sa.step.plan')}
        </Heading>
        {inputs.loading ? (
          <Text>{t('sa.plan.loading')}</Text>
        ) : slots.length === 0 ? (
          <Text>{t('sa.plan.none')}</Text>
        ) : (
          <>
            <Text>{t('sa.plan.count', { n: String(slots.length) })}</Text>
            <ol className="pvs-sa__plan">
              {slots.map((slot) => (
                <li key={slot.id} data-slot={slot.id} data-layout={slot.layout}>
                  <span className="pvs-sa__name">{titleOf(slot, t)}</span>
                  <Chip size="condensed" color={slot.probeOnly ? 'warning' : 'success'}>
                    {slot.probeOnly ? t('sa.plan.probe') : t('sa.plan.verified')}
                  </Chip>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>

      {importState.phase === 'done' && (
        <section className="pvs-sa__step" aria-labelledby="sa-checks-h" data-testid="sa-checks">
          <Heading level={5} as="h3" id="sa-checks-h">
            {t('sa.step.checks')}
          </Heading>
          <Text data-testid="sa-checks-summary">{t('sa.checks.summary', { inDeck: String(inDeck), confirmed: String(confirmed), incomplete: String(incomplete), sealed: String(sealed) })}</Text>
          <div className="pvs-sa__scroll">
            <table className="pvs-sa__table">
              <thead>
                <tr>
                  <th scope="col">{t('sa.col.screen')}</th>
                  <th scope="col">{t('sa.col.landing')}</th>
                  <th scope="col">{t('sa.col.identity')}</th>
                  <th scope="col">{t('sa.col.labels')}</th>
                  <th scope="col">{t('sa.col.content')}</th>
                  <th scope="col">{t('sa.col.seal')}</th>
                  <th scope="col">{t('sa.col.deck')}</th>
                  <th scope="col">{t('sa.col.approval')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.slot.id}
                    data-slot={row.slot.id}
                    data-layout={row.slot.layout}
                    data-in-deck={row.inDeck ? 'true' : 'false'}
                    data-complete={row.complete ? 'true' : 'false'}
                    data-seal={row.seal?.state ?? 'none'}
                    data-approval={row.approval.state}
                    data-masks={row.record?.masks.length ?? 0}
                    data-why={row.approval.state === 'waiting' ? row.approval.reasons.join(' ') : ''}
                  >
                    <th scope="row">{titleOf(row.slot, t)}</th>
                    <td>{row.record === undefined ? t('sa.landing.missing') : t('sa.landing.ok')}</td>
                    <td>{row.record === undefined ? '—' : row.record.identity === 'anchor' ? t('sa.identity.anchor') : t('sa.identity.none')}</td>
                    <td>{row.record === undefined ? '—' : t('sa.labels', { found: String(row.labelsFound), total: String(row.labelsTotal) })}</td>
                    <td>{row.record === undefined ? '—' : row.complete ? t('sa.content.complete') : t('sa.content.incomplete')}</td>
                    <td>
                      {row.seal === null
                        ? '—'
                        : row.seal.state === 'match'
                          ? t('sa.seal.match', { n: String(row.seal.agreeing), numbers: row.seal.matched.slice(0, 3).join(', ') })
                          : row.seal.state === 'differ'
                            ? t('sa.seal.differ')
                            : t('sa.seal.none')}
                    </td>
                    <td>{row.inDeck ? t('sa.deck.yes') : t('sa.deck.no')}</td>
                    <td>{approvalText(row.approval)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Text data-testid="sa-auto-summary">{t('sa.auto.summary', { approved: String(approvedRows), total: String(rows.length), waiting: String(waitingRows) })}</Text>
          {fellBack.length > 0 ? (
            <MessageContainer variant="neutral" data-testid="sa-fallback" data-slots={fellBack.join(' ')}>
              <MessageContainer.Description>{t('sa.fallback.note', { screens: fellBack.map(slotTitle).join(', ') })}</MessageContainer.Description>
            </MessageContainer>
          ) : null}
          <div className="pvs-sa__actions">
            <Button variant="emphasized" onClick={() => void approveConfirmed()} data-testid="sa-approve">
              {t('sa.approve.go')}
            </Button>
            <label className="pvs-sa__pick">
              <input
                type="checkbox"
                checked={maskFreeText}
                data-testid="sa-mask-logs"
                onChange={(event) => {
                  const on = event.target.checked;
                  setMaskFreeText(on);
                  if (on) void approveConfirmed({ maskFreeText: true });
                  // Off again: the messages come back (in both decks) and Logs waits for the SE.
                  else setAssets(new Map([...assets].map(([id, asset]) => [id, { ...asset, record: withoutFreeTextApproval(asset.record) }])));
                }}
              />
              <span>{t('sa.auto.maskLogs')}</span>
            </label>
            {approvedHere !== null && <Text data-testid="sa-approve-result">{t('sa.approve.done', { n: String(approvedHere), total: String(rows.length) })}</Text>}
          </div>
          <Paragraph className="pvs-prose">{t('sa.checks.note')}</Paragraph>
        </section>
      )}

      <section className="pvs-sa__step" aria-labelledby="sa-deck-h" data-testid="sa-deck">
        <Heading level={5} as="h3" id="sa-deck-h">
          {t('sa.step.deck')}
        </Heading>
        <PrintDeckPanel model={model} identity={identity} profile={profile} fileKind="Screens" intelligence={intelligence} />
      </section>
    </Stack>
  );
};
