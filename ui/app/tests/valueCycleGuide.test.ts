import { describe, expect, it } from 'vitest';

import { FRAMEWORK_STAGES, FRAMEWORK_STEPS } from '../features/valueCycle/framework';
import { builderRecommendations, pocFactsOf, readGuide, readStep, rungsOf, stageOfKit, type PulseCriterion } from '../features/valueCycle/guide';
import { EMPTY_POC_PLAN } from '../models/pocPlan';
import { entryFor } from '../i18n/strings';
import { CAPABILITIES } from '../pulse-assessment/pulse/queries';

/**
 * Next release — the value cycle as the SE's and the partner's guide (the owner's CVA framework): every step proven by a
 * reading the app already has, or declared with the customer; the current stage is the first whose measured exit steps
 * are not all done; the next steps start with what unlocks it.
 */

const met = (value = 100): PulseCriterion => ({ value, met: true, ratio: true, label: 'x' });
const notMet = (value = 10): PulseCriterion => ({ value, met: false, ratio: true, label: 'x' });
const NO_POC = { plan: false, dashboards: false, slos: false, monitors: false, detectors: false, pipeline: false };
const step = (id: string) => {
  const found = FRAMEWORK_STEPS.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(id);
  return found;
};

describe('the framework catalog', () => {
  it('has the six stages of the cycle, each with steps for Dynatrace and for Professional Services', () => {
    expect(FRAMEWORK_STAGES.map((stage) => stage.id)).toEqual(['foundation', 'context', 'cause', 'impact', 'action', 'prevention']);
    for (const stage of FRAMEWORK_STAGES) {
      const steps = FRAMEWORK_STEPS.filter((entry) => entry.stage === stage.id);
      expect(steps.some((entry) => entry.owner === 'dt'), stage.id).toBe(true);
      expect(steps.some((entry) => entry.owner === 'ps'), stage.id).toBe(true);
      expect(steps.some((entry) => entry.exit), stage.id).toBe(true);
    }
  });

  it('runs the three tracks through every stage', () => {
    for (const stage of FRAMEWORK_STAGES) {
      for (const track of ['ai', 'security', 'mcp'] as const) {
        expect(FRAMEWORK_STEPS.some((entry) => entry.stage === stage.id && entry.track === track), `${stage.id} ${track}`).toBe(true);
      }
    }
  });

  it('measures only with criteria Pulse Assessment has, and links only official documentation', () => {
    const pulseIds = new Set((CAPABILITIES as { criteria: { id: string }[] }[]).flatMap((cap) => cap.criteria.map((c) => c.id)));
    for (const entry of FRAMEWORK_STEPS) {
      for (const proof of entry.proofs) if (proof.kind === 'pulse') for (const id of proof.ids) expect(pulseIds.has(id), `${entry.id} ${id}`).toBe(true);
      if (entry.doc !== null) expect(entry.doc.startsWith('https://docs.dynatrace.com/docs/'), entry.id).toBe(true);
    }
  });

  it('speaks both languages for every stage and step', () => {
    for (const stage of FRAMEWORK_STAGES) for (const key of [stage.objective, stage.prerequisites, stage.exit, stage.alone]) expect(entryFor(key)['pt-BR'], key).toBeTruthy();
    for (const entry of FRAMEWORK_STEPS) expect(entryFor(entry.text)['pt-BR'], entry.id).toBeTruthy();
  });
});

describe('a step', () => {
  it('is done when any of its Pulse criteria is met, with the criterion behind it', () => {
    const reading = readStep(step('c.owners'), { sd10: met(72) }, NO_POC);
    expect(reading.state).toBe('done');
    expect(reading.measured?.id).toBe('sd10');
    expect(reading.source).toBe('pulse');
  });

  it('is to do when Pulse read it below its line, and shows the value', () => {
    const reading = readStep(step('c.instrumented'), { a18: notMet(12) }, NO_POC);
    expect(reading.state).toBe('pending');
    expect(reading.measured?.value).toBe(12);
  });

  it('waits for Pulse when Pulse has no reading yet — never "to do" without a reading', () => {
    expect(readStep(step('c.instrumented'), null, NO_POC).state).toBe('unknown');
  });

  it('is proven by the PoC itself when the PoC knows it', () => {
    expect(readStep(step('f.plan'), null, { ...NO_POC, plan: true }).state).toBe('done');
    expect(readStep(step('p.slos'), null, { ...NO_POC, slos: true }).source).toBe('poc');
  });

  it('is to confirm with the customer when no reading can prove it — never shown as done', () => {
    const reading = readStep(step('c.workshop'), { sd10: met() }, NO_POC);
    expect(reading.state).toBe('declared');
  });
});

describe('the guide', () => {
  it('starts at the Foundation while its measured exit steps are open', () => {
    const guide = readGuide({ a12: notMet() }, NO_POC);
    expect(guide.current).toBe('foundation');
    expect(guide.next[0]?.step.exit).toBe(true);
  });

  it('moves to the first stage whose measured exit steps are not all done, and lists what unlocks it first', () => {
    const pulse = { a12: met(), i29: met(), a18: notMet(12), sd10: met() };
    const guide = readGuide(pulse, { ...NO_POC, plan: true });
    expect(guide.stages.find((stage) => stage.stage === 'foundation')?.state).toBe('done');
    expect(guide.current).toBe('context');
    expect(guide.next[0]?.step.id).toBe('c.instrumented');
    // Then the exit steps to confirm with the customer.
    expect(guide.next.some((reading) => reading.step.id === 'c.workshop')).toBe(true);
    expect(guide.next.length).toBeLessThanOrEqual(5);
  });

  it('marks the stages after the current one as ahead', () => {
    const guide = readGuide({ a12: notMet() }, NO_POC);
    expect(guide.stages.filter((stage) => stage.state === 'ahead').map((stage) => stage.stage)).toEqual(['context', 'cause', 'impact', 'action', 'prevention']);
  });
});

describe('the autonomy ladder', () => {
  it('never runs ahead of the stages: no rung while Context has not met its exit criterion, however much else is done', () => {
    // Root cause, impact and automated response all met — but Context is still open.
    const pulse = { a12: met(), i29: met(), a18: notMet(12), sd10: met(), a14: met(), g6: met(), d1: met(), b1: met(), a15: met(), g8: met() };
    expect(rungsOf(readGuide(pulse, { ...NO_POC, plan: true }))).toEqual([]);
  });

  it('climbs one rung per stage that met its exit criterion, in order', () => {
    const pulse = { a12: met(), i29: met(), a18: met(), sd10: met(), a14: met(), g6: met(), d1: notMet(), b1: notMet() };
    expect(rungsOf(readGuide(pulse, { ...NO_POC, plan: true }))).toEqual(['observe', 'explain']);
  });

  it('counts the exit criterion of each stage: measured steps proven, and those to confirm apart', () => {
    const guide = readGuide({ a12: met(), i29: met(), a18: notMet(), sd10: met() }, { ...NO_POC, plan: true });
    expect(guide.stages.find((stage) => stage.stage === 'context')?.exit).toEqual({ done: 2, measured: 3, declared: 1 });
  });
});

describe('the PoC Builder, led by the framework', () => {
  it('gives every kit a step of the framework, and every kit a stage', () => {
    const kits = new Set(FRAMEWORK_STEPS.flatMap((entry) => (entry.builder === undefined ? [] : [entry.builder])));
    expect([...kits].sort()).toEqual(['anomaly', 'dashboards', 'documents', 'openpipeline', 'slos', 'synthetic', 'workflows']);
    expect(stageOfKit('documents')).toBe('foundation');
    expect(stageOfKit('workflows')).toBe('cause');
    expect(stageOfKit('slos')).toBe('prevention');
  });

  it('recommends the kits of the open steps from the current stage on, one row per kit, then the stages behind it', () => {
    const pulse = { a12: met(), i29: met(), a18: notMet(12), sd10: met(), l4: notMet(), l18: notMet() };
    const recs = builderRecommendations(readGuide(pulse, { ...NO_POC, plan: true }));
    // Context is current: its kits first (OpenPipeline and dashboards), then Cause.
    expect(recs.map((rec) => rec.kit).slice(0, 3)).toEqual(['openpipeline', 'dashboards', 'workflows']);
    expect(recs.length).toBeLessThanOrEqual(4);
    expect(new Set(recs.map((rec) => rec.kit)).size).toBe(recs.length);
  });

  it('counts what the Builder created as the step done by the PoC', () => {
    expect(readStep(step('i.synthetic'), null, { ...NO_POC, monitors: true }).state).toBe('done');
    expect(readStep(step('k.tuning'), null, { ...NO_POC, detectors: true }).source).toBe('poc');
    expect(readStep(step('c.logs'), null, { ...NO_POC, pipeline: true }).state).toBe('done');
    const recs = builderRecommendations(readGuide(null, { ...NO_POC, pipeline: true, dashboards: true }));
    expect(recs.some((rec) => rec.kit === 'openpipeline' || rec.kit === 'dashboards')).toBe(false);
  });

  it('reads the facts from the plan', () => {
    expect(pocFactsOf(EMPTY_POC_PLAN)).toEqual(NO_POC);
  });
});
