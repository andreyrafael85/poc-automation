import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { CYCLE_CODE, EXECUTIVE_HIDDEN_ROUTES, NAVIGATION, STORY_STAGES, isRouteVisible, stageOf } from '../config/navigation';
import { parsePrivate, parseShared } from '../config/persistence';
import { entryFor } from '../i18n/strings';
import { parsePocPlan } from '../models/pocPlan';
import { truncPct } from '../utils/truncPct';

/**
 * 3.9.1 — 3.9.0 on 3.8.8. What this release must never break: a PoC saved by either line opens with everything it had;
 * the menu is the Autonomous Value Cycle and covers every page once; a percentage on screen is never rounded up.
 */

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), 'utf8');

const UUID = '00000000-1111-4222-8333-444455556666';
const ref = (id: string) => ({ id, name: `PoC ${id}`, createdAt: '2026-11-20T10:00:00.000Z', createdBy: 'se@example.com', shared: true });

describe('a PoC saved before 3.9.1 opens with everything it had', () => {
  it('keeps what 3.8.8 saved: the service user, the account, the guardians, the budget and the economy mode', () => {
    const saved = {
      startDate: '2026-11-20',
      endDate: '2026-12-20',
      criteria: [{ id: 'c1', metric: 'coverage.categories', operator: '>=', target: 75, text: '', origin: 'Kick-off', manualStatus: 'pending' }],
      dashboard: ref('d1'),
      detectorActor: UUID.toUpperCase(),
      detectorActorName: 'poc-automation-detectors',
      accountUuid: UUID,
      guardians: [{ ...ref('g1'), kind: 'slos' }, { ...ref('g2'), kind: 'services' }],
      consumption: { budgetGiB: 50, economy: true },
    };
    const plan = parsePocPlan(saved);
    expect(plan.startDate).toBe('2026-11-20');
    expect(plan.criteria).toHaveLength(1);
    expect(plan.dashboard?.id).toBe('d1');
    expect(plan.detectorActor).toBe(UUID);
    expect(plan.detectorActorName).toBe('poc-automation-detectors');
    expect(plan.accountUuid).toBe(UUID);
    expect(plan.guardians?.map((guardian) => guardian.kind)).toEqual(['slos', 'services']);
    expect(plan.consumption).toEqual({ budgetGiB: 50, economy: true });
  });

  it('keeps what 3.9.0 saved: the plan, the budget, no service user and no guardian', () => {
    const plan = parsePocPlan({ startDate: '2026-11-01', endDate: null, criteria: [], dashboard: null, consumption: { budgetGiB: 20, economy: false } });
    expect(plan.startDate).toBe('2026-11-01');
    expect(plan.consumption).toEqual({ budgetGiB: 20, economy: false });
    expect(plan.detectorActor).toBeUndefined();
    expect(plan.guardians).toBeUndefined();
  });

  it('reads a whole saved document of either line, and refuses a service user that is not an id', () => {
    const doc = { v: 1, rev: 3, savedAt: '2026-11-29T12:00:00.000Z', savedBy: 'se@example.com', parameters: { customerName: 'Acme' }, pillars: ['resilience'], poc: { detectorActor: 'a person' } };
    const shared = parseShared(JSON.stringify(doc));
    expect(shared?.parameters.customerName).toBe('Acme');
    expect(shared?.pillars).toEqual(['resilience']);
    expect(shared?.poc.detectorActor).toBeUndefined();
    expect(parsePrivate(JSON.stringify({ v: 1, locale: 'es' }))?.locale).toBe('es');
  });
});

describe('the menu is the Autonomous Value Cycle', () => {
  it('shows every page of the menu in exactly one stage', () => {
    const inStages = STORY_STAGES.flatMap((stage) => stage.routes);
    expect(new Set(inStages).size).toBe(inStages.length);
    expect([...inStages].sort()).toEqual(NAVIGATION.map((section) => section.route).sort());
  });

  it('numbers the six stages of the cycle as the framework does, in order', () => {
    const cycle = STORY_STAGES.filter((stage) => CYCLE_CODE[stage.id] !== undefined);
    expect(cycle.map((stage) => `${CYCLE_CODE[stage.id] ?? ''} ${entryFor(stage.labelKey).en}`)).toEqual([
      '00 Foundation',
      '01 Context',
      '02 Cause',
      '03 Impact',
      '04 Action',
      '05 Prevention',
    ]);
    // Each stage of the cycle explains itself with the framework's own objective (features/valueCycle/framework.ts).
    for (const stage of cycle) expect(stage.blurbKey, stage.id).toMatch(/^cva\.\w+\.objective$/);
  });

  it('keeps the SE\'s own work and the commercial pages out of executive mode', () => {
    // Executive mode also takes commercial data away (App.tsx wraps the pages in CommercialScope allow={!executiveMode}).
    const audience = { executiveMode: true, commercialVisible: false, restricted: false };
    for (const id of ['manage', 'next'] as const) {
      const stage = STORY_STAGES.find((item) => item.id === id);
      expect(stage?.routes.filter((route) => isRouteVisible(route, audience)), id).toEqual([]);
    }
    // What the customer follows stays: where the PoC is, Pulse's assessment, the cause, the result.
    for (const route of ['/', '/timeline', '/coverage', '/pulse', '/problems', '/executive']) expect(EXECUTIVE_HIDDEN_ROUTES.has(route), route).toBe(false);
  });

  it('keeps every stage reachable and the crumb consistent with the menu', () => {
    expect(stageOf('/automation')?.stage.showStage).toBe(true);
    expect(stageOf('/opportunities')?.stage.showStage).toBe(true);
    expect(read('ui/app/components/SectionIntro.tsx')).toContain('located.stage.showStage === true');
    expect(read('ui/app/components/StageNav.tsx')).toContain('data-testid="nav-cycle-head"');
  });

  it('tells the PoC Builder\'s kits by the stage of the cycle they carry out', () => {
    const builder = read('ui/app/pages/PocBuilder.tsx');
    expect(builder).toContain("anomaly: 'cause'");
    expect(builder).toContain("slos: 'prevention'");
    expect(builder).toContain('data-testid={`builder-cycle-${id}`}');
  });
});

describe('a percentage on screen is never rounded up', () => {
  it('cuts toward zero and keeps a float that is exact on paper', () => {
    expect(truncPct(85.48)).toBe(85);
    expect(truncPct(99.57 * 10) / 10).toBe(99.5);
    expect(truncPct(0.29 * 100)).toBe(29);
    expect(truncPct(-29.5)).toBe(-29);
    expect(truncPct(0)).toBe(0);
  });

  it('keeps a decimal for a share between 0 and 1, so it never reads as zero', () => {
    expect(read('ui/app/engine/strato/StratoGauge.tsx')).toContain('v > 0 && v < 1 ? truncPct(v * 10) / 10 : truncPct(v)');
  });
});

describe('3.9.3 — no internal names on screen, explanations behind a mark', () => {
  it('keeps a short note whole and moves the rest of a long one behind the information mark', async () => {
    const { leadOf, EXPLAIN_LIMIT } = await import('../components/Explain');
    expect(leadOf('Short note.')).toBeNull();
    const long = 'Capacity comes from the entity model and usage from metrics, so this whole section scans no Grail data. ' +
      'Reclaimable memory is counted only on hosts that never got busy — headroom on a busy host is its margin.';
    expect(long.length).toBeGreaterThan(EXPLAIN_LIMIT);
    expect(leadOf(long)).toEqual({
      lead: 'Capacity comes from the entity model and usage from metrics, so this whole section scans no Grail data.',
      rest: 'Reclaimable memory is counted only on hosts that never got busy — headroom on a busy host is its margin.',
    });
    // No clean sentence break: the note stays whole rather than being cut mid-thought.
    expect(leadOf('x'.repeat(EXPLAIN_LIMIT + 10))).toBeNull();
    // On paper the whole text prints; the mark is screen-only.
    const css = read('ui/app/engine/v6.css');
    expect(css).toMatch(/@media print \{\s*\.pvs-explain__rest \{\s*display: inline;/);
  });

  it('shows the window and rows in footers, with the query id in their tooltip', () => {
    for (const file of ['ui/app/components/CatalogTable.tsx', 'ui/app/components/ChartFrame.tsx', 'ui/app/components/TrendChart.tsx']) {
      expect(read(file), file).toContain("title={t('c.prov.query', { value:");
    }
    expect(entryFor('c.table.footer').en).toBe('Window: {window} · Rows: {rows}');
    expect(entryFor('c.chart.footer').en).toBe('Window: {window}');
  });

  it('names no query id in the captions that used to carry one', () => {
    const ids = /\b(prob|rca|svc|cov|log|k8s|sec|rum|ev)\.[a-z][a-z0-9]*(\.[a-z0-9]+)*\b/;
    for (const key of ['v6.console.caption', 'rca.v4.legend', 'exec.d0.source', 'exp.funnel.legend', 'v6.status.caption', 'asm.depth.caption', 'v6.logconsole.grouped', 'fix.source', 'roi3.back.caption'] as const) {
      const entry = entryFor(key);
      expect(entry.en, key).not.toMatch(ids);
      expect(entry['pt-BR'], key).not.toMatch(ids);
    }
  });
});
