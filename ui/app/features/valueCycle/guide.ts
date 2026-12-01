import type { AutonomyRung, CycleLink } from '../assessment/valueCycleModel';
import { CYCLE_LINKS } from '../assessment/valueCycleModel';
import type { PocPlan } from '../../models/pocPlan';
import { FRAMEWORK_STEPS, type BuilderKit, type FrameworkStep, type PocFact } from './framework';

/**
 * Next release — the value cycle as the SE's and the partner's guide: where the PoC is in the framework and what to do
 * next. Pure: it reads the latest Pulse Assessment reading (criterion by criterion, nothing re-run) and what the PoC
 * already knows (its plan, what the PoC Builder created). A step a reading cannot prove is "declared": the SE or the
 * partner confirms it with the customer; it is never shown as done here.
 */

export interface PulseCriterion {
  value: number;
  met: boolean;
  ratio: boolean;
  label: string;
}

export type PocFacts = Record<PocFact, boolean>;

/** done: a reading proves it · pending: a reading says it is not there yet · declared: to confirm with the customer ·
 *  unknown: it is measured by Pulse and Pulse has no reading yet. */
export type StepState = 'done' | 'pending' | 'declared' | 'unknown';

export interface StepReading {
  step: FrameworkStep;
  state: StepState;
  /** The Pulse criterion behind the reading, and its value, when one was read. */
  measured: { id: string; value: number; ratio: boolean; label: string } | null;
  /** Where the proof came from. */
  source: 'pulse' | 'poc' | 'declared' | null;
}

export type StageState = 'done' | 'active' | 'ahead';

export interface StageReading {
  stage: CycleLink;
  state: StageState;
  steps: StepReading[];
  /** Measured exit steps still to do. */
  remaining: number;
  /** The exit criterion, in numbers: measured exit steps proven of all measured exit steps, and those to confirm. */
  exit: { done: number; measured: number; declared: number };
  /** Every measured exit step is proven (whatever the order of the stages: they advance in waves). */
  exitMet: boolean;
}

export interface GuideReading {
  stages: StageReading[];
  current: CycleLink | null;
  next: StepReading[];
  /** Pulse has a reading to measure the steps with. */
  measured: boolean;
}

const isMeasured = (step: FrameworkStep) => step.proofs.some((proof) => proof.kind !== 'declared');

/** The state of one step from the readings. Any proof that holds proves it. */
export function readStep(step: FrameworkStep, pulse: Record<string, PulseCriterion> | null, poc: PocFacts): StepReading {
  let measured: StepReading['measured'] = null;
  let sawPulse = false;
  for (const proof of step.proofs) {
    if (proof.kind === 'poc' && poc[proof.fact]) return { step, state: 'done', measured: null, source: 'poc' };
    if (proof.kind === 'pulse' && pulse !== null) {
      for (const id of proof.ids) {
        const reading = pulse[id];
        if (reading === undefined) continue;
        sawPulse = true;
        if (reading.met) return { step, state: 'done', measured: { id, value: reading.value, ratio: reading.ratio, label: reading.label }, source: 'pulse' };
        measured ??= { id, value: reading.value, ratio: reading.ratio, label: reading.label };
      }
    }
  }
  if (!isMeasured(step)) return { step, state: 'declared', measured: null, source: 'declared' };
  const pulseOnly = step.proofs.every((proof) => proof.kind !== 'poc');
  if (pulse === null && pulseOnly) return { step, state: 'unknown', measured: null, source: null };
  return { step, state: 'pending', measured: sawPulse ? measured : null, source: sawPulse ? 'pulse' : step.proofs.some((p) => p.kind === 'poc') ? 'poc' : null };
}

/** Where the PoC is, and the next steps: the current stage's measured exit steps first, then its exit steps to confirm,
 *  then its other measured steps, then the next stage's measured exit steps. At most `limit`. */
export function readGuide(pulse: Record<string, PulseCriterion> | null, poc: PocFacts, limit = 5): GuideReading {
  const readings = FRAMEWORK_STEPS.map((step) => readStep(step, pulse, poc));
  let current: CycleLink | null = null;
  const stages: StageReading[] = CYCLE_LINKS.map((stage) => {
    const steps = readings.filter((reading) => reading.step.stage === stage);
    const remaining = steps.filter((reading) => reading.step.exit && (reading.state === 'pending' || reading.state === 'unknown')).length;
    const exitSteps = steps.filter((reading) => reading.step.exit);
    const exit = {
      done: exitSteps.filter((reading) => reading.state === 'done').length,
      measured: exitSteps.filter((reading) => reading.state !== 'declared').length,
      declared: exitSteps.filter((reading) => reading.state === 'declared').length,
    };
    const exitMet = remaining === 0 && exit.done > 0;
    // The stages advance in waves: one that met its exit criterion reads as met wherever it sits; the current stage is
    // the first that has not; the others wait ahead of it.
    let state: StageState;
    if (exitMet) state = 'done';
    else if (current === null) {
      state = 'active';
      current = stage;
    } else state = 'ahead';
    return { stage, state, steps, remaining, exit, exitMet };
  });

  const next: StepReading[] = [];
  const add = (list: StepReading[]) => {
    for (const reading of list) if (next.length < limit && !next.includes(reading)) next.push(reading);
  };
  const at = stages.findIndex((stage) => stage.stage === current);
  if (at >= 0) {
    const here = stages[at]?.steps ?? [];
    add(here.filter((r) => r.step.exit && r.state === 'pending'));
    add(here.filter((r) => r.step.exit && r.state === 'declared'));
    add(here.filter((r) => !r.step.exit && r.state === 'pending'));
    add((stages[at + 1]?.steps ?? []).filter((r) => r.step.exit && r.state === 'pending'));
  }
  return { stages, current, next, measured: pulse !== null };
}

/** The autonomy ladder the PoC demonstrated, read from the stages (one source for the page): a rung counts when the stage
 *  that proves it met its exit criterion, and every rung below it counts too — Observe: Context; Explain: Cause;
 *  Prioritise: Impact; Propose: Action. "Act" (low-risk actions run on their own by a pre-approved rule) is never
 *  inferred: it is only ever the target agreed. */
export function rungsOf(guide: GuideReading): AutonomyRung[] {
  const met = (stage: CycleLink) => guide.stages.some((entry) => entry.stage === stage && entry.exitMet);
  const ladder: [AutonomyRung, boolean][] = [
    ['observe', met('context')],
    ['explain', met('cause')],
    ['prioritise', met('impact')],
    ['propose', met('action')],
  ];
  const rungs: AutonomyRung[] = [];
  for (const [rung, ok] of ladder) {
    if (!ok) break;
    rungs.push(rung);
  }
  return rungs;
}

/** What the PoC itself proves, from its plan: the plan agreed, and what the PoC Builder created. */
export function pocFactsOf(plan: PocPlan): PocFacts {
  return {
    plan: plan.startDate !== null && plan.endDate !== null && plan.criteria.length > 0,
    dashboards: Object.values(plan.specialtyDashboards ?? {}).some((ref) => ref !== undefined),
    slos: (plan.slos?.length ?? 0) > 0,
    monitors: (plan.monitors?.length ?? 0) > 0,
    detectors: (plan.detectors?.length ?? 0) > 0,
    pipeline: plan.pipeline !== undefined,
  };
}

export interface BuilderRecommendation {
  kit: BuilderKit;
  /** The first open step the kit carries out, in the framework's order. */
  reading: StepReading;
}

/** What the PoC Builder should create now, read from the guide (one order for both pages): the open steps that have a
 *  kit, from the current stage on — its exit steps first —, then the stages behind it; one row per kit. */
export function builderRecommendations(guide: GuideReading, limit = 4): BuilderRecommendation[] {
  const at = Math.max(0, guide.stages.findIndex((stage) => stage.stage === guide.current));
  const order = [...guide.stages.slice(at), ...guide.stages.slice(0, at)];
  const open = (reading: StepReading) => reading.step.builder !== undefined && reading.state !== 'done';
  const out: BuilderRecommendation[] = [];
  for (const stage of order) {
    const steps = stage.steps.filter(open);
    for (const reading of [...steps.filter((r) => r.step.exit), ...steps.filter((r) => !r.step.exit)]) {
      const kit = reading.step.builder as BuilderKit;
      if (out.length < limit && !out.some((entry) => entry.kit === kit)) out.push({ kit, reading });
    }
  }
  return out;
}

/** The stage a kit belongs to: the first step it carries out. */
export function stageOfKit(kit: BuilderKit): FrameworkStep['stage'] {
  return (FRAMEWORK_STEPS.find((step) => step.builder === kit) as FrameworkStep).stage;
}
