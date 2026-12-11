import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { parseManifest } from '../features/wrapup/prints/capture/manifest';
import { decide, STILL_LOADING_WARNING } from '../features/wrapup/screenauto/autoApprove';
import { LAB_PLAN, labPrint } from './fixtures/prints.lab';

/**
 * 3.9.8 / lens 0.2.8 (the owner's Windows run of the lens 0.2.7, 2026-12-06: the place "behind" painted, but 3 of the 9
 * discreet pictures were taken before their charts had loaded — the root cause and the failing service with their charts
 * still skeletons and a query running, Logs with its chart empty — while every label, the panels' titles, was already there).
 * The lens's wait counted only `role="progressbar"` and `aria-busy`; a Strato skeleton carries neither. Now the wait counts
 * the skeletons in view, waits for the app's own frame to show its content and for the texts on screen to stop changing,
 * looks again before the labels and before the picture, and a screen still loading at the limit is said to be — and waits in
 * the tab rather than be approved.
 */

const root = join(__dirname, '..', '..', '..');
const lens = (name: string) => readFileSync(join(root, 'scripts', 'deck-screen-auto', 'lens', name), 'utf8');

describe('the lens 0.2.8 waits for the page', () => {
  it('counts a Strato skeleton as loading, and only what the picture shows', () => {
    const engine = lens('engine.js');
    expect(engine).toContain(`const LOADER_SELECTOR = '[data-dt-component="Skeleton"], [data-dt-component="SkeletonText"]';`);
    // A loader below the fold is not in the picture.
    expect(engine).toMatch(/const shown = \(el\) => \{[\s\S]*?box\.top < vh && box\.left < vw/);
    expect(engine).toContain("out.loaders.progress = [...document.querySelectorAll('[role=\"progressbar\"], [aria-busy=\"true\"]')].filter(shown).length;");
    expect(engine).toContain('out.loaders.skeleton = typeof opts.loaders === ');
  });

  it('calls a page quiet only after three checks with no loader, the app’s content shown and the same texts', () => {
    const engine = lens('engine.js');
    expect(engine).toContain('const QUIET_ROUNDS = 3;');
    expect(engine).toContain('const QUIET_STEP_MS = 400;');
    expect(engine).toContain('const SETTLE_MAX_MS = 20_000;');
    expect(engine).toContain('const CONTENT_MIN_TEXTS = 3;');
    expect(engine).toMatch(/quiet = !state\.busy && state\.content && sameCount\(last, state\.texts\) \? quiet \+ 1 : 0;/);
    // The app's own frame (an iframe of a quarter of the page or more) must show its content, not the platform's shell.
    expect(engine).toMatch(/top\.bigFrames > 0\s*\?\s*Math\.max\(0, \.\.\.readings\.filter\(\(item\) => !item\.isTop/);
    // The old wait (two checks, progress bars only) is gone.
    expect(engine).not.toContain('busyAnywhere');
  });

  it('looks again before reading the labels and before the picture, and reads the labels again after a new wait', () => {
    const engine = lens('engine.js');
    expect(engine).toContain("let look = await recheck(session, diag, 'read', settled.state);");
    expect(engine).toMatch(/look = await recheck\(session, diag, 'shot', look\.state\);\s*if \(look\.waited\) \{\s*diag\.frames = \[\];\s*\(\{ readings \} = await readAll\(session, shot, diag\)\);/);
  });

  it('says a screen was still loading when its picture was taken, in the manifest, the diagnostics and the log', () => {
    const engine = lens('engine.js');
    expect(engine).toContain("const STILL_LOADING = 'still_loading';");
    expect(engine).toMatch(/if \(look\.state\.busy \|\| !look\.state\.content\) \{[\s\S]*?entry\.warnings\.push\(STILL_LOADING\);\s*diagnostics\.loading\.push\(shot\.id\);\s*hooksLog\(session, 'log\.loading', \{\}\);/);
    expect(engine).toContain('shots: [], loading: [], planAgeDays: age };');
    // Each check kept for the next run on the owner's machine: [phase, ms, progress bars, skeletons, texts, content].
    expect(engine).toContain('diag.rounds.push([phase,');
    expect(STILL_LOADING_WARNING).toBe('still_loading');
    const i18n = lens('i18n.js');
    const block = /'log\.loading': \{([\s\S]*?)\},/.exec(i18n)?.[1] ?? '';
    expect(block).toMatch(/en: '/);
    expect(block).toMatch(/'pt-BR': '/);
    expect(block).toMatch(/es: '/);
  });

  it('is the lens 0.3.3 on engine 1.5.2 (0.2.8’s wait and 0.2.9’s pace kept), with the same permissions and DevTools commands', () => {
    const manifest = JSON.parse(lens('manifest.json')) as { version: string; permissions: string[] };
    expect(manifest.version).toBe('0.3.3');
    expect(manifest.permissions).toEqual(['debugger', 'storage']);
    expect(lens('engine.js')).toContain("const VERSION = '1.5.2';");
  });
});

describe('the tab and a screen still loading', () => {
  it('keeps the mark when the package is read', () => {
    const host = 'abc12345.apps.dynatrace.com';
    const url = `https://${host}/ui/apps/dynatrace.services/explorer/services`;
    const result = parseManifest(
      {
        schema: 'pvs.capture.manifest.v1',
        tenantHost: host,
        viewport: { width: 1920, height: 1080 },
        crop: { mode: 'auto' },
        startedAt: '2026-12-06T20:00:00.000Z',
        companionVersion: '1.4.2',
        shots: [
          {
            id: 'root-cause--service-1',
            title: 'Root cause',
            requestedUrl: url,
            finalUrl: url,
            finalAppId: 'dynatrace.services',
            status: 'ok',
            offTenant: false,
            file: 'shots/01_root-cause--service-1.jpg',
            width: 1720,
            height: 1080,
            bytes: 100,
            sha256: 'a'.repeat(64),
            clipX: 200,
            anchors: [],
            maskSuggestions: [],
            timeframeLabel: null,
            pageTitle: null,
            capturedAt: '2026-12-06T20:00:10.000Z',
            warnings: ['still_loading'],
          },
        ],
      },
      host,
    );
    if (!result.ok) throw new Error(`${result.reason} ${result.detail}`);
    expect(result.manifest.shots[0]?.warnings).toContain('still_loading');
  });

  it('waits for a look at a screen still loading, whatever else it answers; the same screen without the mark is approved', () => {
    const slot = LAB_PLAN.slots.find((item) => item.kind === 'root-cause') ?? LAB_PLAN.slots.find((item) => item.kind === 'problem');
    if (slot === undefined) throw new Error('lab slot missing');
    const record = labPrint(slot);
    const whole = decide(slot, record, { maskFreeText: true });
    const loading = decide(slot, { ...record, warnings: [...record.warnings, STILL_LOADING_WARNING] }, { maskFreeText: true });
    expect(whole.state).toBe('approved');
    expect(loading.state).toBe('waiting');
    expect(loading.state === 'waiting' ? loading.reasons : []).toEqual(['loading']);
  });
});
