import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, render, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ACCESS_KEY, createVerifier, MASTER_PASSWORD_VERSION, type PasswordVerifier } from '../config/access';
import { AccessProvider, useAccess } from '../config/AccessContext';
import { createMemoryStore } from '../config/stateStore';
import { readinessSteps, requiredSteps } from '../features/setup/readiness';
import { decide, fromLensBeforeTheWait } from '../features/wrapup/screenauto/autoApprove';
import { defaultMode, LensRefusal, type LensEvent, type LensFound } from '../features/wrapup/screenauto/lensClient';
import { nextView, rememberPackage, resetSession, runInFlight, sessionPackages, startRun, takeFailure, watchRun, type RunListener, type RunView, type SessionPackage } from '../features/wrapup/screenauto/lensSession';
import type { ShotList } from '../features/wrapup/prints/types';
import { screenAutoStrings } from '../i18n/screenAuto';
import { LAB_PLAN, labPrint } from './fixtures/prints.lab';

/**
 * 3.9.8, the review before the release (the owner, 2026-12-06: "garantir a estabilidade e funcionamento perfeito do app com a
 * nova integração da extensão … SEs e parceiros consigam usar … se a chave mestra está funcional para quem não tem e-mail
 * @dynatrace.com"). What it changed on the app's side (the lens's own changes, 0.3.0, are in the last block below):
 *   - a capture outlives the tab (leaving Deck Screen Auto while the lens works no longer loses it);
 *   - the discreet capture is the tab's choice for a lens that waits for each screen (0.2.8 or later);
 *   - a screen from an older lens, which did not wait for the page, is never approved alone;
 *   - the partner let in — by the master password or the SE's — builds on the PoC Builder, as the SE does.
 */

const app = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');
const lens: LensFound = { id: 'x', version: '0.2.9' };
const plan = { shots: [] } as unknown as ShotList;
const zip = () => new Blob(['zip'], { type: 'application/zip' });

interface Seen {
  views: RunView[];
  packages: SessionPackage[];
  failures: string[];
}
const listenerOf = (seen: Seen): RunListener => ({ onView: (view) => seen.views.push(view), onPackage: (pkg) => seen.packages.push(pkg), onFailure: (reason) => seen.failures.push(reason) });
const seenNothing = (): Seen => ({ views: [], packages: [], failures: [] });

/** A lens that answers when the test says so. */
function fakeLens() {
  let emit: (event: LensEvent) => void = () => undefined;
  let done: (blob: Blob) => void = () => undefined;
  let fail: (error: unknown) => void = () => undefined;
  const capture = (_lens: LensFound, _plan: ShotList, options: { onEvent: (event: LensEvent) => void }) => {
    emit = options.onEvent;
    return new Promise<Blob>((resolve, reject) => {
      done = resolve;
      fail = reject;
    });
  };
  return { capture, emit: (event: LensEvent) => emit(event), done: (blob: Blob) => done(blob), fail: (error: unknown) => fail(error) };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('a capture outlives the tab', () => {
  beforeEach(() => resetSession());

  it('reports to the tab while it is open: consent, each screen, then the package — remembered for a later visit', async () => {
    const fake = fakeLens();
    const seen = seenNothing();
    startRun(lens, plan, { mode: 'discreet' }, listenerOf(seen), fake.capture);
    expect(runInFlight()).toEqual({ phase: 'consent' });
    fake.emit({ type: 'started', total: 2, mode: 'discreet' });
    fake.emit({ type: 'shot', index: 0, total: 2, id: 'a' });
    fake.emit({ type: 'progress', index: 0, total: 2, id: 'a', status: 'ok', found: 6, wanted: 6, ms: 900 });
    expect(seen.views.at(-1)).toMatchObject({ phase: 'running', total: 2, current: null, mode: 'discreet' });
    expect((seen.views.at(-1) as Extract<RunView, { phase: 'running' }>).rows).toHaveLength(1);
    fake.done(zip());
    await tick();
    expect(seen.packages).toHaveLength(1);
    expect(seen.packages[0]?.merge).toBe(false);
    expect(runInFlight()).toBeNull();
    expect(sessionPackages()).toHaveLength(1);
  });

  it('keeps going when the tab is left, and hands the progress and the package to the tab opened again', async () => {
    const fake = fakeLens();
    const first = seenNothing();
    startRun(lens, plan, {}, listenerOf(first), fake.capture);
    const leave = watchRun(listenerOf(first));
    fake.emit({ type: 'started', total: 3, mode: 'live' });
    leave(); // the person opens another page of the app
    fake.emit({ type: 'shot', index: 0, total: 3, id: 'a' });
    // Back while the lens still works: the progress is there, and the rest arrives.
    expect(runInFlight()).toMatchObject({ phase: 'running', total: 3, current: 'a' });
    const second = seenNothing();
    watchRun(listenerOf(second));
    fake.done(zip());
    await tick();
    expect(second.packages).toHaveLength(1);
    expect(sessionPackages()).toHaveLength(1);
  });

  it('keeps the package when the lens finishes with no tab open, and the reason when it fails', async () => {
    const fake = fakeLens();
    const seen = seenNothing();
    startRun(lens, plan, { only: ['a'] }, listenerOf(seen), fake.capture);
    watchRun(listenerOf(seen))();
    fake.done(zip());
    await tick();
    expect(seen.packages).toHaveLength(0);
    expect(sessionPackages().map((pkg) => pkg.merge)).toEqual([true]);

    const again = fakeLens();
    startRun(lens, plan, {}, listenerOf(seen), again.capture);
    watchRun(listenerOf(seen))();
    again.fail(new LensRefusal('refused'));
    await tick();
    expect(runInFlight()).toBeNull();
    expect(takeFailure()).toBe('refused');
    expect(takeFailure()).toBeNull();
  });

  it('starts one capture at a time, and a whole capture replaces the packages before it', () => {
    const fake = fakeLens();
    const seen = seenNothing();
    startRun(lens, plan, {}, listenerOf(seen), fake.capture);
    startRun(lens, plan, {}, listenerOf(seen), fake.capture);
    expect(seen.failures).toEqual(['busy']);
    resetSession();
    rememberPackage({ zip: zip(), merge: false });
    rememberPackage({ zip: zip(), merge: true });
    expect(sessionPackages()).toHaveLength(2);
    rememberPackage({ zip: zip(), merge: false });
    expect(sessionPackages()).toHaveLength(1);
  });

  it('reads the lens’s events the way the tab showed them', () => {
    const started = nextView({ phase: 'consent' }, { type: 'started', total: 4, mode: null });
    expect(started).toEqual({ phase: 'running', total: 4, rows: [], current: null, mode: null });
    // An older lens sends no "started": the first screen opens the panel.
    expect(nextView({ phase: 'consent' }, { type: 'shot', index: 0, total: 4, id: 'a' })).toMatchObject({ phase: 'running', total: 4, current: 'a' });
    expect(nextView(started, { type: 'consent-wait' })).toEqual({ phase: 'consent' });
  });

  it('is what the tab uses: the run lives in the session, the packages are read again when the tab opens', () => {
    const tab = app('features/wrapup/screenauto/ScreenAutoTab.tsx');
    expect(tab).toContain('startRun(lensState.lens, shotList,');
    expect(tab).not.toContain('captureWithLens(');
    expect(tab).toContain('for (const pkg of [...sessionPackages()]) queueRef.current(pkg.zip, pkg.merge, false, false);');
    expect(tab).toContain('stopWatching.current = watchRun(runListener);');
    // What the import said about a screen that did not come back whole is shown, not dropped.
    expect(tab).toContain('setProblems(result.report.problems);');
    expect(tab).toContain('data-testid="sa-problems"');
  });
});

describe('the discreet capture by default, and the older lenses', () => {
  it('chooses the background for a lens that waits for each screen, and in front for an older one', () => {
    expect(defaultMode('0.2.4')).toBe('live');
    expect(defaultMode('0.2.7')).toBe('live');
    expect(defaultMode('0.2.8')).toBe('discreet');
    expect(defaultMode('0.2.9')).toBe('discreet');
    expect(defaultMode('0.3.0')).toBe('discreet');
    const tab = app('features/wrapup/screenauto/ScreenAutoTab.tsx');
    expect(tab).toContain("const captureMode: CaptureMode = chosenMode ?? (lensState.phase === 'ready' ? defaultMode(lensState.lens.version) : 'live');");
    // The lens page's own box comes ticked too (0.3.0).
    const manifest = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'scripts', 'deck-screen-auto', 'lens', 'manifest.json'), 'utf8')) as { version: string };
    expect(manifest.version).toBe('0.3.1');
    expect(readFileSync(join(__dirname, '..', '..', '..', 'scripts', 'deck-screen-auto', 'lens', 'lens.html'), 'utf8')).toContain('<input type="checkbox" id="discreet" checked />');
  });

  it('never approves alone a screen from a lens that did not wait for the page (engine 1.3.0 to 1.4.1)', () => {
    const slot = LAB_PLAN.slots.find((item) => item.kind === 'root-cause') ?? LAB_PLAN.slots.find((item) => item.kind === 'problem');
    if (slot === undefined) throw new Error('lab slot missing');
    const record = labPrint(slot);
    const from = (version: string) => ({ ...record, companion: { version, planId: null, browser: null } });
    expect(decide(slot, from('1.4.3'), { maskFreeText: true }).state).toBe('approved');
    expect(decide(slot, from('1.4.2'), { maskFreeText: true }).state).toBe('approved');
    const old = decide(slot, from('1.3.4'), { maskFreeText: true });
    expect(old).toEqual({ state: 'waiting', reasons: ['old-lens'] });
    expect(decide(slot, from('1.4.1'), { maskFreeText: true }).state).toBe('waiting');
    // Another capture engine (below 1.3.0) keeps its own rules.
    expect(fromLensBeforeTheWait(from('1.2.0'))).toBe(false);
    expect(decide(slot, from('1.2.0'), { maskFreeText: true }).state).toBe('approved');
  });

  it('asks for the update in words when the browser has an older lens, and not when it has a newer one', () => {
    const tab = app('features/wrapup/screenauto/ScreenAutoTab.tsx');
    expect(tab).toContain('{!versionAtLeast(lensState.lens.version, LENS_BUNDLE_VERSION) && (');
    expect(tab).not.toContain('lensState.lens.version !== LENS_BUNDLE_VERSION');
    for (const key of ['sa.install.update', 'sa.install.updateHow', 'sa.why.oldLens', 'sa.lens.unsupportedHost', 'sa.lens.refused.noRuntime', 'sa.lens.refused.error', 'sa.lens.status.sessionLost'] as const) {
      const entry = screenAutoStrings[key];
      expect(entry.en.length, key).toBeGreaterThan(5);
      expect(entry['pt-BR'].length, key).toBeGreaterThan(5);
      expect((entry.es ?? '').length, key).toBeGreaterThan(5);
    }
    // The discreet capture is no longer "a test", and its window is said to work behind the others (not minimized).
    expect(screenAutoStrings['sa.mode.discreet']['pt-BR']).toBe('Discreta, em segundo plano');
    expect(screenAutoStrings['sa.capture.body'].en).not.toContain('minimized');
  });
});

describe('the partner let in builds on the PoC Builder', () => {
  const MASTER = 'a-made-up-master-password';
  let verifier: PasswordVerifier;
  beforeAll(async () => {
    verifier = { ...(await createVerifier(MASTER, 0, null)), version: MASTER_PASSWORD_VERSION, setBy: null, setAt: null };
  });
  beforeEach(() => globalThis.sessionStorage.clear());

  type Access = ReturnType<typeof useAccess>;
  const mount = (identity: { id: string; name: string; email: string; known: boolean }, store: ReturnType<typeof createMemoryStore>) => {
    const ref: { current: Access | null } = { current: null };
    const Probe = () => {
      ref.current = useAccess();
      return null;
    };
    const view = render(
      <AccessProvider store={store} identity={identity} now={() => Date.parse('2026-12-06T12:00:00Z')} masterVerifier={verifier}>
        <Probe />
      </AccessProvider>,
    );
    return { access: () => ref.current as Access, ...view };
  };

  it('opens with the master password on a tenant where nothing was ever saved, and may build — not manage access, not see prices', async () => {
    const store = createMemoryStore();
    const partner = mount({ id: 'u2', name: 'Pat', email: 'pat@partner.example', known: true }, store);
    await waitFor(() => expect(partner.access().level).toBe('customer'));
    expect(partner.access().canBuild).toBe(false);
    let answer = '';
    await act(async () => {
      answer = await partner.access().unlock('not the password');
    });
    expect(answer).not.toBe('ok');
    await act(async () => {
      answer = await partner.access().unlock(MASTER);
    });
    expect(answer).toBe('ok');
    expect(partner.access().level).toBe('partner');
    expect(partner.access().canWork).toBe(true);
    expect(partner.access().canBuild).toBe(true);
    expect(partner.access().canManageAccess).toBe(false);
    expect(partner.access().pricesVisible).toBe(false);
    // The entry is kept under the master's own version, so the PoC's password changing does not drop it by version.
    const stored = JSON.parse(store.dump()[`app:${ACCESS_KEY}`] as string) as { partners: Record<string, { passwordVersion: number }> };
    expect(stored.partners['pat@partner.example']?.passwordVersion).toBe(MASTER_PASSWORD_VERSION);
    // A new browser tab: still in.
    partner.unmount();
    globalThis.sessionStorage.clear();
    const again = mount({ id: 'u2', name: 'Pat', email: 'pat@partner.example', known: true }, store);
    await waitFor(() => expect(again.access().level).toBe('partner'));
  }, 30_000);

  it('keeps a partner let in by the master password when the SE sets the PoC’s own password', async () => {
    const store = createMemoryStore();
    const partner = mount({ id: 'u2', name: 'Pat', email: 'pat@partner.example', known: true }, store);
    await waitFor(() => expect(partner.access().level).toBe('customer'));
    await act(async () => {
      await partner.access().unlock(MASTER);
    });
    partner.unmount();
    const se = mount({ id: 'u1', name: 'Sam', email: 'sam@dynatrace.com', known: true }, store);
    await waitFor(() => expect(se.access().level).toBe('se'));
    await act(async () => {
      await se.access().setPassword('a-new-poc-password-1');
    });
    se.unmount();
    globalThis.sessionStorage.clear();
    const again = mount({ id: 'u2', name: 'Pat', email: 'pat@partner.example', known: true }, store);
    await waitFor(() => expect(again.access().level).toBe('partner'));
  }, 30_000);

  it('gates the Builder, its kits and the service user on "may build", and keeps passwords and prices with the SE', () => {
    expect(app('pages/PocBuilder.tsx')).toContain('const canCreate = access.canBuild;');
    expect(app('features/builder/PocSettingsKits.tsx')).toContain('const canCreate = access.canBuild;');
    expect(app('features/builder/GuardianKit.tsx')).toContain('const canCreate = access.canBuild;');
    expect(app('features/builder/ServiceUserPicker.tsx')).toContain('const canSet = access.canBuild;');
    const context = app('config/AccessContext.tsx');
    expect(context).toContain('canBuild: canWork,');
    expect(context).toContain("canManageAccess: level === 'se',");
    expect(context).toContain("pricesVisible: canWork && level === 'se',");
    // The partner password, the roster and "Move this PoC" stay the SE's.
    expect(app('pages/Settings.tsx')).toContain('{access.canManageAccess && (');
  });

  it('gives the partner the same preparation steps as the SE: the dashboard and the service user count', () => {
    const saved = { customerName: '', customerLogoDataUrl: null, pocDescription: '', scopeDescription: '', startDate: null, endDate: null, criteria: 0, dashboards: 0, ratePerHour: null, serviceUser: '' };
    const partner = readinessSteps(saved, { canBuild: true, commercialVisible: true });
    expect(partner.map((step) => step.key)).toEqual(['customer', 'logo', 'description', 'dates', 'criteria', 'dashboard', 'serviceUser', 'rate']);
    expect(requiredSteps(partner.length)).toBe(6);
  });
});

describe('the screen decks, from the review of the owner’s real capture', () => {
  it('does not take a word inside another label for a label of its own (Smartscape: "Nodes" in "Hide unconnected nodes")', async () => {
    const { anchorHit } = await import('../features/wrapup/prints/analysis/pins');
    const everywhere = { x0: 0, y0: 0, x1: 1, y1: 1 };
    const hit = (key: string, hitIndex: number, x: number, y: number, w: number, h: number) => ({ key, hit: hitIndex, rect: { x, y, w, h } });
    // As the lens read the owner's screen (2026-12-06): the first "Nodes" is the end of "Hide unconnected nodes".
    const anchors = [hit('nodes', 0, 455, 221, 32, 11), hit('nodes', 1, 336, 278, 39, 13), hit('hide', 0, 356, 221, 131, 11)];
    const record = { anchors } as unknown as Parameters<typeof anchorHit>[0];
    const place = 'right' as const;
    expect(anchorHit(record, { key: 'nodes', zone: everywhere, place, offsetPx: 28 })).toEqual({ x: 336, y: 278, w: 39, h: 13 });
    expect(anchorHit(record, { key: 'hide', zone: everywhere, place, offsetPx: 28 })).toEqual({ x: 356, y: 221, w: 131, h: 11 });
    // Only the word inside the other label was found: the pin is not anchored there.
    const only = { anchors: [anchors[0], anchors[2]] } as unknown as Parameters<typeof anchorHit>[0];
    expect(anchorHit(only, { key: 'nodes', zone: everywhere, place, offsetPx: 28 })).toBeNull();
  });

  it('says "failing on every call" in the technical sheet only over ten calls or more, as the slide’s own tile does', () => {
    expect(app('features/wrapup/prints/analysis/techSheet.ts')).toContain('row.ratePct === 100 && row.requests >= 10');
    expect(app('features/wrapup/prints/analysis/narrative.ts')).toContain('row.ratePct === 100 && row.requests >= 10');
  });
});

describe('the lens 0.3.0: a capture can be stopped', () => {
  const lensFile = (name: string) => readFileSync(join(__dirname, '..', '..', '..', 'scripts', 'deck-screen-auto', 'lens', name), 'utf8');
  beforeEach(() => resetSession());

  it('asks the lens to stop through the capture in flight, and says so when the lens answers', async () => {
    const { cancelRun } = await import('../features/wrapup/screenauto/lensSession');
    let asked = 0;
    let fail: (error: unknown) => void = () => undefined;
    const capture = (_lens: LensFound, _plan: ShotList, options: { onCancel: (cancel: () => void) => void }) => {
      options.onCancel(() => {
        asked += 1;
      });
      return new Promise<Blob>((_resolve, reject) => {
        fail = reject;
      });
    };
    const seen = seenNothing();
    cancelRun(); // nothing in flight: nothing happens
    startRun(lens, plan, {}, listenerOf(seen), capture);
    cancelRun();
    expect(asked).toBe(1);
    fail(new LensRefusal('cancelled'));
    await tick();
    expect(seen.failures).toEqual(['cancelled']);
    expect(runInFlight()).toBeNull();
    expect(sessionPackages()).toHaveLength(0);
  });

  it('stops on the app’s word or when its page closes: the screens left are skipped, the window closed, no package sent', () => {
    const worker = lensFile('background.js');
    expect(worker).toContain("if (message?.type === 'pvs-lens:cancel') return cancel();");
    expect(worker).toMatch(/port\.onDisconnect\.addListener\(\(\) => \{\s*gone = true;\s*cancel\(\);\s*\}\);/);
    expect(worker).toMatch(/const cancel = \(\) => \{\s*cancelled = true;\s*if \(captureWindow !== null\) void chrome\.windows\.remove\(captureWindow\)/);
    // 0.3.1: the stop is answered at once, and no package follows it.
    expect(worker).toMatch(/if \(cancelled \|\| result === null\) \{\s*send\(\{ type: 'pvs-lens:error', reason: 'cancelled' \}\);[\s\S]{0,220}return;\s*\}\s*send\(\{ type: 'pvs-lens:package',/);
    const engine = lensFile('engine.js');
    expect(engine).toContain("if (manifest.stopReason === null && hooks.cancelled?.() === true) manifest.stopReason = 'cancelled';");
    // The same permissions as ever.
    expect((JSON.parse(lensFile('manifest.json')) as { permissions: string[] }).permissions).toEqual(['debugger', 'storage']);
  });

  it('offers "Stop" only to a lens that understands it, and tells a 0.2.8 or 0.2.9 that it keeps working', () => {
    const tab = app('features/wrapup/screenauto/ScreenAutoTab.tsx');
    expect(tab).toContain("capture.phase === 'running' && lensState.phase === 'ready' && versionAtLeast(lensState.lens.version, CANCEL_SINCE) && (");
    expect(tab).toContain("data-needed={versionAtLeast(lensState.lens.version, DISCREET_DEFAULT_SINCE) ? 'no' : 'yes'}");
    for (const key of ['sa.lens.stop', 'sa.lens.stopHint', 'sa.lens.refused.cancelled', 'sa.install.updateNeeded', 'sa.install.updateOptional'] as const) {
      const entry = screenAutoStrings[key];
      expect(entry.en.length, key).toBeGreaterThan(5);
      expect(entry['pt-BR'].length, key).toBeGreaterThan(5);
      expect((entry.es ?? '').length, key).toBeGreaterThan(5);
    }
  });
});

describe('the Tech Wrapup, from the review of its exports', () => {
  it('announces every section in the agenda: up to 24 items, drawn as before up to sixteen and smaller from seventeen on', async () => {
    const { agendaSlideFor } = await import('../features/wrapup/spec');
    const { agendaType } = await import('../features/wrapup/geometry');
    const items = Array.from({ length: 30 }, (_, index) => `Section ${index + 1}`);
    expect(agendaSlideFor('Agenda', items.slice(0, 20)).items).toHaveLength(20);
    expect(agendaSlideFor('Agenda', items).items).toHaveLength(24);
    expect(agendaType(16)).toEqual({ size: 18, gap: 8 });
    expect(agendaType(17).size).toBeLessThan(18);
    // Two columns of twelve fit the slide's content height (387 pt) even with a third of the lines wrapping.
    const { size, gap } = agendaType(24);
    expect(12 * (size * 1.2 + gap) + 4 * size * 1.2).toBeLessThan(387);
  });
});

describe('what the review of the exports left open, closed at the owner’s order', () => {
  it('ends a run where its last minute ends: a one-minute run reads "from 23:10 to 23:11"', async () => {
    const { longestRun } = await import('../features/wrapup/prints/analysis/anomalies');
    const series = { startIso: '2026-12-04T23:08:00.000Z', stepMs: 60_000, values: [0, 0, 1, 0, 1, 1, 0] };
    const run = longestRun(series, (index) => index === 2);
    expect(run).toMatchObject({ minutes: 1, fromIso: '2026-12-04T23:10:00.000Z', toIso: '2026-12-04T23:10:00.000Z', endIso: '2026-12-04T23:11:00.000Z' });
    const narrative = app('features/wrapup/prints/analysis/narrative.ts');
    expect(narrative).toContain("to: dql(outage.endIso, 'instant'),");
    expect(narrative).not.toContain("to: dql(outage.toIso, 'instant'),");
  });

  it('trims a screen’s caption by whole facts, never in the middle of one', async () => {
    const { wholeFacts } = await import('../features/wrapup/prints/deck/buildPrintDeckSpec');
    const caption = 'Real screen · Smartscape · captured 06/12 19:47 BRT · capturer · screen verified · link seen after clicks — probe it · times in the screen time zone';
    const cut = wholeFacts(caption, 110);
    expect(cut.length).toBeLessThanOrEqual(110);
    expect(cut.endsWith('…')).toBe(false);
    expect(caption.startsWith(cut)).toBe(true);
    expect(cut.endsWith('screen verified')).toBe(true);
    expect(wholeFacts('short', 110)).toBe('short');
  });

  it('says "1 origin", "1 service", "1 frontend" under a tile that reads 1', () => {
    const narrative = app('features/wrapup/prints/analysis/narrative.ts');
    expect(narrative).toContain("ctx.t(top.origins === 1 ? 'prt.an.kpi.originsOne' : 'prt.an.kpi.origins')");
    expect(narrative).toContain("ctx.t(blast.upstream === 1 ? 'prt.an.kpi.upstreamOne' : 'prt.an.kpi.upstream')");
    expect(narrative).toContain("ctx.t(blast.apps === 1 ? 'prt.an.kpi.appsOne' : 'prt.an.kpi.apps')");
  });

  it('cuts an objective’s percentage as its dial does, puts a bar’s pin before its value, and keeps app instructions off the printed value cycle', () => {
    expect(app('features/criteria/CriteriaPanel.tsx')).toContain('formatDecimal(truncPct(value * 10) / 10, Number.isInteger(truncPct(value * 10) / 10) ? 0 : 1)');
    expect(app('features/wrapup/captures.tsx')).toMatch(/return name === '' \|\| value === '' \? null : t\(key, \{ name, value \}\);\s*\},[\s\S]{0,400}?at: 'left',\s*\.\.\.reading\(t, detail, capability\),/);
    const cycle = app('features/valueCycle/ValueCycleGuide.tsx');
    expect(cycle).toContain("t(reading.state === 'unknown' ? 'cva.state.unknownPrint' : STEP_CHIP[reading.state].key)");
    expect(cycle).toContain('data-testid="cva-next-print"');
    expect(cycle).toMatch(/<div data-print-hide>\s*<Text className="pvs-caption">\{t\('cva\.noPulse'\)\}<\/Text>/);
    // The Tech Wrapup's capture slide: one "Key findings" per slide.
    expect(app('features/wrapup/spec.ts')).toContain("underLabel: stripFindings.length > 0 ? (options.underLabel ?? 'In short') : (options.findingsLabel ?? 'Key findings'),");
  });
});
