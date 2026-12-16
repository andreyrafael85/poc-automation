import { assumed } from '../../config/assumptions';
import type { SmartscapeTwin, ValidationRecord } from '../types';

/**
 * 3.9.17: the Smartscape twins of the catalog's problem reads (see `queries/smartscape/index.ts`).
 *
 * On an environment with only Smartscape, no read of a problem fails: its classic entity fields — `root_cause_entity_id` /
 * `_name`, `affected_entity_ids` / `_names` / `_types`, `related_entity_ids` / `_names` — are simply null on every problem,
 * so a classic read counts no root cause and names no entity. The problem names its entities in three Smartscape fields:
 * `root_cause.smartscape_entity` (a record of `id`, `name`, `type`) and `smartscape.affected_entities` /
 * `smartscape.related_entities` (arrays of such records). These twins read those, and keep everything else of the classic
 * read as it is (the duplicate filter, the windows, the groups, the order, the output names).
 *
 * - An array member is projected with `[][id]` / `[][name]` / `[][type]` (without `expand`, `[id]` is null, silently);
 *   after `expand`, with `[id]`. A Smartscape id is a `smartscape_id`: `toString` gives the `TYPE-HEX` string.
 * - A Smartscape entity may have no name (a synthetic location or engine on the lab; an affected entity on a
 *   Smartscape-only tenant): its id stands for its name, so an entity is never dropped from a list and the names stay
 *   aligned with the ids (`RcaTrail` pairs them by position).
 * - "With a root cause" means `root_cause.smartscape_entity` has an id.
 * - The types are Smartscape's (`SERVICE`, `HOST`, `PROCESS`, `DISK`, `K8S_DEPLOYMENT`, `HTTP_MONITOR`…), not the classic
 *   `dt.entity.*` words; the only reader of them shows them as text (Topology's problem table).
 * - A Smartscape id is the classic string for a service (and a synthetic location), not for every type: a Kubernetes
 *   workload is `K8S_DEPLOYMENT-…` (classic `CLOUD_APPLICATION-…`, another hex), a node `K8S_NODE-…`, a cluster
 *   `K8S_CLUSTER-…`, an HTTP check `HTTP_MONITOR-…` (the same hex), a browser monitor `BROWSER_MONITOR-…` (measured on the
 *   lab). A problem on a classic web application, the environment or an OpenTelemetry host had no Smartscape entity there
 *   at all. Every id read on the Smartscape-only tenant (root causes and affected entities) has the `TYPE-` + 16
 *   upper-case hex digits form the readers' `entityType()` expects.
 *
 * Validated on 2026-12-15 twice. Side by side with the classic read on the lab (both models) over 2 hours, where 6
 * problems had a classic root cause: the 4 services carried the identical `root_cause.smartscape_entity`, a web
 * application and an OpenTelemetry host (a custom device) none — so the root-cause figures there differ by those two.
 * And alone on a Smartscape-only tenant, where every classic entity field was null on every problem of 7 days (the
 * classic reads count no root cause and no affected entity) and the twins found the root causes and the affected-entity
 * links.
 */

/** The same sentinel as `CAUSE_NOT_NAMED` in `queries/catalog.ts` — not imported: `catalog.ts` imports this file. */
const CAUSE_NOT_NAMED = 'Cause not named by Davis';
const RECURRING_MIN = assumed('problems.recurring.pattern');
const CANDIDATE_MIN = assumed('problems.recurring.candidate');

/** The root cause's id, its name (its id when Smartscape has none) and whether there is one. */
const RC_ID = 'toString(root_cause.smartscape_entity[id])';
const RC_NAME = 'coalesce(root_cause.smartscape_entity[name], toString(root_cause.smartscape_entity[id]))';
const HAS_RC = 'isNotNull(root_cause.smartscape_entity[id])';

/** The affected and related entities as arrays of ids, names (an id where there is no name) and types. */
const AFFECTED_IDS = 'toString(smartscape.affected_entities[][id])';
const AFFECTED_NAMES = 'coalesce(smartscape.affected_entities[][name], toString(smartscape.affected_entities[][id]))';
const AFFECTED_TYPES = 'smartscape.affected_entities[][type]';
const RELATED_IDS = 'toString(smartscape.related_entities[][id])';
const RELATED_NAMES = 'coalesce(smartscape.related_entities[][name], toString(smartscape.related_entities[][id]))';

const DIFFERS_RC =
  'A root cause Smartscape has no node for (a classic web application, a custom device such as an OpenTelemetry host) is ' +
  'not in root_cause.smartscape_entity: on an environment that still has those, such a problem counts as without a root cause.';

const DIFFERS_IDS =
  "Ids and types are Smartscape's: the same strings for a service, others for a Kubernetes workload (K8S_DEPLOYMENT-…), " +
  'node, cluster or synthetic monitor; the types read SERVICE, HOST, K8S_DEPLOYMENT… instead of the classic dt.entity words. ' +
  'An entity Smartscape keeps without a name shows its id. A classic web application, the environment or an OpenTelemetry ' +
  'host is no Smartscape affected entity. ' +
  DIFFERS_RC;

/** The lab window of the side-by-side runs: 2 hours, not the pinned window, to keep the scan low. */
const LAB = 'Side by side with the classic read on the lab (both models), 2026-12-15 15:14–17:14Z: ';
/** Why a root-cause figure differs on the lab. */
const TWO_RC =
  'the two problems whose classic root cause (a web application, an OpenTelemetry host) has no root_cause.smartscape_entity — ' +
  'the 4 other root causes of the window, services, are identical in both';
// The figures read on the customer tenant are kept out of the repository (3.9.18): only what answered is recorded.
const ALONE_7D = ' Alone on a Smartscape-only tenant (2026-12-15, 7 days), every classic entity field null on every problem: ';
const ALONE_15D = ' Alone on a Smartscape-only tenant (2026-12-15, 15 days): ';

const validated = (scannedBytesOnDemand: number, records: number, notes: string): ValidationRecord => ({
  validatedOn: '2026-12-15',
  environmentId: 'internal-lab',
  durationMs: null,
  scannedBytesOnDemand,
  records,
  outcome: records > 0 ? 'ok' : 'empty',
  notes,
});

export const TWINS_PROBLEMS: Readonly<Record<string, SmartscapeTwin>> = {
  'prob.recurrent': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      `| fieldsAdd rootCause = coalesce(${RC_NAME}, "${CAUSE_NOT_NAMED}")`,
      '| summarize occurrences = count(), lastSeen = max(timestamp),',
      '    frequentEvent = countIf(dt.davis.is_frequent_event),',
      '    by:{event.name, event.category, rootCause}',
      `| filter occurrences >= ${RECURRING_MIN}`,
      '| sort occurrences desc',
      '| limit 25',
    ].join('\n'),
    differs: DIFFERS_RC,
    validation: validated(
      32837783,
      15,
      `${LAB}14 → 15 patterns; the root causes, the groups and their counts differ, and in that window the root causes differ only by ${TWO_RC}.` +
        `${ALONE_7D}its patterns read, the root-caused ones under their Smartscape names.`,
    ),
  },

  'prob.recurrent.total': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      `| fieldsAdd rootCause = coalesce(${RC_NAME}, "${CAUSE_NOT_NAMED}")`,
      '| summarize occurrences = count(), by:{event.name, event.category, rootCause}',
      `| summarize patterns = countIf(occurrences >= ${RECURRING_MIN}),`,
      `    candidates = countIf(occurrences >= ${CANDIDATE_MIN}),`,
      `    recurringVolume = sum(if(occurrences >= ${RECURRING_MIN}, occurrences, else:0)),`,
      '    allVolume = sum(occurrences),',
      '    worst = max(occurrences)',
    ].join('\n'),
    differs: DIFFERS_RC,
    validation: validated(
      32837783,
      1,
      `${LAB}candidates, allVolume and worst equal; patterns and recurringVolume differ by ${TWO_RC}.` +
        `${ALONE_7D}its patterns, those worth a workflow and the problems in a recurring pattern read.`,
    ),
  },

  'prob.list': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| fields displayId = display_id, name = event.name, category = event.category,',
      '    status = event.status, severity = event.severity, start = event.start, end = event.end,',
      '    durationNs = resolved_problem_duration, impactLevel = dt.davis.impact_level,',
      `    affected = ${AFFECTED_NAMES}, affectedTypes = ${AFFECTED_TYPES},`,
      `    related = ${RELATED_NAMES}, cluster = k8s.cluster.name,`,
      '    namespace = k8s.namespace.name, workload = k8s.workload.name,',
      '    underMaintenance = maintenance.is_under_maintenance,',
      '    analysisReady = dt.analysis.ready, description = event.description',
      '| sort start desc',
      '| limit 100',
    ].join('\n'),
    differs: DIFFERS_IDS,
    validation: validated(
      32837783,
      100,
      `${LAB}100 → 100 rows, every field equal but affected, affectedTypes and related. A 6 h read compared them problem by ` +
        'problem: the affected names equal on 291 of 298 problems (5 have no Smartscape affected entity — their classic one was a ' +
        'web application, the environment or an OpenTelemetry host — and 2 nameless synthetic entities show their id); the related ' +
        'names the same set on 267 of the 289 with related entities (on 21 synthetic problems Smartscape relates the monitor step ' +
        'and the location, the classic model nothing; 1 Kubernetes problem differs).' +
        `${ALONE_7D}a row per problem, its affected entities (one without a Smartscape name, shown by its id) and its related entities read.`,
    ),
  },

  'prob.exposure.rca': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| filter event.status == "ACTIVE"',
      `| filter ${HAS_RC}`,
      '| fieldsAdd openNs = now() - event.start',
      '| summarize activeProblems = count(),',
      '    totalOpenNs = sum(openNs),',
      '    avgOpenNs = avg(openNs),',
      '    oldestOpenNs = max(openNs)',
    ].join('\n'),
    differs: DIFFERS_RC,
    validation: validated(
      32837783,
      1,
      `${LAB}one row; activeProblems and the open times differ, and in that window the root causes differ only by ${TWO_RC}.` +
        `${ALONE_7D}one row, the same fields as the classic read.`,
    ),
  },

  'prob.mttx.rca': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| filter event.status == "CLOSED" and isNotNull(resolved_problem_duration)',
      `| filter ${HAS_RC}`,
      '| summarize problems = count(),',
      '    mttrNs = avg(resolved_problem_duration),',
      '    medianNs = percentile(resolved_problem_duration, 50),',
      '    p90Ns = percentile(resolved_problem_duration, 90),',
      '    totalNs = sum(resolved_problem_duration),',
      '    by:{event.category}',
      '| sort totalNs desc',
    ].join('\n'),
    differs: DIFFERS_RC,
    validation: validated(
      32916715,
      1,
      `${LAB}2 → 1 categories, and in that window the root causes differ only by ${TWO_RC}.` +
        `${ALONE_7D}the categories and the closed problems with a root cause read (the classic read: none).`,
    ),
  },

  'prob.topentities': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| expand affected = smartscape.affected_entities',
      '| fieldsAdd affected = coalesce(affected[name], toString(affected[id]))',
      '| summarize problems = count(),',
      '    categories = countDistinctExact(event.category),',
      '    lastSeen = max(timestamp),',
      '    by:{affected}',
      '| sort problems desc',
      '| limit 15',
    ].join('\n'),
    differs: DIFFERS_IDS,
    validation: validated(
      32916715,
      15,
      `${LAB}15 → 15 rows; the entities differ only where Smartscape attaches no entity or keeps no name (see prob.list), which ` +
        `moves some counts.${ALONE_7D}its rows out of the problem-entity links read.`,
    ),
  },

  'prob.topentities.total': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| expand affected = smartscape.affected_entities',
      '| fieldsAdd affected = coalesce(affected[name], toString(affected[id]))',
      '| summarize entities = countDistinctExact(affected), problems = count()',
    ].join('\n'),
    differs: DIFFERS_IDS,
    validation: validated(
      32916715,
      1,
      `${LAB}problems (the problem-entity links) equal; entities differs by the entities Smartscape does not attach or name ` +
        `(see prob.list).${ALONE_7D}the distinct entities across the links read (the classic read: none).`,
    ),
  },

  'rca.top': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| fieldsAdd affectedCount = arraySize(smartscape.affected_entities)',
      '| fieldsAdd durationNs = coalesce(resolved_problem_duration, now() - event.start)',
      `| fieldsAdd hasRootCause = if(${HAS_RC}, 1, else: 0)`,
      `| fieldsAdd serviceRca = if((event.category == "SLOWDOWN" or event.category == "ERROR") and ${HAS_RC}, 1, else: 0)`,
      '| fields displayId = display_id, name = event.name, category = event.category,',
      '    status = event.status, severity = event.severity, impact = dt.davis.impact_level,',
      `    affectedNames = ${AFFECTED_NAMES}, affectedTypes = ${AFFECTED_TYPES},`,
      `    relatedNames = ${RELATED_NAMES}, affectedIds = ${AFFECTED_IDS},`,
      `    relatedIds = ${RELATED_IDS}, rootCauseName = ${RC_NAME},`,
      `    rootCauseId = ${RC_ID}, eventId = event.id, start = event.start,`,
      '    end = event.end, durationNs, affectedCount, hasRootCause, serviceRca,',
      '    cluster = k8s.cluster.name, namespace = k8s.namespace.name,',
      '    workload = k8s.workload.name, description = event.description',
      '| sort serviceRca desc, hasRootCause desc, affectedCount desc, durationNs desc',
      '| limit 8',
    ].join('\n'),
    differs: DIFFERS_IDS,
    validation: validated(
      32916715,
      8,
      `${LAB}8 → 8 rows; every column differs (other problems are ranked in), and in that window the root causes — the first ` +
        `sort key — differ only by ${TWO_RC}. On a problem both read, a service root cause and the affected ids and names are ` +
        'identical (see triage.problem).' +
        `${ALONE_15D}rows with a root cause each, their affected entities with id, name and type (the classic read: none).`,
    ),
  },

  'rca.kpi': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| summarize total = count(),',
      `    rootCaused = countIf(${HAS_RC}),`,
      '    active = countIf(event.status == "ACTIVE"),',
      '    resolved = countIf(event.status == "CLOSED"),',
      '    avgAffected = avg(arraySize(smartscape.affected_entities))',
    ].join('\n'),
    differs: DIFFERS_RC,
    validation: validated(
      32916715,
      1,
      `${LAB}total, active, resolved and avgAffected equal; rootCaused 6 → 4: ${TWO_RC}.` +
        `${ALONE_15D}the problems, the root-caused ones (the classic read: 0) and the affected entities each read.`,
    ),
  },

  'rca.trend': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| filter event.start >= now() - 7d',
      '| summarize opened = count(),',
      `    rootCaused = countIf(${HAS_RC}),`,
      '    avgAffected = avg(arraySize(smartscape.affected_entities)),',
      '    by:{ day = bin(event.start, 1d) }',
      '| sort day asc',
    ].join('\n'),
    differs: DIFFERS_RC,
    validation: validated(
      32916776,
      8,
      `${LAB}8 → 8 days, opened equal; rootCaused differs by ${TWO_RC}; avgAffected on the days of the problems Smartscape ` +
        `attaches no entity to (see prob.list).${ALONE_7D}the days, the problems opened in them and the root-caused ones read. ` +
        '3.9.18: only the problems that began in the window (`event.start >= now() - 7d`), as the classic read — 8 days on ' +
        'the lab over 7 days (2026-12-08 to 2026-12-15) where 21 came back before, the 8 oldest kept by the record limit.',
    ),
  },

  'prob.poc.daily': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| fieldsAdd closed = event.status == "CLOSED" and isNotNull(resolved_problem_duration)',
      '| summarize opened = count(),',
      '    closedCount = countIf(closed),',
      '    closedNs = sum(if(closed, resolved_problem_duration)),',
      `    rootCaused = countIf(${HAS_RC}),`,
      '    by:{day = bin(event.start, 1d)}',
      '| sort day asc',
    ].join('\n'),
    differs: DIFFERS_RC,
    validation: validated(
      32916776,
      12,
      `${LAB}12 → 12 days; opened, closedCount and closedNs equal; rootCaused differs by ${TWO_RC}.` +
        `${ALONE_7D}every day read (the classic rootCaused: 0 on each).`,
    ),
  },

  'ev.problem.recurrence': {
    dql: [
      'fetch dt.davis.problems',
      `| filter not(dt.davis.is_duplicate) and ${HAS_RC}`,
      '| dedup event.id, sort: {timestamp desc}',
      `| summarize problems = count(), medianMin = median(toLong(resolved_problem_duration)) / 60000000000, rankName = takeFirst(${RC_NAME}), by: {rootId = ${RC_ID}}`,
      '| sort problems desc',
      '| limit 3',
      `| append [fetch dt.davis.problems | filter not(dt.davis.is_duplicate) and ${RC_ID} == {{rootId}} | dedup event.id, sort: {timestamp desc} | summarize problems = count(), closed = countIf(event.status == "CLOSED"), medianMin = median(toLong(resolved_problem_duration)) / 60000000000, p90Min = percentile(toLong(resolved_problem_duration), 90) / 60000000000 | fieldsAdd isAnchor = true]`,
      `| append [fetch dt.davis.problems | filter not(dt.davis.is_duplicate) | dedup event.id, sort: {timestamp desc} | summarize problems = count(), rootCaused = countIf(${HAS_RC}), medianMin = median(toLong(resolved_problem_duration)) / 60000000000 | fieldsAdd isTotal = true]`,
    ].join('\n'),
    differs: DIFFERS_RC,
    validation: validated(
      98751294,
      5,
      `${LAB}with a root service of the window as the anchor, 5 → 5 rows: the anchor row (problems, closed, p90) and the ` +
        `totals' problems equal; the ranked roots and rootCaused differ by ${TWO_RC}.` +
        ' Alone on a Smartscape-only tenant (2026-12-15, 15 days) with its most frequent root service as the anchor: ' +
        'it answered, the anchor\'s problems and the root-caused ones read.',
    ),
  },

  'ev.entity.events': {
    dql: [
      'fetch dt.davis.events',
      '| filter toString(dt.smartscape_source.id) == {{entityId}} or toString(dt.source_entity) == {{entityId}} or iAny(toString(smartscape.affected_entities[][id]) == {{entityId}})',
      '| dedup event.id, sort: {timestamp desc}',
      '| summarize events = count(), byCategory = collectDistinct(event.category), last = max(event.start), names = collectDistinct(event.name)',
    ].join('\n'),
    validation: validated(
      137527921,
      1,
      `${LAB}with a root service of the window, the same row (events, categories, last start, names). ` +
        'Alone on a Smartscape-only tenant (2026-12-15, 23 h), where dt.source_entity and affected_entity_ids are ' +
        'null on every event and dt.smartscape_source.id is set: the events of one service read.',
    ),
  },

  'triage.problem': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| filter event.id == {{problemId}}',
      '| sort timestamp desc',
      '| limit 1',
      '| fieldsAdd affectedCount = arraySize(smartscape.affected_entities)',
      '| fieldsAdd durationNs = coalesce(resolved_problem_duration, now() - event.start)',
      '| fields displayId = display_id, name = event.name, category = event.category,',
      '    status = event.status, severity = event.severity, impact = dt.davis.impact_level,',
      `    affectedNames = ${AFFECTED_NAMES}, affectedTypes = ${AFFECTED_TYPES},`,
      `    relatedNames = ${RELATED_NAMES}, affectedIds = ${AFFECTED_IDS},`,
      `    relatedIds = ${RELATED_IDS}, rootCauseName = ${RC_NAME},`,
      `    rootCauseId = ${RC_ID}, eventId = event.id, start = event.start,`,
      '    end = event.end, durationNs, affectedCount,',
      '    cluster = k8s.cluster.name, namespace = k8s.namespace.name,',
      '    workload = k8s.workload.name',
    ].join('\n'),
    differs: DIFFERS_IDS,
    validation: validated(
      13368247,
      1,
      `${LAB}a problem with a service root cause, the same row but affectedTypes (SERVICE for the dt.entity word), relatedIds ` +
        '(K8S_CLUSTER-… and K8S_NAMESPACE-… for KUBERNETES_CLUSTER-… and CLOUD_APPLICATION_NAMESPACE-…) and relatedNames (the ' +
        'same names in another order); affectedIds, affectedNames, rootCauseId and rootCauseName identical. Alone on a ' +
        'Smartscape-only tenant (2026-12-15): one row with its root cause and its affected entities — run with the ' +
        "problem id written into the text, because that tenant's event.id (equal to its display id, P-…) is refused by the " +
        'eventId parameter.',
    ),
  },

  'prob.digest': {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| fieldsAdd openNs = if(event.status == "ACTIVE", now() - event.start)',
      '| fields name = event.name, category = event.category, status = event.status, start = event.start, openNs,',
      `    rcaId = ${RC_ID}, rcaName = ${RC_NAME}, affected = ${AFFECTED_NAMES}`,
    ].join('\n'),
    differs: DIFFERS_IDS,
    validation: validated(
      32916776,
      200,
      `${LAB}200 → 200 rows; name, category, status and start equal, openNs moves with now(); rcaId and rcaName differ by ` +
        `${TWO_RC}; affected as in prob.list.${ALONE_7D}a row per problem with its root cause and affected entities; on one fixed ` +
        'window the totals queries/digest.ts derives from these rows equal the twins of prob.recurrent.total ' +
        'and prob.topentities.total read directly.',
    ),
  },
};
