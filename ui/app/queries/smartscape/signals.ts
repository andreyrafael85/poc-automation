import { INCIDENT_SIGNATURE_LIMIT } from '../catalogTemplates';
import type { SmartscapeTwin, ValidationRecord } from '../types';

/**
 * 3.9.17: the Smartscape twins of the catalog's signals reads (see `queries/smartscape/index.ts`): the log reads and the
 * Dynatrace Intelligence events of a problem. Logs, the log metric and the events carry a `dt.smartscape.*` twin of each
 * classic entity dimension (`dt.smartscape.service`, `dt.smartscape.host`), and `getNodeName(id)` stands for
 * `entityName(id)` — it names only a node present in the read's window, which is the window of these reads. A process
 * group is not a Smartscape node: it is the `dt.process_group.id` field of the PROCESS nodes a SERVICE `runs_on`, and logs
 * carry the same field.
 *
 * Measured on the lab (2026-12-15), once: over 5 minutes of logs a filter on `toString(dt.smartscape_source.id)` read
 * 111 MB where the classic filter read 88 MB, while `field in [smartscapeNodes … | fields …]` read the same 88 MB as the
 * classic entity selector — so the twins filter logs only that way. These twins also read Smartscape (`getNodeName`,
 * `smartscapeNodes`), under `storage:smartscape:read`, declared by the app; their scope stays the billed data object's.
 */

const validated = (durationMs: number | null, scannedBytesOnDemand: number | null, records: number, notes: string): ValidationRecord => ({
  validatedOn: '2026-12-15',
  environmentId: 'internal-lab',
  durationMs,
  scannedBytesOnDemand,
  records,
  outcome: records > 0 ? 'ok' : 'empty',
  notes: `Side by side with the classic read on the lab (both models): ${notes}`,
});

/**
 * The incident's scope: its entity ids (`dt.source_entity`, a plain field of the record, unchanged), or the process groups
 * of its services — the `dt.process_group.id` of the PROCESS nodes they run on — or those processes themselves (a subset
 * of the process groups on the lab; it keeps the scope where a record carries the process and not the group).
 */
const INCIDENT_SCOPE_SERVICES =
  '(in(dt.source_entity, array({{entityIds}}))' +
  ' or dt.process_group.id in [smartscapeNodes SERVICE | filter in(toString(id), array({{serviceIds}})) | traverse edgeTypes: {runs_on}, targetTypes: {PROCESS} | fields dt.process_group.id]' +
  ' or dt.smartscape.process in [smartscapeNodes SERVICE | filter in(toString(id), array({{serviceIds}})) | traverse edgeTypes: {runs_on}, targetTypes: {PROCESS} | fields id])';

const PROBLEM_ROW = 'fetch dt.davis.problems | filter not(dt.davis.is_duplicate) | filter event.id == {{eventId}} | sort timestamp desc | limit 1';

export const TWINS_SIGNALS: Readonly<Record<string, SmartscapeTwin>> = {
  'log.quality': {
    dql: [
      'fetch logs',
      '| summarize total = count(),',
      '    withService = countIf(isNotNull(dt.smartscape.service)),',
      '    withHost = countIf(isNotNull(dt.smartscape.host)),',
      '    withK8sNamespace = countIf(isNotNull(k8s.namespace.name)),',
      '    by:{status, bucket = dt.system.bucket}',
      '| sort total desc',
    ].join('\n'),
    validation: validated(
      73,
      151571073,
      13,
      'on 2026-12-15 14:02–14:03Z (a short window instead of the pinned 30 minutes, to keep the scan low) the same 13 rows, ' +
        'every status, bucket and count equal (default_logs INFO 7,309 records, 4,468 with a host, 183 with a service). One read ' +
        'over 14:00–14:10Z counted both dimensions side by side in each of its 15 status × bucket rows: dt.entity.service and ' +
        'dt.smartscape.service non-null on the same records, the same for the host, and the two ids equal as strings on every record.',
    ),
  },

  'log.errors.recent': {
    dql: [
      'fetch logs',
      '| filter status == "ERROR"',
      '| sort timestamp desc',
      '| limit 12',
      '| fields timestamp, content = substring(content, from: 0, to: 220), service = getNodeName(dt.smartscape.service), host = host.name, workload = k8s.workload.name, bucket = dt.system.bucket',
    ].join('\n'),
    validation: validated(
      31,
      61397949,
      12,
      'on 2026-12-15 13:30–14:00Z the same 12 lines (time, message, host, workload, bucket). No error line of that window had a ' +
        'service, so the name was checked on its own: over 14:00–14:01Z every log with a service, getNodeName(dt.smartscape.service) ' +
        'equalled entityName(dt.entity.service) on all of them (5 services, 0 differences; 45 records unnamed by both).',
    ),
  },

  'log.errors.grouped': {
    dql: [
      'fetch logs',
      '| filter status == "ERROR"',
      '| fieldsAdd message = substring(replacePattern(replacePattern(content, "[0-9a-fA-F\\\\-]{8,}", "<id>"), "DIGIT+", "#"), from: 0, to: 160), service = getNodeName(dt.smartscape.service), bucket = dt.system.bucket',
      '| summarize count = count(), last = max(timestamp), hosts = countDistinct(host.name), workload = takeAny(k8s.workload.name), by: {message, service, bucket}',
      '| sort last desc',
      '| limit 12',
    ].join('\n'),
    validation: validated(
      357,
      180766713,
      12,
      'on 2026-12-15 13:00–14:00Z (one hour of the global window) the same 12 groups, each with the same count, last time, hosts, ' +
        'workload and bucket (924 "Unexpected chars detected…" on one host, 481 Prometheus connection errors on 8 hosts); the ' +
        'service name is the one checked for log.errors.recent.',
    ),
  },

  'log.quality.metric': {
    dql: [
      'timeseries { total = sum(dt.log.status_per_entity_count, scalar: true, default: 0),',
      '    withHost = sum(dt.log.status_per_entity_count, scalar: true, default: 0, filter: isNotNull(dt.smartscape.host)),',
      '    withK8sNamespace = sum(dt.log.status_per_entity_count, scalar: true, default: 0, filter: isNotNull(k8s.namespace.name)) }, by: {status}, union: true',
      '| fields status, total, withHost, withK8sNamespace',
      '| sort total desc',
    ].join('\n'),
    validation: validated(
      42,
      0,
      4,
      'on 2026-12-15 14:00–14:30Z the same 4 rows at 0 B: NONE 1,552,567 records (23,153 with a host), INFO 246,339 (181,819), ' +
        'ERROR 1,693 (1,182), WARN 953 (578). The metric carries dt.smartscape.host on the same series as dt.entity.host.',
    ),
  },

  'log.quality.service': {
    dql: ['fetch logs', '| summarize total = count(), withService = countIf(isNotNull(dt.smartscape.service)), by: {status}', '| sort total desc'].join('\n'),
    validation: validated(
      65,
      151571387,
      4,
      'on 2026-12-15 14:02–14:03Z (a short window instead of the pinned 30 minutes) the same 4 rows: INFO 9,116 records, 243 with ' +
        'a service; NONE 51,718, 1 with a service; ERROR and WARN none. Coverage of the two service dimensions was also equal ' +
        'record for record over 14:00–14:10Z (see log.quality).',
    ),
  },

  'rca.incident.logs.services': {
    dql: [
      'fetch logs',
      `| filter ${INCIDENT_SCOPE_SERVICES}`,
      '| filter status == "ERROR" or status == "WARN"',
      '| fieldsAdd sig = if(isNotNull(content) and content != "", substring(trim(content), from: 0, to: 110), else: "")',
      '| summarize count = count(), errors = countIf(status == "ERROR"), by:{ sig }',
      '| sort count desc',
      `| limit ${INCIDENT_SIGNATURE_LIMIT}`,
      '| append [',
      '    fetch logs',
      `    | filter ${INCIDENT_SCOPE_SERVICES}`,
      '    | filter status == "ERROR" or status == "WARN"',
      '    | summarize count = count(), errors = countIf(status == "ERROR")',
      '    | fieldsAdd isTotal = true',
      '  ]',
    ].join('\n'),
    differs:
      "A service's process groups are those of the processes it ran on (`runs_on`, an edge Smartscape keeps over time) within " +
      "the read's window, where the classic selector read the static service-to-process-group relationship: a process group the " +
      'service did not run on in that window is left out.',
    validation: validated(
      243,
      227389298,
      2,
      'scoped to the service easytrade-calculationservice (SERVICE-CAF339CEF18A81CF) on 2026-12-15 13:40–14:00Z, the same signature ' +
        'and totals row — 311 errors of its process group (consumeCandleData easytrade), none matched by its entity id — with the ' +
        'same bytes scanned (227 MB each). Each Smartscape branch alone matched the whole group: over 13:40–13:45Z the processes ' +
        'the service runs on gave the same 366 lines (80 errors and warnings) as the classic process group. With the real ids of ' +
        'problem P-26126468 on 2026-12-13 18:40–18:45Z the branches added no line (its process groups wrote none; its 2 lines came ' +
        'from the entity ids), at the same 88 MB as the classic selector.',
    ),
  },

  'ev.problem.events': {
    dql: [
      'fetch dt.davis.events',
      `| lookup [${PROBLEM_ROW} | expand eid = dt.davis.event_ids | fields eid], sourceField: event.id, lookupField: eid, prefix: "p."`,
      '| filter isNotNull(p.eid)',
      '| dedup event.id, sort: {timestamp desc}',
      '| fieldsAdd source = coalesce(toString(dt.source_entity), toString(dt.smartscape_source.id))',
      // A web application's event carries only its classic id: its FRONTEND node keeps that id as `id_classic`.
      '| lookup [smartscapeNodes FRONTEND | filter frontend.type == "web" | fields id_classic, name], sourceField: source, lookupField: id_classic, prefix: "fe."',
      '| fieldsAdd sourceName = coalesce(getNodeName(dt.smartscape.service), getNodeName(dt.smartscape.frontend), fe.name), detail = substring(event.description, from: 0, to: 160), writtenAt = timestamp',
      '| fields event.id, event.name, event.category, event.start, event.end, writtenAt, source, sourceName, detail',
      '| sort event.start asc',
      '| limit 12',
      `| append [${PROBLEM_ROW} | fieldsAdd isProblem = true, users = toLong(dt.davis.affected_users_count), eventCount = arraySize(dt.davis.event_ids), impact = dt.davis.impact_level, problemStatus = event.status, severity = event.severity, pStart = event.start, pEnd = event.end | fields isProblem, users, eventCount, impact, problemStatus, severity, pStart, pEnd]`,
    ].join('\n'),
    differs:
      "The source's name is the Smartscape node's name in the read's window (a service by dt.smartscape.service, a frontend by " +
      "dt.smartscape.frontend or its FRONTEND node's id_classic), where the classic read took the name written on the event. On a " +
      'Smartscape-only environment an event without dt.source_entity gives its Smartscape source id (FRONTEND-…, PROCESS-…) as source.',
    validation: validated(
      189,
      216459584,
      4,
      'problem P-26126453 on 2026-12-13 17:05–17:35Z: the same 3 events and problem row — the service event named accountservice ' +
        '(getNodeName of dt.smartscape.service), the two web-application events named frontendreverseproxy-easytrade (their ' +
        'FRONTEND node by id_classic: on the lab an application event carries no Smartscape field), 62 users, CLOSED.',
    ),
  },
};
