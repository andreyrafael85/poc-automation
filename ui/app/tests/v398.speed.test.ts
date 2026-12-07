import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * 3.9.8 / lens 0.2.9 (the owner, 2026-12-06: "maximizar este novo teste para a 0.2.9 e deixar performatica"). His 0.2.8 runs
 * (12 screens: 170 s discreet, 147 s live) spent 40–49 s in the plan's fixed pause after a page was already quiet and 12 s
 * counting frames in the discreet capture. The lens keeps 0.2.8's wait and cuts only that idle time.
 */

const root = join(__dirname, '..', '..', '..');
const engine = readFileSync(join(root, 'scripts', 'deck-screen-auto', 'lens', 'engine.js'), 'utf8');

describe('the lens 0.2.9 takes a screen as soon as it is ready', () => {
  it('cuts the plan’s pause to a chart’s entry animation once the page is quiet, and keeps it whole when it is not', () => {
    expect(engine).toContain('const POST_QUIET_MS = 1_000;');
    expect(engine).toContain('diag.ms.pause = settled.quiet ? Math.min(planPause, POST_QUIET_MS) : planPause;');
    expect(engine).toContain('await sleep(diag.ms.pause);');
    // 0.2.8's wait and its two looks again are still there.
    expect(engine).toContain("const settled = await waitQuiet(session, diag, 'settle', SETTLE_MAX_MS);");
    expect(engine).toContain("let look = await recheck(session, diag, 'read', settled.state);");
    expect(engine).toContain("look = await recheck(session, diag, 'shot', look.state);");
  });

  it('waits for the new page itself, in shorter steps, never for the page before it', () => {
    expect(engine).toContain('const NAV_FIRST_MS = 300;');
    expect(engine).toContain('const NAV_STEP_MS = 250;');
    expect(engine).toContain('const fresh = again ? sameExceptHash(href, shot.url) : href !== current;');
    expect(engine).toContain("if (ready === 'complete' && (fresh || performance.now() - navStart > NAV_SAME_PAGE_MS)) break;");
  });

  it('counts the page’s frames in the discreet capture only on the first screen and when a background picture fails', () => {
    expect(engine).toContain('const life = session.placement === undefined ? await pageLife(session) : { visibility: await pageVisibility(session), rafTicks: null };');
    expect(engine).toMatch(/record\.reason = reason;\s*if \(record\.rafTicks === null\) Object\.assign\(record, await pageLife\(session\)\);\s*await raise\(session\);/);
    // A page kept while hidden is still told from its visibility (it waits in the tab).
    expect(engine).toContain("record.outcome === 'background' && record.visibility === 'hidden'");
  });
});
