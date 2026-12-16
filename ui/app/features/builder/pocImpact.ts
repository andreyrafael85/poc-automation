import Colors from '@dynatrace/strato-design-tokens/colors';

import { isSafeImageDataUrl } from '../../utils/logo';
import { logoMarkdown } from '../dashboard/pocDashboard';
import { PROBLEM_FIELDS_FROM_SMARTSCAPE, getEntityModel } from '../../queries/entityModel';
import type { EntityModel } from '../../queries/types';
import { IMPACT_PDF_SOURCE, pdfWidthsSource } from './impactPdf';
import { RUN_AGENT_ACTION, SRE_AGENT, type ScheduleTrigger, type WorkflowBody } from './pocAutomation';

/**
 * 3.9.8 (the owner, 2026-12-06: "Adicione a fila do 3.9.8 a validação deste novo Workflow com base nos documentos anexo, valide
 * bem e caso tiver ajustes incluir para entrar na release 3.9.8 como uma nova automação"): the daily problem-impact report.
 * Every morning it ranks the problem groups Dynatrace Intelligence opened in the last 24 hours (one record per problem,
 * duplicates out, the same kind of problem on the same entity is one group), asks the platform's SRE Agent to test competing
 * hypotheses and suggest fixes for the top five, keeps a "Problem impact report" dashboard and e-mails who must act on what.
 *
 * Built from the owner's workflow (problem-impact-daily.workflow.json), validated on the lab tenant on 2026-12-06, with these
 * changes: the agent echoes the problem it analysed and the report matches the analyses by that id (the loop's results were
 * matched by position); "affected users" are named user impacts — each problem counts its own users, so a user hit twice
 * counts twice — and a group also carries its largest single impact; the reads start at the window (the extra day of look-back
 * doubled each scan and changed no count: 649 problems both ways, 101 MB against 59 MB); the totals come from the groups when
 * the group list is whole (rule 7) and a quiet day sends nothing; the team is labelled by where it came from (an owner in
 * Dynatrace, a team tag, or the SRE Agent's suggestion); every text is in the screen's language; the schedule is the SE's
 * time zone; the dashboard is optional and private unless the workflow is shared.
 *
 * The PDF (the owner, 2026-12-06: "o pdf precisa ser gerado igual o anexo enviado anteriormente, revalidar"): the workflow
 * writes it itself, laid out as his sample (`impactPdf.ts`), as one document of the Document service refreshed on every run,
 * and the e-mail and the dashboard link to it — neither the e-mail action nor the Email API attaches a file. The hours and the
 * 24 hours before come from one read of both days (the hourly shape, the previous problems and user impacts) and one of the
 * entities on both days; with the groups' read, three reads of `dt.davis.problems` a run (24 h, 48 h and 48 h).
 *
 * The app builds it and hands it to the Workflows app (its intent, or .json), where the SE saves it — the app never writes a
 * workflow, so it is in neither the register nor the clean-up. The dashboard it keeps is written by the workflow, not by a
 * click in the app (like the weekly report's notebook, 3.7.7): remove it in Dashboards; the PDF likewise (a document of type
 * `pdf`). No scope of this app is involved: the workflow runs as its actor, who needs, besides the SRE Agent's permissions,
 * `automation:workflows:read` (the report reads the agent's answers), `document:documents:read`/`write` (the dashboard and the
 * PDF) and `storage:spans:read` (the agent's own reads).
 */

/** Every day at 08:00 in the SE's time zone. */
export const IMPACT_CRON = '0 8 * * *';
/** How many groups the SRE Agent analyses. */
export const IMPACT_TOP = 5;
/** The scan ceiling of each read (the lab's daily read: about 60 MB). */
export const IMPACT_SCAN_LIMIT_GB = 25;
/** The groups the ranking reads; a longer list is never added up (rule 7). */
export const IMPACT_GROUP_LIMIT = 500;
export const IMPACT_TASKS = { select: 'select_problems', analyze: 'analyze', build: 'build_report', send: 'send_report' } as const;
/** Tag keys that name the owner (Dynatrace ownership), then a team. */
export const IMPACT_OWNER_KEYS = ['dt.owner', 'owner', 'primary_tags.owner'] as const;
export const IMPACT_TEAM_KEYS = ['team', 'primary_tags.team', 'support_group'] as const;
const JS_ACTION = 'dynatrace.automations:run-javascript';

/** The workflow actor's permissions this report needs beyond the SRE Agent's (`DETECTOR_ACTOR_POLICY`). */
export const IMPACT_ACTOR_POLICY = ['ALLOW automation:workflows:read;', 'ALLOW document:documents:read;', 'ALLOW document:documents:write;', 'ALLOW storage:spans:read;'].join('\n');

/**
 * The answer the agent gives, as the report reads it. The keys and the listed values stay in English (the report maps them);
 * the agent writes the rest in the screen's language. `problem` is how the report matches an answer to its problem.
 */
export const IMPACT_ANSWER_SHAPE = [
  '```json',
  '{',
  '  "problem": "the problem id given above, exactly (P-…)",',
  '  "summary": "what happened, at most 40 words",',
  '  "root_cause": "at most 40 words",',
  '  "confidence": "high | medium | low",',
  '  "hypotheses": [{"hypothesis": "at most 15 words", "verdict": "confirmed | ruled out | inconclusive", "evidence": "at most 35 words"}],',
  '  "team": {"name": "the team that must act, at most 8 words", "component": "the workload, service or host it owns", "why": "at most 20 words"},',
  '  "fixes": [{"kind": "immediate | permanent", "action": "one imperative sentence, at most 30 words", "check": "how to verify it worked, at most 20 words"}]',
  '}',
  '```',
].join('\n');

/** What the prompt reads of each group, as Jinja over the loop item. */
export const IMPACT_ITEM = {
  problem: '{{ _.p.display_id }}',
  eventId: '{{ _.p.event_id }}',
  name: '{{ _.p.name }}',
  where: '{{ _.p.where }}',
  start: '{{ _.p.start }}',
  end: '{{ _.p.end }}',
  occurrences: '{{ _.p.occurrences }}',
  users: '{{ _.p.users }}',
  peak: '{{ _.p.peak }}',
  entities: '{{ _.p.entities }}',
  affected: '{{ _.p.affected }}',
  root: '{{ _.p.root_cause }}',
  owners: '{{ _.p.owners | join(", ") }}',
  teams: '{{ _.p.team_tags | join(", ") }}',
} as const;

/** The groups, ranked: those that reached the most users first, then the widest and most recurrent. Plain JavaScript, tested. */
export const IMPACT_RANK_SOURCE = `function rankGroups(groups, top) {
  var keyOf = function (g) { return g.name + "|" + g.where; };
  var picked = [];
  var seen = {};
  var take = function (g) { var k = keyOf(g); if (!seen[k] && picked.length < top) { seen[k] = true; picked.push(g); } };
  var byUsers = groups.filter(function (g) { return Number(g.users) > 0; });
  var byEntities = groups.slice().sort(function (a, b) { return Number(b.entities) - Number(a.entities) || Number(b.occurrences) - Number(a.occurrences); });
  byUsers.slice(0, Math.ceil(top * 0.6)).forEach(take);
  byEntities.forEach(take);
  byUsers.forEach(take);
  return picked;
}
function tagValues(tags, keys) {
  var out = [];
  (tags || []).forEach(function (tag) {
    var t = String(tag);
    var i = t.indexOf(":");
    if (i > 0 && keys.indexOf(t.slice(0, i)) >= 0) { var v = t.slice(i + 1); if (out.indexOf(v) < 0) out.push(v); }
  });
  return out;
}
function topOf(groups, cfg) {
  return rankGroups(groups, cfg.top).map(function (g, i) {
    var w = g.worst || {};
    return {
      rank: i + 1, name: String(g.name || ""), category: String(g.category || ""), where: String(g.where || ""),
      occurrences: Number(g.occurrences || 0), users: Number(g.users || 0), peak: Number(g.peak || 0), entities: Number(g.entities || 0), open: Number(g.open || 0),
      display_id: String(w.display_id || ""), event_id: String(w["event.id"] || ""), start: String(w["event.start"] || ""), end: String(w["event.end"] || ""),
      affected: (w.affected_entity_names || []).slice(0, 8).join(", "),
      root_cause: w.root_cause_entity_name ? String(w.root_cause_entity_name) : cfg.noRoot,
      owners: tagValues(w.entity_tags, cfg.ownerKeys),
      team_tags: tagValues(w.entity_tags, cfg.teamKeys)
    };
  });
}
function totalsOf(groups) {
  var t = { problems: 0, open: 0, impacts: 0, groups: groups.length };
  groups.forEach(function (g) { t.problems += Number(g.occurrences || 0); t.open += Number(g.open || 0); t.impacts += Number(g.users || 0); });
  return t;
}`;

/** The report: the answers matched to their problems, the e-mail and the dashboard. Plain JavaScript, tested. */
export const IMPACT_REPORT_SOURCE = `function fill(text, values) { return String(text).replace(/\\{(\\w+)\\}/g, function (m, k) { return values[k] === undefined ? m : String(values[k]); }); }
function fmt(n, cfg) { var v = Math.round(Number(n || 0)); var s = String(Math.abs(v)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, cfg.thousands); return (v < 0 ? "-" : "") + s; }
function clip(s, n) { s = String(s == null ? "" : s).replace(/\\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
function cell(s, n) { return clip(s, n || 200).replace(/\\|/g, "/"); }
function when(iso) { return String(iso || "").slice(0, 16).replace("T", " "); }
function textOf(x) { if (typeof x === "string") return x; if (!x) return ""; return x.text || (x.result && x.result.text) || ""; }
function extractJson(text) {
  if (!text) return null;
  var fenced = /\`\`\`json\\s*([\\s\\S]*?)\`\`\`/i.exec(text);
  var raw = fenced ? fenced[1] : (/\\{[\\s\\S]*\\}/.exec(text) || [null])[0];
  if (!raw) return null;
  try { var o = JSON.parse(raw); return o && typeof o === "object" ? o : null; } catch (e) { return null; }
}
function iterationsOf(r) {
  if (r == null) return [];
  if (Array.isArray(r)) return r;
  var keys = ["results", "items", "iterations", "loopResults"];
  for (var i = 0; i < keys.length; i++) if (Array.isArray(r[keys[i]])) return r[keys[i]];
  return [r];
}
// Each answer names its problem: matched by that id; by position only when the loop gave one answer per group and the answer
// names no other analysed problem.
function matchAnalyses(top, items) {
  var parsed = items.map(function (x) { return extractJson(textOf(x)); });
  var ids = {};
  top.forEach(function (p) { ids[p.display_id] = true; });
  var claimed = function (a) { return a && typeof a.problem === "string" && ids[a.problem.trim()] ? a.problem.trim() : null; };
  var byId = {};
  parsed.forEach(function (a) { var id = claimed(a); if (id && !byId[id]) byId[id] = a; });
  var byPosition = 0;
  var out = top.map(function (p, i) {
    if (byId[p.display_id]) return byId[p.display_id];
    var a = parsed.length === top.length ? parsed[i] : null;
    if (a && claimed(a) === null) { byPosition++; return a; }
    return null;
  });
  return { analyses: out, byPosition: byPosition };
}
function verdictKey(v) { v = String(v || "").toLowerCase().replace(/[_-]/g, " ").trim(); return v === "confirmed" ? "confirmed" : v === "ruled out" ? "ruledOut" : v === "inconclusive" ? "inconclusive" : null; }
function verdictOf(v, cfg) { var k = verdictKey(v); return k ? cfg.words.verdict[k] : cell(v, 20).toUpperCase(); }
function kindOf(v, cfg) { var k = String(v || "").toLowerCase(); return k === "immediate" ? cfg.words.kind.immediate : k === "permanent" ? cfg.words.kind.permanent : cell(v || cfg.words.kind.action, 12).toUpperCase(); }
function confidenceOf(v, cfg) { var k = String(v || "").toLowerCase(); return cfg.words.confidence[k] || cell(v, 12); }
// Who acts, and where that came from: an owner in Dynatrace, then a team tag, then the team the SRE Agent named.
function teamOf(p, a, cfg) {
  if ((p.owners || []).length) return { name: p.owners[0], from: cfg.words.source.owner };
  if ((p.team_tags || []).length) return { name: p.team_tags[0], from: cfg.words.source.tag };
  if (a && a.team && a.team.name) return { name: String(a.team.name), from: cfg.words.source.agent };
  return { name: cfg.words.source.none, from: "" };
}
// The change against the 24 hours before: the exact difference, and a percentage only over a base of ten or more.
function delta(now, before, cfg) {
  if (now === before) return cfg.words.same;
  var d = now - before;
  var arrow = d > 0 ? "▲" : "▼";
  return before >= 10 ? fill(cfg.words.deltaPct, { arrow: arrow, n: fmt(Math.abs(d), cfg), pct: Math.floor((Math.abs(d) / before) * 100) }) : fill(cfg.words.delta, { arrow: arrow, n: fmt(Math.abs(d), cfg) });
}
function impactLine(p, cfg) { return fill(cfg.words.groupLine, { n: fmt(p.occurrences, cfg), users: fmt(p.users, cfg), peak: fmt(p.peak, cfg), entities: fmt(p.entities, cfg), id: p.display_id, start: when(p.start).slice(11) }); }
// The SRE Agent's reading of one group, as Markdown (the dashboard's card).
function analysisMd(p, a, cfg) {
  var w = cfg.words;
  var md = "### " + p.rank + ". " + cell(p.name, 70) + "\\n**" + cell(p.where, 60) + "** · " + impactLine(p, cfg) + "\\n\\n";
  var team = teamOf(p, a, cfg);
  md += "**" + w.whoActs + ":** " + cell(team.name, 60) + (team.from ? " _(" + team.from + ")_" : "") + "\\n\\n";
  if (!a) return md + "_" + fill(w.notFinished, { id: p.display_id }) + "_\\n";
  if (a.root_cause) md += "**" + w.rootCause + "** — " + cell(a.root_cause, 400) + (a.confidence ? " _(" + fill(w.confidenceOf, { c: confidenceOf(a.confidence, cfg) }) + ")_" : "") + "\\n\\n";
  if (a.summary) md += cell(a.summary, 400) + "\\n\\n";
  var hs = Array.isArray(a.hypotheses) ? a.hypotheses.slice(0, 6) : [];
  if (hs.length) {
    md += "| " + w.colHypothesis + " | " + w.colVerdict + " | " + w.colEvidence + " |\\n|---|---|---|\\n";
    hs.forEach(function (x) { md += "| " + cell(x.hypothesis, 110) + " | **" + verdictOf(x.verdict, cfg) + "** | " + cell(x.evidence, 200) + " |\\n"; });
    md += "\\n";
  }
  var fx = Array.isArray(a.fixes) ? a.fixes.slice(0, 4) : [];
  if (fx.length) {
    md += "**" + w.howToFix + "**\\n\\n";
    fx.forEach(function (f, k) { md += (k + 1) + ". **" + kindOf(f.kind, cfg) + "** · " + cell(f.action, 300) + (f.check ? "  \\n   " + w.check + " _" + cell(f.check, 200) + "_" : "") + "\\n"; });
  }
  return md;
}
// A figure against the 24 hours before, for the e-mail's table: the exact change, a percentage only over a base of ten or more.
function kpiChange(now, before, cfg) {
  var w = cfg.words;
  if (typeof before !== "number") return "";
  if (now === before) return w.same;
  var d = Math.abs(now - before);
  return (now > before ? "▲ " : "▼ ") + (before >= 10 ? fill(w.pdfDeltaPct, { n: fmt(d, cfg), pct: Math.floor((d / before) * 100) }) : fill(w.pdfDelta, { n: fmt(d, cfg) }));
}
// The e-mail: the figures against the day before, who must act on what with the first step, and the PDF's and the dashboard's
// links. Short on purpose (the owner, 2026-12-06: the whole report in the body "ficou muito grande"); the detail is in the PDF.
// Markdown only: neither Dynatrace's Email nor its Microsoft 365 action attaches a file.
function impactEmail(sel, analyses, link, dashboardError, cfg, pdfLink, pdfError) {
  var w = cfg.words;
  var t = sel.totals;
  var pv = sel.previous || { problems: 0, impacts: 0 };
  var md = "## " + fill(w.headline, { problems: fmt(t.problems, cfg), impacts: fmt(t.impacts, cfg), open: fmt(t.open, cfg) }) + "\\n\\n";
  md += delta(t.problems, pv.problems, cfg) + " · " + fill(w.window, { from: when(sel.from), to: when(sel.to) }) + "\\n\\n";
  // 3.9.10: the PDF's link first (Dynatrace's e-mail attaches no file), and again after the tables.
  if (String(pdfLink || "").indexOf("http") === 0) md += "**[" + w.pdfDownload + " →](" + pdfLink + ")**\\n\\n";
  md += "| " + w.kpiProblems + " | " + w.kpiImpacts + " | " + w.kpiEntities + " | " + w.kpiOpen + " |\\n|---|---|---|---|\\n";
  md += "| **" + fmt(t.problems, cfg) + "** | **" + fmt(t.impacts, cfg) + "** | **" + fmt(t.entities, cfg) + "** | **" + fmt(t.open, cfg) + "** |\\n";
  md += "| " + kpiChange(t.problems, pv.problems, cfg) + " | " + kpiChange(t.impacts, pv.impacts, cfg) + " | " + kpiChange(t.entities, pv.entities, cfg) + " | " + fill(w.pdfGroups, { n: fmt(t.groups, cfg) }) + " |\\n\\n";
  md += "| # | " + w.colWho + " | " + w.colProblem + " | " + w.colImpacts + " | " + w.colFirst + " |\\n|---|---|---|---|---|\\n";
  sel.top.forEach(function (p, i) {
    var a = analyses[i];
    var team = teamOf(p, a, cfg);
    var fixes = (a && Array.isArray(a.fixes)) ? a.fixes : [];
    var fix = fixes.filter(function (f) { return /immediate/i.test(String(f.kind || "")); })[0] || fixes[0];
    md += "| " + p.rank + " | **" + cell(team.name, 70) + "**" + (team.from ? " _(" + team.from + ")_" : "") + " | " + fill(w.on, { name: cell(p.name, 40), where: cell(p.where, 30) }) + " | " + fmt(p.users, cfg) + " | " + (fix ? cell(fix.action, 220) : fill(w.openInProblems, { id: p.display_id })) + " |\\n";
  });
  md += "\\n";
  if (String(pdfLink || "").indexOf("http") === 0) md += "**[" + w.pdfDownload + " →](" + pdfLink + ")** _" + w.pdfHint + "_\\n\\n";
  else if (pdfError) md += "_" + fill(w.pdfFailed, { error: pdfError }) + "_\\n\\n";
  if (link.indexOf("http") === 0) md += "**[" + w.openReport + " →](" + link + ")**\\n\\n";
  else if (dashboardError) md += "_" + fill(w.dashboardFailed, { error: dashboardError }) + "_\\n\\n";
  md += "_" + w.method + "_\\n";
  return md;
}
// The dashboard: the platform's charts over the same fixed window, then one card per analysed group.
function impactDashboard(sel, analyses, cfg, pdfLink) {
  var w = cfg.words;
  var B = sel.base;
  var F = sel.from;
  var T = sel.to;
  var t = sel.totals;
  var tiles = {};
  var layouts = {};
  var id = 0;
  var add = function (tile, x, y, wd, h) { id++; tiles[String(id)] = tile; layouts[String(id)] = { x: x, y: y, w: wd, h: h }; };
  var series = ", time:event.start, interval:1h, from:toTimestamp(\\"" + F + "\\"), to:toTimestamp(\\"" + T + "\\")";
  var data = function (title, query, visualization, settings) {
    return { type: "data", title: title, query: query, visualization: visualization, visualizationSettings: Object.assign({ autoSelectVisualization: false }, settings || {}),
      querySettings: { maxResultRecords: 1000, defaultScanLimitGbytes: cfg.scanLimitGb, maxResultMegaBytes: 1, defaultSamplingRatio: 10, enableSampling: false },
      davis: { davisVisualization: { isAvailable: true } } };
  };
  var single = { singleValue: { labelMode: "none", recordField: "value", sparklineSettings: { isVisible: false }, trend: { isVisible: false } } };
  var col = function (name) { return "\`" + String(name).replace(/\`/g, "") + "\`"; };
  var tested = 0;
  var confirmed = 0;
  analyses.forEach(function (a) { var hs = a && Array.isArray(a.hypotheses) ? a.hypotheses : []; tested += hs.length; confirmed += hs.filter(function (h) { return verdictKey(h.verdict) === "confirmed"; }).length; });
  // 3.9.8 (the owner's own resize of the lab's dashboard, 2026-12-06, "no padrão do PoC Builder … com markdown com as cores e
  // a logo cliente"): his sizes; the header and the SRE Agent's banner on the customer's brand colour (Settings), left and
  // centred as he set them; the customer's logo in the top-left corner, the header beside it, as the PoC Builder's dashboards.
  var look = { horizontalAlignment: "left", verticalAlignment: "center", backgroundColor: cfg.banner };
  var head = "# " + w.dashHeading + "\\n**" + fill(w.window, { from: when(F), to: when(T) }) + "** · " + fill(w.dashLead, { problems: fmt(t.problems, cfg), groups: fmt(t.groups, cfg), analysed: fmt(sel.top.length, cfg), tested: fmt(tested, cfg), confirmed: fmt(confirmed, cfg) }) + (String(pdfLink || "").indexOf("http") === 0 ? " · [" + w.pdfDownload + "](" + pdfLink + ")" : "");
  var hh = cfg.logo ? 3 : 2;
  if (cfg.logo) {
    add({ type: "markdown", title: "", content: cfg.logo }, 0, 0, 4, hh);
    add({ type: "markdown", title: "", content: head, markdownSettings: look }, 4, 0, 20, hh);
  } else add({ type: "markdown", title: "", content: head, markdownSettings: look }, 0, 0, 24, hh);
  add(data(w.kpiProblems, B + "\\n| summarize value = count()", "singleValue", single), 0, hh, 6, 2);
  add(data(w.kpiImpacts, B + "\\n| summarize value = sum(users)", "singleValue", single), 6, hh, 6, 2);
  add(data(w.kpiEntities, B + "\\n| expand e = affected_entity_names\\n| summarize value = countDistinct(e)", "singleValue", single), 12, hh, 6, 2);
  add(data(w.kpiOpen, B + "\\n| summarize value = countIf(event.status == \\"ACTIVE\\")", "singleValue", single), 18, hh, 6, 2);
  add(data(w.chartPerHour, B + "\\n| makeTimeseries " + col(w.kpiProblems) + " = count(), by:{event.category}" + series, "barChart"), 0, hh + 2, 16, 5);
  add(data(w.chartCategory, B + "\\n| summarize " + col(w.kpiProblems) + " = count(), by:{event.category}\\n| sort " + col(w.kpiProblems) + " desc", "donutChart"), 16, hh + 2, 8, 5);
  add(data(w.chartImpactsPerHour, B + "\\n| makeTimeseries " + col(w.kpiImpacts) + " = sum(users)" + series, "areaChart"), 0, hh + 7, 12, 5);
  add(data(w.chartEntities, B + "\\n| expand e = affected_entity_names\\n| summarize " + col(w.kpiProblems) + " = count(), by:{" + col(w.colEntity) + " = e}\\n| sort " + col(w.kpiProblems) + " desc\\n| limit 15", "categoricalBarChart"), 12, hh + 7, 12, 5);
  add({ type: "markdown", title: "", content: "## " + w.foundHeading + "\\n" + w.foundLead, markdownSettings: look }, 0, hh + 12, 24, 2);
  var y = hh + 14;
  sel.top.forEach(function (p, i) { add({ type: "markdown", title: "", content: analysisMd(p, analyses[i], cfg) }, (i % 2) * 12, y, 12, 14); if (i % 2 === 1) y += 14; });
  if (sel.top.length % 2 === 1) y += 14;
  add(data(w.tableAll, B + "\\n| sort users desc, entities desc\\n| fields " + col(w.colProblem) + " = display_id, " + col(w.colName) + " = event.name, " + col(w.colCategory) + " = event.category, " + col(w.colStatus) + " = event.status, " + col(w.colImpacts) + " = users, " + col(w.colEntities) + " = entities, " + col(w.colStart) + " = event.start, " + col(w.rootCause) + " = root_cause_entity_name\\n| limit 200", "table"), 0, y, 24, 8);
  add({ type: "markdown", title: "", content: "_" + w.method + "_" }, 0, y + 8, 24, 2);
  return { version: cfg.dashboardVersion, variables: [], tiles: tiles, layouts: layouts, settings: { defaultTimeframe: { enabled: true, value: { from: F, to: T } } }, annotations: [] };
}
function impactSubject(sel, analyses, cfg) {
  var head = sel.top[0];
  var t = sel.totals;
  // A team the SRE Agent suggested says so, in the subject too.
  var team = head ? teamOf(head, analyses[0], cfg) : null;
  var label = team ? clip(team.name, 40) + (team.from === cfg.words.source.agent ? " (" + team.from + ")" : "") : "—";
  return fill(cfg.words.subject, { problems: fmt(t.problems, cfg), impacts: fmt(t.impacts, cfg), team: label });
}`;

export interface ImpactWords {
  title: string;
  description: string;
  selectTask: string;
  analyzeTask: string;
  buildTask: string;
  sendTask: string;
  /** The agent's instruction in the screen's language, its placeholders already Jinja (`IMPACT_ITEM`). */
  prompt: string;
  /** "not named by Dynatrace Intelligence", for a group with no root-cause entity. */
  noRoot: string;
  dashboardName: string;
  /** The PDF document's name. */
  pdfName: string;
  /** The customer, as written in Settings (the PDF's band and foot). */
  customer: string;
  /** For the e-mail's and the dashboard's Markdown (each may hold {placeholders}). */
  headline: string;
  window: string;
  same: string;
  delta: string;
  deltaPct: string;
  colWho: string;
  colProblem: string;
  colImpacts: string;
  colFirst: string;
  colHypothesis: string;
  colVerdict: string;
  colEvidence: string;
  colName: string;
  colCategory: string;
  colStatus: string;
  colEntities: string;
  colEntity: string;
  colStart: string;
  on: string;
  openInProblems: string;
  openReport: string;
  dashboardFailed: string;
  method: string;
  subject: string;
  shortened: string;
  groupLine: string;
  whoActs: string;
  notFinished: string;
  rootCause: string;
  confidenceOf: string;
  howToFix: string;
  check: string;
  dashHeading: string;
  dashLead: string;
  kpiProblems: string;
  kpiImpacts: string;
  kpiEntities: string;
  kpiOpen: string;
  chartPerHour: string;
  chartCategory: string;
  chartImpactsPerHour: string;
  chartEntities: string;
  foundHeading: string;
  foundLead: string;
  tableAll: string;
  /** The PDF's words (each may hold {placeholders}). */
  pdfTitle: string;
  pdfChip: string;
  pdfLeadOne: string;
  pdfLeadMany: string;
  pdfLeadTeams: string;
  pdfDelta: string;
  pdfDeltaPct: string;
  pdfGroups: string;
  pdfChartProblems: string;
  pdfChartLine: string;
  pdfChartNone: string;
  pdfHours: string;
  pdfFixHeading: string;
  pdfTeamBox: string;
  pdfOwns: string;
  pdfWrong: string;
  pdfWhyHeading: string;
  pdfConfidence: string;
  pdfStillOpen: string;
  pdfIdLine: string;
  pdfUsers1: string;
  pdfUsersN: string;
  pdfEntities1: string;
  pdfEntitiesN: string;
  pdfTimes1: string;
  pdfTimesN: string;
  pdfIndexHeading: string;
  pdfColProblem: string;
  pdfColImpacts: string;
  pdfColTimes: string;
  pdfColState: string;
  pdfColTeam: string;
  pdfClosed: string;
  pdfOpenOf: string;
  pdfPage: string;
  pdfDownload: string;
  pdfHint: string;
  pdfFailed: string;
  verdict: Record<'confirmed' | 'ruledOut' | 'inconclusive', string>;
  kind: Record<'immediate' | 'permanent' | 'action', string>;
  confidence: Record<'high' | 'medium' | 'low', string>;
  source: Record<'owner' | 'tag' | 'agent' | 'none', string>;
}

export interface ImpactChoice {
  recipients: readonly string[];
  /** The workflow (and its dashboard) shared with the environment's users. */
  shared: boolean;
  /** Keep the "Problem impact report" dashboard. */
  dashboard: boolean;
  /** Write the report as a PDF, refreshed on every run, linked from the e-mail. */
  pdf: boolean;
  timezone: string;
  /** The thousands separator of the screen's language. */
  thousands: ',' | '.';
  /** The service user saved in Settings → Automation; left out, whoever saves it. */
  actor?: string;
  /** The dashboards' content version the app writes (`DASHBOARD_VERSION`). */
  dashboardVersion: number;
  /** 3.9.8: the customer's brand colour (Settings), as the PoC Builder's banners take it; left out, the dashboard's own blue. */
  banner?: string;
  /** 3.9.8: the customer's logo as the PoC Builder's dashboards carry it (reduced, PNG); left out or too large, none. */
  logo?: { src: string; alt: string };
}

/**
 * 3.9.8: the colour of the header and of the SRE Agent's banner when the customer has none ("Default" in Settings) — the blue
 * the owner gave them on the lab's dashboard; a customer colour replaces it, as on the PoC Builder's dashboards.
 */
export const IMPACT_BANNER_DEFAULT = Colors.Charts.Loglevel.Info.Default;
/**
 * The longest logo the workflow carries (characters of its data URL): it is written into the workflow's script, which the
 * Workflows app receives through its intent; a larger one is left out and the kit says so.
 */
export const IMPACT_LOGO_MAX_CHARS = 32_000;

/** The dashboard's look from the choice: its colour, and the logo's markdown or "" (none, or too large). Pure. */
export function impactLook(choice: Pick<ImpactChoice, 'banner' | 'logo'>): { banner: string; logo: string; logoLeftOut: boolean } {
  const logo = choice.logo !== undefined && isSafeImageDataUrl(choice.logo.src) ? choice.logo : undefined;
  const fits = logo !== undefined && logo.src.length <= IMPACT_LOGO_MAX_CHARS;
  return { banner: choice.banner ?? IMPACT_BANNER_DEFAULT, logo: fits ? logoMarkdown(logo) : '', logoLeftOut: logo !== undefined && !fits };
}

/** The words the scripts' Markdown reads (the workflow's own names and the prompt left out). Pure. */
export function reportWordsOf(words: ImpactWords): Omit<ImpactWords, 'title' | 'description' | 'selectTask' | 'analyzeTask' | 'buildTask' | 'sendTask' | 'prompt' | 'noRoot' | 'dashboardName' | 'pdfName' | 'customer'> {
  const out: Partial<ImpactWords> = { ...words };
  for (const key of ['title', 'description', 'selectTask', 'analyzeTask', 'buildTask', 'sendTask', 'prompt', 'noRoot', 'dashboardName', 'pdfName', 'customer'] as const) delete out[key];
  return out as Omit<ImpactWords, 'title' | 'description' | 'selectTask' | 'analyzeTask' | 'buildTask' | 'sendTask' | 'prompt' | 'noRoot' | 'dashboardName' | 'pdfName' | 'customer'>;
}

/** A dashboard name the document service's filter can hold (no quote nor backslash), at most 128 characters (its limit). Pure. */
export function safeDocumentName(name: string): string {
  return name.replace(/['"\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 128);
}

/** The first task's script: the groups ranked, the totals, the 24 hours before and the hour-by-hour shape (UTC). Pure. */
export function selectScript(words: ImpactWords, model: EntityModel = getEntityModel()): string {
  const script = selectScriptText(words);
  // 3.9.17: on a Smartscape-only environment every classic entity field of a problem is empty (its entities are in
  // `smartscape.*` and `root_cause.smartscape_entity`): the one base read fills them from there, so every later read, the
  // dashboard and the report keep their text.
  return model === 'smartscape' ? script.replace(SELECT_DEDUP_LINE, `${SELECT_DEDUP_LINE}\n    ${JSON.stringify(PROBLEM_FIELDS_FROM_SMARTSCAPE)},`) : script;
}

/** The base read's dedup line in the select script, where the Smartscape fields are added (3.9.17). */
const SELECT_DEDUP_LINE = '    "| dedup event.id, sort:{timestamp desc}",';

function selectScriptText(words: ImpactWords): string {
  const cfg = { top: IMPACT_TOP, scanLimitGb: IMPACT_SCAN_LIMIT_GB, groupLimit: IMPACT_GROUP_LIMIT, ownerKeys: [...IMPACT_OWNER_KEYS], teamKeys: [...IMPACT_TEAM_KEYS], noRoot: words.noRoot };
  return [
    'import { queryExecutionClient } from "@dynatrace-sdk/client-query";',
    '',
    `const CFG = ${JSON.stringify(cfg, null, 2)};`,
    '',
    IMPACT_RANK_SOURCE,
    '',
    'let scanned = 0;',
    'async function runDql(query) {',
    '  let res = await queryExecutionClient.queryExecute({ body: { query, requestTimeoutMilliseconds: 60000, maxResultRecords: 1000, defaultScanLimitGbytes: CFG.scanLimitGb } });',
    '  let n = 0;',
    '  while (res.state !== "SUCCEEDED" && res.requestToken && n < 30) { res = await queryExecutionClient.queryPoll({ requestToken: res.requestToken, requestTimeoutMilliseconds: 5000 }); n++; }',
    '  if (res.state !== "SUCCEEDED") throw new Error("query state " + res.state);',
    '  scanned += Number(res.result?.metadata?.grail?.scannedBytes ?? 0);',
    '  return res.result?.records ?? [];',
    '}',
    '',
    '// Problems that started in [from, to): one record per problem (its latest), duplicates out. A problem\'s records never',
    '// come before its start, so the read starts at the window (validated on the lab: the same problems as a day of look-back).',
    'function baseOf(F, T) {',
    '  return [',
    '    "fetch dt.davis.problems, from:toTimestamp(\\"" + F + "\\"), to:toTimestamp(\\"" + T + "\\")",',
    '    "| filter not(dt.davis.is_duplicate) and event.start >= toTimestamp(\\"" + F + "\\") and event.start < toTimestamp(\\"" + T + "\\")",',
    '    "| dedup event.id, sort:{timestamp desc}",',
    '    "| fieldsAdd users = coalesce(dt.davis.affected_users_count, 0), entities = arraySize(affected_entity_ids)"',
    '  ].join("\\n");',
    '}',
    '',
    'export default async function () {',
    '  // Fixed windows, so the e-mail, the dashboard and the agent read the same problems.',
    '  const to = new Date(); to.setUTCMinutes(0, 0, 0);',
    '  const from = new Date(to.getTime() - 24 * 3600e3);',
    '  const F = from.toISOString(), T = to.toISOString();',
    '  const base = baseOf(F, T);',
    '  // The same kind of problem on the same entity is one group: a recurring problem is analysed once.',
    '  const groups = await runDql(base + "\\n| fieldsAdd where = coalesce(root_cause_entity_name, arrayFirst(affected_entity_names), \\"—\\")" +',
    '    "\\n| summarize occurrences = count(), users = sum(users), peak = max(users), entities = max(entities), open = countIf(event.status == \\"ACTIVE\\")," +',
    '    " worst = takeMax(record(users, entities, display_id, event.id, event.start, event.end, affected_entity_names, root_cause_entity_name, entity_tags))," +',
    '    " by:{name = event.name, category = event.category, where}" +',
    '    "\\n| sort users desc, entities desc, occurrences desc\\n| limit " + CFG.groupLimit);',
    '  const top = topOf(groups, CFG);',
    '  // The totals come from the groups while the list is whole; a list cut at its limit is never added up (its own read then).',
    '  let totals = totalsOf(groups);',
    '  if (groups.length >= CFG.groupLimit) {',
    '    const t = (await runDql(base + "\\n| summarize problems = count(), open = countIf(event.status == \\"ACTIVE\\"), impacts = sum(users)," +',
    '      " groups = countDistinct(concat(event.name, \\"|\\", coalesce(root_cause_entity_name, arrayFirst(affected_entity_names), \\"—\\")))"))[0] ?? {};',
    '    totals = { problems: Number(t.problems ?? 0), open: Number(t.open ?? 0), impacts: Number(t.impacts ?? 0), groups: Number(t.groups ?? 0) };',
    '  }',
    '  if (totals.problems === 0) return { from: F, to: T, hours: 24, base, top: [], count: 0, totals: { ...totals, entities: 0 }, previous: { problems: 0, impacts: 0, entities: 0 }, hourly: [], scannedBytes: scanned };',
    '  // The hour-by-hour shape and the 24 hours before, from one read of both days; the entities of both days from another.',
    '  const P = new Date(from.getTime() - 24 * 3600e3).toISOString();',
    '  const both = baseOf(P, T);',
    '  const hours = await runDql(both + "\\n| summarize problems = count(), impacts = sum(users), by:{hour = bin(event.start, 1h)}");',
    '  const ents = await runDql(both + "\\n| fieldsAdd period = if(event.start >= toTimestamp(\\"" + F + "\\"), \\"now\\", else:\\"before\\")\\n| expand e = affected_entity_names\\n| summarize n = countDistinct(e), by:{period}");',
    '  const hourly = Array.from({ length: 24 }, () => ({ problems: 0, impacts: 0 }));',
    '  const previous = { problems: 0, impacts: 0, entities: 0 };',
    '  for (const r of hours) {',
    '    const i = Math.round((Date.parse(String(r.hour).replace(/\\.(\\d{3})\\d*Z$/, ".$1Z")) - from.getTime()) / 3600e3);',
    '    if (i >= 0 && i < 24) { hourly[i].problems += Number(r.problems ?? 0); hourly[i].impacts += Number(r.impacts ?? 0); }',
    '    else if (i < 0) { previous.problems += Number(r.problems ?? 0); previous.impacts += Number(r.impacts ?? 0); }',
    '  }',
    '  const entitiesOf = (period) => Number((ents.find((r) => r.period === period) ?? {}).n ?? 0);',
    '  previous.entities = entitiesOf("before");',
    '  return {',
    '    from: F, to: T, hours: 24, base, top, count: top.length,',
    '    totals: { ...totals, entities: entitiesOf("now") },',
    '    previous, hourly,',
    '    scannedBytes: scanned,',
    '  };',
    '}',
  ].join('\n');
}

/** The report's PDF, as a document of this type (one per workflow, refreshed on every run). */
export const IMPACT_PDF_TYPE = 'pdf';

/** The report task's script: the answers matched to their groups, the PDF and the dashboard kept (when chosen), the e-mail. Pure. */
export function buildScript(words: ImpactWords, choice: Pick<ImpactChoice, 'shared' | 'dashboard' | 'pdf' | 'thousands' | 'dashboardVersion' | 'banner' | 'logo'>): string {
  const look = impactLook(choice);
  const cfg = {
    words: reportWordsOf(words),
    customer: words.customer,
    thousands: choice.thousands,
    scanLimitGb: IMPACT_SCAN_LIMIT_GB,
    dashboard: choice.dashboard,
    dashboardName: safeDocumentName(words.dashboardName),
    dashboardPrivate: !choice.shared,
    dashboardVersion: choice.dashboardVersion,
    banner: look.banner,
    logo: look.logo,
    pdf: choice.pdf,
    pdfName: safeDocumentName(words.pdfName),
    pdfType: IMPACT_PDF_TYPE,
    maxBytes: 240 * 1024,
  };
  return [
    'import { executionsClient } from "@dynatrace-sdk/client-automation";',
    'import { documentsClient } from "@dynatrace-sdk/client-document";',
    'import { getEnvironmentUrl } from "@dynatrace-sdk/app-environment";',
    '',
    `const CFG = ${JSON.stringify(cfg, null, 2)};`,
    '',
    IMPACT_REPORT_SOURCE,
    '',
    pdfWidthsSource(),
    IMPACT_PDF_SOURCE,
    '',
    'async function taskResult(executionId, id) {',
    '  try { return (await executionsClient.getTaskExecution({ executionId, id })).result; } catch (error) { console.log("no result of " + id + ": " + String(error?.message ?? error).slice(0, 200)); return null; }',
    '}',
    '',
    '// The one dashboard (and the one PDF) this workflow keeps: found by its name among the documents its actor can edit, else created.',
    '// 3.9.13: the PDF is always readable by every user of the environment (the e-mail sends its link to people); the dashboard',
    '// follows the workflow (private with a private workflow). A private copy of a shared document is skipped, never updated.',
    'async function publish(name, type, blob, isPrivate) {',
    '  let docs = [];',
    '  try { docs = (await documentsClient.listDocuments({ filter: "name == \'" + name + "\' and type == \'" + type + "\'", pageSize: 5 })).documents ?? []; } catch (error) { docs = []; }',
    '  for (const d of docs) {',
    '    if (!isPrivate && d.isPrivate === true) continue;',
    '    try { await documentsClient.updateDocument({ id: d.id, optimisticLockingVersion: String(d.version), body: { content: blob } }); return d.id; } catch (error) { /* not editable, or changed meanwhile: the next one */ }',
    '  }',
    '  return (await documentsClient.createDocument({ body: { name, type, isPrivate, content: blob } })).id;',
    '}',
    '',
    'export default async function ({ execution_id }) {',
    '  const sel = await taskResult(execution_id, "select_problems");',
    '  if (!sel) throw new Error("select_problems has no result");',
    '  const raw = await taskResult(execution_id, "analyze");',
    '  const items = iterationsOf(raw);',
    '  const matched = matchAnalyses(sel.top, items);',
    '  const analyses = matched.analyses;',
    '  let env = ""; try { env = String(getEnvironmentUrl()).replace(/\\/$/, ""); } catch (error) { env = ""; }',
    '  // The PDF first (the dashboard and the e-mail link to it): its bytes go to the document, never into the task\'s result.',
    '  let pdfLink = "", pdfError = "", pdfPages = 0, pdfBytes = 0;',
    '  if (CFG.pdf) {',
    '    try {',
    '      const pdf = impactPdf(sel, analyses, CFG);',
    '      pdfPages = pdf.pages; pdfBytes = pdf.bytes.length;',
    '      const id = await publish(CFG.pdfName, CFG.pdfType, new Blob([pdf.bytes], { type: "application/pdf" }), false);',
    '      const file = "problem-impact-report-" + String(sel.to).slice(0, 10) + ".pdf";',
    '      pdfLink = env ? env + "/platform/document/v1/documents/" + id + "/content?filename=" + encodeURIComponent(file) : "";',
    '    } catch (error) { pdfError = String(error?.message ?? error).slice(0, 200); }',
    '  }',
    '  let link = "";',
    '  let dashboardError = "";',
    '  if (CFG.dashboard) {',
    '    try {',
    '      const content = impactDashboard(sel, analyses, CFG, pdfLink);',
    '      const id = await publish(CFG.dashboardName, "dashboard", new Blob([JSON.stringify(content)], { type: "application/json" }), CFG.dashboardPrivate);',
    '      link = env ? env + "/ui/apps/dynatrace.dashboards/dashboard/" + id : "";',
    '    } catch (error) { dashboardError = String(error?.message ?? error).slice(0, 200); }',
    '  }',
    '  const md = impactEmail(sel, analyses, link, dashboardError, CFG, pdfLink, pdfError);',
    '  let out = md;',
    '  while (new TextEncoder().encode(out).length > CFG.maxBytes) out = out.slice(0, Math.floor(out.length * 0.9));',
    '  if (out !== md) out += "\\n\\n_" + CFG.words.shortened + "_\\n";',
    '  return {',
    '    subject: impactSubject(sel, analyses, CFG),',
    '    markdown: out,',
    '    dashboard: link,',
    '    dashboard_error: dashboardError,',
    '    pdf: pdfLink,',
    '    pdf_error: pdfError,',
    '    pdf_pages: pdfPages,',
    '    pdf_bytes: pdfBytes,',
    '    analysed: analyses.filter(Boolean).length,',
    '    matched_by_position: matched.byPosition,',
    '    answers: items.length,',
    '    answers_shape: raw == null ? "none" : Array.isArray(raw) ? "array" : Object.keys(raw).slice(0, 6).join(","),',
    '  };',
    '}',
  ].join('\n');
}

/**
 * Run when the first task found at least one problem; a quiet day sends nothing. Every read of another task's result has a
 * fallback: the platform renders a task's input even when the task before it was skipped or failed (3.9.6).
 */
export const IMPACT_FOUND = `{{ (result("${IMPACT_TASKS.select}")["count"] | default(0)) > 0 }}`;
const report = (field: string) => `{{ result("${IMPACT_TASKS.build}")["${field}"] | default("") }}`;

type ImpactTask = WorkflowBody<ScheduleTrigger>['tasks'][string];

/** The daily problem-impact workflow: rank → the SRE Agent on each top group → the report → the e-mail. Pure. */
export function buildImpactWorkflow(choice: ImpactChoice, words: ImpactWords): WorkflowBody<ScheduleTrigger> {
  const analyze: ImpactTask = {
    name: IMPACT_TASKS.analyze,
    action: RUN_AGENT_ACTION,
    description: words.analyzeTask,
    input: { ...SRE_AGENT, prompt: `${words.prompt}\n\n${IMPACT_ANSWER_SHAPE}`, supplementary: '' },
    position: { x: 0, y: 2 },
    predecessors: [IMPACT_TASKS.select],
    conditions: { states: { [IMPACT_TASKS.select]: 'OK' }, custom: IMPACT_FOUND, else: 'SKIP' },
    withItems: `p in {{ result("${IMPACT_TASKS.select}")["top"] | default([]) }}`,
    concurrency: 3,
    retry: { count: 2, delay: 30, failedLoopIterationsOnly: true },
  };
  return {
    title: words.title.slice(0, 200),
    description: words.description.slice(0, 500),
    isPrivate: !choice.shared,
    trigger: {
      schedule: {
        isActive: true,
        isFaulty: false,
        timezone: choice.timezone === '' ? 'UTC' : choice.timezone,
        trigger: { type: 'cron', cron: IMPACT_CRON },
        filterParameters: {},
        inputs: {},
      },
    },
    ...(choice.actor === undefined || choice.actor === '' ? {} : { actor: choice.actor }),
    tasks: {
      [IMPACT_TASKS.select]: {
        name: IMPACT_TASKS.select,
        action: JS_ACTION,
        description: words.selectTask,
        input: { script: selectScript(words) },
        position: { x: 0, y: 1 },
        predecessors: [],
      },
      [IMPACT_TASKS.analyze]: analyze,
      // Even when the agent gives nothing (a permission, a platform limit) the report goes out, saying so per group.
      [IMPACT_TASKS.build]: {
        name: IMPACT_TASKS.build,
        action: JS_ACTION,
        description: words.buildTask,
        input: { script: buildScript(words, choice) },
        position: { x: 0, y: 3 },
        predecessors: [IMPACT_TASKS.analyze],
        conditions: { states: { [IMPACT_TASKS.analyze]: 'ANY' }, custom: IMPACT_FOUND, else: 'SKIP' },
      },
      [IMPACT_TASKS.send]: {
        name: IMPACT_TASKS.send,
        action: 'dynatrace.email:send-email',
        description: words.sendTask,
        input: { to: [...choice.recipients], cc: [], bcc: [], subject: report('subject'), content: report('markdown') },
        position: { x: 0, y: 4 },
        predecessors: [IMPACT_TASKS.build],
        // Measured on the lab (2026-12-06): with the report skipped, a condition on its state alone still ran the e-mail
        // (empty subject, an ERROR run) — a skipped task satisfies "OK". The same custom condition skips it on a quiet day.
        conditions: { states: { [IMPACT_TASKS.build]: 'OK' }, custom: IMPACT_FOUND, else: 'SKIP' },
      },
    },
  };
}
