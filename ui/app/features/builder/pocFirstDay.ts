import { getQuery } from '../../queries/catalog';
import { IMPACT_PDF_SOURCE, pdfWidthsSource } from './impactPdf';
import type { ScheduleTrigger, WorkflowBody } from './pocAutomation';
import { IMPACT_PDF_TYPE, safeDocumentName } from './pocImpact';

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
/** The document type Pulse Assessment keeps its readings under (private to whoever ran it). */
export const PULSE_SNAPSHOT_TYPE = 'ppa-snapshot';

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
export function firstDayQueries(): Record<string, { dql: string; window: 'day' | 'entities' | 'recent' }> {
  return {
    inventory: { dql: getQuery('cov.inventory').dql, window: 'entities' },
    technologies: { dql: getQuery('proc.technologies').dql, window: 'entities' },
    cloud: { dql: getQuery('cloud.hosts').dql, window: 'entities' },
    traffic: { dql: FIRSTDAY_DQL.traffic, window: 'day' },
    services: { dql: getQuery('svc.ranking').dql, window: 'day' },
    problems: { dql: FIRSTDAY_DQL.problems, window: 'day' },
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
// The latest Pulse Assessment reading, as Pulse keeps it (rule 15: every score, part and criterion is Pulse's; nothing is
// judged again here). A criterion counts as "in use" when Pulse assessed it and gave it points.
var FD_PULSE_HUES = ["#3b82f6", "#8b5cf6", "#ec4899", "#06b6d4", "#6366f1", "#d946ef", "#0ea5e9", "#a855f7", "#94a3b8", "#64748b", "#818cf8"];
var FD_PULSE_RENAMED = { "AI Observability": "AI/LLM Observability" };
function fdPulse(snap, cfg) {
  if (!snap || !Array.isArray(snap.capabilities) || fdNum(snap.totalScore) === null) return null;
  var fl = function (v) { v = fdNum(v); return v === null ? null : Math.floor(v); };
  var ok = function (r) { return r && typeof r.value === "number" && isFinite(r.value) && !r.error && !r.notAssessed; };
  var RCA = /^Problems with root cause/i, AUTO = /^Problems with automated response/i;
  var names = (cfg.pulse && cfg.pulse.criteria) || {};
  var caps = snap.capabilities.map(function (c, i) {
    if (!c || fdNum(c.score) === null) return null;
    var crit = Array.isArray(c.criteriaResults) ? c.criteriaResults : [];
    var pick = function (re) { var r = crit.filter(function (x) { return re.test(String(x.label || "")); })[0]; return ok(r) ? Math.floor(r.value * 10) / 10 : null; };
    var met = crit.filter(function (r) { return ok(r) && (r.points || 0) > 0 && !RCA.test(String(r.label || "")) && !AUTO.test(String(r.label || "")); }).map(function (r) {
      var raw = String(r.label || r.id || "");
      return { label: String(names[r.id] || raw).replace(/\s*\(%\)\s*$/, ""), ratio: /\(%\)\s*$/.test(raw), value: r.value };
    });
    var name = String(c.name || "");
    return { name: FD_PULSE_RENAMED[name] || name, colour: /^#[0-9a-fA-F]{6}$/.test(String(c.color || "")) ? String(c.color).toLowerCase() : FD_PULSE_HUES[i % FD_PULSE_HUES.length],
      score: fl(c.score), coverage: fl(c.coverage), utilization: fl(c.utilization), adoption: fl(c.adoption), rca: pick(RCA), auto: pick(AUTO), met: met };
  }).filter(function (c) { return c && c.name; });
  if (!caps.length) return null;
  return { timestamp: String(snap.timestamp || ""), total: fl(snap.totalScore), version: snap.appVersion ? String(snap.appVersion).slice(0, 20) : "", caps: caps };
}
// Pulse's own band for a score (the bands are read from Pulse when the workflow is built), in the report's language.
function fdBand(score, cfg) {
  var bands = (cfg.pulse && cfg.pulse.bands) || [], b = bands[0] || { label: "", color: "#5c6370" };
  bands.forEach(function (x) { if (score >= x.min) b = x; });
  return { word: (cfg.words.band && cfg.words.band[b.label]) || b.label, colour: b.color };
}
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
  if (d.pulse) out.push(fill(w.factPulse, { score: fmt(d.pulse.total, cfg), band: fdBand(d.pulse.total, cfg).word }));
  return out;
}
function firstDayEmail(d, cfg, pdfLink, pdfError) {
  var w = cfg.words, md = [];
  var one = fdDayOne(d, cfg);
  md.push("## " + fill(one ? w.mailHeading : w.mailHeadingLater, { customer: cfg.customer }));
  md.push("");
  md.push(fill(one ? w.mailIntro : w.mailIntroLater, { from: when(d.from), to: when(d.to) }));
  md.push("");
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
function fdCard(doc, x, y, w, h, label, value, sub, colour) {
  doc.rect(x, y, w, h, "#ffffff", PDF_C.line, 6);
  doc.rect(x, y + 8, 3, h - 16, colour, null, 1.5);
  pdfDraw(doc, x + 12, y + 9, pdfMax(pdfWrap([{ t: label, f: "R" }], 8, w - 22), 1), 8, 10, PDF_C.soft);
  var codes = pdfCodes(value), size = 20;
  while (size > 11 && pdfWidth(codes, "B", size) > w - 24) size -= 1;
  doc.text(x + 12, y + 41, codes, "B", size, PDF_C.ink);
  if (sub) pdfDraw(doc, x + 12, y + 48, pdfMax(pdfWrap([{ t: sub, f: "R" }], 7, w - 22), 2), 7, 8.5, PDF_C.soft);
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
  var n = values.length || 1, slot = pw / n, bw = slot * 0.7;
  values.forEach(function (v, i) {
    if (v <= 0) return;
    var bh = Math.max(0.8, (v / top) * ph);
    doc.rect(px + i * slot + (slot - bw) / 2, py + ph - bh, bw, bh, i === peak ? PDF_C.accent : colour, null, 1);
  });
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
// Shapes the Pulse pages need: a filled polygon, a (dashed) line through points, a ring's sector and a dot.
function fdXY(q, i) { return pdfNum(q[0]) + " " + pdfNum(PDF_H - q[1]) + (i ? " l" : " m"); }
function fdPoly(doc, pts, colour) { doc.ops.push(pdfRgb(colour) + " rg " + pts.map(fdXY).join(" ") + " h f"); }
function fdStroke(doc, pts, colour, width, dash) {
  doc.ops.push(pdfRgb(colour) + " RG " + pdfNum(width) + " w " + (dash ? "[" + dash.join(" ") + "] 0 d " : "") + pts.map(fdXY).join(" ") + " S" + (dash ? " [] 0 d" : ""));
}
function fdPt(cx, cy, r, deg) { var a = ((deg - 90) * Math.PI) / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }
function fdArc(cx, cy, r, a0, a1) { var n = Math.max(2, Math.ceil((a1 - a0) / 3)), out = []; for (var i = 0; i <= n; i++) out.push(fdPt(cx, cy, r, a0 + ((a1 - a0) * i) / n)); return out; }
function fdSector(doc, cx, cy, r0, r1, a0, a1, colour) { fdPoly(doc, fdArc(cx, cy, r1, a0, a1).concat(fdArc(cx, cy, r0, a0, a1).reverse()), colour); }
function fdDot(doc, cx, cy, r, colour) { doc.rect(cx - r, cy - r, 2 * r, 2 * r, colour, null, r); }
function fdTint(hex, t) {
  var n = parseInt(String(hex).replace("#", ""), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return "#" + c.map(function (v) { return ("0" + Math.round(255 - (255 - v) * t).toString(16)).slice(-2); }).join("");
}
// A track with its filled part, round ends (the fill never shorter than it is tall).
function fdMeter(doc, x, y, w, h, value, colour) {
  doc.rect(x, y, w, h, "#e9ebf0", null, h / 2);
  if (value !== null && value > 0) doc.rect(x, y, Math.max(h, (w * Math.min(100, value)) / 100), h, colour, null, h / 2);
}
function fdSub(doc, text) { doc.text(PDF_M, doc.y + 9, pdfCodes(text), "B", 10.5, PDF_C.ink); doc.y += 17; }
var FD_PARTS = [["coverage", "partCoverage", "#4f8cff"], ["utilization", "partUtilization", "#a385ff"], ["adoption", "partAdoption", "#00b8c8"]];
// The Pulse Assessment pages: the overall score and what is already in use; the radar; coverage against adoption, the
// score with its parts, and the problems with a root cause and an automated response. Every figure and band is Pulse's.
function fdPulsePages(doc, d, cfg) {
  var w = cfg.words, pulse = d.pulse, X = PDF_M, W = PDF_W - 2 * PDF_M, P = function (v) { return v === null ? "-" : fmt(v, cfg) + "%"; };
  var whenRead = when(pulse.timestamp).slice(0, 10);
  // Page 1: the score and what Pulse found in use.
  doc.add();
  fdHeading(doc, w.secPulse, 200);
  doc.y += pdfDraw(doc, X, doc.y, pdfMax(pdfWrap([{ t: fill(w.pulseLead, { when: whenRead }), f: "R" }], 9.5, W), 3), 9.5, 13.5, PDF_C.ink) + 10;
  var top = pulse.caps.slice().sort(function (a, b) { return b.score - a.score; }), best = top.slice(0, 3);
  var hw = 168, gap = 8, sw = (W - hw - gap * best.length) / Math.max(1, best.length), hh = 96, y0 = doc.y, tb = fdBand(pulse.total, cfg);
  doc.rect(X, y0, hw, hh, "#ffffff", PDF_C.line, 6);
  doc.text(X + 12, y0 + 17, pdfCodes(w.pulseOverall), "B", 7, PDF_C.soft);
  var total = pdfCodes(P(pulse.total));
  doc.text(X + 12, y0 + 54, total, "B", 30, PDF_C.ink);
  fdDot(doc, X + 18 + pdfWidth(total, "B", 30) + 4, y0 + 48, 3, tb.colour);
  doc.text(X + 18 + pdfWidth(total, "B", 30) + 11, y0 + 51, pdfCodes(tb.word), "B", 9, PDF_C.ink);
  var seg = (hw - 24 - 19 * 2) / 20, on = Math.floor(pulse.total / 5);
  for (var i = 0; i < 20; i++) doc.rect(X + 12 + i * (seg + 2), y0 + 70, seg, 9, i < on ? tb.colour : "#e9ebf0", null, 2);
  best.forEach(function (c, k) {
    var x = X + hw + gap + k * (sw + gap), b = fdBand(c.score, cfg);
    doc.rect(x, y0, sw, hh, "#ffffff", PDF_C.line, 6);
    doc.rect(x, y0 + 8, 3, hh - 16, c.colour, null, 1.5);
    fdDot(doc, x + 15, y0 + 14.5, 2.6, b.colour);
    doc.text(x + 21, y0 + 17, pdfCodes(b.word), "B", 7, PDF_C.soft);
    pdfDraw(doc, x + 12, y0 + 24, pdfMax(pdfWrap([{ t: c.name, f: "B" }], 8.5, sw - 22), 2), 8.5, 10.5, PDF_C.ink);
    doc.text(x + 12, y0 + 74, pdfCodes(P(c.score)), "B", 18, PDF_C.ink);
    fdMeter(doc, x + 12, y0 + 81, sw - 24, 4, c.score, b.colour);
  });
  doc.y = y0 + hh + 18;
  var cards = top.filter(function (c) { return c.met.length; });
  if (cards.length) {
    fdSub(doc, w.pulseInUse);
    var cw = (W - gap) / 2, lh = 13, shown = 4, col = [doc.y, doc.y];
    cards.forEach(function (c) {
      var k = col[0] <= col[1] ? 0 : 1, x = X + k * (cw + gap), ty = col[k], rows = Math.min(shown, c.met.length), ch = 30 + rows * lh + (c.met.length > shown ? lh : 0) + 4;
      if (ty + ch > PDF_BOTTOM - 6) return;
      doc.rect(x, ty, cw, ch, "#ffffff", PDF_C.line, 6);
      fdDot(doc, x + 14, ty + 15, 3, c.colour);
      doc.text(x + 22, ty + 18, pdfCodes(clip(c.name, 40)), "B", 8.5, PDF_C.ink);
      doc.textAt(x + cw - 12, ty + 18, pdfCodes(P(c.score)), "B", 8.5, PDF_C.ink, "right");
      c.met.slice(0, shown).forEach(function (m, j) {
        var value = m.ratio ? fdDec(m.value, 1, cfg) + "%" : w.pulseInUseValue, ry = ty + 34 + j * lh;
        pdfDraw(doc, x + 14, ry - 7, pdfMax(pdfWrap([{ t: m.label, f: "R" }], 7.5, cw - 80), 1), 7.5, 9, PDF_C.soft);
        doc.textAt(x + cw - 12, ry, pdfCodes(value), "B", 7.5, PDF_C.ink, "right");
      });
      if (c.met.length > shown) doc.text(x + 14, ty + 34 + shown * lh, pdfCodes(fill(w.pulseMore, { n: fmt(c.met.length - shown, cfg) })), "R", 7, PDF_C.faint);
      col[k] = ty + ch + gap;
    });
    doc.y = Math.max(col[0], col[1]);
  }
  // Page 2: the radar and the score with its parts.
  doc.add();
  fdHeading(doc, w.pulseRadar, 400);
  doc.y += pdfDraw(doc, X, doc.y, pdfMax(pdfWrap([{ t: w.pulseRadarNote, f: "R" }], 7.5, W), 2), 7.5, 10, PDF_C.faint);
  var caps = pulse.caps, N = caps.length, R = 128, hole = R * 0.34, cx = X + W / 2, cy = doc.y + R + 46, step = 360 / N, gp = Math.min(5, step * 0.12);
  [0.25, 0.5, 0.75, 1].forEach(function (k) { fdStroke(doc, fdArc(cx, cy, hole + (R - hole) * k, 0, 360), PDF_C.line, 0.6, k === 1 ? null : [1.5, 4]); });
  caps.forEach(function (c, n) {
    var a0 = n * step + gp / 2, a1 = (n + 1) * step - gp / 2, mid = (a0 + a1) / 2, aw = (a1 - a0) / 3;
    FD_PARTS.forEach(function (part, k) {
      var b0 = a0 + k * aw + 0.6, b1 = a0 + (k + 1) * aw - 0.6, v = c[part[0]];
      fdSector(doc, cx, cy, hole, R, b0, b1, "#eef0f4");
      if (v !== null) fdSector(doc, cx, cy, hole, hole + (R - hole) * Math.max(0.02, Math.min(100, v) / 100), b0, b1, part[2]);
    });
    fdSector(doc, cx, cy, R + 4, R + 8, a0, a1, c.colour);
    var a = fdPt(cx, cy, R + 10, mid), e = fdPt(cx, cy, R + 28, mid), side = Math.abs(e[0] - cx) < R * 0.25 ? 0 : e[0] > cx ? 1 : -1;
    fdStroke(doc, side === 0 ? [a, e] : [a, e, [e[0] + side * 14, e[1]]], c.colour, 0.9, null);
    fdDot(doc, a[0], a[1], 2, c.colour);
    var cut = c.name.length > 20 ? c.name.lastIndexOf(" ") : -1, lines = cut > 0 ? [c.name.slice(0, cut), c.name.slice(cut + 1)] : [c.name];
    var b = fdBand(c.score, cfg), llh = 10, hgt = (lines.length + 1) * llh, lx = side === 0 ? e[0] : e[0] + side * 18, align = side === 0 ? "center" : side > 0 ? "left" : "right";
    var ty = side !== 0 ? e[1] - hgt / 2 + 7.5 : e[1] < cy ? e[1] - hgt + 3 : e[1] + 11;
    lines.forEach(function (l) { doc.textAt(lx, ty, pdfCodes(l), "B", 7.5, PDF_C.ink, align); ty += llh; });
    doc.textAt(lx, ty, pdfCodes(P(c.score) + "  " + b.word), "B", 7, PDF_C.soft, align);
  });
  var cb = fdBand(pulse.total, cfg);
  fdDot(doc, cx, cy, hole - 5, "#ffffff");
  fdStroke(doc, fdArc(cx, cy, hole - 5, 0, 360), PDF_C.line, 0.6, null);
  doc.textAt(cx, cy - 14, pdfCodes(w.pulseOverall), "R", 5.5, PDF_C.soft, "center");
  doc.textAt(cx, cy + 7, pdfCodes(P(pulse.total)), "B", 18, PDF_C.ink, "center");
  doc.textAt(cx, cy + 19, pdfCodes(cb.word), "B", 7, PDF_C.soft, "center");
  var ly = cy + R + 80, lx0 = cx - 150;
  FD_PARTS.forEach(function (part, k) { doc.rect(lx0 + k * 104, ly - 7, 8, 8, part[2], null, 2); doc.text(lx0 + k * 104 + 12, ly, pdfCodes(w[part[1]]), "R", 8, PDF_C.soft); });
  doc.y = ly + 22;
  // The score and its parts, by capability: each cell tinted in Pulse's band colour for its value.
  fdSub(doc, w.pulseHeat);
  var cols = [["score", w.colScore]].concat(FD_PARTS.map(function (part) { return [part[0], w[part[1]]]; })), rh = 15, lw = 170, cellW = (W - lw) / cols.length;
  cols.forEach(function (c, k) { doc.textAt(X + lw + cellW * k + cellW / 2, doc.y + 8, pdfCodes(c[1]), "B", 7, PDF_C.soft, "center"); });
  doc.y += 13;
  top.forEach(function (c) {
    if (doc.y + rh > PDF_BOTTOM) return;
    fdDot(doc, X + 4, doc.y + rh / 2, 2.4, c.colour);
    doc.text(X + 11, doc.y + rh / 2 + 2.6, pdfCodes(clip(c.name, 36)), "R", 7.5, PDF_C.ink);
    cols.forEach(function (col2, k) {
      var v = c[col2[0]], x = X + lw + cellW * k;
      doc.rect(x + 1, doc.y + 1, cellW - 2, rh - 2, v === null ? "#f3f4f7" : fdTint(fdBand(v, cfg).colour, 0.22), null, 2);
      doc.textAt(x + cellW / 2, doc.y + rh / 2 + 2.6, pdfCodes(P(v)), "B", 7.5, PDF_C.ink, "center");
    });
    doc.y += rh;
  });
  // Page 3: coverage against adoption, then the problems with a root cause and an automated response.
  doc.add();
  fdHeading(doc, w.pulseScatter, 260);
  var sh = 270, px = X + 40, py = doc.y + 30, pw = W - 70, ph = sh - 62;
  doc.rect(X, doc.y, W, sh, "#ffffff", PDF_C.line, 6);
  var SX = function (v) { return px + (pw * v) / 100; }, SY = function (v) { return py + ph - (ph * v) / 100; };
  [0, 25, 50, 75, 100].forEach(function (v) {
    fdStroke(doc, [[SX(v), py], [SX(v), py + ph]], PDF_C.line, 0.4, v === 50 ? [3, 3] : null);
    fdStroke(doc, [[px, SY(v)], [px + pw, SY(v)]], PDF_C.line, 0.4, v === 50 ? [3, 3] : null);
    doc.textAt(SX(v), py + ph + 11, pdfCodes(v + "%"), "R", 6.5, PDF_C.faint, "center");
    doc.textAt(px - 5, SY(v) + 2.3, pdfCodes(v + "%"), "R", 6.5, PDF_C.faint, "right");
  });
  doc.textAt(px + pw, py + ph + 23, pdfCodes(w.partCoverage), "B", 7, PDF_C.soft, "right");
  doc.text(X + 10, py - 14, pdfCodes(w.partAdoption), "B", 7, PDF_C.soft);
  // The dots first, then their labels: a label moves up or down until it meets no dot and no other label.
  var dots = pulse.caps.filter(function (c) { return c.coverage !== null && c.adoption !== null; }).sort(function (a, b) { return a.coverage - b.coverage || b.adoption - a.adoption; }).map(function (c) {
    return { c: c, x: SX(c.coverage), y: SY(c.adoption), r: 3.4 + (8 * c.score) / 100 };
  });
  dots.forEach(function (q) { fdDot(doc, q.x, q.y, q.r + 1.1, "#ffffff"); fdDot(doc, q.x, q.y, q.r, q.c.colour); });
  var boxes = dots.map(function (q) { return [q.x - q.r - 1, q.y - q.r - 1, q.x + q.r + 1, q.y + q.r + 1, q]; });
  dots.forEach(function (q) {
    var label = pdfCodes(q.c.name.replace(/ Observability$/, "") + " " + P(q.c.score)), tw = pdfWidth(label, "B", 6.5), tx = q.x + q.r + 3.5;
    if (tx + tw > px + pw + 8) tx = q.x - q.r - 3.5 - tw;
    var hit = function (ty) { return boxes.some(function (b) { return b[4] !== q && tx < b[2] && tx + tw > b[0] && ty - 6 < b[3] && ty + 1.5 > b[1]; }); };
    var base = q.y + 2.4, ty = base, n = 0;
    while (hit(ty) && n < 16) { n++; ty = base + (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 8; }
    boxes.push([tx, ty - 6, tx + tw, ty + 1.5, null]);
    doc.text(tx, ty, label, "B", 6.5, PDF_C.ink);
  });
  doc.y += sh + 16;
  var probs = pulse.caps.filter(function (c) { return c.rca !== null || c.auto !== null; }).sort(function (a, b) { return (b.rca === null ? -1 : b.rca) - (a.rca === null ? -1 : a.rca); });
  if (probs.length) {
    fdSub(doc, w.pulseRca);
    var c1 = X + 200, c2 = X + 365, bw = 130;
    doc.text(X, doc.y + 8, pdfCodes(w.colCapability), "B", 7, PDF_C.soft);
    doc.text(c1, doc.y + 8, pdfCodes(w.colRca), "B", 7, PDF_C.soft);
    doc.text(c2, doc.y + 8, pdfCodes(w.colAuto), "B", 7, PDF_C.soft);
    doc.y += 13; doc.line(X, doc.y, X + W, doc.y, PDF_C.line, 0.6);
    probs.forEach(function (c) {
      if (doc.y + 24 > PDF_BOTTOM - 30) return;
      fdDot(doc, X + 4, doc.y + 12, 2.6, c.colour);
      doc.text(X + 12, doc.y + 15, pdfCodes(clip(c.name, 40)), "B", 8.5, PDF_C.ink);
      [[c.rca, c1], [c.auto, c2]].forEach(function (pair) {
        doc.text(pair[1], doc.y + 11.5, pdfCodes(pair[0] === null ? "-" : fdDec(pair[0], 1, cfg) + "%"), "B", 7.5, PDF_C.ink);
        fdMeter(doc, pair[1], doc.y + 15, bw, 4, pair[0], PDF_C.blue);
      });
      doc.y += 24; doc.line(X, doc.y, X + W, doc.y, PDF_C.line, 0.4);
    });
    doc.y += 12;
  }
  var note = pdfMax(pdfWrap([{ t: fill(w.pulseMethod, { when: whenRead, version: pulse.version || "-" }), f: "R" }], 7, W), 3);
  doc.ensure(note.length * 9 + 6);
  doc.y += pdfDraw(doc, X, doc.y, note, 7, 9, PDF_C.faint) + 6;
}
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
  doc.y += 62 + 14;
  // The lead.
  var lead = d.inventory ? pdfRuns(w.lead, { n: fmt(d.inventory.total, cfg), customer: cfg.customer }, { n: "B", customer: "B" }, "R") : [{ t: fill(w.leadPlain, { customer: cfg.customer }), f: "R" }];
  doc.y += pdfDraw(doc, X, doc.y, pdfMax(pdfWrap(lead, 10.5, W), 5), 10.5, 15, PDF_C.ink) + 10;
  // The figures: only what was read.
  var cards = [];
  if (d.inventory) cards.push({ l: w.kpiEntities, v: fmt(d.inventory.total, cfg), s: w.kpiEntitiesSub, c: PDF_C.accent });
  if (d.traffic) cards.push({ l: w.kpiRequests, v: fmt(d.traffic.requests, cfg), s: fill(w.kpiRequestsSub, { pct: fdPct(d.traffic.requests - d.traffic.failures, d.traffic.requests, cfg) }), c: PDF_C.blue });
  if (d.problems) cards.push({ l: w.kpiProblems, v: fmt(d.problems.total, cfg), s: d.problems.total > 0 ? w.kpiProblemsSub : w.kpiProblemsNone, c: PDF_C.orange });
  if (d.technologies) cards.push({ l: w.kpiTech, v: fmt(d.technologies.count, cfg), s: w.kpiTechSub, c: PDF_C.green });
  if (cards.length) {
    var cw = (W - gap * (cards.length - 1)) / cards.length, kh = 72;
    cards.forEach(function (c, i) { fdCard(doc, X + i * (cw + gap), doc.y, cw, kh, c.l, c.v, c.s, c.c); });
    doc.y += kh + 14;
  }
  // What Dynatrace already sees.
  if (d.inventory) {
    var inv = d.inventory;
    var tiles = [[w.invHosts, inv.hosts], [w.invServices, inv.services], [w.invProcesses, inv.processes], [w.invClusters, inv.clusters], [w.invWorkloads, inv.workloads],
      [w.invWebApps, inv.webApps], [w.invMobile, inv.mobileApps], [w.invSynthetic, inv.synthetic], [w.invRelations, d.relations || null]].filter(function (t) { return t[1] !== null && t[1] > 0; });
    if (tiles.length) {
      var per = Math.min(4, tiles.length), tw = (W - gap * (per - 1)) / per, th = 40, rows = Math.ceil(tiles.length / per);
      fdHeading(doc, w.secSees, rows * (th + gap));
      tiles.forEach(function (t, i) {
        var x = X + (i % per) * (tw + gap), y = doc.y + Math.floor(i / per) * (th + gap);
        doc.rect(x, y, tw, th, PDF_C.accentBg, null, 6);
        doc.text(x + 10, y + 19, pdfCodes(fmt(t[1], cfg)), "B", 14, PDF_C.ink);
        pdfDraw(doc, x + 10, y + 24, pdfMax(pdfWrap([{ t: t[0], f: "R" }], 7.5, tw - 20), 1), 7.5, 9, PDF_C.soft);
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
      doc.text(X + 10, doc.y + 12.5, pdfCodes(clip(s.name, 44)), "B", 8, PDF_C.ink);
      doc.rect(X + W * 0.33, doc.y + 7, Math.max(2, (W * 0.08) * (s.requests / most)), 5, PDF_C.blue, null, 2);
      doc.textAt(c2, doc.y + 12.5, pdfCodes(fmt(s.requests, cfg)), "R", 8, PDF_C.ink, "right");
      doc.textAt(c3, doc.y + 12.5, pdfCodes(fdPct(s.requests - s.failures, s.requests, cfg) + "%"), "R", 8, PDF_C.ink, "right");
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
      if (p.active > 0) stats.push([w.aiOpen, fmt(p.active, cfg)]);
      if (p.withUsers > 0) stats.push([w.aiUsers, fmt(p.withUsers, cfg)]);
      if (p.mttrNs !== null) stats.push([w.aiMttr, fdDuration(p.mttrNs, cfg)]);
      var cats = p.categories.slice(0, 5), catRow = 19, aiH = 16 + Math.max(stats.length * 17, 18 + cats.length * catRow) + 8;
      var aiLead = pdfMax(pdfWrap([{ t: w.aiLead, f: "R" }], 9.5, W), 3);
      fdHeading(doc, w.secAi, aiLead.length * 13.5 + aiH + 16);
      doc.y += pdfDraw(doc, X, doc.y, aiLead, 9.5, 13.5, PDF_C.ink) + 8;
      doc.rect(X, doc.y, W, aiH, "#ffffff", PDF_C.line, 6);
      stats.forEach(function (s, i) {
        doc.text(X + 14, doc.y + 22 + i * 17, pdfCodes(s[0]), "R", 8.5, PDF_C.soft);
        doc.textAt(X + W * 0.44, doc.y + 22 + i * 17, pdfCodes(s[1]), "B", 10, PDF_C.ink, "right");
      });
      var bx = X + W * 0.52, bwid = W * 0.48 - 14, topCat = Math.max.apply(null, cats.map(function (c) { return c.n; }).concat([1]));
      // The owner's model (2026-12-07): a bold title, then one row per category - the name, a thick bar with round ends
      // (never shorter than it is tall) and the count in bold at the right edge.
      var catLabel = 92, catValue = 36, catBar = 9, catMax = bwid - catLabel - catValue;
      doc.text(bx, doc.y + 19, pdfCodes(w.aiByCategory), "B", 10, PDF_C.ink);
      cats.forEach(function (c, i) {
        var y = doc.y + 28 + i * catRow, label = w.category[c.name] || c.name.replace(/_/g, " ");
        doc.text(bx, y + 8, pdfCodes(clip(label, 20)), "R", 9, PDF_C.soft);
        doc.rect(bx + catLabel, y + 0.5, Math.max(catBar, catMax * (c.n / topCat)), catBar, "#e2903e", null, catBar / 2);
        doc.textAt(bx + bwid, y + 8, pdfCodes(fmt(c.n, cfg)), "B", 9.5, PDF_C.ink, "right");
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
  if (d.security) more.push({ l: w.boxSec, v: fill(w.boxSecValue, { n: fmt(d.security.total, cfg) }), s: fill(w.boxSecSub, { critical: fmt(d.security.critical, cfg), high: fmt(d.security.high, cfg) }), c: PDF_C.orange });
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
  if (d.pulse) fdPulsePages(doc, d, cfg);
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
  factPulse: string;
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
  secPulse: string;
  pulseLead: string;
  pulseOverall: string;
  pulseInUse: string;
  pulseInUseValue: string;
  pulseMore: string;
  pulseRadar: string;
  pulseRadarNote: string;
  partCoverage: string;
  partUtilization: string;
  partAdoption: string;
  pulseHeat: string;
  colScore: string;
  pulseScatter: string;
  pulseRca: string;
  colCapability: string;
  colRca: string;
  colAuto: string;
  pulseMethod: string;
  /** Pulse's band labels (its own English words as keys) in the report's language. */
  band: Record<string, string>;
}

/** The names of the words 3.9.9 added with the colleague's first-day report (the kit reads them from `fdw.*`). */
export const FIRSTDAY_EXTRA_WORDS = [
  'factRelations',
  'factEvents',
  'factPulse',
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
  'secPulse',
  'pulseLead',
  'pulseOverall',
  'pulseInUse',
  'pulseInUseValue',
  'pulseMore',
  'pulseRadar',
  'pulseRadarNote',
  'partCoverage',
  'partUtilization',
  'partAdoption',
  'pulseHeat',
  'colScore',
  'pulseScatter',
  'pulseRca',
  'colCapability',
  'colRca',
  'colAuto',
  'pulseMethod',
] as const;

/** What the workflow needs to show the latest Pulse Assessment reading: Pulse's own bands and its criteria in the report's language. */
export interface FirstDayPulse {
  /** Pulse's bands, lowest first (`scoreBand` of `pulse-assessment/summary`, read when the workflow is built). */
  bands: readonly { min: number; label: string; color: string }[];
  /** Criterion id → its label in the report's language (Pulse's own translation); a missing one keeps Pulse's English label. */
  criteria: Readonly<Record<string, string>>;
}

export interface FirstDayChoice {
  recipients: readonly string[];
  /** The workflow (and its PDF) shared with the environment's users. */
  shared: boolean;
  timezone: string;
  thousands: ',' | '.';
  /** The service user saved in Settings → Automation; left out, whoever saves it. */
  actor?: string;
  /** What the PoC prepared (its dates, its criteria, what the PoC Builder created), as sentences in the screen's language; fixed when the workflow is saved. */
  setup: readonly string[];
  /** The PoC's first day (`YYYY-MM-DD`), when the plan has one: "first day" is said only of a window that ends within two days of it. */
  start?: string | null;
  /**
   * Given, the report also shows the latest Pulse Assessment reading. Pulse keeps its readings private to whoever ran it, so the
   * workflow then carries no actor: it runs as the person who saves it. Without a reading at run time, those pages are left out.
   */
  pulse?: FirstDayPulse;
}

const WORKFLOW_ONLY = ['title', 'description', 'reportTask', 'sendTask', 'pdfName', 'customer'] as const;

/** The words the script's report reads (the workflow's own names left out). Pure. */
export function firstDayReportWords(words: FirstDayWords): Omit<FirstDayWords, (typeof WORKFLOW_ONLY)[number]> {
  const out: Partial<FirstDayWords> = { ...words };
  for (const key of WORKFLOW_ONLY) delete out[key];
  return out as Omit<FirstDayWords, (typeof WORKFLOW_ONLY)[number]>;
}

/** The report task's script: the reads, the PDF kept as one document, the e-mail's subject and Markdown. Pure. */
export function firstDayScript(words: FirstDayWords, choice: Pick<FirstDayChoice, 'shared' | 'thousands' | 'setup' | 'start' | 'pulse'>): string {
  const pulse = choice.pulse === undefined
    ? null
    : {
        type: PULSE_SNAPSHOT_TYPE,
        bands: choice.pulse.bands.filter((band) => /^#[0-9a-f]{6}$/i.test(band.color)).map((band) => ({ min: band.min, label: band.label.slice(0, 40), color: band.color })).slice(0, 12),
        criteria: Object.fromEntries(Object.entries(choice.pulse.criteria).slice(0, 400).map(([id, label]) => [id.slice(0, 40), label.slice(0, 120)])),
      };
  const cfg = {
    words: firstDayReportWords(words),
    customer: words.customer,
    thousands: choice.thousands,
    scanLimitGb: FIRSTDAY_SCAN_LIMIT_GB,
    servicesShown: FIRSTDAY_SERVICES_SHOWN,
    techShown: FIRSTDAY_TECH_SHOWN,
    setup: choice.setup.map((line) => line.slice(0, 240)).slice(0, 12),
    start: /^\d{4}-\d{2}-\d{2}$/.test(choice.start ?? '') ? choice.start : null,
    pdfName: safeDocumentName(words.pdfName),
    pdfType: IMPACT_PDF_TYPE,
    pdfPrivate: !choice.shared,
    maxBytes: 240 * 1024,
    pulse,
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
    '// The latest Pulse Assessment reading its actor can read (Pulse keeps them private to whoever ran it); null without one.',
    'async function readPulse() {',
    '  if (!CFG.pulse) return null;',
    '  try {',
    '    const list = await documentsClient.listDocuments({ filter: "type == \'" + CFG.pulse.type + "\'", sort: "-name", pageSize: 1 });',
    '    const doc = (list.documents ?? [])[0];',
    '    if (!doc) { failed.push("pulse"); console.log("not read: pulse — no reading saved for this actor"); return null; }',
    '    return JSON.parse(await (await documentsClient.downloadDocumentContent({ id: doc.id })).get("text"));',
    '  } catch (error) {',
    '    failed.push("pulse");',
    '    console.log("not read: pulse — " + String(error?.message ?? error).slice(0, 200));',
    '    return null;',
    '  }',
    '}',
    '',
    '// The one PDF this workflow keeps: found by its name among the documents its actor can edit, else created.',
    'async function publish(name, type, blob) {',
    '  let docs = [];',
    '  try { docs = (await documentsClient.listDocuments({ filter: "name == \'" + name + "\' and type == \'" + type + "\'", pageSize: 5 })).documents ?? []; } catch (error) { docs = []; }',
    '  for (const d of docs) {',
    '    try { await documentsClient.updateDocument({ id: d.id, optimisticLockingVersion: String(d.version), body: { content: blob } }); return d.id; } catch (error) { /* not editable, or changed meanwhile: the next one */ }',
    '  }',
    '  return (await documentsClient.createDocument({ body: { name, type, isPrivate: CFG.pdfPrivate, content: blob } })).id;',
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
    '    pulse: fdPulse(await readPulse(), CFG),',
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
    '      pulse_score: d.pulse ? d.pulse.total : null,',
    '      pulse_reading: d.pulse ? d.pulse.timestamp : null,',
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
    // With the Pulse reading the workflow runs as whoever saves it: Pulse's readings are private to the person who ran it.
    ...(choice.pulse !== undefined || choice.actor === undefined || choice.actor === '' ? {} : { actor: choice.actor }),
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
