import type { AnalysisCtx, EvidencePack, EvidenceWindow, SheetRow, ShotSlot } from '../types';
import { tenantName } from './crossLinks';
import { formatClock, formatCount, formatMs, zoneName } from './sourced';

/**
 * 3.9.8 (the owner, on the 3.9.7 deck: the analytical slides "poderiam ser mais ricas de detalhes para gerar uma impressão
 * técnica interessante ao cliente"): the technical sheet of an analysis slide — up to five "label: value" lines under the
 * findings, each read from the slide's own evidence pack (DQL, Dynatrace Intelligence, RUM). No new query and nothing
 * estimated (AGENTS.md rule 8): a line whose value was not read is left out, never shown as zero. Tenant names go through
 * `tenantName`, as everywhere on the slide; a list that is a top N is never counted as a total (rule 7).
 */

export type { SheetRow };

/** At most this many lines: the box under the findings holds five at the slide's small size. */
export const SHEET_ROWS = 5;

/** The narrative's own duration format (`formatMs`), so a line and a finding never read one value in two units. */
const ms = (value: number, ctx: AnalysisCtx) => formatMs(value, ctx.locale);
const pct = (value: number, ctx: AnalysisCtx) => `${value.toLocaleString(ctx.locale, { maximumFractionDigits: value < 10 ? 2 : 1 })} %`;
const n = (value: number, ctx: AnalysisCtx) => formatCount(value, ctx.locale);
/** A window's length as a reader says it: "30 min", "2 h", "15 dias"; '' when the window is not known. */
const spanOf = (window: EvidenceWindow | null | undefined, ctx: AnalysisCtx): string => {
  if (window == null || !(window.minutes > 0)) return '';
  const minutes = Math.round(window.minutes);
  if (minutes >= 2880 && minutes % 1440 === 0) return ctx.t('prt.sheet.spanDays', { n: n(minutes / 1440, ctx) });
  if (minutes >= 60 && minutes % 60 === 0) return `${n(minutes / 60, ctx)} h`;
  return `${n(minutes, ctx)} min`;
};
/** A time to close, given in minutes, as one says it: "< 1 min", "9 min", "74 min", "3,5 h", "2,1 dias". */
const closeTime = (minutes: number, ctx: AnalysisCtx): string => {
  if (minutes < 1) return '< 1 min';
  if (minutes < 120) return `${n(Math.round(minutes), ctx)} min`;
  const one = (value: number) => value.toLocaleString(ctx.locale, { maximumFractionDigits: 1 });
  if (minutes < 2880) return `${one(minutes / 60)} h`;
  return ctx.t('prt.sheet.spanDays', { n: one(minutes / 1440) });
};
/** A label with the period its value was read over (rule 8: a figure says its window). */
const over = (label: string, span: string) => (span === '' ? label : `${label} (${span})`);
/** "1 failure" or "N failures", so a single one never reads "1 falhas". */
const failuresOf = (value: number, ctx: AnalysisCtx) => (value === 1 ? ctx.t('prt.sheet.failuresOne') : ctx.t('prt.sheet.failures', { n: n(value, ctx) }));
const listed = (names: readonly string[], ctx: AnalysisCtx, shown = 2) => {
  const clean = names.map((name) => tenantName(name, ctx, 40)).filter((name) => name !== '');
  if (clean.length === 0) return null;
  const head = clean.slice(0, shown).join(', ');
  // Never "and N more": the list may be a top N (rule 7), so the rest is not counted.
  return clean.length > shown ? ctx.t('prt.sheet.andMore', { names: head }) : head;
};

function problemRows(slot: ShotSlot, pack: EvidencePack, ctx: AnalysisCtx): SheetRow[] {
  // What the slide does not say already comes first (the KPIs give the duration, the title and chart the root cause): the
  // state, the signals grouped, how often problems happen and close; the window and the root cause last, cut first.
  const rows: SheetRow[] = [];
  const problem = pack.problem;
  const incident = slot.incident;
  if (problem !== undefined) {
    const status = problem.status === null ? null : ctx.t(problem.status.toUpperCase() === 'OPEN' ? 'prt.sheet.open' : 'prt.sheet.closed');
    const parts = [status, problem.severity].filter((part): part is string => part !== null && part !== '');
    if (parts.length > 0) rows.push({ label: ctx.t('prt.sheet.status'), value: parts.join(' · ') });
  }
  if (problem !== undefined && problem.events.length > 0) {
    const kinds = [...new Set(problem.events.map((event) => event.name))];
    const names = listed(kinds, ctx);
    if (names !== null) rows.push({ label: ctx.t('prt.sheet.signals'), value: names });
  }
  const recurrence = pack.recurrence;
  const span = spanOf(pack.windows.recurrence, ctx);
  // A count of every problem of the window (an aggregate, `isTotal`), never the ranked list added up (rule 7).
  if (recurrence?.totalProblems != null) {
    rows.push({
      label: over(ctx.t('prt.sheet.problemsAll'), span),
      value:
        recurrence.rootCaused == null
          ? n(recurrence.totalProblems, ctx)
          : ctx.t('prt.sheet.problemsAllValue', { total: n(recurrence.totalProblems, ctx), rooted: n(recurrence.rootCaused, ctx) }),
    });
  }
  if (recurrence?.medianMin != null && recurrence.p90Min != null) {
    rows.push({
      label: over(ctx.t('prt.sheet.resolution'), span),
      value: ctx.t('prt.sheet.resolutionValue', { median: closeTime(recurrence.medianMin, ctx), p90: closeTime(recurrence.p90Min, ctx) }),
    });
  }
  // `impact` is the platform's impact level (`dt.davis.impact_level`: Services, Application, Infrastructure), as it writes it.
  if (problem !== undefined && problem.impact.length > 0) {
    const levels = [...new Set(problem.impact.map((level) => level.trim()).filter((level) => level !== ''))];
    if (levels.length > 0) rows.push({ label: ctx.t('prt.sheet.impact'), value: levels.join(', ') });
  }
  if (problem !== undefined) {
    const start = formatClock(problem.startIso, ctx.locale, ctx.timeZone);
    const zone = zoneName(problem.startIso, ctx.locale, ctx.timeZone);
    if (problem.endIso !== null) {
      const minutes = Math.round((Date.parse(problem.endIso) - Date.parse(problem.startIso)) / 60_000);
      rows.push({ label: ctx.t('prt.sheet.window'), value: ctx.t('prt.sheet.windowClosed', { start, end: formatClock(problem.endIso, ctx.locale, ctx.timeZone), zone, minutes: n(minutes, ctx) }) });
    } else {
      rows.push({ label: ctx.t('prt.sheet.window'), value: ctx.t('prt.sheet.windowOpen', { start, zone }) });
    }
  }
  const root = incident?.rootCauseName ?? null;
  if (root !== null && root !== '') rows.push({ label: ctx.t('prt.sheet.root'), value: tenantName(root, ctx, 50) });
  return rows;
}

function serviceRows(pack: EvidencePack, ctx: AnalysisCtx): SheetRow[] {
  const rows: SheetRow[] = [];
  // The incident's and the analysis window's lines first; then the captured screen's own window, said as such (the screen
  // may be read days after the incident, so its 30 minutes can be calm beside a finding about the failure).
  const failing = pack.failing;
  const worst = failing?.endpoints[0];
  if (worst !== undefined) rows.push({ label: ctx.t('prt.sheet.worstEndpoint'), value: ctx.t('prt.sheet.worstEndpointValue', { endpoint: tenantName(worst.endpoint, ctx, 40), failures: failuresOf(worst.failures, ctx), rate: pct(worst.failurePct, ctx) }) });
  if (failing?.events != null && failing.events.count > 0) {
    rows.push({ label: over(ctx.t('prt.sheet.davisEvents'), spanOf(pack.windows.day, ctx)), value: `${n(failing.events.count, ctx)} — ${failing.events.categories.slice(0, 2).join(', ')}` });
  }
  const top = pack.callers?.rows[0];
  if (top !== undefined) {
    const failures = top.failures === null ? '' : ctx.t('prt.sheet.callerFailures', { failures: failuresOf(top.failures, ctx) });
    rows.push({ label: ctx.t('prt.sheet.topCaller'), value: `${tenantName(top.name, ctx, 40)}${failures}` });
  }
  const screen = pack.serviceScreen;
  if (screen !== undefined) {
    const rate = screen.requests > 0 ? (100 * screen.failures) / screen.requests : null;
    // The screen may be read days after the incident: then its window says so ("after the incident"), and a calm reading
    // there is the recovery, not a contradiction of the finding about the failure.
    const event = pack.windows.problem ?? pack.windows.incident;
    const screenWindow = pack.windows.screen;
    const after = event !== undefined && screenWindow !== undefined && Date.parse(screenWindow.startIso) >= Date.parse(event.endIso);
    const where = (key: 'requests' | 'responseTime' | 'slowest') => ctx.t(after ? `prt.sheet.${key}After` : `prt.sheet.${key}`);
    const screenSpan = screenWindow === undefined ? `${n(screen.timeframeMinutes, ctx)} min` : spanOf(screenWindow, ctx);
    rows.push({
      label: over(where('requests'), screenSpan),
      value: rate === null ? n(screen.requests, ctx) : ctx.t('prt.sheet.requestsValue', { requests: n(screen.requests, ctx), failures: failuresOf(screen.failures, ctx), rate: pct(rate, ctx) }),
    });
    const times = [screen.avgMs === null ? null : ctx.t('prt.sheet.avg', { value: ms(screen.avgMs, ctx) }), screen.p50Ms === null ? null : `p50 ${ms(screen.p50Ms, ctx)}`].filter((part): part is string => part !== null);
    if (times.length > 0) rows.push({ label: where('responseTime'), value: times.join(' · ') });
    const slowest = [...screen.endpoints].filter((endpoint) => endpoint.p50Ms !== null).sort((a, b) => (b.p50Ms ?? 0) - (a.p50Ms ?? 0))[0];
    if (slowest !== undefined && slowest.p50Ms !== null) rows.push({ label: where('slowest'), value: `${tenantName(slowest.endpoint, ctx, 40)} — p50 ${ms(slowest.p50Ms, ctx)}` });
  }
  return rows;
}

function frontendRows(pack: EvidencePack, ctx: AnalysisCtx): SheetRow[] {
  const rows: SheetRow[] = [];
  const summary = pack.frontend?.screen ?? pack.frontend?.problem ?? pack.frontend?.incident;
  if (summary === undefined) return rows;
  const vitals = [summary.lcpMs === null ? null : `LCP ${ms(summary.lcpMs, ctx)}`, summary.inpMs === null ? null : `INP ${ms(summary.inpMs, ctx)}`, summary.cls === null ? null : `CLS ${summary.cls.toLocaleString(ctx.locale, { maximumFractionDigits: 2 })}`].filter((part): part is string => part !== null);
  if (vitals.length > 0) rows.push({ label: ctx.t('prt.sheet.vitals'), value: vitals.join(' · ') });
  if (summary.ttfbMs !== null) rows.push({ label: ctx.t('prt.sheet.ttfb'), value: ms(summary.ttfbMs, ctx) });
  if (summary.actionP75Ms !== null) rows.push({ label: ctx.t('prt.sheet.actionP75'), value: ms(summary.actionP75Ms, ctx) });
  if (summary.sessions !== null || summary.users !== null) {
    rows.push({ label: over(ctx.t('prt.sheet.sessions'), `${n(summary.timeframeMinutes, ctx)} min`), value: [summary.sessions, summary.users].map((value) => (value === null ? '—' : n(value, ctx))).join(' · ') });
  }
  if (summary.requests !== null && summary.errors !== null) {
    const rate = summary.requests > 0 ? (100 * summary.errors) / summary.requests : null;
    rows.push({ label: ctx.t('prt.sheet.feRequests'), value: rate === null ? n(summary.requests, ctx) : ctx.t('prt.sheet.requestsValue', { requests: n(summary.requests, ctx), failures: summary.errors === 1 ? ctx.t('prt.sheet.errorsOne') : ctx.t('prt.sheet.errors', { n: n(summary.errors, ctx) }), rate: pct(rate, ctx) }) });
  }
  return rows;
}

function k8sRows(pack: EvidencePack, ctx: AnalysisCtx): SheetRow[] {
  const rows: SheetRow[] = [];
  const k8s = pack.k8s;
  if (k8s === undefined) return rows;
  const capacity = k8s.capacity;
  if (capacity !== null && capacity.cpuReq !== null && capacity.cpuAlloc !== null && capacity.cpuAlloc > 0) {
    rows.push({ label: ctx.t('prt.sheet.cpuReserve'), value: ctx.t('prt.sheet.reserveValue', { req: capacity.cpuReq.toLocaleString(ctx.locale, { maximumFractionDigits: 1 }), alloc: capacity.cpuAlloc.toLocaleString(ctx.locale, { maximumFractionDigits: 1 }), unit: 'cores', pct: pct((100 * capacity.cpuReq) / capacity.cpuAlloc, ctx) }) });
  }
  if (capacity !== null && capacity.memReqGiB !== null && capacity.memAllocGiB !== null && capacity.memAllocGiB > 0) {
    rows.push({ label: ctx.t('prt.sheet.memReserve'), value: ctx.t('prt.sheet.reserveValue', { req: capacity.memReqGiB.toLocaleString(ctx.locale, { maximumFractionDigits: 1 }), alloc: capacity.memAllocGiB.toLocaleString(ctx.locale, { maximumFractionDigits: 1 }), unit: 'GiB', pct: pct((100 * capacity.memReqGiB) / capacity.memAllocGiB, ctx) }) });
  }
  if (k8s.churn !== null && k8s.churn.total !== null) rows.push({ label: ctx.t('prt.sheet.restarts'), value: n(k8s.churn.total, ctx) });
  const top = k8s.churn?.rows[0];
  if (top !== undefined) {
    const oom = top.oom === null || top.oom === 0 ? '' : ctx.t('prt.sheet.oom', { oom: n(top.oom, ctx) });
    rows.push({ label: ctx.t('prt.sheet.topWorkload'), value: `${tenantName(top.workload, ctx, 40)} (${tenantName(top.namespace, ctx, 30)}) — ${(top.restarts === 1 ? ctx.t('prt.sheet.restartsOne') : ctx.t('prt.sheet.restartsCount', { count: n(top.restarts, ctx) }))}${oom}` });
  }
  const pressured = [...k8s.workloads].filter((workload) => workload.memOfReqPct !== null).sort((a, b) => (b.memOfReqPct ?? 0) - (a.memOfReqPct ?? 0))[0];
  if (pressured !== undefined && pressured.memOfReqPct !== null) rows.push({ label: ctx.t('prt.sheet.memPressure'), value: `${tenantName(pressured.name, ctx, 40)} — ${pct(pressured.memOfReqPct, ctx)}` });
  return rows;
}

function failedRows(pack: EvidencePack, ctx: AnalysisCtx): SheetRow[] {
  const rows: SheetRow[] = [];
  const failed = pack.failed;
  if (failed === undefined) return rows;
  if (failed.totalRequests > 0) rows.push({ label: over(ctx.t('prt.sheet.failedTotals'), spanOf(pack.windows.screen, ctx)), value: ctx.t('prt.sheet.requestsValue', { requests: n(failed.totalRequests, ctx), failures: failuresOf(failed.totalFailures, ctx), rate: pct((100 * failed.totalFailures) / failed.totalRequests, ctx) }) });
  const top = failed.rows[0];
  if (top !== undefined) {
    const share = failed.totalFailures > 0 ? pct((100 * top.failures) / failed.totalFailures, ctx) : null;
    rows.push({ label: ctx.t('prt.sheet.hotspot'), value: `${tenantName(top.endpoint, ctx, 36)} — ${tenantName(top.name, ctx, 30)}${share === null ? '' : ` (${share})`}` });
  }
  const services = listed([...new Set(failed.rows.map((row) => row.name))], ctx, 3);
  if (services !== null) rows.push({ label: ctx.t('prt.sheet.failingServices'), value: services });
  // The same base as the slide's own number tile (`narrative.ts`): "every call" is said only over ten calls or more.
  const fullFailure = failed.rows.filter((row) => row.ratePct === 100 && row.requests >= 10).map((row) => row.endpoint);
  const always = listed(fullFailure, ctx, 2);
  if (always !== null) rows.push({ label: ctx.t('prt.sheet.alwaysFailing'), value: always });
  return rows;
}

function logsRows(pack: EvidencePack, ctx: AnalysisCtx): SheetRow[] {
  const rows: SheetRow[] = [];
  const logs = pack.logs;
  if (logs === undefined) return rows;
  if (logs.totalErrors !== null) rows.push({ label: over(ctx.t('prt.sheet.errorLogs'), spanOf(pack.windows.screen, ctx)), value: n(logs.totalErrors, ctx) });
  const top = logs.signatures[0];
  if (top !== undefined) {
    rows.push({ label: ctx.t('prt.sheet.topSignature'), value: (top.origins === 1 ? ctx.t('prt.sheet.topSignatureValueOne', { count: n(top.occurrences, ctx) }) : ctx.t('prt.sheet.topSignatureValue', { count: n(top.occurrences, ctx), origins: n(top.origins, ctx) })) });
    if (top.topOrigin !== null && top.topOrigin !== '') rows.push({ label: ctx.t('prt.sheet.topOrigin'), value: tenantName(top.topOrigin, ctx, 50) });
  }
  if (logs.totalErrors !== null && logs.totalErrors > 0 && logs.signatures.length >= 3) {
    const three = logs.signatures.slice(0, 3).reduce((sum, row) => sum + row.occurrences, 0);
    rows.push({ label: ctx.t('prt.sheet.topThree'), value: pct((100 * three) / logs.totalErrors, ctx) });
  }
  if (logs.incidentLogCount !== null) rows.push({ label: ctx.t('prt.sheet.incidentLogs'), value: n(logs.incidentLogCount, ctx) });
  return rows;
}

function topologyRows(pack: EvidencePack, ctx: AnalysisCtx): SheetRow[] {
  const rows: SheetRow[] = [];
  const topology = pack.topology;
  if (topology === undefined) return rows;
  if (topology.services !== null) rows.push({ label: ctx.t('prt.sheet.services'), value: n(topology.services, ctx) });
  if (topology.isolated !== null) rows.push({ label: ctx.t('prt.sheet.isolated'), value: n(topology.isolated, ctx) });
  if (topology.dbServices !== null) rows.push({ label: ctx.t('prt.sheet.databases'), value: n(topology.dbServices, ctx) });
  const hub = topology.hubs[0];
  if (hub !== undefined) rows.push({ label: ctx.t('prt.sheet.hub'), value: ctx.t('prt.sheet.hubValue', { name: tenantName(hub.name, ctx, 40), degree: n(hub.degree, ctx) }) });
  const blast = topology.blast;
  if (blast !== null) rows.push({ label: ctx.t('prt.sheet.blast'), value: ctx.t('prt.sheet.blastValue', { hop1: n(blast.hop1Ids.length, ctx), hop2: n(blast.hop2Ids.length, ctx), apps: n(blast.apps.length, ctx) }) });
  return rows;
}

function vulnRows(pack: EvidencePack, ctx: AnalysisCtx): SheetRow[] {
  const rows: SheetRow[] = [];
  const security = pack.security;
  if (security === undefined) return rows;
  rows.push({ label: ctx.t('prt.sheet.openVulns'), value: n(security.open, ctx) });
  rows.push({ label: ctx.t('prt.sheet.criticalHigh'), value: `${n(security.critical, ctx)} · ${n(security.high, ctx)}` });
  rows.push({ label: ctx.t('prt.sheet.actNow'), value: n(security.actNow, ctx) });
  rows.push({ label: ctx.t('prt.sheet.twoSignals'), value: n(security.twoSignals, ctx) });
  const tech = security.byTechnology[0];
  if (tech !== undefined) rows.push({ label: ctx.t('prt.sheet.topTech'), value: `${tenantName(tech.label, ctx, 30)} — ${n(tech.value, ctx)}` });
  return rows;
}

function hostRows(pack: EvidencePack, ctx: AnalysisCtx): SheetRow[] {
  const rows: SheetRow[] = [];
  const host = pack.host;
  if (host === undefined) return rows;
  if (host.cpuAvg !== null) rows.push({ label: ctx.t('prt.sheet.cpu'), value: host.cpuPeak === null ? pct(host.cpuAvg, ctx) : ctx.t('prt.sheet.avgPeak', { avg: pct(host.cpuAvg, ctx), peak: pct(host.cpuPeak, ctx) }) });
  if (host.memAvg !== null) rows.push({ label: ctx.t('prt.sheet.memory'), value: pct(host.memAvg, ctx) });
  if (host.fleetMedianCpu !== null) rows.push({ label: ctx.t('prt.sheet.fleetMedian'), value: pct(host.fleetMedianCpu, ctx) });
  if (host.hosts !== null) rows.push({ label: ctx.t('prt.sheet.hosts'), value: n(host.hosts, ctx) });
  return rows;
}

/** The technical sheet of an analysis slide: ≤ 5 lines read from its evidence, none for the screens with no evidence. */
export function techSheetFor(slot: ShotSlot, pack: EvidencePack, ctx: AnalysisCtx): SheetRow[] {
  const rows = (() => {
    switch (slot.kind) {
      case 'problem':
        return problemRows(slot, pack, ctx);
      case 'root-cause':
      case 'failing-service':
        return serviceRows(pack, ctx);
      case 'frontend':
        return frontendRows(pack, ctx);
      case 'k8s-cluster':
        return k8sRows(pack, ctx);
      case 'failed-requests':
        return failedRows(pack, ctx);
      case 'logs-errors':
        return logsRows(pack, ctx);
      case 'smartscape':
        return topologyRows(pack, ctx);
      case 'vulnerabilities':
        return vulnRows(pack, ctx);
      case 'host':
        return hostRows(pack, ctx);
      default:
        return [];
    }
  })();
  return rows.filter((row) => row.value.trim() !== '').slice(0, SHEET_ROWS);
}
