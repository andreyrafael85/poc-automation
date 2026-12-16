import { FAILED_ENDPOINTS_ROWS, SERVICE_SCREEN_ENDPOINTS } from '../catalogTemplates';
import type { SmartscapeTwin, ValidationRecord } from '../types';

/**
 * 3.9.17: the Smartscape twins of the catalog's services reads (see `queries/smartscape/index.ts`).
 *
 * Every twin keeps the output fields of its classic read, under the same names and units, with two exceptions the
 * readers must follow: `ev.host.cpu` names its host column `dt.smartscape.host` (the classic `dt.entity.host`), and the
 * SLO indicators carry the dimension `dt.smartscape.service` (the classic `dt.entity.service`).
 *
 * Rules measured on the lab (both models) on 2026-12-15:
 * - a Smartscape id compared with a plain string matches nothing, silently: a single id goes through
 *   `toSmartscapeId({{id}})`, a list through `in(toString(dt.smartscape.service), array({{ids}}))`;
 * - a metric series whose service is not a Smartscape node, or whose host's OneAgent does not stamp the dimension (on
 *   the lab the one host still on OneAgent 1.325), carries no `dt.smartscape.*` dimension, so a per-entity read leaves
 *   that null bucket out (`isNotNull`) instead of ranking it as one folded entity; the
 *   environment totals (no `by:`) still count its traffic, as the classic ones do;
 * - `getNodeName()` gives the same names as `entityName()` for every service compared; a host renamed in the classic
 *   settings keeps its detected name in Smartscape (no customised name is held there).
 *
 * `svc.owners` has no twin: on the lab the classic read returns 35 tagged services (keys App, Env, k8s.namespace.name,
 * [Environment]DT_RELEASE_*, …) while no Smartscape SERVICE node carries a tags field (none of 123 over 7 days), so the
 * owner and team tags the read exists for cannot be read there — a twin would report "no owner" as if measured.
 */

const ON = '2026-12-15';
const ENV = 'internal-lab';
const SIDE = 'Side by side with the classic read on the lab (both models): ';

const ok = (durationMs: number | null, records: number, notes: string, scannedBytesOnDemand = 0): ValidationRecord => ({
  validatedOn: ON,
  environmentId: ENV,
  durationMs,
  scannedBytesOnDemand,
  records,
  outcome: records > 0 ? 'ok' : 'empty',
  notes: SIDE + notes,
});

const ONE_SERVICE = 'dt.smartscape.service == toSmartscapeId({{serviceId}})';
const NULL_SERVICE =
  'A metric series of a service that is not a Smartscape node (on the lab one classic WEB_SERVICE, agent technology N/A) ' +
  'has no dt.smartscape.service, so it is left out of the per-service rows; the environment totals still count it.';

// The failing-services read of the real-prints deck (B14), on the Smartscape dimension.
const FAILING_SERIES =
  'timeseries { requests = sum(dt.service.request.count, scalar: true), failures = sum(dt.service.request.failure_count, scalar: true) }, by: {dt.smartscape.service}';
const FAILING_ENV =
  'lookup [timeseries { r = sum(dt.service.request.count, scalar: true), f = sum(dt.service.request.failure_count, scalar: true) } | fieldsAdd k = 1, envRate = toDouble(f) / r | fields k, envRate, envRequests = r, envFailures = f], sourceField: k, lookupField: k, prefix: "env."';
const FAILING_ROW =
  'fieldsAdd id = toString(dt.smartscape.service), name = getNodeName(dt.smartscape.service), failurePct = round(100.0 * failures / requests, decimals: 2), excess = round(failures - requests * env.envRate, decimals: 0), timesEnv = round((toDouble(failures) / requests) / env.envRate, decimals: 1)';
const FAILING_FIELDS = 'fields id, name, requests, failures, failurePct, excess, timesEnv, env.envRequests, env.envFailures';

// The host read of the real-prints deck (B19), on the Smartscape dimension.
const HOST_SERIES = 'timeseries { cpu = avg(dt.host.cpu.usage), mem = avg(dt.host.memory.usage) }, by: {dt.smartscape.host}';
const HOST_ROW =
  'fieldsAdd name = getNodeName(dt.smartscape.host), cpuAvg = round(arrayAvg(cpu), decimals: 1), cpuPeak = round(arrayMax(cpu), decimals: 1), memAvg = round(arrayAvg(mem), decimals: 1), memPeak = round(arrayMax(mem), decimals: 1)';
const HOST_FIELDS = 'fields dt.smartscape.host = toString(dt.smartscape.host), name, cpuAvg, cpuPeak, memAvg, memPeak';

export const TWINS_SERVICES: Readonly<Record<string, SmartscapeTwin>> = {
  'svc.ranking': {
    dql: [
      'timeseries {',
      '    requests = sum(dt.service.request.count),',
      '    failures = sum(dt.service.request.failure_count),',
      '    responseTime = avg(dt.service.request.response_time)',
      '  }, by:{dt.smartscape.service}, interval: 1h',
      '| filter isNotNull(dt.smartscape.service)',
      '| fieldsAdd name = getNodeName(dt.smartscape.service),',
      '    totalRequests = arraySum(requests),',
      '    totalFailures = arraySum(failures),',
      '    avgResponseTimeUs = arrayAvg(responseTime)',
      '| filter totalRequests > 0',
      '| fieldsAdd failureRatePct = totalFailures * 100.0 / totalRequests',
      '| fields name, serviceId = toString(dt.smartscape.service), totalRequests, totalFailures,',
      '    failureRatePct, avgResponseTimeUs',
      '| sort totalRequests desc',
      '| limit 50',
    ].join('\n'),
    validation: ok(54, 42, 'over the 2 h and 24 h windows ending 16:29Z, 37 → 36 and 43 → 42 services; every service present in both has the same name, id, requests, failures, failure rate and mean response time. The one left out is SERVICE-7F7EB55EE78BACC4 (a classic WEB_SERVICE, agent technology N/A, not a Smartscape node, 70,976 requests in 24 h): its series carry no dt.smartscape.service. 0 B.'),
    differs: NULL_SERVICE,
  },

  'svc.ranking.total': {
    dql: [
      'timeseries {',
      '    requests = sum(dt.service.request.count),',
      '    failures = sum(dt.service.request.failure_count),',
      '    responseTime = avg(dt.service.request.response_time)',
      '  }, by:{dt.smartscape.service}, interval: 1h',
      '| filter isNotNull(dt.smartscape.service)',
      '| fieldsAdd totalRequests = arraySum(requests), totalFailures = arraySum(failures),',
      '    avgResponseTimeUs = arrayAvg(responseTime)',
      '| filter totalRequests > 0',
      '| summarize services = count(),',
      '    failing = countIf(totalFailures > 0),',
      '    aboveOnePct = countIf(totalFailures * 100.0 / totalRequests > 1),',
      '    weightedResponseUs = sum(avgResponseTimeUs * totalRequests) / sum(totalRequests)',
    ].join('\n'),
    validation: ok(31, 1, "over 24 h, services 43 → 42 (the sub-service above), failing 11 = 11, above 1 % 4 = 4, request-weighted response time 460,047 → 478,598 µs (the sub-service's traffic leaves the weighting); over 2 h 37 → 36, 6 = 6, 4 = 4. 0 B."),
    differs: NULL_SERVICE,
  },

  'svc.breakdown': {
    dql: [
      'smartscapeNodes SERVICE',
      '| fieldsAdd serviceType = coalesce(dt.service.sdv1_type, if(toString(dt.service_detection.version) == "2", "UNIFIED")),',
      '    agentTechnologyType = toString(null)',
      '| summarize services = count(), by:{serviceType, agentTechnologyType}',
      '| sort services desc',
    ].join('\n'),
    validation: ok(2603, 4, 'over 2 h, joined by id, the type matches for all 37 services both models hold (32 UNIFIED = 32 services of detection version 2; BACKGROUND_ACTIVITY 2, WEB_SERVICE 2, WEB_REQUEST_SERVICE 1 from dt.service.sdv1_type); the 38th classic service, a WEB_SERVICE, is not a Smartscape node. Over 24 h classic 6 rows / 44 services, twin 4 rows / 43 (UNIFIED 38 = 28 + 10). agentTechnologyType (classic N/A, JAVA or null) is null. 0 B.'),
    differs:
      'Smartscape SERVICE names the type only of SDv1 services (dt.service.sdv1_type); a service of detection version 2 is ' +
      'labelled UNIFIED, the classic serviceType of every such service. No node field gives the agent technology, so ' +
      'agentTechnologyType is null (the page reads "Not reported"); services that are not Smartscape nodes are not counted.',
    requiredScope: 'storage:smartscape:read',
  },

  // 3.9.18: the classic read keys a web application by its classic id (`dt.rum.application.entity`, APPLICATION-…), a
  // dimension an environment with only Smartscape does not carry — the read came back empty there. Its problems name
  // the frontend by its FRONTEND-… id already, so the map is the identity: each frontend's id on both sides.
  'rum.frontend.ids': {
    dql: [
      'timeseries requests = sum(dt.frontend.request.count, scalar: true), by: {frontend.name, dt.smartscape.frontend}',
      '| filter isNotNull(dt.smartscape.frontend)',
      '| fieldsAdd applicationId = toString(dt.smartscape.frontend), frontendId = toString(dt.smartscape.frontend)',
      '| fields frontend.name, applicationId, frontendId, requests',
      '| sort requests desc',
    ].join('\n'),
    validation: ok(
      null,
      2,
      'over 7 days the lab maps its 2 frontends (the classic read: the same 2, by their APPLICATION-… id); on a Smartscape-only ' +
        'tenant, where the classic read is empty, it maps each frontend to its own FRONTEND-… id. Metric dimensions, 0 B.',
    ),
    differs: 'applicationId is the FRONTEND-… id itself: an environment with only Smartscape has no APPLICATION-… id to map.',
  },

  'rum.app.flow': {
    dql: [
      'smartscapeEdges "calls"',
      '| filter source_type == "FRONTEND" and target_type == "SERVICE"',
      '| fields frontend = getNodeName(source_id), frontendId = toString(source_id), entry = toString(target_id), entryName = getNodeName(target_id)',
      '| join [smartscapeEdges "calls" | filter source_type == "SERVICE" and target_type == "SERVICE" | fields from = toString(source_id), hop = toString(target_id), hopName = getNodeName(target_id)], kind: leftOuter, on: {left[entry] == right[from]}, fields: {hop, hopName}',
      '| fields frontend, frontendId, entry, entryName, hop, hopName',
      '| limit 400',
    ].join('\n'),
    validation: ok(89, 9, 'classic 10 rows, twin 9: the two easytrade frontends give the same entry services and the same 7 + 2 next hops with the same names (the frontend names match the classic application names). The classic third row, "My web application" → workshop-app (no next hop), has no FRONTEND → SERVICE calls edge in Smartscape (none in 7 days), so it is absent. frontendId is FRONTEND-… (FRONTEND-1C56BD052D1AD8FF, FRONTEND-32E311F297817EA0) for the classic APPLICATION-…. 0 B.'),
    differs:
      'frontendId is the Experience Vitals id (FRONTEND-…), not the classic APPLICATION-… id; and a frontend appears only ' +
      'when Smartscape holds its calls edge to a service (Smartscape lists configured frontends, classic the applications ' +
      'seen in the window).',
    requiredScope: 'storage:smartscape:read',
  },

  'slo.availability': {
    dql: [
      'timeseries { total = sum(dt.service.request.count), failures = sum(dt.service.request.failure_count) }, by: { dt.smartscape.service }, filter: { dt.smartscape.service == toSmartscapeId({{serviceId}}) }',
      '| fieldsAdd sli = (total[] - failures[]) / total[] * 100',
      '| fieldsAdd dt.smartscape.service.name = getNodeName(dt.smartscape.service)',
      '| fieldsRemove total, failures',
    ].join('\n'),
    validation: ok(35, 1, "SERVICE-CE9683B32504E099 (easytrade-offerservice) over 24 h at 10 min: the same sli series summary (min 99.5, mean 99.92, 145 points) and the same name; only the column names differ (dt.smartscape.service, dt.smartscape.service.name). The platform's SLO evaluation of the twin was not exercised (reads only). 0 B."),
    differs:
      'The series carries the dimension dt.smartscape.service and the name field dt.smartscape.service.name in place of ' +
      'the classic dt.entity.service and its entityName column; sli is the same series.',
  },

  'slo.performance': {
    dql: [
      'timeseries total = avg(dt.service.request.response_time, default: 0), by: { dt.smartscape.service }, filter: { dt.smartscape.service == toSmartscapeId({{serviceId}}) }',
      '| fieldsAdd high = iCollectArray(if(total[] > 1000000, total[]))',
      '| fieldsAdd low = iCollectArray(if(total[] <= 1000000, total[]))',
      '| fieldsAdd highRespTimes = iCollectArray(if(isNull(high[]), 0, else: 1))',
      '| fieldsAdd lowRespTimes = iCollectArray(if(isNull(low[]), 0, else: 1))',
      '| fieldsAdd sli = 100 * (lowRespTimes[] / (lowRespTimes[] + highRespTimes[]))',
      '| fieldsAdd dt.smartscape.service.name = getNodeName(dt.smartscape.service)',
      '| fieldsRemove total, high, low, highRespTimes, lowRespTimes',
    ].join('\n'),
    validation: ok(49, 1, "SERVICE-CE9683B32504E099 (easytrade-offerservice) over 2 h and 24 h: the same sli series summary and name; only the column names differ (dt.smartscape.service, dt.smartscape.service.name). The platform's SLO evaluation of the twin was not exercised (reads only). 0 B."),
    differs:
      'The series carries the dimension dt.smartscape.service and the name field dt.smartscape.service.name in place of ' +
      'the classic dt.entity.service and its entityName column; sli is the same series.',
  },

  'ev.service.minutes': {
    dql: [
      'timeseries { requests = sum(dt.service.request.count), failures = sum(dt.service.request.failure_count), p90 = percentile(dt.service.request.response_time, 90) }, by: {dt.smartscape.service}, filter: in(toString(dt.smartscape.service), array({{serviceIds}})), interval: 1m',
      '| fieldsAdd id = toString(dt.smartscape.service), name = getNodeName(dt.smartscape.service), req = arraySum(requests), fail = arraySum(failures)',
      '| fields id, name, timeframe, interval, requests, failures, p90, req, fail',
    ].join('\n'),
    validation: ok(99, 2, 'SERVICE-CE9683B32504E099 and SERVICE-ACCF94E623840F34 (the list placeholder through in(toString(…), array(…))) over 2 h (the app caps this read at 7 h) at 1 min: the same 2 rows, ids, names, req and fail, and the same summaries of the per-minute requests, failures and p90 series (status same). 0 B.'),
  },

  'ev.service.endpoints': {
    dql: [
      `timeseries { requests = sum(dt.service.request.count, scalar: true), failures = sum(dt.service.request.failure_count, scalar: true) }, by: {dt.smartscape.service, endpoint.name}, filter: ${ONE_SERVICE}`,
      '| fieldsAdd id = toString(dt.smartscape.service), name = getNodeName(dt.smartscape.service), ratePct = round(100.0 * failures / requests, decimals: 2)',
      '| fields id, name, endpoint.name, requests, failures, ratePct',
      '| sort failures desc, requests desc',
      '| limit 10',
    ].join('\n'),
    validation: ok(42, 2, 'SERVICE-CE9683B32504E099 over 2 h (the app caps this read at 7 h): the same 2 endpoints with the same requests, failures and rate (status same). 0 B.'),
  },

  'ev.service.screen': {
    dql: [
      `timeseries { requests = sum(dt.service.request.count, scalar: true), failures = sum(dt.service.request.failure_count, scalar: true), p50 = percentile(dt.service.request.response_time, 50, scalar: true) }, by: {endpoint.name}, filter: ${ONE_SERVICE}`,
      '| fieldsAdd p50Ms = round(p50 / 1000, decimals: 2), failurePct = round(100.0 * failures / requests, decimals: 2)',
      '| fields endpoint.name, requests, failures, failurePct, p50Ms',
      '| sort p50Ms desc',
      `| limit ${SERVICE_SCREEN_ENDPOINTS}`,
      `| append [timeseries { requests = sum(dt.service.request.count, scalar: true), failures = sum(dt.service.request.failure_count, scalar: true), avgRt = avg(dt.service.request.response_time, scalar: true), p50All = percentile(dt.service.request.response_time, 50, scalar: true) }, filter: ${ONE_SERVICE} | fieldsAdd isTotal = true, failurePct = round(100.0 * failures / requests, decimals: 2), avgMs = round(avgRt / 1000, decimals: 1), p50Ms = round(p50All / 1000, decimals: 2)]`,
    ].join('\n'),
    validation: ok(50, 3, 'SERVICE-CE9683B32504E099 over 2 h and 24 h: the same 2 endpoint rows and the totals row (145,120 requests, 120 failures, avg 136.2 ms, p50 41.45 ms over 24 h) — status same. 0 B.'),
  },

  'ev.failing.services': {
    dql: [
      FAILING_SERIES,
      '| filter isNotNull(dt.smartscape.service)',
      '| filter requests >= 500 and failures > 0',
      '| fieldsAdd k = 1',
      `| ${FAILING_ENV}`,
      `| ${FAILING_ROW}`,
      '| sort failures - requests * env.envRate desc, id asc',
      '| limit 5',
      `| ${FAILING_FIELDS}`,
      `| append [${[`${FAILING_SERIES}, filter: ${ONE_SERVICE}`, 'filter requests >= 500 and failures > 0', 'fieldsAdd k = 1', FAILING_ENV, `${FAILING_ROW}, isSubject = true`, `${FAILING_FIELDS}, isSubject`].join(' | ')}]`,
    ].join('\n'),
    validation: ok(123, 6, "subject SERVICE-CE9683B32504E099 over 2 h (3 rows) and 24 h (6 rows: five services and the isSubject row): the same rows, ids, names, excess and the environment's 1,782,803 requests / 2,035 failures (status same). 0 B."),
    differs: NULL_SERVICE,
  },

  'ev.failing.endpoints': {
    dql: [
      `timeseries { requests = sum(dt.service.request.count, scalar: true), failures = sum(dt.service.request.failure_count, scalar: true), p50 = percentile(dt.service.request.response_time, 50, scalar: true), p90 = percentile(dt.service.request.response_time, 90, scalar: true) }, by: {endpoint.name}, filter: ${ONE_SERVICE}`,
      '| fieldsAdd failurePct = round(100.0 * failures / requests, decimals: 2), p50Ms = round(p50 / 1000, decimals: 1), p90Ms = round(p90 / 1000, decimals: 1)',
      '| fields endpoint.name, requests, failures, failurePct, p50Ms, p90Ms',
      '| sort failures desc',
      '| limit 6',
    ].join('\n'),
    validation: ok(28, 2, 'SERVICE-CE9683B32504E099 over 2 h and 24 h: the same 2 endpoints, failures, rate, p50 and p90 (status same). 0 B.'),
  },

  'ev.failed.endpoints': {
    dql: [
      'timeseries { requests = sum(dt.service.request.count, scalar: true), failures = sum(dt.service.request.failure_count, scalar: true) }, by: {dt.smartscape.service, endpoint.name}',
      '| filter isNotNull(dt.smartscape.service)',
      '| filter failures > 0',
      '| fieldsAdd id = toString(dt.smartscape.service), name = getNodeName(dt.smartscape.service), ratePct = round(100.0 * failures / requests, decimals: 2)',
      '| fields id, name, endpoint.name, requests, failures, ratePct',
      '| sort failures desc, requests desc',
      `| limit ${FAILED_ENDPOINTS_ROWS}`,
      '| append [timeseries { requests = sum(dt.service.request.count, scalar: true), failures = sum(dt.service.request.failure_count, scalar: true) } | fieldsAdd isTotal = true]',
    ].join('\n'),
    validation: ok(69, 9, 'over 2 h (7 rows) and 24 h (9 rows: eight endpoints and the totals row): the same endpoints, services, failures and totals (status same); the sub-service with no Smartscape node had no failure in either window. 0 B.'),
    differs: NULL_SERVICE,
  },

  'ev.host.cpu': {
    dql: [
      `${HOST_SERIES}, interval: 5m`,
      '| filter isNotNull(dt.smartscape.host)',
      `| ${HOST_ROW}`,
      `| ${HOST_FIELDS}`,
      '| sort cpuPeak desc',
      '| limit 3',
      `| append [${HOST_SERIES}, filter: dt.smartscape.host == toSmartscapeId({{hostId}}), interval: 5m | ${HOST_ROW}, isSubject = true | ${HOST_FIELDS}, isSubject]`,
      '| append [timeseries cpu = avg(dt.host.cpu.usage), by: {dt.smartscape.host}, interval: 5m | filter isNotNull(dt.smartscape.host) | fieldsAdd c = arrayAvg(cpu) | summarize hosts = count(), medianCpu = median(c), under10 = countIf(c < 10) | fieldsAdd isTotal = true]',
    ].join('\n'),
    validation: ok(97, 5, 'subject HOST-178A420ABE20A2EA over 2 h and 24 h at 5 min: the same three hottest hosts, the isSubject row and the same CPU and memory figures; the fleet row counts 24 hosts against 25 (HOST-FCECC74AD3D1DC54 is a Smartscape node but its CPU series carry no dt.smartscape.host, though they carry host.name — the lab\'s only OneAgent older than 1.333, 1.325.64) with the same median, under10 21 against 22. One name differs: HOST-AAE8082DF1341F12 reads its customised classic name against its detected name (getNodeName; Smartscape holds no customised name). With HOST-FCECC74AD3D1DC54 as the subject the twin returns no isSubject row. 0 B.'),
    differs:
      'The host column is dt.smartscape.host (the classic dt.entity.host), and a host renamed in the classic settings ' +
      'shows its detected name. A host whose CPU series carry no dt.smartscape.host is left out of the rows and of the fleet ' +
      'count, and as the subject it gets no isSubject row (the slide then shows its id without figures).',
  },
  // No equivalent: ownership is read from the classic services' tags, and no Smartscape SERVICE node carries a tag field
  // (none of 123 on the lab over 7 days; Pulse leaves its ownership criterion out for the same reason, `sd10`). A tagless
  // twin would report "0 owned services" as if measured, so the read is "not available on this environment" instead.
  'svc.owners': {
    dql: '',
    unavailable: 'Smartscape SERVICE nodes carry no tags, so who owns a service cannot be read on this environment.',
    validation: {
      validatedOn: '2026-12-15',
      environmentId: 'internal-lab',
      durationMs: null,
      scannedBytesOnDemand: 0,
      records: 0,
      outcome: 'empty',
      notes: 'No twin: on the lab (both models) the classic read returned 35 tagged services, while no Smartscape SERVICE node has any tags field (123 over 7 days).',
    },
  },
};
