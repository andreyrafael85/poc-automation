import type { GrailRecord } from '../utils/records';
import { seriesOf, type SeriesPoint } from './series';
import type { PocPlan } from './pocPlan';
import type { ProblemDay } from './pocBaseline';

/**
 * 3.8.6 — the road of the PoC (the owner approved the v8.7 proposal, with his note on the weights): at most ten milestones —
 * the kick-off first, the planned end last, today just before it — and, between them, the most telling moments the PoC
 * really had, chosen by weight. A PoC where the partner created nothing still gets a full road from what was measured, and
 * six backups wait for the PoC where a primary was not measured. Every milestone has a measured day; nothing is estimated
 * (rule 8). Pure: the page passes what it already read.
 */

const DAY_MS = 86_400_000;

export type RoadKind =
  | 'kickoff'
  | 'today'
  | 'end'
  | 'firstRoot'
  | 'firstAutomation'
  | 'dashboards'
  | 'slos'
  | 'monitors'
  | 'detectors'
  | 'guardians'
  | 'pipeline'
  | 'documents'
  | 'rum'
  | 'turn'
  | 'closed100'
  | 'closed1000'
  | 'fastest'
  | 'peak'
  | 'logs'
  | 'quiet'
  // the backups
  | 'closed10000'
  | 'mostRoot'
  | 'under1h'
  | 'rumPeak'
  | 'automationPeak'
  | 'quietWeek';

/**
 * The weight of each kind (the v8.7 proposal; the problems-resolved marks at 100 and 1,000 — the owner: some PoCs see a
 * tenth of 10,000 — with 10,000 a backup). The backups weigh 30, so they only fill what the primaries left.
 */
export const ROAD_WEIGHT: Readonly<Record<Exclude<RoadKind, 'kickoff' | 'today' | 'end'>, number>> = {
  firstRoot: 90,
  firstAutomation: 85,
  dashboards: 80,
  slos: 80,
  monitors: 75,
  detectors: 75,
  guardians: 75,
  pipeline: 75,
  documents: 75,
  rum: 70,
  turn: 70,
  closed100: 60,
  closed1000: 60,
  fastest: 55,
  peak: 50,
  logs: 40,
  quiet: 40,
  closed10000: 30,
  mostRoot: 30,
  under1h: 30,
  rumPeak: 30,
  automationPeak: 30,
  quietWeek: 30,
};

export const ROAD_BACKUPS: readonly RoadKind[] = ['closed10000', 'mostRoot', 'under1h', 'rumPeak', 'automationPeak', 'quietWeek'];

/** What the PoC Builder created counts as "built": its pin sits below the road. */
export const ROAD_BUILT: readonly RoadKind[] = ['dashboards', 'slos', 'monitors', 'detectors', 'guardians', 'pipeline', 'documents'];

/** At most ten cards on the road. */
export const ROAD_MAX = 10;
/** At most two milestones on one day (their pins stack). */
export const ROAD_PER_DAY = 2;

export interface RoadEvent {
  kind: RoadKind;
  /** UTC midnight of the day, ms. */
  day: number;
  /** The number the card tells (a count, minutes, bytes) — null when the milestone is the day itself. */
  value: number | null;
  built: boolean;
}

export interface RoadInput {
  startDate: string;
  endDate: string | null;
  /** The days read, with the problems that began on each (`problemDays`). */
  days: readonly ProblemDay[];
  /** `poc.daily.signals` (succeeded, executions, logBytes per day) and `poc.daily.rum` (actions per day). */
  signals: readonly GrailRecord[];
  rum: readonly GrailRecord[];
  pocPlan: PocPlan;
  now?: Date;
}

export interface Road {
  /** The cards in order, numbered 1… (kick-off first, today and the end last). */
  events: RoadEvent[];
  /** The candidates left out (lower weight or a full day), best first. */
  left: RoadEvent[];
  /** The day number of today, 1 on the start date (null before the start). */
  todayN: number | null;
  /** Days from the start to the planned end, inclusive (null without an end date). */
  total: number | null;
}

const utcDay = (ms: number) => Math.floor(ms / DAY_MS) * DAY_MS;

function series(points: readonly SeriesPoint[], start: number, today: number): { day: number; v: number }[] {
  return points.filter((point) => point.t >= start && point.t <= today && point.v !== null).map((point) => ({ day: point.t, v: point.v ?? 0 }));
}

function firstAbove(points: readonly { day: number; v: number }[]): { day: number; v: number } | null {
  return points.find((point) => point.v > 0) ?? null;
}

function maxOf(points: readonly { day: number; v: number }[]): { day: number; v: number } | null {
  let best: { day: number; v: number } | null = null;
  for (const point of points) if (point.v > 0 && (best === null || point.v > best.v)) best = point;
  return best;
}

/** The earliest creation day of the references given, inside the PoC, and how many there are. */
function builtOf(refs: readonly ({ createdAt: string } | null | undefined)[], start: number, today: number): { day: number; count: number } | null {
  const days = refs
    .filter((ref): ref is { createdAt: string } => ref !== null && ref !== undefined)
    .map((ref) => Date.parse(ref.createdAt))
    .filter((ms) => Number.isFinite(ms))
    .map(utcDay)
    .filter((day) => day >= start && day <= today);
  return days.length === 0 ? null : { day: Math.min(...days), count: days.length };
}

/** Every candidate milestone the reads can date. */
export function roadCandidates(input: RoadInput): RoadEvent[] {
  const now = input.now ?? new Date();
  const start = Date.parse(`${input.startDate}T00:00:00.000Z`);
  const today = utcDay(now.getTime());
  if (!Number.isFinite(start) || start > today) return [];
  const out: RoadEvent[] = [];
  const add = (kind: RoadKind, day: number | null | undefined, value: number | null = null) => {
    if (day === null || day === undefined || day < start || day > today) return;
    out.push({ kind, day, value, built: ROAD_BUILT.includes(kind) });
  };
  const days = input.days.filter((entry) => entry.day >= start && entry.day <= today);
  const complete = days.filter((entry) => entry.day < today);

  // ---- problems
  const firstRoot = days.find((entry) => entry.rootCaused > 0);
  add('firstRoot', firstRoot?.day, firstRoot?.rootCaused ?? null);
  const peak = maxOf(days.map((entry) => ({ day: entry.day, v: entry.opened })));
  add('peak', peak?.day, peak?.v ?? null);
  if (complete.length >= 7) {
    let quiet: ProblemDay | null = null;
    for (const entry of complete) if (quiet === null || entry.opened < quiet.opened) quiet = entry;
    if (quiet !== null && quiet.day !== peak?.day) add('quiet', quiet.day, quiet.opened);
  }
  // The turn: the first day the mean of the last seven complete days falls below the first week's.
  if (complete.length >= 14) {
    const mean = (slice: readonly ProblemDay[]) => slice.reduce((sum, entry) => sum + entry.opened, 0) / slice.length;
    const first = mean(complete.slice(0, 7));
    for (let index = 13; index < complete.length; index += 1) {
      if (mean(complete.slice(index - 6, index + 1)) < first) {
        add('turn', complete[index]?.day, null);
        break;
      }
    }
  }
  // Problems resolved since the kick-off, crossing 100, 1,000 and 10,000 (the last a backup).
  let closed = 0;
  const marks: [RoadKind, number][] = [
    ['closed100', 100],
    ['closed1000', 1000],
    ['closed10000', 10000],
  ];
  const crossed = new Set<RoadKind>();
  for (const entry of days) {
    closed += entry.closed;
    for (const [kind, mark] of marks) {
      if (!crossed.has(kind) && closed >= mark) {
        crossed.add(kind);
        add(kind, entry.day, mark);
      }
    }
  }
  // The fastest day to resolve (at least 10 closed), and the first day resolved within an hour on average (at least 5).
  let fastest: { day: number; v: number } | null = null;
  let under1h: { day: number; v: number } | null = null;
  for (const entry of complete) {
    if (entry.closed <= 0 || entry.closedNs <= 0) continue;
    const minutes = entry.closedNs / entry.closed / 60e9;
    if (entry.closed >= 10 && (fastest === null || minutes < fastest.v)) fastest = { day: entry.day, v: Math.round(minutes) };
    if (entry.closed >= 5 && minutes < 60 && under1h === null) under1h = { day: entry.day, v: Math.round(minutes) };
  }
  add('fastest', fastest?.day, fastest?.v ?? null);
  add('under1h', under1h?.day, under1h?.v ?? null);
  const mostRoot = maxOf(days.map((entry) => ({ day: entry.day, v: entry.rootCaused })));
  if (mostRoot !== null && mostRoot.day !== firstRoot?.day) add('mostRoot', mostRoot.day, mostRoot.v);
  // The quietest seven days in a row (a backup), once two weeks are complete.
  if (complete.length >= 14) {
    let best: { day: number; v: number } | null = null;
    for (let index = 6; index < complete.length; index += 1) {
      const sum = complete.slice(index - 6, index + 1).reduce((total, entry) => total + entry.opened, 0);
      if (best === null || sum < best.v) best = { day: complete[index]?.day ?? 0, v: sum };
    }
    add('quietWeek', best?.day, best?.v ?? null);
  }

  // ---- automation, logs and real users
  const signals = input.signals[0];
  const succeeded = series(seriesOf(signals, 'succeeded'), start, today);
  // Like `firstAutomationDay`: a workflow already running on the first day is not something the PoC achieved.
  if (succeeded.length > 0 && (succeeded[0]?.v ?? 0) === 0) add('firstAutomation', firstAbove(succeeded)?.day);
  const executions = maxOf(series(seriesOf(signals, 'executions'), start, today));
  add('automationPeak', executions?.day, executions?.v ?? null);
  const logs = firstAbove(series(seriesOf(signals, 'logBytes'), start, today));
  add('logs', logs?.day, logs?.v ?? null);
  const actions = series(seriesOf(input.rum[0], 'actions'), start, today);
  const rum = firstAbove(actions);
  add('rum', rum?.day, rum?.v ?? null);
  const rumPeak = maxOf(actions);
  if (rumPeak !== null && rumPeak.day !== rum?.day) add('rumPeak', rumPeak.day, rumPeak.v);

  // ---- what the PoC Builder created (its inventory keeps each creation's date)
  const plan = input.pocPlan;
  const built: [RoadKind, readonly ({ createdAt: string } | null | undefined)[]][] = [
    ['dashboards', [plan.dashboard, ...Object.values(plan.specialtyDashboards ?? {})]],
    ['slos', plan.slos ?? []],
    ['monitors', plan.monitors ?? []],
    ['detectors', plan.detectors ?? []],
    ['guardians', plan.guardians ?? []],
    ['pipeline', [plan.pipeline]],
    ['documents', [plan.notebook, plan.launchpad]],
  ];
  for (const [kind, refs] of built) {
    const found = builtOf(refs, start, today);
    if (found !== null) add(kind, found.day, found.count);
  }
  return out;
}

const weightOf = (event: RoadEvent) => (event.kind in ROAD_WEIGHT ? ROAD_WEIGHT[event.kind as keyof typeof ROAD_WEIGHT] : 0);

/**
 * The road: the kick-off, the chosen milestones in date order, today, and the planned end (or the end, once it has passed).
 * The milestones are chosen by weight, at most two a day (the kick-off and today count), a tie going to the one farthest
 * from those already chosen, then to the earlier day.
 */
export function pocRoad(input: RoadInput): Road {
  const now = input.now ?? new Date();
  const start = Date.parse(`${input.startDate}T00:00:00.000Z`);
  const today = utcDay(now.getTime());
  if (!Number.isFinite(start) || start > today) return { events: [], left: [], todayN: null, total: null };
  const end = input.endDate === null ? Number.NaN : Date.parse(`${input.endDate}T00:00:00.000Z`);
  const hasEnd = Number.isFinite(end) && end > start;
  const fixed: RoadEvent[] = [{ kind: 'kickoff', day: start, value: null, built: false }];
  // Once the planned end has passed, the PoC is over: the end closes the road and "today" is not drawn.
  const ended = hasEnd && end < today;
  if (today > start && !ended) fixed.push({ kind: 'today', day: today, value: null, built: false });
  if (hasEnd && end !== today) fixed.push({ kind: 'end', day: end, value: null, built: false });
  const slots = ROAD_MAX - fixed.length;

  const perDay = new Map<number, number>();
  for (const event of fixed) perDay.set(event.day, (perDay.get(event.day) ?? 0) + 1);
  const chosen: RoadEvent[] = [];
  // Once the PoC has ended, what came after its end is not part of its road.
  const left = roadCandidates(input).filter((event) => !ended || event.day <= end);
  const anchors = () => [...fixed, ...chosen].map((event) => event.day);
  while (chosen.length < slots) {
    const open = left.filter((event) => (perDay.get(event.day) ?? 0) < ROAD_PER_DAY);
    if (open.length === 0) break;
    const distance = (event: RoadEvent) => Math.min(...anchors().map((day) => Math.abs(day - event.day)));
    open.sort((a, b) => weightOf(b) - weightOf(a) || distance(b) - distance(a) || a.day - b.day);
    const best = open[0] as RoadEvent;
    chosen.push(best);
    perDay.set(best.day, (perDay.get(best.day) ?? 0) + 1);
    left.splice(left.indexOf(best), 1);
  }
  const order = (kind: RoadKind) => (kind === 'kickoff' ? -1 : kind === 'today' ? 1 : kind === 'end' ? 2 : 0);
  const events = [...fixed, ...chosen].sort((a, b) => a.day - b.day || order(a.kind) - order(b.kind));
  left.sort((a, b) => weightOf(b) - weightOf(a) || a.day - b.day);
  return {
    events,
    left,
    todayN: Math.round((today - start) / DAY_MS) + 1,
    total: hasEnd ? Math.round((end - start) / DAY_MS) + 1 : null,
  };
}
