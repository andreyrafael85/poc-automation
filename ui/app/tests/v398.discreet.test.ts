import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { decide } from '../features/wrapup/screenauto/autoApprove';
import { captureWithLens, DISCREET_SINCE, versionAtLeast, type LensEvent } from '../features/wrapup/screenauto/lensClient';
import { discreetOf } from '../features/wrapup/screenauto/lensPackage';
import type { ShotList } from '../features/wrapup/prints/types';
import { LAB_PLAN, labPrint } from './fixtures/prints.lab';

/**
 * 3.9.8 / lens 0.2.6 (the owner, 2026-12-06: "captura discreta com informativo no app … ou ver em tempo real", a test before
 * a 0.3.0): the tab offers the discreet capture only to a lens that knows it, sends the mode, shows the screen being captured,
 * reads the lens's own account of the run from its diagnostics (every field checked), and a screen kept from the background
 * while its page was hidden waits for a look. The lens keeps live as the default, the same permissions and the same DevTools
 * commands, and a shipped lens never takes a test force.
 */

const root = join(__dirname, '..', '..', '..');
const lens = (name: string) => readFileSync(join(root, 'scripts', 'deck-screen-auto', 'lens', name), 'utf8');
const list = { schema: 'pvs.shotlist.v1', tenantHost: 'abc12345.apps.dynatrace.com', generatedAt: 'x', planId: 'p', purpose: 'capture', shots: [] } as unknown as ShotList;

describe('the tab and the lens agree on the mode', () => {
  it('compares lens versions by their numbers', () => {
    expect(DISCREET_SINCE).toBe('0.2.6');
    expect(['0.2.6', '0.2.10', '0.3.0', '1.0'].every((version) => versionAtLeast(version, DISCREET_SINCE))).toBe(true);
    expect(['0.2.5', '0.2.4', '0.1.9', '0'].some((version) => versionAtLeast(version, DISCREET_SINCE))).toBe(false);
  });

  it('sends the mode, and relays the screen being captured and the mode the lens says it used', async () => {
    const posted: unknown[] = [];
    let listener: ((message: unknown) => void) | null = null;
    const replies = [
      { type: 'pvs-lens:started', total: 2, mode: 'discreet' },
      { type: 'pvs-lens:shot', index: 0, total: 2, id: 'problem--a' },
      { type: 'pvs-lens:progress', index: 0, total: 2, id: 'problem--a', status: 'ok', found: 3, wanted: 4, ms: 900 },
      { type: 'pvs-lens:package', zip: btoa('PK'), ok: 2, total: 2, mode: 'discreet' },
    ];
    const runtime = {
      sendMessage: () => undefined,
      connect: () => ({
        postMessage: (message: unknown) => {
          posted.push(message);
          setTimeout(() => replies.forEach((reply) => listener?.(reply)), 0);
        },
        disconnect: () => undefined,
        onMessage: { addListener: (fn: (message: unknown) => void) => (listener = fn) },
        onDisconnect: { addListener: () => undefined },
      }),
    };
    const events: LensEvent[] = [];
    await captureWithLens({ id: 'x', version: '0.2.6' }, list, { mode: 'discreet', onEvent: (event) => events.push(event), runtime });
    expect(posted).toEqual([{ type: 'pvs-lens:capture', shotList: list, mode: 'discreet' }]);
    expect(events).toEqual([
      { type: 'started', total: 2, mode: 'discreet' },
      { type: 'shot', index: 0, total: 2, id: 'problem--a' },
      { type: 'progress', index: 0, total: 2, id: 'problem--a', status: 'ok', found: 3, wanted: 4, ms: 900 },
    ]);
  });
});

describe('the lens’s account of a discreet capture (its diagnostics, data from outside the app)', () => {
  it('reads it whole when it is sound', () => {
    const summary = discreetOf({
      mode: 'discreet',
      discreet: {
        windowAtStart: 'minimized',
        background: 7,
        front: 2,
        reasons: { blank: 1, stale: 1 },
        check: { id: 'problem--a', diffPct: 0.8, same: true },
        hidden: ['k8s--b', 'logs-errors--c'],
      },
    });
    expect(summary).toEqual({ windowAtStart: 'minimized', background: 7, front: 2, reasons: { blank: 1, stale: 1 }, check: { id: 'problem--a', diffPct: 0.8, same: true }, hidden: ['k8s--b', 'logs-errors--c'], placement: null, gaveUpAt: null });
  });

  it('reads where the 0.2.7 window worked and where the run gave up, and only those', () => {
    const summary = discreetOf({
      mode: 'discreet',
      discreet: { windowAtStart: 'normal', background: 5, front: 4, reasons: { blank: 1, timeout: 1, 'gave-up': 2 }, check: null, hidden: [], placement: 'edge', gaveUp: { at: 'smartscape--x', reason: 'timeout' }, placements: [{ placement: 'behind', outcome: 'timeout' }] },
    });
    expect(summary).toMatchObject({ placement: 'edge', gaveUpAt: 'smartscape--x', reasons: { blank: 1, timeout: 1, 'gave-up': 2 } });
    const none = discreetOf({ mode: 'discreet', discreet: { background: 0, front: 9, placement: null, gaveUp: { at: 'problem--a', reason: 'timeout' } } });
    expect(none).toMatchObject({ placement: null, gaveUpAt: 'problem--a' });
    const hostile = discreetOf({ mode: 'discreet', discreet: { placement: '<img src=x>', gaveUp: { at: '../etc/passwd' } } });
    expect(hostile).toMatchObject({ placement: null, gaveUpAt: null });
  });

  it('drops what it does not trust, and says nothing for a capture in front', () => {
    expect(discreetOf({ mode: 'live', discreet: { background: 1 } })).toBeNull();
    expect(discreetOf(null)).toBeNull();
    const summary = discreetOf({
      mode: 'discreet',
      discreet: { windowAtStart: '<b>x</b>', background: -3, front: 1.5, reasons: { blank: 2, evil: 9 }, check: { id: '../etc', diffPct: 3 }, hidden: ['ok-id', 'BAD ID', 42] },
    });
    expect(summary).toEqual({ windowAtStart: null, background: 0, front: 0, reasons: { blank: 2 }, check: null, hidden: ['ok-id'], placement: null, gaveUpAt: null });
  });
});

describe('a screen kept from the background while its page was hidden', () => {
  it('waits for a look, whatever else it answers', () => {
    const slot = LAB_PLAN.slots.find((item) => item.kind === 'problem');
    if (slot === undefined) throw new Error('lab problem missing');
    const record = labPrint(slot);
    const free = decide(slot, record, { maskFreeText: true });
    const hidden = decide(slot, record, { maskFreeText: true, hidden: new Set([slot.id]) });
    expect(hidden.state).toBe('waiting');
    expect(hidden.state === 'waiting' ? hidden.reasons : []).toContain('hidden');
    expect(free.state === 'waiting' ? free.reasons : []).not.toContain('hidden');
  });
});

describe('the lens 0.2.7 and after', () => {
  it('keeps live as the default and its window in front, and opens the discreet one behind the other windows', () => {
    const engine = lens('engine.js');
    expect(engine).toContain("const mode = CAPTURE_MODES.has(hooks.mode) ? hooks.mode : 'live';");
    expect(engine).toContain("chrome.windows.create({ url: 'about:blank', focused: false, state: 'normal', ...FRONT_SIZE, type: 'normal' })");
    expect(engine).toContain("chrome.windows.create({ url: 'about:blank', focused: true, ...FRONT_SIZE, type: 'normal' })");
    expect(lens('background.js')).toContain("const mode = message.mode === 'discreet' ? 'discreet' : 'live';");
  });

  it('sends no new DevTools command and asks for no new permission', () => {
    const allowed = /const ALLOWED = new Set\(\[([\s\S]*?)\]\);/.exec(lens('engine.js'))?.[1] ?? '';
    expect([...allowed.matchAll(/'([\w.]+)'/g)].map((match) => match[1])).toEqual([
      'Page.enable',
      'Page.bringToFront',
      'Emulation.setFocusEmulationEnabled',
      'Page.navigate',
      'Page.getFrameTree',
      'Page.createIsolatedWorld',
      'Page.captureScreenshot',
      'Emulation.setDeviceMetricsOverride',
      'Runtime.evaluate',
      'DOM.enable',
      'DOM.getFrameOwner',
      'DOM.getBoxModel',
      'DOM.describeNode',
      'Target.setAutoAttach',
    ]);
    const manifest = JSON.parse(lens('manifest.json')) as { version: string; permissions: string[]; pvs_test_force?: unknown; pvs_test_fixture?: unknown };
    expect(manifest.version).toBe('0.3.1');
    expect(manifest.permissions).toEqual(['debugger', 'storage']);
    expect(manifest.pvs_test_force).toBeUndefined();
    expect(manifest.pvs_test_fixture).toBeUndefined();
  });

  it('tries where its window can work on the first screen, and after a timeout takes the rest in front (the owner’s Windows run of 0.2.6)', () => {
    const engine = lens('engine.js');
    expect(engine).toContain("const PLACEMENTS = ['behind', 'edge', 'small', 'minimized'];");
    expect(engine).toContain('const DISCREET_TIMEOUT_MS = 8_000;');
    expect(engine).toContain('const PROBE_TIMEOUT_MS = 4_000;');
    expect(engine).toContain('const probe = await probePlacements(session, shootBg);');
    expect(engine).toMatch(/if \(reason === 'timeout' \|\| session\.placement === null\) \{\s*session\.gaveUp = \{ at: shot\.id, reason \};/);
    expect(engine).toContain("if (session.discreet && session.gaveUp !== null) {");
    // No permission for the screen's size: its edges come from the browser's own windows.
    expect(engine).toContain('const all = await chrome.windows.getAll()');
    expect(engine).toMatch(/placements: session\.placements,\s*placement: session\.placement \?\? null,\s*gaveUp: session\.gaveUp,/);
  });

  it('takes a forced fallback only in a test copy (its manifest flag), never in a shipped lens', () => {
    const engine = lens('engine.js');
    expect(engine).toMatch(/session\.testForce = fixtureMode && forces !== null/);
    expect(lens('background.js')).toContain('testForce: PvsLens.fixtureMode ? message.testForce ?? null : null');
  });
});
