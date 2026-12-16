import { getQuery } from '../../queries/catalog';
import { getEntityModel } from '../../queries/entityModel';
import type { EntityModel } from '../../queries/types';
import { IMPACT_PDF_SOURCE, pdfWidthsSource } from './impactPdf';
import type { ScheduleTrigger, WorkflowBody } from './pocAutomation';
import { IMPACT_PDF_TYPE, safeDocumentName } from './pocImpact';
import type { SuccessCriterion } from '../../models/pocPlan';

/**
 * 3.9.14 (decision D3 of the v14 proposal, phase 2): the plan's success criteria whose metric the first-day report already
 * reads, each drawn beside its figure as "Target >= 95 % · reached" / "· not yet" — a comparison of the agreed target with
 * the number the workflow itself read, never an estimate. Fixed when the workflow is saved, as the setup lines are.
 */
export const FIRSTDAY_TARGET_METRICS = ['problems.closed', 'problems.open', 'problems.mttr', 'services.traced', 'security.critical'] as const;
export type FirstDayTargetMetric = (typeof FIRSTDAY_TARGET_METRICS)[number];
export interface FirstDayTarget {
  metric: FirstDayTargetMetric;
  operator: '>=' | '<=';
  /** In the metric's own unit: % for the closed share, hours for the time to close, a count for the others. */
  target: number;
}

/** The first criterion of each metric the report reads, with a numeric target. Pure. */
export function firstDayTargets(criteria: readonly SuccessCriterion[]): FirstDayTarget[] {
  const out: FirstDayTarget[] = [];
  for (const metric of FIRSTDAY_TARGET_METRICS) {
    const criterion = criteria.find((item) => item.metric === metric && typeof item.target === 'number' && Number.isFinite(item.target));
    if (criterion !== undefined && criterion.target !== null) out.push({ metric, operator: criterion.operator, target: criterion.target });
  }
  return out;
}

/**
 * 3.9.9 — the PoC Builder's "First day of the PoC" report (the owner's order of 2026-12-07: "precisamos ter um workflow muito
 * bem detalhado para impressionar o cliente e informar como foi o primeiro dia de POC, o que foi configurado, que dados
 * importantes é interessante trazer, gráficos que podem impressionar … tudo de forma positiva").
 *
 * One JavaScript task reads the last 24 hours — what Dynatrace discovered (entities, technologies), the traffic it analysed
 * hour by hour, the busiest services, what Dynatrace Intelligence detected, real users, logs, cloud and runtime security —,
 * writes the report as a PDF (the writer of the problem-impact report, `impactPdf.ts`) kept as ONE document of type `pdf`, and
 * hands the e-mail its subject and Markdown; a second task sends it. Handed to the Workflows app (its intent, or .json) and
 * saved there — the app never writes a workflow, and the PDF is written by the workflow, so neither is in the Register nor in
 * the clean-up (rule 10).
 *
 * Positive is the framing, never the figure: every number is read from the environment, a read that did not answer leaves its
 * part out (rule 8), a list is never added up (rule 7), and there is no money (rule 6). Where a validated catalog query gives
 * the figure, the script carries that query's own text (`getQuery(id).dql`); the two it adds are below with their records.
 */

/** The schedule the workflow carries, turned OFF: the SE runs it with Run at the end of the first day; on, it reports every morning. */
export const FIRSTDAY_CRON = '0 8 * * *';
export const FIRSTDAY_TASKS = { report: 'first_day_report', send: 'send_report' } as const;
export const FIRSTDAY_SCAN_LIMIT_GB = 25;
/** The services the report names (the busiest of the validated ranking, which lists 50): a list, never a total. */
export const FIRSTDAY_SERVICES_SHOWN = 5;
export const FIRSTDAY_TECH_SHOWN = 14;
const JS_ACTION = 'dynatrace.automations:run-javascript';

/** What the workflow's actor needs besides the reads of Settings → Automation: the PDF's document, the log volume, the vulnerabilities. */
export const FIRSTDAY_ACTOR_POLICY = [
  'ALLOW document:documents:read;',
  'ALLOW document:documents:write;',
  'ALLOW storage:system:read;',
  'ALLOW storage:security.events:read;',
  'ALLOW storage:smartscape:read;',
].join('\n');
/** The entities the report names where problems concentrate, and the problems it names by users reached: lists, never totals. */
export const FIRSTDAY_SPOTS_SHOWN = 5;
export const FIRSTDAY_IMPACT_SHOWN = 3;

/**
 * The two reads the report adds to the catalog's (the hour-by-hour shape the charts need). Validated on the lab on 2026-12-07
 * over 24 hours, in the workflow itself as the service user: both lint clean; `traffic` at 0 B (metrics: 5,338,973 requests in
 * 24 hourly points); `problems` one grouped read of dt.davis.problems (693 problems in 4 categories); the whole run — nine
 * reads — scanned 61,748,407 bytes in 10 s. `{F}` and `{T}` are the run's own window (ISO instants the script makes itself, never an input).
 */
export const FIRSTDAY_DQL = {
  traffic: [
    'timeseries { requests = sum(dt.service.request.count), failures = sum(dt.service.request.failure_count),',
    '    responseTime = avg(dt.service.request.response_time) }, interval: 1h',
  ].join('\n'),
  problems: [
    'fetch dt.davis.problems',
    '| filter not(dt.davis.is_duplicate) and event.start >= toTimestamp("{F}") and event.start < toTimestamp("{T}")',
    '| dedup event.id, sort:{timestamp desc}',
    '| summarize problems = count(), rooted = countIf(isNotNull(root_cause_entity_id)), closed = countIf(event.status == "CLOSED"),',
    '    active = countIf(event.status == "ACTIVE"), withUsers = countIf(dt.davis.affected_users_count > 0),',
    '    closedNs = sum(if(event.status == "CLOSED", resolved_problem_duration)), timed = countIf(event.status == "CLOSED" and isNotNull(resolved_problem_duration)),',
    '    by:{hour = bin(event.start, 1h), category = event.category}',
  ].join('\n'),
  // 3.9.9, from the colleague's first-day report (the owner's order of 2026-12-07): where the problems of the window
  // concentrate and which reached the most users — the same problems as above (began in the window, one record each,
  // duplicates out), so every count of the report agrees —, the relations Smartscape keeps and the events evaluated.
  // Validated on the lab on 2026-12-07 over 24 hours, estimates first: hotspots and impact 57,092,125 bytes each (5 and 3
  // rows; 704 problems, 13 open, 26 with users in the same window), relations 0 B (68,455), events 455,027,478 bytes (15,111).
  hotspots: [
    'fetch dt.davis.problems',
    '| filter not(dt.davis.is_duplicate) and event.start >= toTimestamp("{F}") and event.start < toTimestamp("{T}")',
    '| dedup event.id, sort:{timestamp desc}',
    '| sort event.start asc',
    '| expand e = smartscape.affected_entities',
    '| summarize problems = count(), active = countIf(event.status == "ACTIVE"), names = collectDistinct(event.name, maxLength: 3),',
    '    users = max(dt.davis.affected_users_count), lastDisplay = takeLast(display_id), lastId = takeLast(event.id),',
    '    by:{eid = e[id], ename = e[name], etype = e[type]}',
    '| filter isNotNull(ename)',
    '| sort problems desc, users desc',
    `| limit ${FIRSTDAY_SPOTS_SHOWN}`,
  ].join('\n'),
  impact: [
    'fetch dt.davis.problems',
    '| filter not(dt.davis.is_duplicate) and event.start >= toTimestamp("{F}") and event.start < toTimestamp("{T}")',
    '| dedup event.id, sort:{timestamp desc}',
    '| filter dt.davis.affected_users_count > 0',
    '| sort dt.davis.affected_users_count desc',
    `| limit ${FIRSTDAY_IMPACT_SHOWN}`,
    '| fields event.id, display_id, event.name, event.status, event.category, users = dt.davis.affected_users_count,',
    '    entities = smartscape.affected_entities[][name]',
  ].join('\n'),
  relations: 'smartscapeEdges "*"\n| summarize relations = count()',
  events: 'fetch dt.davis.events\n| summarize events = count()',
} as const;

/** The reads, in the order the script runs them: the catalog's own text where one exists. Pure. */
export function firstDayQueries(model: EntityModel = getEntityModel()): Record<string, { dql: string; window: 'day' | 'entities' | 'recent' }> {
  // 3.9.17: on a Smartscape-only environment the catalog reads come as their twins (`getQuery` follows the model) and the
  // problems count their root causes on `root_cause.smartscape_entity` (the classic field is empty on every problem there).
  const problems = model === 'smartscape' ? FIRSTDAY_DQL.problems.replace('isNotNull(root_cause_entity_id)', 'isNotNull(root_cause.smartscape_entity)') : FIRSTDAY_DQL.problems;
  return {
    inventory: { dql: getQuery('cov.inventory', model).dql, window: 'entities' },
    technologies: { dql: getQuery('proc.technologies', model).dql, window: 'entities' },
    cloud: { dql: getQuery('cloud.hosts', model).dql, window: 'entities' },
    traffic: { dql: FIRSTDAY_DQL.traffic, window: 'day' },
    services: { dql: getQuery('svc.ranking', model).dql, window: 'day' },
    problems: { dql: problems, window: 'day' },
    hotspots: { dql: FIRSTDAY_DQL.hotspots, window: 'day' },
    impact: { dql: FIRSTDAY_DQL.impact, window: 'day' },
    relations: { dql: FIRSTDAY_DQL.relations, window: 'entities' },
    events: { dql: FIRSTDAY_DQL.events, window: 'day' },
    rum: { dql: getQuery('rum.funnel').dql, window: 'day' },
    logs: { dql: getQuery('log.ingest').dql, window: 'day' },
    // The catalog pins this one to its last 30 minutes (the state reports repeat): the same window here.
    security: { dql: getQuery('sec.posture').dql, window: 'recent' },
  };
}

/** The generic PDF writer of `impactPdf.ts` (pages, fonts, shapes, wrapped text, the logo), without the impact report's own layout. */
export const PDF_WRITER_SOURCE = IMPACT_PDF_SOURCE.slice(0, IMPACT_PDF_SOURCE.indexOf('// ---- The report, laid out'));

/**
 * The shaping of each read, as plain JavaScript (it runs in the workflow; tested here). Each function takes the records of one
 * read, or null when it did not answer, and gives the report's figures or null — never a zero in place of an absence.
 */
export const FIRSTDAY_SHAPE_SOURCE = String.raw`function fill(text, values) { return String(text).replace(/\{(\w+)\}/g, function (m, k) { return values[k] === undefined ? m : String(values[k]); }); }
function fmt(n, cfg) { var v = Math.round(Number(n || 0)); var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, cfg.thousands); return (v < 0 ? "-" : "") + s; }
function clip(s, n) { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
function when(iso) { return String(iso || "").slice(0, 16).replace("T", " "); }
function fdNum(v) { if (v === null || v === undefined || v === "") return null; var n = Number(v); return isFinite(n) ? n : null; }
// A share cut at two decimals, never rounded up (99.996 reads 99.99).
function fdPct(part, whole, cfg) {
  if (!(whole > 0)) return null;
  var p = Math.floor((part / whole) * 10000) / 100;
  return fdDec(p, 2, cfg);
}
function fdDec(v, digits, cfg) {
  var f = Math.pow(10, digits), cut = Math.floor(Number(v) * f) / f;
  var parts = cut.toFixed(digits).split(".");
  var whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, cfg.thousands);
  var frac = (parts[1] || "").replace(/0+$/, "");
  return frac ? whole + (cfg.thousands === "." ? "," : ".") + frac : whole;
}
function fdDuration(ns, cfg) {
  var min = Math.round(Number(ns) / 6e10);
  if (min < 1) return "< 1 min";
  if (min < 60) return min + " min";
  var h = Math.floor(min / 60), m = min % 60;
  return fmt(h, cfg) + " h" + (m ? " " + m + " min" : "");
}
function fdMs(us, cfg) { var ms = Number(us) / 1000; return ms >= 1000 ? fdDec(ms / 1000, 2, cfg) + " s" : fdDec(ms, ms < 10 ? 1 : 0, cfg) + " ms"; }
function fdInventory(rows) {
  if (!rows) return null;
  var by = {};
  rows.forEach(function (r) { by[String(r.category)] = fdNum(r.value); });
  var keys = { hosts: "Hosts", services: "Services", processes: "Process instances", clusters: "Kubernetes clusters", workloads: "Kubernetes workloads",
    webApps: "Web applications", mobileApps: "Mobile applications", synthetic: "Synthetic monitors" };
  var out = { total: null };
  Object.keys(keys).forEach(function (k) {
    var v = by[keys[k]];
    out[k] = v === undefined ? null : v;
    if (out[k] !== null) out.total = (out.total || 0) + out[k];
  });
  return out.total === null ? null : out;
}
function fdTech(rows, shown) {
  if (!rows) return null;
  var seen = {}, names = [];
  rows.forEach(function (r) {
    var m = /(?:^|,)\s*type:([^,]+)/.exec(String(r.softwareTechnologies || ""));
    var type = m ? m[1].trim() : "";
    if (!type || type === "null" || type === "Not reported" || /dynatrace|oneagent/i.test(type) || seen[type]) return;
    seen[type] = true;
    names.push(type.replace(/_/g, " "));
  });
  return names.length ? { count: names.length, names: names.slice(0, shown) } : null;
}
function fdSeries(a) { return Array.isArray(a) ? a.slice(-24).map(function (v) { return fdNum(v) || 0; }) : []; }
function fdTraffic(rows) {
  var r = rows && rows[0];
  if (!r) return null;
  var hourly = fdSeries(r.requests), failed = fdSeries(r.failures);
  var requests = hourly.reduce(function (a, b) { return a + b; }, 0);
  if (!(requests > 0)) return null;
  var failures = failed.reduce(function (a, b) { return a + b; }, 0);
  var rts = (Array.isArray(r.responseTime) ? r.responseTime : []).map(fdNum).filter(function (v) { return v !== null; });
  return { requests: requests, failures: failures, hourly: hourly, responseUs: rts.length ? rts.reduce(function (a, b) { return a + b; }, 0) / rts.length : null };
}
function fdServices(rows, shown) {
  if (!rows || !rows.length) return null;
  return rows.slice(0, shown).map(function (r) {
    return { name: String(r.name || r.serviceId || "—"), requests: fdNum(r.totalRequests) || 0, failures: fdNum(r.totalFailures) || 0, responseUs: fdNum(r.avgResponseTimeUs) };
  });
}
function fdProblems(rows, fromIso) {
  if (!rows) return null;
  var from = Date.parse(fromIso), hourly = [], cats = {}, i;
  for (i = 0; i < 24; i++) hourly.push(0);
  var out = { total: 0, rooted: 0, closed: 0, active: 0, withUsers: 0, closedNs: 0, timed: 0 };
  rows.forEach(function (r) {
    var n = fdNum(r.problems) || 0;
    out.total += n; out.rooted += fdNum(r.rooted) || 0; out.closed += fdNum(r.closed) || 0; out.active += fdNum(r.active) || 0; out.withUsers += fdNum(r.withUsers) || 0; out.closedNs += fdNum(r.closedNs) || 0; out.timed += fdNum(r.timed) || 0;
    var at = Math.round((Date.parse(String(r.hour).replace(/\.(\d{3})\d*Z$/, ".$1Z")) - from) / 3600e3);
    if (at >= 0 && at < 24) hourly[at] += n;
    var c = String(r.category || "OTHER");
    cats[c] = (cats[c] || 0) + n;
  });
  return { total: out.total, rooted: out.rooted, closed: out.closed, active: out.active, withUsers: out.withUsers, mttrNs: out.timed > 0 ? out.closedNs / out.timed : null, hourly: hourly,
    categories: Object.keys(cats).map(function (c) { return { name: c, n: cats[c] }; }).sort(function (a, b) { return b.n - a.n; }) };
}
function fdRum(rows) {
  if (!rows || !rows.length) return null;
  var out = { actions: 0, satisfied: 0, apps: 0 };
  rows.forEach(function (r) { var a = fdNum(r.actions) || 0; if (a > 0) out.apps++; out.actions += a; out.satisfied += fdNum(r.satisfied) || 0; });
  return out.actions > 0 ? out : null;
}
function fdLogs(rows) {
  if (!rows) return null;
  var row = rows.filter(function (r) { return /Ingest/.test(String(r["event.type"] || "")); })[0];
  var bytes = row ? fdNum(row.bytes) : null;
  return bytes !== null && bytes > 0 ? { bytes: bytes } : null;
}
function fdCloud(rows) {
  if (!rows || !rows.length) return null;
  var names = { EC2: "AWS", AWS: "AWS", AZURE: "Azure", GOOGLE_CLOUD_PLATFORM: "Google Cloud", OPENSTACK: "OpenStack", ORACLE: "Oracle Cloud" };
  var list = rows.map(function (r) { var t = String(r.cloudType || ""); return { name: names[t] || t.replace(/_/g, " "), hosts: fdNum(r.hosts) || 0 }; }).filter(function (c) { return c.hosts > 0; });
  return list.length ? { hosts: list.reduce(function (a, c) { return a + c.hosts; }, 0), providers: list } : null;
}
function fdSecurity(rows) {
  if (!rows || !rows.length) return null;
  var out = { total: 0, critical: 0, high: 0 };
  rows.forEach(function (r) { var n = fdNum(r.vulnerabilities) || 0; out.total += n; if (r.level === "CRITICAL") out.critical += n; if (r.level === "HIGH") out.high += n; });
  return out.total > 0 ? out : null;
}
// Where the problems of the window concentrate: the entities named by the most problems (a list, never added up).
function fdSpots(rows) {
  if (!rows || !rows.length) return null;
  var list = rows.map(function (r) {
    return { name: String(r.ename || ""), type: fdKind(r.etype), problems: fdNum(r.problems) || 0, active: fdNum(r.active) || 0, users: fdNum(r.users),
      names: (Array.isArray(r.names) ? r.names : []).map(String).slice(0, 3), lastId: r.lastId ? String(r.lastId) : "", lastDisplay: r.lastDisplay ? String(r.lastDisplay) : "" };
  }).filter(function (s) { return s.name && s.problems > 0; });
  return list.length ? list : null;
}
// The problems that reached the most users (a list).
function fdImpact(rows) {
  if (!rows || !rows.length) return null;
  var list = rows.map(function (r) {
    return { id: String(r["event.id"] || ""), display: String(r.display_id || ""), name: String(r["event.name"] || ""), open: r["event.status"] === "ACTIVE",
      category: String(r["event.category"] || ""), users: fdNum(r.users) || 0,
      entities: (Array.isArray(r.entities) ? r.entities : []).filter(Boolean).map(String).slice(0, 2) };
  }).filter(function (u) { return u.users > 0; });
  return list.length ? list : null;
}
function fdKind(t) { var s = String(t || "").toLowerCase().replace(/_/g, " ").replace(/^k8s /, "K8s "); return s.charAt(0).toUpperCase() + s.slice(1); }
function fdCount(rows, field) { var r = rows && rows[0]; var v = r ? fdNum(r[field]) : null; return v !== null && v > 0 ? v : null; }
function fdSharePct(part, whole) { return whole > 0 ? Math.floor((part / whole) * 100) : 0; }
function fdCell(s) { return String(s == null ? "" : s).replace(/\|/g, "/").replace(/\s+/g, " ").trim(); }
// "First day" is said only of the PoC's first day: with a start date saved, the window must end within two days of it;
// later runs (the schedule turned on) read "the last 24 hours". Without a start date the SE's own Run is taken as day one.
function fdDayOne(d, cfg) {
  if (!cfg.start) return true;
  var start = Date.parse(cfg.start + "T00:00:00Z");
  return !isFinite(start) || Date.parse(d.to) <= start + 48 * 3600e3;
}
// The lines the e-mail and the PDF's lead share: one per figure that was read.
function fdFacts(d, cfg) {
  var w = cfg.words, out = [];
  if (d.inventory) out.push(fill(w.factEntities, { n: fmt(d.inventory.total, cfg) }));
  if (d.relations) out.push(fill(w.factRelations, { n: fmt(d.relations, cfg) }));
  if (d.technologies) out.push(fill(w.factTech, { n: fmt(d.technologies.count, cfg) }));
  if (d.traffic) out.push(fill(w.factRequests, { n: fmt(d.traffic.requests, cfg), pct: fdPct(d.traffic.requests - d.traffic.failures, d.traffic.requests, cfg) }));
  if (d.problems && d.problems.total > 0) out.push(fill(w.factProblems, { n: fmt(d.problems.total, cfg), closed: fmt(d.problems.closed, cfg) }));
  if (d.problems && d.problems.total === 0) out.push(w.aiQuiet);
  if (d.events) out.push(fill(w.factEvents, { n: fmt(d.events, cfg) }));
  if (d.rum) out.push(fill(w.factRum, { n: fmt(d.rum.actions, cfg), pct: fdPct(d.rum.satisfied, d.rum.actions, cfg) }));
  if (d.logs) out.push(fill(w.factLogs, { gib: fdDec(d.logs.bytes / 1073741824, 1, cfg) }));
  if (d.security) out.push(fill(w.factSecurity, { n: fmt(d.security.total, cfg) }));
  return out;
}
function firstDayEmail(d, cfg, pdfLink, pdfError) {
  var w = cfg.words, md = [];
  var one = fdDayOne(d, cfg);
  md.push("## " + fill(one ? w.mailHeading : w.mailHeadingLater, { customer: cfg.customer }));
  md.push("");
  md.push(fill(one ? w.mailIntro : w.mailIntroLater, { from: when(d.from), to: when(d.to) }));
  md.push("");
  // 3.9.10: the PDF's link first (Dynatrace's e-mail attaches no file), and again at the end.
  if (pdfLink) { md.push("**[" + w.mailPdf + " →](" + pdfLink + ")**"); md.push(""); }
  fdFacts(d, cfg).forEach(function (line) { md.push("- " + line); });
  md.push("");
  var total = d.problems ? d.problems.total : 0, link = function (id, text) { return cfg.env && id ? "[" + text + "](" + cfg.env + "/ui/apps/dynatrace.davis.problems/problem/" + encodeURIComponent(id) + ")" : text; };
  if (d.spots && total > 0) {
    md.push("### " + w.secSpots); md.push("");
    md.push("| " + [w.colEntity, w.colProblems, w.colOpen, w.colKinds].join(" | ") + " |"); md.push("|:---|---:|---:|:---|");
    d.spots.forEach(function (s) {
      md.push("| **" + fdCell(s.name) + "** · " + fdCell(s.type) + " | **" + fmt(s.problems, cfg) + "** · " + fdSharePct(s.problems, total) + "% | " + (s.active ? "**" + fmt(s.active, cfg) + "**" : "-") + " | " +
        fdCell(s.names.join(", ")) + (s.lastDisplay ? " · " + link(s.lastId, fill(w.spotLast, { id: s.lastDisplay })) : "") + " |");
    });
    md.push("");
  }
  if (d.impact) {
    md.push("### " + w.secImpact); md.push("");
    md.push("| " + [w.colUsers, w.colProblem, w.colCategory, w.colState].join(" | ") + " |"); md.push("|---:|:---|:---|:---|");
    d.impact.forEach(function (u) {
      md.push("| **" + fmt(u.users, cfg) + "** | " + link(u.id, u.display) + " " + fdCell(u.name) + (u.entities.length ? " · " + fdCell(u.entities.join(", ")) : "") + " | " +
        fdCell(w.category[u.category] || u.category.replace(/_/g, " ")) + " | " + (u.open ? "**" + w.stateOpen + "**" : w.stateClosed) + " |");
    });
    md.push("");
  }
  if (pdfLink) { md.push("**[" + w.mailPdf + "](" + pdfLink + ")**"); md.push(""); md.push("_" + w.mailHint + "_"); }
  else if (pdfError) md.push("_" + w.pdfFailed + "_");
  md.push("");
  md.push(w.mailClosing);
  md.push("");
  md.push("---");
  md.push("_" + w.method + "_");
  return md.join("\n");
}
function firstDaySubject(d, cfg) {
  var w = cfg.words, one = fdDayOne(d, cfg);
  return clip(d.inventory ? fill(one ? w.subject : w.subjectLater, { customer: cfg.customer, n: fmt(d.inventory.total, cfg) }) : fill(one ? w.subjectPlain : w.subjectPlainLater, { customer: cfg.customer }), 180);
}`;

/** The report's layout, as plain JavaScript over the writer: the band, the lead, the figures, what Dynatrace sees, the hours, the detail. */
export const FIRSTDAY_PDF_SOURCE = String.raw`function fdHour(fromIso, i) { var h = (new Date(fromIso).getUTCHours() + i) % 24; return (h < 10 ? "0" : "") + h; }
function fdNice(max) {
  if (max <= 0) return 1;
  var mag = Math.pow(10, Math.floor(Math.log10(max))), steps = [1, 2, 4, 5, 8, 10];
  for (var i = 0; i < steps.length; i++) if (steps[i] * mag >= max) return steps[i] * mag;
  return 10 * mag;
}
function fdAxis(v, cfg) { return v >= 1e6 ? fdDec(v / 1e6, 1, cfg) + " M" : v >= 1e4 ? fdDec(v / 1e3, 0, cfg) + " k" : fmt(v, cfg); }
function fdHeading(doc, text, next) {
  doc.ensure(24 + Math.min(next || 14, PDF_BOTTOM - PDF_TOP - 24) + 6);
  doc.rect(PDF_M, doc.y + 3, 3, 13, PDF_C.accent, null, 1.5);
  doc.text(PDF_M + 10, doc.y + 14, pdfCodes(text), "B", 12.5, PDF_C.ink);
  doc.y += 25;
}
// A figure card: the label, the value, an optional bar of a part of a whole (share 0-100, from two numbers read) and a context line.
// 3.9.14: the plan's target for a figure (CFG.targets, fixed when the workflow was saved), and its line beside the figure read.
function fdTarget(cfg, metric) {
  var list = cfg.targets || [];
  for (var i = 0; i < list.length; i++) if (list[i].metric === metric) return list[i];
  return null;
}
function fdTargetLine(w, cfg, t, value, unit) {
  if (!t || value === null || value === undefined) return null;
  var met = t.operator === "<=" ? value <= t.target : value >= t.target;
  var shown = unit === "%" ? fdDec(t.target, t.target % 1 === 0 ? 0 : 1, cfg) + "%" : unit === "h" ? fill(w.targetHours, { n: fdDec(t.target, t.target % 1 === 0 ? 0 : 1, cfg) }) : fmt(t.target, cfg);
  return fill(met ? w.targetMet : w.targetNotYet, { op: t.operator, target: shown });
}
function fdCard(doc, x, y, w, h, label, value, sub, colour, share, tick, targetLine) {
  doc.rect(x, y, w, h, "#ffffff", PDF_C.line, 6);
  doc.rect(x, y + 8, 3, h - 16, colour, null, 1.5);
  var labelLines = pdfWrap([{ t: label, f: "R" }], 8, w - 22);
  if (labelLines.length > 1) pdfDraw(doc, x + 12, y + 8, pdfMax(pdfWrap([{ t: label, f: "R" }], 7, w - 22), 2), 7, 8.5, PDF_C.soft);
  else pdfDraw(doc, x + 12, y + 9, labelLines, 8, 10, PDF_C.soft);
  var codes = pdfCodes(value), size = 20;
  while (size > 11 && pdfWidth(codes, "B", size) > w - 24) size -= 1;
  doc.text(x + 12, y + 40, codes, "B", size, PDF_C.ink);
  var subY = y + 48;
  if (share !== undefined && share !== null) {
    fdMeter(doc, x + 12, y + 45, w - 24, 3, share, colour);
    // 3.9.14: the agreed target as a tick on the bar.
    if (tick !== undefined && tick !== null) { var tx = x + 12 + (w - 24) * Math.max(0, Math.min(100, tick)) / 100; doc.line(tx, y + 42.5, tx, y + 50.5, PDF_C.ink, 1); }
    subY = y + 52;
  }
  if (sub) pdfDraw(doc, x + 12, subY, pdfMax(pdfWrap([{ t: sub, f: "R" }], 7, w - 22), 2), 7, 8.5, PDF_C.soft);
  if (targetLine) doc.text(x + 12, y + h - 8, pdfCodes(clip(targetLine, 60)), "B", 6.5, PDF_C.ink);
}
// 3.9.13: the PoC's day, from the plan's dates fixed when the workflow was saved: a strip under the band with the day and a bar to the end.
function fdPocStrip(doc, d, cfg) {
  var w = cfg.words, X = PDF_M, W = PDF_W - 2 * PDF_M;
  if (!cfg.start) return;
  var start = Date.parse(cfg.start + "T00:00:00Z"), to = Date.parse(d.to), end = cfg.end ? Date.parse(cfg.end + "T00:00:00Z") : NaN;
  if (!isFinite(start) || !isFinite(to)) return;
  var day = Math.floor((to - start) / 86400000) + 1;
  if (day < 1) return;
  var total = isFinite(end) && end > start ? Math.floor((end - start) / 86400000) + 1 : null;
  var label = total ? fill(w.stripDayOf, { n: fmt(day, cfg), total: fmt(total, cfg) }) : fill(w.stripDay, { n: fmt(day, cfg) });
  var dates = total ? fill(w.stripDates, { start: cfg.start, end: cfg.end }) : fill(w.stripStart, { start: cfg.start });
  var lw = pdfWidth(pdfCodes(label), "B", 7.5), dw = pdfWidth(pdfCodes(dates), "R", 7);
  doc.text(X, doc.y + 7, pdfCodes(label), "B", 7.5, PDF_C.ink);
  doc.textAt(X + W, doc.y + 7, pdfCodes(dates), "R", 7, PDF_C.faint, "right");
  var bx = X + lw + 10, bw = W - lw - dw - 20;
  if (bw > 40 && total) {
    var share = Math.min(100, (day / total) * 100);
    doc.rect(bx, doc.y + 2, bw, 4, "#e9ebf0", null, 2);
    doc.rect(bx, doc.y + 2, Math.max(4, (bw * share) / 100), 4, PDF_C.accent, null, 2);
    doc.rect(bx + (bw * share) / 100 - 0.5, doc.y - 1, 1, 10, PDF_C.ink, null, 0);
  }
  doc.y += 16;
}
function fdChart(doc, x, y, w, h, title, values, colour, d, cfg) {
  var words = cfg.words;
  doc.rect(x, y, w, h, "#ffffff", PDF_C.line, 6);
  var total = values.reduce(function (a, b) { return a + b; }, 0);
  var max = Math.max.apply(null, values.concat([0])), peak = values.indexOf(max);
  doc.text(x + 10, y + 16, pdfCodes(clip(title, 48)), "B", 9, PDF_C.ink);
  var sub = max > 0 ? fill(words.chartLine, { total: fmt(total, cfg), peak: fmt(max, cfg), hour: fdHour(d.from, peak) + ":00" }) : fill(words.chartNone, { total: fmt(total, cfg) });
  pdfDraw(doc, x + 10, y + 21, pdfMax(pdfWrap([{ t: sub, f: "R" }], 7, w - 20), 1), 7, 8.5, PDF_C.soft);
  var px = x + 34, py = y + 42, pw = w - 44, ph = h - 42 - 20, top = fdNice(max);
  [0, 0.5, 1].forEach(function (f) {
    if (f === 0.5 && top < 2) return;
    var gy = py + ph - f * ph;
    doc.line(px, gy, px + pw, gy, PDF_C.line, 0.5);
    doc.textAt(px - 4, gy + 2.3, pdfCodes(fdAxis(top * f, cfg)), "R", 6.5, PDF_C.faint, "right");
  });
  var n = values.length || 1, slot = pw / n, bw = slot * 0.58;
  values.forEach(function (v, i) {
    if (v <= 0) return;
    var bh = Math.max(1.5, (v / top) * ph);
    doc.rect(px + i * slot + (slot - bw) / 2, py + ph - bh, bw, bh, i === peak ? PDF_C.red : colour, null, Math.min(1.8, bw / 2));
  });
  if (max > 0) doc.textAt(px + peak * slot + slot / 2, py + ph - (max / top) * ph - 3, pdfCodes(fdAxis(max, cfg)), "B", 6.5, PDF_C.red, "center");
  for (var i = 0; i < n; i += 3) doc.textAt(px + i * slot + slot / 2, py + ph + 10, pdfCodes(fdHour(d.from, i) + "h"), "R", 6.5, PDF_C.faint, "center");
}
function fdBullets(doc, items, size, colour) {
  var X = PDF_M, W = PDF_W - 2 * PDF_M;
  items.forEach(function (text) {
    var lines = pdfMax(pdfWrap([{ t: text, f: "R" }], size, W - 16), 4);
    doc.ensure(lines.length * (size + 4) + 4);
    doc.rect(X + 2, doc.y + size * 0.42, 4, 4, colour, null, 2);
    doc.y += pdfDraw(doc, X + 14, doc.y, lines, size, size + 4, PDF_C.ink) + 4;
  });
}
// A track with its filled part, round ends (the fill never shorter than it is tall).
function fdMeter(doc, x, y, w, h, value, colour) {
  doc.rect(x, y, w, h, "#e9ebf0", null, h / 2);
  if (value !== null && value > 0) doc.rect(x, y, Math.max(h, (w * Math.min(100, value)) / 100), h, colour, null, h / 2);
}
function fdSub(doc, text) { doc.text(PDF_M, doc.y + 9, pdfCodes(text), "B", 10.5, PDF_C.ink); doc.y += 17; }
// The whole report as PDF bytes. Pure: the same reading gives the same bytes.
function firstDayPdf(d, cfg) {
  var w = cfg.words, X = PDF_M, W = PDF_W - 2 * PDF_M, gap = 8;
  var doc = pdfDoc();
  var one = fdDayOne(d, cfg), title = one ? w.pdfTitle : w.pdfTitleLater;
  var name = title + (cfg.customer ? " · " + cfg.customer : "");
  // The band: the title and the window; on the right the Dynatrace logo over the chip (the chip alone without the brand).
  doc.rect(X, doc.y, W, 62, PDF_C.band, null, 8);
  var chipCodes = pdfCodes(one ? w.pdfChip : w.pdfChipLater), chipW = pdfWidth(chipCodes, "B", 7.5) + 18;
  var logoH = 15, logoW = PDF_LOGO.shapes.length ? (PDF_LOGO.width * logoH) / PDF_LOGO.height : 0;
  if (logoW) doc.logo(X + W - 16 - logoW, doc.y + 12, logoH);
  var chipY = logoW ? doc.y + 12 + logoH + 8 : doc.y + 23;
  doc.rect(X + W - 16 - chipW, chipY, chipW, 16, PDF_C.chip, null, 8);
  doc.textAt(X + W - 16 - chipW / 2, chipY + 10.6, chipCodes, "B", 7.5, "#ffffff", "center");
  var right = Math.max(chipW, logoW);
  pdfDraw(doc, X + 16, doc.y + 12, pdfMax(pdfWrap([{ t: title, f: "B" }], 20, W - 48 - right), 1), 20, 23, "#ffffff");
  var sub = (cfg.customer ? cfg.customer + " · " : "") + fill(w.window, { from: when(d.from), to: when(d.to) });
  pdfDraw(doc, X + 16, doc.y + 40, pdfMax(pdfWrap([{ t: sub, f: "R" }], 8.5, W - 48 - right), 1), 8.5, 10, PDF_C.bandSub);
  doc.y += 62 + 10;
  fdPocStrip(doc, d, cfg);
  doc.y += 4;
  // The lead.
  var lead = d.inventory ? pdfRuns(w.lead, { n: fmt(d.inventory.total, cfg), customer: cfg.customer }, { n: "B", customer: "B" }, "R") : [{ t: fill(w.leadPlain, { customer: cfg.customer }), f: "R" }];
  doc.y += pdfDraw(doc, X, doc.y, pdfMax(pdfWrap(lead, 10.5, W), 5), 10.5, 15, PDF_C.ink) + 10;
  // The figures: only what was read.
  var cards = [];
  if (d.inventory) cards.push({ l: w.kpiEntities, v: fmt(d.inventory.total, cfg), s: w.kpiEntitiesSub, c: PDF_C.accent });
  if (d.traffic) cards.push({ l: w.kpiRequests, v: fmt(d.traffic.requests, cfg), s: fill(w.kpiRequestsSub, { pct: fdPct(d.traffic.requests - d.traffic.failures, d.traffic.requests, cfg) }), c: PDF_C.blue, share: d.traffic.requests > 0 ? ((d.traffic.requests - d.traffic.failures) / d.traffic.requests) * 100 : null });
  if (d.problems) {
    var closedShare = d.problems.total > 0 ? (d.problems.closed / d.problems.total) * 100 : null, closedT = fdTarget(cfg, "problems.closed"), openT = fdTarget(cfg, "problems.open");
    cards.push({ l: w.kpiProblems, v: fmt(d.problems.total, cfg), s: d.problems.total > 0 ? fill(w.kpiProblemsClosed, { closed: fmt(d.problems.closed, cfg), open: fmt(d.problems.active, cfg) }) : w.kpiProblemsNone, c: PDF_C.orange, share: closedShare,
      tick: closedT && closedShare !== null ? closedT.target : null,
      target: closedT && closedShare !== null ? fdTargetLine(w, cfg, closedT, closedShare, "%") : openT ? fdTargetLine(w, cfg, openT, d.problems.active, "n") : null });
  }
  if (d.technologies) cards.push({ l: w.kpiTech, v: fmt(d.technologies.count, cfg), s: w.kpiTechSub, c: PDF_C.green });
  if (cards.length) {
    var anyTarget = cards.some(function (c) { return !!c.target; });
    var cw = (W - gap * (cards.length - 1)) / cards.length, kh = anyTarget ? 82 : 72;
    cards.forEach(function (c, i) { fdCard(doc, X + i * (cw + gap), doc.y, cw, kh, c.l, c.v, c.s, c.c, c.share, c.tick, c.target); });
    doc.y += kh + 14;
  }
  // What Dynatrace already sees.
  if (d.inventory) {
    var inv = d.inventory;
    var svcT = fdTarget(cfg, "services.traced"), svcLine = svcT ? fdTargetLine(w, cfg, svcT, inv.services, "n") : null;
    var tiles = [[w.invHosts, inv.hosts], [svcLine ? w.invServices + " · " + svcLine : w.invServices, inv.services], [w.invProcesses, inv.processes], [w.invClusters, inv.clusters], [w.invWorkloads, inv.workloads],
      [w.invWebApps, inv.webApps], [w.invMobile, inv.mobileApps], [w.invSynthetic, inv.synthetic], [w.invRelations, d.relations || null]].filter(function (t) { return t[1] !== null && t[1] > 0; });
    if (tiles.length) {
      var per = Math.min(4, tiles.length), tw = (W - gap * (per - 1)) / per, th = 40, rows = Math.ceil(tiles.length / per);
      fdHeading(doc, w.secSees, rows * (th + gap));
      tiles.forEach(function (t, i) {
        var x = X + (i % per) * (tw + gap), y = doc.y + Math.floor(i / per) * (th + gap);
        doc.rect(x, y, tw, th, PDF_C.accentBg, null, 6);
        doc.text(x + 10, y + 19, pdfCodes(fmt(t[1], cfg)), "B", 14, PDF_C.ink);
        var tl = pdfWrap([{ t: t[0], f: "R" }], 7.5, tw - 20);
        if (tl.length > 1) pdfDraw(doc, x + 10, y + 23, pdfMax(pdfWrap([{ t: t[0], f: "R" }], 6.5, tw - 20), 2), 6.5, 7.5, PDF_C.soft);
        else pdfDraw(doc, x + 10, y + 24, tl, 7.5, 9, PDF_C.soft);
      });
      doc.y += rows * (th + gap) + 6;
    }
  }
  // The hours.
  var charts = [];
  if (d.traffic) charts.push({ t: w.chartRequests, v: d.traffic.hourly, c: PDF_C.blue });
  if (d.problems && d.problems.total > 0) charts.push({ t: w.chartProblems, v: d.problems.hourly, c: PDF_C.orange });
  if (charts.length) {
    var chw = (W - gap * (charts.length - 1)) / charts.length, chh = 138;
    fdHeading(doc, w.secHours, chh + 20);
    charts.forEach(function (c, i) { fdChart(doc, X + i * (chw + gap), doc.y, chw, chh, c.t, c.v, c.c, d, cfg); });
    doc.y += chh + 6;
    doc.y += pdfDraw(doc, X, doc.y, pdfMax(pdfWrap([{ t: w.hoursNote, f: "R" }], 7, W), 2), 7, 9, PDF_C.faint) + 12;
  }
  // The technologies.
  if (d.technologies) {
    var names = d.technologies.names.join("  ·  ") + (d.technologies.count > d.technologies.names.length ? "  ·  " + fill(w.techMore, { n: fmt(d.technologies.count - d.technologies.names.length, cfg) }) : "");
    var tl = pdfMax(pdfWrap([{ t: names, f: "B" }], 9, W - 24), 5);
    fdHeading(doc, w.secTech, tl.length * 13 + 30);
    var boxH = tl.length * 13 + 16;
    doc.rect(X, doc.y, W, boxH, PDF_C.accentBg, null, 6);
    pdfDraw(doc, X + 12, doc.y + 9, tl, 9, 13, PDF_C.accent);
    doc.y += boxH + 5;
    doc.y += pdfDraw(doc, X, doc.y, pdfMax(pdfWrap([{ t: w.techNote, f: "R" }], 7, W), 2), 7, 9, PDF_C.faint) + 12;
  }
  // The busiest services.
  if (d.services) {
    var rowH = 19, tableH = 20 + d.services.length * rowH;
    fdHeading(doc, w.secServices, tableH + 20);
    var c2 = X + W * 0.52, c3 = X + W * 0.74, c4 = X + W - 10;
    doc.rect(X, doc.y, W, 20, PDF_C.band, null, 4);
    doc.text(X + 10, doc.y + 13, pdfCodes(w.colService), "B", 7.5, "#ffffff");
    doc.textAt(c2, doc.y + 13, pdfCodes(w.colRequests), "B", 7.5, "#ffffff", "right");
    doc.textAt(c3, doc.y + 13, pdfCodes(w.colSuccess), "B", 7.5, "#ffffff", "right");
    doc.textAt(c4, doc.y + 13, pdfCodes(w.colResponse), "B", 7.5, "#ffffff", "right");
    doc.y += 20;
    var most = Math.max.apply(null, d.services.map(function (s) { return s.requests; }).concat([1]));
    d.services.forEach(function (s, i) {
      if (i % 2 === 1) doc.rect(X, doc.y, W, rowH, "#f6f7fa", null, 0);
      doc.text(X + 10, doc.y + 12.5, pdfCodes(clip(s.name, 40)), "B", 8, PDF_C.ink);
      doc.rect(X + W * 0.3, doc.y + 7.5, Math.max(4, (W * 0.14) * (s.requests / most)), 4, PDF_C.blue, null, 2);
      doc.textAt(c2, doc.y + 12.5, pdfCodes(fmt(s.requests, cfg)), "R", 8, PDF_C.ink, "right");
      pdfChip(doc, c3 - 40, doc.y + 3, 40, fdPct(s.requests - s.failures, s.requests, cfg) + "%", PDF_C.outBg, PDF_C.outInk);
      doc.textAt(c4, doc.y + 12.5, pdfCodes(s.responseUs === null ? "—" : fdMs(s.responseUs, cfg)), "R", 8, PDF_C.ink, "right");
      doc.y += rowH;
    });
    doc.y += 5;
    doc.y += pdfDraw(doc, X, doc.y, pdfMax(pdfWrap([{ t: fill(w.servicesNote, { n: fmt(d.services.length, cfg) }), f: "R" }], 7, W), 2), 7, 9, PDF_C.faint) + 12;
  }
  // Dynatrace Intelligence.
  if (d.problems) {
    var p = d.problems;
    if (p.total === 0) {
      fdHeading(doc, w.secAi, 40);
      doc.y += pdfDraw(doc, X, doc.y, pdfMax(pdfWrap([{ t: w.aiQuiet, f: "R" }], 9.5, W), 3), 9.5, 13.5, PDF_C.ink) + 12;
    } else {
      var stats = [[w.aiDetected, fmt(p.total, cfg)], [w.aiRooted, fmt(p.rooted, cfg)], [w.aiClosed, fmt(p.closed, cfg)]];
      if (d.events) stats.unshift([w.aiEvents, fmt(d.events, cfg)]);
      // 3.9.14: a target sits on a line of its own under its stat (beside the value it ran into the figure).
      var openT = fdTarget(cfg, "problems.open"), mttrT = fdTarget(cfg, "problems.mttr");
      if (p.active > 0 || openT) stats.push([w.aiOpen, fmt(p.active, cfg), openT ? fdTargetLine(w, cfg, openT, p.active, "n") : null]);
      if (p.withUsers > 0) stats.push([w.aiUsers, fmt(p.withUsers, cfg)]);
      if (p.mttrNs !== null) stats.push([w.aiMttr, fdDuration(p.mttrNs, cfg), mttrT ? fdTargetLine(w, cfg, mttrT, p.mttrNs / 3.6e12, "h") : null]);
      var statsH = stats.reduce(function (sum, s) { return sum + 17 + (s[2] ? 9 : 0); }, 0);
      var cats = p.categories.slice(0, 5), catRow = 13, donutR = 27, aiH = 16 + Math.max(statsH, 14 + cats.length * catRow, donutR * 2 + 4) + 8;
      var aiLead = pdfMax(pdfWrap([{ t: w.aiLead, f: "R" }], 9.5, W), 3);
      fdHeading(doc, w.secAi, aiLead.length * 13.5 + aiH + 16);
      doc.y += pdfDraw(doc, X, doc.y, aiLead, 9.5, 13.5, PDF_C.ink) + 8;
      doc.rect(X, doc.y, W, aiH, "#ffffff", PDF_C.line, 6);
      var sy = doc.y + 22;
      stats.forEach(function (s) {
        doc.text(X + 14, sy, pdfCodes(s[0]), "R", 8.5, PDF_C.soft);
        doc.textAt(X + W * 0.44, sy, pdfCodes(s[1]), "B", 10, PDF_C.ink, "right");
        if (s[2]) { doc.text(X + 14, sy + 9, pdfCodes(clip(s[2], 60)), "B", 6.5, PDF_C.ink); sy += 9; }
        sy += 17;
      });
      // 3.9.13: the categories as a donut of the whole (every problem is in one category) with a table legend: name, count, share.
      var bx = X + W * 0.47, bwid = W * 0.53 - 14, catSum = cats.reduce(function (s, c) { return s + c.n; }, 0);
      var catColours = [PDF_C.orange, PDF_C.teal, PDF_C.purple, PDF_C.blue, PDF_C.gold];
      var parts = cats.map(function (c, i) { return { n: c.n, colour: catColours[i % catColours.length] }; });
      var cy = doc.y + 12 + Math.max(donutR, (14 + cats.length * catRow) / 2);
      pdfDonut(doc, bx + donutR, cy, donutR, 9, parts, catSum, fmt(catSum, cfg));
      var lx = bx + donutR * 2 + 12, lw = bwid - donutR * 2 - 12, cCount = lx + lw - 30, cName = lx;
      var ly = doc.y + 12 + Math.max(0, donutR - (14 + cats.length * catRow) / 2);
      doc.text(cName, ly + 7, pdfCodes(w.legendCategory), "B", 6, PDF_C.faint);
      doc.textAt(cCount, ly + 7, pdfCodes(w.legendCount), "B", 6, PDF_C.faint, "right");
      doc.textAt(lx + lw, ly + 7, pdfCodes(w.legendShare), "B", 6, PDF_C.faint, "right");
      doc.line(cName, ly + 10, lx + lw, ly + 10, PDF_C.line, 0.5);
      cats.forEach(function (c, i) {
        var y = ly + 14 + i * catRow, label = w.category[c.name] || c.name.replace(/_/g, " ");
        doc.rect(cName, y + 2, 6, 6, parts[i].colour, null, 1.5);
        doc.text(cName + 10, y + 7.5, pdfCodes(clip(label, 22)), "R", 8, PDF_C.ink);
        doc.textAt(cCount, y + 7.5, pdfCodes(fmt(c.n, cfg)), "B", 8.5, PDF_C.ink, "right");
        doc.textAt(lx + lw, y + 7.5, pdfCodes(fdSharePct(c.n, catSum) + "%"), "R", 8, PDF_C.soft, "right");
        doc.line(cName, y + catRow - 1, lx + lw, y + catRow - 1, "#eceef2", 0.5);
      });
      doc.y += aiH + 14;
    }
  }
  // Where the problems concentrate, and which reached the most users (lists: the entities and problems named, never all).
  if (d.problems && d.problems.total > 0 && d.spots) {
    var spotH = 46, spLead = pdfMax(pdfWrap([{ t: w.spotsLead, f: "R" }], 9.5, W), 3);
    fdHeading(doc, w.secSpots, spLead.length * 13.5 + spotH + 20);
    doc.y += pdfDraw(doc, X, doc.y, spLead, 9.5, 13.5, PDF_C.ink) + 8;
    d.spots.forEach(function (sp) {
      doc.ensure(spotH + 6);
      var share = fdSharePct(sp.problems, d.problems.total), nameCodes = pdfCodes(clip(sp.name, 46));
      doc.rect(X, doc.y, W, spotH, "#ffffff", PDF_C.line, 6);
      doc.text(X + 12, doc.y + 16, nameCodes, "B", 9.5, PDF_C.ink);
      doc.text(X + 12 + pdfWidth(nameCodes, "B", 9.5) + 6, doc.y + 16, pdfCodes(sp.type), "R", 7, PDF_C.faint);
      doc.textAt(X + W - 12, doc.y + 16, pdfCodes(fill(w.spotLine, { n: fmt(sp.problems, cfg), pct: String(share) })), "B", 8.5, PDF_C.ink, "right");
      fdMeter(doc, X + 12, doc.y + 22, W - 24, 5, share, "#e2903e");
      var tail = (sp.active ? fill(w.spotOpen, { n: fmt(sp.active, cfg) }) + " · " : "") + (sp.lastDisplay ? fill(w.spotLast, { id: sp.lastDisplay }) : "");
      var tailW = pdfWidth(pdfCodes(tail), "R", 7);
      pdfDraw(doc, X + 12, doc.y + 31, pdfMax(pdfWrap([{ t: sp.names.join(" · "), f: "R" }], 7.5, W - 36 - tailW), 1), 7.5, 9, PDF_C.soft);
      doc.textAt(X + W - 12, doc.y + 38, pdfCodes(tail), "R", 7, PDF_C.faint, "right");
      doc.y += spotH + 5;
    });
    doc.y += pdfDraw(doc, X, doc.y, pdfMax(pdfWrap([{ t: fill(w.spotsNote, { n: fmt(d.spots.length, cfg) }), f: "R" }], 7, W), 2), 7, 9, PDF_C.faint) + 10;
  }
  if (d.impact) {
    var impH = 36;
    doc.ensure(22 + impH);
    fdSub(doc, w.secImpact);
    d.impact.forEach(function (u) {
      doc.ensure(impH + 5);
      doc.rect(X, doc.y, W, impH, "#ffffff", PDF_C.line, 6);
      doc.text(X + 12, doc.y + 20, pdfCodes(fmt(u.users, cfg)), "B", 13, PDF_C.ink);
      doc.text(X + 12, doc.y + 29, pdfCodes(w.impactUsers), "R", 6.5, PDF_C.faint);
      doc.text(X + 78, doc.y + 15, pdfCodes(clip(u.display + " · " + u.name, 80)), "B", 8.5, PDF_C.ink);
      doc.text(X + 78, doc.y + 27, pdfCodes(clip((w.category[u.category] || u.category.replace(/_/g, " ")) + " · " + (u.open ? w.stateOpen : w.stateClosed) + (u.entities.length ? " · " + u.entities.join(", ") : ""), 100)), "R", 7.5, PDF_C.soft);
      doc.y += impH + 5;
    });
    doc.y += 9;
  }
  // Also on the first day: real users, logs, cloud, runtime security.
  var more = [];
  if (d.rum) more.push({ l: w.boxRum, v: fill(w.boxRumValue, { n: fmt(d.rum.actions, cfg) }), s: fill(w.boxRumSub, { pct: fdPct(d.rum.satisfied, d.rum.actions, cfg), apps: fmt(d.rum.apps, cfg) }), c: PDF_C.blue });
  if (d.logs) more.push({ l: w.boxLogs, v: fill(w.boxLogsValue, { gib: fdDec(d.logs.bytes / 1073741824, 1, cfg) }), s: w.boxLogsSub, c: PDF_C.green });
  if (d.cloud) more.push({ l: w.boxCloud, v: fill(w.boxCloudValue, { n: fmt(d.cloud.hosts, cfg) }), s: d.cloud.providers.map(function (c) { return c.name + " " + fmt(c.hosts, cfg); }).join(" · "), c: PDF_C.accent });
  if (d.security) {
    var secT = fdTarget(cfg, "security.critical"), secLine = secT ? fdTargetLine(w, cfg, secT, d.security.critical, "n") : null;
    more.push({ l: w.boxSec, v: fill(w.boxSecValue, { n: fmt(d.security.total, cfg) }), s: fill(w.boxSecSub, { critical: fmt(d.security.critical, cfg), high: fmt(d.security.high, cfg) }) + (secLine ? " · " + secLine : ""), c: PDF_C.orange });
  }
  if (more.length) {
    var mper = more.length === 1 ? 1 : more.length === 3 ? 3 : 2, mw = (W - gap * (mper - 1)) / mper, mh = 72, mrows = Math.ceil(more.length / mper);
    fdHeading(doc, w.secMore, mh + 10);
    for (var r = 0; r < mrows; r++) {
      doc.ensure(mh + gap);
      more.slice(r * mper, r * mper + mper).forEach(function (m, i) { fdCard(doc, X + i * (mw + gap), doc.y, mw, mh, m.l, m.v, m.s, m.c); });
      doc.y += mh + gap;
    }
    doc.y += 6;
  }
  // What was prepared for this PoC, and what comes next.
  if (cfg.setup && cfg.setup.length) {
    fdHeading(doc, w.secSetup, 40);
    fdBullets(doc, cfg.setup, 9, PDF_C.green);
    doc.y += 8;
  }
  fdHeading(doc, w.secNext, 50);
  fdBullets(doc, [w.next1, w.next2, w.next3], 9, PDF_C.accent);
  // How it was read.
  var method = pdfMax(pdfWrap([{ t: w.method, f: "R" }], 7, W), 8);
  doc.ensure(method.length * 9 + 12);
  doc.y += 8 + pdfDraw(doc, X, doc.y + 8, method, 7, 9, PDF_C.faint);
  var total = doc.pages.length, foot = pdfCodes(clip(name, 90));
  doc.pages.forEach(function (ops, i) {
    doc.ops = ops;
    doc.line(X, PDF_H - 30, X + W, PDF_H - 30, PDF_C.line, 0.5);
    doc.text(X, PDF_H - 19, foot, "R", 7, PDF_C.faint);
    doc.textAt(X + W, PDF_H - 19, pdfCodes(fill(w.pdfPage, { n: i + 1, total: total })), "R", 7, PDF_C.faint, "right");
  });
  return { bytes: pdfBytes(doc, name), pages: total };
}`;

/** The words the workflow and its report read, in the screen's language. */
export interface FirstDayWords {
  title: string;
  description: string;
  reportTask: string;
  sendTask: string;
  pdfName: string;
  customer: string;
  pdfTitle: string;
  pdfChip: string;
  window: string;
  lead: string;
  leadPlain: string;
  kpiEntities: string;
  kpiEntitiesSub: string;
  kpiRequests: string;
  kpiRequestsSub: string;
  kpiProblems: string;
  kpiProblemsSub: string;
  kpiProblemsNone: string;
  kpiProblemsClosed: string;
  stripDay: string;
  stripDayOf: string;
  stripDates: string;
  stripStart: string;
  legendCategory: string;
  legendCount: string;
  legendShare: string;
  targetMet: string;
  targetNotYet: string;
  targetHours: string;
  kpiTech: string;
  kpiTechSub: string;
  secSees: string;
  invHosts: string;
  invServices: string;
  invProcesses: string;
  invClusters: string;
  invWorkloads: string;
  invWebApps: string;
  invMobile: string;
  invSynthetic: string;
  secHours: string;
  chartRequests: string;
  chartProblems: string;
  chartLine: string;
  chartNone: string;
  hoursNote: string;
  secTech: string;
  techMore: string;
  techNote: string;
  secServices: string;
  colService: string;
  colRequests: string;
  colSuccess: string;
  colResponse: string;
  servicesNote: string;
  secAi: string;
  aiLead: string;
  aiDetected: string;
  aiRooted: string;
  aiClosed: string;
  aiMttr: string;
  aiByCategory: string;
  aiQuiet: string;
  category: Record<string, string>;
  secMore: string;
  boxRum: string;
  boxRumValue: string;
  boxRumSub: string;
  boxLogs: string;
  boxLogsValue: string;
  boxLogsSub: string;
  boxCloud: string;
  boxCloudValue: string;
  boxSec: string;
  boxSecValue: string;
  boxSecSub: string;
  secSetup: string;
  secNext: string;
  next1: string;
  next2: string;
  next3: string;
  method: string;
  pdfPage: string;
  pdfTitleLater: string;
  pdfChipLater: string;
  subjectLater: string;
  subjectPlainLater: string;
  mailHeadingLater: string;
  mailIntroLater: string;
  factEntities: string;
  factTech: string;
  factRequests: string;
  factProblems: string;
  factRum: string;
  factLogs: string;
  factSecurity: string;
  subject: string;
  subjectPlain: string;
  mailHeading: string;
  mailIntro: string;
  mailPdf: string;
  mailHint: string;
  mailClosing: string;
  pdfFailed: string;
  factRelations: string;
  factEvents: string;
  invRelations: string;
  aiEvents: string;
  aiOpen: string;
  aiUsers: string;
  secSpots: string;
  spotsLead: string;
  spotLine: string;
  spotOpen: string;
  spotLast: string;
  spotsNote: string;
  secImpact: string;
  impactUsers: string;
  stateOpen: string;
  stateClosed: string;
  colEntity: string;
  colProblems: string;
  colOpen: string;
  colKinds: string;
  colUsers: string;
  colProblem: string;
  colCategory: string;
  colState: string;
}

/** The names of the words 3.9.9 added with the colleague's first-day report (the kit reads them from `fdw.*`). */
export const FIRSTDAY_EXTRA_WORDS = [
  'factRelations',
  'factEvents',
  'invRelations',
  'aiEvents',
  'aiOpen',
  'aiUsers',
  'secSpots',
  'spotsLead',
  'spotLine',
  'spotOpen',
  'spotLast',
  'spotsNote',
  'secImpact',
  'impactUsers',
  'kpiProblemsClosed',
  'stripDay',
  'stripDayOf',
  'stripDates',
  'stripStart',
  'legendCategory',
  'legendCount',
  'legendShare',
  'targetMet',
  'targetNotYet',
  'targetHours',
  'stateOpen',
  'stateClosed',
  'colEntity',
  'colProblems',
  'colOpen',
  'colKinds',
  'colUsers',
  'colProblem',
  'colCategory',
  'colState',
] as const;

export interface FirstDayChoice {
  recipients: readonly string[];
  /** The workflow shared with the environment's users (its PDF is always readable by them, 3.9.13). */
  shared: boolean;
  timezone: string;
  thousands: ',' | '.';
  /** The service user saved in Settings → Automation; left out, whoever saves it. */
  actor?: string;
  /** What the PoC prepared (its dates, its criteria, what the PoC Builder created), as sentences in the screen's language; fixed when the workflow is saved. */
  setup: readonly string[];
  /** The PoC's first day (`YYYY-MM-DD`), when the plan has one: "first day" is said only of a window that ends within two days of it. */
  start?: string | null;
  /** 3.9.13: the PoC's planned end (`YYYY-MM-DD`), for the day strip "PoC · day n of N"; left out, the strip says only the day. */
  end?: string | null;
  /** 3.9.14: the plan's targets the report can compare with what it reads (`firstDayTargets`). */
  targets?: readonly FirstDayTarget[];
}

const WORKFLOW_ONLY = ['title', 'description', 'reportTask', 'sendTask', 'pdfName', 'customer'] as const;

/** The words the script's report reads (the workflow's own names left out). Pure. */
export function firstDayReportWords(words: FirstDayWords): Omit<FirstDayWords, (typeof WORKFLOW_ONLY)[number]> {
  const out: Partial<FirstDayWords> = { ...words };
  for (const key of WORKFLOW_ONLY) delete out[key];
  return out as Omit<FirstDayWords, (typeof WORKFLOW_ONLY)[number]>;
}

/** The report task's script: the reads, the PDF kept as one document, the e-mail's subject and Markdown. Pure. */
export function firstDayScript(words: FirstDayWords, choice: Pick<FirstDayChoice, 'shared' | 'thousands' | 'setup' | 'start' | 'end' | 'targets'>): string {
  const cfg = {
    words: firstDayReportWords(words),
    customer: words.customer,
    thousands: choice.thousands,
    scanLimitGb: FIRSTDAY_SCAN_LIMIT_GB,
    servicesShown: FIRSTDAY_SERVICES_SHOWN,
    techShown: FIRSTDAY_TECH_SHOWN,
    setup: choice.setup.map((line) => line.slice(0, 240)).slice(0, 12),
    start: /^\d{4}-\d{2}-\d{2}$/.test(choice.start ?? '') ? choice.start : null,
    end: /^\d{4}-\d{2}-\d{2}$/.test(choice.end ?? '') ? choice.end : null,
    targets: (choice.targets ?? []).slice(0, FIRSTDAY_TARGET_METRICS.length).map((item) => ({ metric: item.metric, operator: item.operator === '<=' ? '<=' : '>=', target: Number(item.target) })),
    pdfName: safeDocumentName(words.pdfName),
    pdfType: IMPACT_PDF_TYPE,
    maxBytes: 240 * 1024,
    env: '',
  };
  return [
    'import { queryExecutionClient } from "@dynatrace-sdk/client-query";',
    'import { documentsClient } from "@dynatrace-sdk/client-document";',
    'import { getEnvironmentUrl } from "@dynatrace-sdk/app-environment";',
    '',
    `const CFG = ${JSON.stringify(cfg, null, 2)};`,
    `const READS = ${JSON.stringify(firstDayQueries(), null, 2)};`,
    '',
    FIRSTDAY_SHAPE_SOURCE,
    '',
    pdfWidthsSource(),
    PDF_WRITER_SOURCE,
    FIRSTDAY_PDF_SOURCE,
    '',
    'let scanned = 0;',
    'const failed = [];',
    '// One read: its records, or null when it did not answer (its part of the report is then left out, never a zero).',
    'async function read(name, F, T) {',
    '  const spec = READS[name];',
    '  const from = spec.window === "recent" ? new Date(Date.parse(T) - 30 * 60e3).toISOString() : F;',
    '  const query = spec.dql.replace(/\\{F\\}/g, F).replace(/\\{T\\}/g, T);',
    '  try {',
    '    let res = await queryExecutionClient.queryExecute({ body: { query, defaultTimeframeStart: from, defaultTimeframeEnd: T, requestTimeoutMilliseconds: 60000, maxResultRecords: 1000, defaultScanLimitGbytes: CFG.scanLimitGb } });',
    '    let n = 0;',
    '    while (res.state !== "SUCCEEDED" && res.requestToken && n < 30) { res = await queryExecutionClient.queryPoll({ requestToken: res.requestToken, requestTimeoutMilliseconds: 5000 }); n++; }',
    '    if (res.state !== "SUCCEEDED") throw new Error("query state " + res.state);',
    '    scanned += Number(res.result?.metadata?.grail?.scannedBytes ?? 0);',
    '    return res.result?.records ?? [];',
    '  } catch (error) {',
    '    failed.push(name);',
    '    console.log("not read: " + name + " — " + String(error?.message ?? error).slice(0, 200));',
    '    return null;',
    '  }',
    '}',
    '',
    '// The one PDF this workflow keeps: found by its name among the documents its actor can edit, else created.',
    '// 3.9.13 (the owner\'s link answered 403 "Document not accessible"): the PDF is always readable by every user of the',
    '// environment — the e-mail sends its link to people —, whether or not the workflow itself is private; a private copy an',
    '// older run left is skipped (the Document service cannot make it shared), and a shared one is rewritten.',
    'async function publish(name, type, blob) {',
    '  let docs = [];',
    '  try { docs = (await documentsClient.listDocuments({ filter: "name == \'" + name + "\' and type == \'" + type + "\'", pageSize: 5 })).documents ?? []; } catch (error) { docs = []; }',
    '  for (const d of docs) {',
    '    if (d.isPrivate === true) continue;',
    '    try { await documentsClient.updateDocument({ id: d.id, optimisticLockingVersion: String(d.version), body: { content: blob } }); return d.id; } catch (error) { /* not editable, or changed meanwhile: the next one */ }',
    '  }',
    '  return (await documentsClient.createDocument({ body: { name, type, isPrivate: false, content: blob } })).id;',
    '}',
    '',
    'export default async function () {',
    '  // The last 24 whole hours, so the charts, the figures and the e-mail read the same window.',
    '  const to = new Date(); to.setUTCMinutes(0, 0, 0);',
    '  const F = new Date(to.getTime() - 24 * 3600e3).toISOString(), T = to.toISOString();',
    '  const d = {',
    '    from: F, to: T,',
    '    inventory: fdInventory(await read("inventory", F, T)),',
    '    technologies: fdTech(await read("technologies", F, T), CFG.techShown),',
    '    cloud: fdCloud(await read("cloud", F, T)),',
    '    traffic: fdTraffic(await read("traffic", F, T)),',
    '    services: fdServices(await read("services", F, T), CFG.servicesShown),',
    '    problems: fdProblems(await read("problems", F, T), F),',
    '    spots: fdSpots(await read("hotspots", F, T)),',
    '    impact: fdImpact(await read("impact", F, T)),',
    '    relations: fdCount(await read("relations", F, T), "relations"),',
    '    events: fdCount(await read("events", F, T), "events"),',
    '    rum: fdRum(await read("rum", F, T)),',
    '    logs: fdLogs(await read("logs", F, T)),',
    '    security: fdSecurity(await read("security", F, T)),',
    '  };',
    '  let env = ""; try { env = String(getEnvironmentUrl()).replace(/\\/$/, ""); } catch (error) { env = ""; }',
    '  CFG.env = env;',
    '  let pdfLink = "", pdfError = "", pdfPages = 0, pdfBytesN = 0;',
    '  try {',
    '    const pdf = firstDayPdf(d, CFG);',
    '    pdfPages = pdf.pages; pdfBytesN = pdf.bytes.length;',
    '    const id = await publish(CFG.pdfName, CFG.pdfType, new Blob([pdf.bytes], { type: "application/pdf" }));',
    '    const file = "poc-first-day-" + T.slice(0, 10) + ".pdf";',
    '    pdfLink = env ? env + "/platform/document/v1/documents/" + id + "/content?filename=" + encodeURIComponent(file) : "";',
    '  } catch (error) { pdfError = String(error?.message ?? error).slice(0, 200); }',
    '  let markdown = firstDayEmail(d, CFG, pdfLink, pdfError);',
    '  while (new TextEncoder().encode(markdown).length > CFG.maxBytes) markdown = markdown.slice(0, Math.floor(markdown.length * 0.9));',
    '  return {',
    '    subject: firstDaySubject(d, CFG),',
    '    markdown,',
    '    pdf: pdfLink,',
    '    pdf_error: pdfError,',
    '    pdf_pages: pdfPages,',
    '    pdf_bytes: pdfBytesN,',
    '    not_read: failed,',
    '    scannedBytes: scanned,',
    '    figures: {',
    '      entities: d.inventory ? d.inventory.total : null,',
    '      requests: d.traffic ? d.traffic.requests : null,',
    '      problems: d.problems ? d.problems.total : null,',
    '      technologies: d.technologies ? d.technologies.count : null,',
    '      relations: d.relations,',
    '      events: d.events,',
    '      open_problems: d.problems ? d.problems.active : null,',
    '    },',
    '  };',
    '}',
  ].join('\n');
}

const report = (field: string) => `{{ result("${FIRSTDAY_TASKS.report}")["${field}"] | default("") }}`;

/** The first-day workflow: the report (reads, PDF) → the e-mail. Its schedule comes turned off: Run sends it. Pure. */
export function buildFirstDayWorkflow(choice: FirstDayChoice, words: FirstDayWords): WorkflowBody<ScheduleTrigger> {
  return {
    title: words.title.slice(0, 200),
    description: words.description.slice(0, 500),
    isPrivate: !choice.shared,
    trigger: {
      schedule: {
        isActive: false,
        isFaulty: false,
        timezone: choice.timezone === '' ? 'UTC' : choice.timezone,
        trigger: { type: 'cron', cron: FIRSTDAY_CRON },
        filterParameters: {},
        inputs: {},
      },
    },
    ...(choice.actor === undefined || choice.actor === '' ? {} : { actor: choice.actor }),
    tasks: {
      [FIRSTDAY_TASKS.report]: {
        name: FIRSTDAY_TASKS.report,
        action: JS_ACTION,
        description: words.reportTask,
        input: { script: firstDayScript(words, choice) },
        position: { x: 0, y: 1 },
        predecessors: [],
      },
      [FIRSTDAY_TASKS.send]: {
        name: FIRSTDAY_TASKS.send,
        action: 'dynatrace.email:send-email',
        description: words.sendTask,
        input: { to: [...choice.recipients], cc: [], bcc: [], subject: report('subject'), content: report('markdown') },
        position: { x: 0, y: 2 },
        predecessors: [FIRSTDAY_TASKS.report],
        conditions: { states: { [FIRSTDAY_TASKS.report]: 'OK' } },
      },
    },
  };
}
