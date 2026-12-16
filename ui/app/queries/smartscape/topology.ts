import { RCA_EDGE_LIMIT, ROOT_CALLER_LIMIT } from '../catalogTemplates';
import type { SmartscapeTwin, ValidationRecord } from '../types';

/**
 * 3.9.17: the Smartscape twins of the catalog's topology reads (see `queries/smartscape/index.ts`): the call graph, the
 * RCA trail and propagation, the evidence of the real-prints deck's Smartscape screen and the single-point-of-failure
 * reads. Each returns the classic read's fields under the same names; the classic relationship arrays
 * (`calls[…]`, `called_by[…]`, `runs_on[…]`) become `smartscapeEdges` records, and every id is compared as a string
 * (`toString(source_id)`) or turned into a Smartscape id (`toSmartscapeId`), because a Smartscape id compared with a plain
 * string matches nothing.
 *
 * Validated side by side with the classic reads on the lab (both entity models) on 2026-12-15, over the last 2 hours and the
 * last 7 days; the notes give the 7-day run (the 2-hour window held no database, queue-listener or external service).
 */

const VALIDATED_ON = '2026-12-15';
const ENV = 'internal-lab';
const SMARTSCAPE_SCOPE = 'storage:smartscape:read';

/** Every twin here reads Smartscape (and, for `rca.callers`, the service metrics): 0 bytes scanned. */
const validation = (durationMs: number | null, records: number, notes: string): ValidationRecord => ({
  validatedOn: VALIDATED_ON,
  environmentId: ENV,
  durationMs,
  scannedBytesOnDemand: 0,
  records,
  outcome: 'ok',
  notes: `Side by side with the classic read on the lab (both models): ${notes}`,
});

// ------------------------------------------------------------------ shared pieces

/**
 * The classic `serviceType` of a Smartscape SERVICE node: its Service Detection v1 type, or `UNIFIED` for a Service
 * Detection v2 service (the classic model calls every SDv2 service UNIFIED: 32 = 32 on the lab). The detection version is
 * a number, so it is compared as text (`== "2"` on the raw field matches nothing).
 */
const SERVICE_TYPE = 'coalesce(dt.service.sdv1_type, if(toString(dt.service_detection.version) == "2", "UNIFIED"))';

/** The same type, read from an edge's endpoint id. */
const serviceTypeOf = (idField: string) =>
  `coalesce(getNodeField(${idField}, "dt.service.sdv1_type"), if(toString(getNodeField(${idField}, "dt.service_detection.version")) == "2", "UNIFIED"))`;

/** The classic `calls[dt.entity.service]` / `called_by[dt.entity.service]` relationships, one record per caller → callee pair. */
const SERVICE_CALLS = 'smartscapeEdges "calls" | filter source_type == "SERVICE" and target_type == "SERVICE"';

/** The classic `runs_on[dt.entity.process_group_instance]` relationship. */
const SERVICE_PROCESSES = 'smartscapeEdges "runs_on" | filter source_type == "SERVICE" and target_type == "PROCESS"';

/**
 * The technology families a Smartscape PROCESS reports, one field each (`process.software_technologies.<family>`, an
 * array of `{type, edition, version}`). The seven read over every one of the lab's 2,927 processes of 31 days; a family
 * under another name is left out.
 */
const TECH_FAMILIES = ['dotnet', 'go', 'java', 'nodejs', 'os', 'python', 'webserver'] as const;
const PROCESS_TECHS = `arrayConcat(${TECH_FAMILIES.map((family) => `coalesce(getNodeField(target_id, "process.software_technologies.${family}"), array())`).join(', ')})`;

/** Each service's technologies from the processes it runs on, one row per technology (`sid`, `tech`). */
const SERVICE_TECHS = [
  SERVICE_PROCESSES,
  `| fieldsAdd sid = toString(source_id), techs = ${PROCESS_TECHS}`,
  '| expand tech = techs',
  '| filter isNotNull(tech[type])',
].join(' ');

/** The classic `softwareTechnologies` text form, `type:T,edition:E,version:V` (an empty part written `null`), which `parseTechnology` reads. */
const TECH_TEXT =
  'concat("type:", tech[type], ",edition:", coalesce(if(tech[edition] != "", tech[edition]), "null"), ",version:", coalesce(if(tech[version] != "", tech[version]), "null"))';

/** Every service with how many services call it (`callers`) and how many processes it runs on (`instances`). */
const SERVICES_WITH_CALLERS_AND_INSTANCES = [
  'smartscapeNodes SERVICE',
  '| fieldsAdd sid = toString(id)',
  `| lookup [${SERVICE_CALLS} | summarize callers = countDistinctExact(source_id), by:{t = toString(target_id)}], sourceField: sid, lookupField: t, fields: {callers}`,
  `| lookup [${SERVICE_PROCESSES} | summarize instances = countDistinctExact(target_id), by:{s = toString(source_id)}], sourceField: sid, lookupField: s, fields: {instances}`,
].join('\n');

/** The callers of each service as an array of ids (the classic `called_by[dt.entity.service]`). */
const CALLERS_BY_SERVICE = `${SERVICE_CALLS} | summarize up = collectDistinct(toString(source_id)), by:{t = toString(target_id)}`;

/** The frontends calling each service (the classic `called_by[dt.entity.application]`, as `FRONTEND-…` ids). */
const FRONTENDS_BY_SERVICE =
  'smartscapeEdges "calls" | filter source_type == "FRONTEND" and target_type == "SERVICE" | summarize apps = collectDistinct(toString(source_id)), by:{t = toString(target_id)}';

/** What every service-based twin says about the service set (measured on the lab over 7 days: 139 classic, 123 Smartscape). */
const SERVICE_SET =
  'Smartscape SERVICE has no database, external or queue-listener services, and it keeps the Service Detection v1 placeholders named "Unexpected service" (type UNKNOWN), which the classic model does not list';

// ------------------------------------------------------------------ the twins

export const TWINS_TOPOLOGY: Readonly<Record<string, SmartscapeTwin>> = {
  'svc.topology': {
    dql: [
      'smartscapeNodes SERVICE',
      `| fields id = toString(id), name, serviceType = ${SERVICE_TYPE}`,
      `| lookup [${SERVICE_TECHS} | summarize technologies = collectDistinct(${TECH_TEXT}), by:{sid}], sourceField: id, lookupField: sid, fields: {technologies}`,
      '| fieldsAdd databaseVendor = toString(null), databaseName = toString(null), databaseHosts = toString(null),',
      '    isExternal = toBoolean(null), publicDomain = toString(null), port = toLong(null)',
      '| sort name asc',
    ].join('\n'),
    validation: validation(
      111,
      123,
      '139 services classic, 123 twin; 119 in both, with the same id and service type (4 names differ: Smartscape names "tier5-loan-finalizer (LoanFinalizer)" what the classic model calls "LoanFinalizer"). ' +
        'The 20 only classic: 8 database, 6 queue-listener and 6 external web services; the 4 only twin: "Unexpected service" placeholders. ' +
        'Technology types equal for 75 of the 99 services with a process in the window; in the other 24 the twin lists fewer (e.g. JAVA, QUARKUS, OPENTELEMETRY missing on the Quarkus services, whose processes report one technology each; the cause is not established); 8 services list none (no process edge). Over 2 h: 38 against 37, the one missing an external web service.',
    ),
    differs:
      `${SERVICE_SET}. Technologies come from the processes the service ran on in the window (families ${TECH_FAMILIES.join(', ')}), and on the lab the list was shorter than the classic one for 24 of 99 services (cause not established); a service without a process edge (OpenTelemetry-only) lists none. ` +
      'The database vendor, name and hosts, the external flag, the public domain and the port have no Smartscape field and are null.',
    requiredScope: SMARTSCAPE_SCOPE,
  },

  'svc.topology.total': {
    dql: [
      'smartscapeNodes SERVICE',
      '| summarize services = count()',
      '| fieldsAdd withDatabase = toLong(null), external = toLong(null), publicDomain = toLong(null), vendors = toLong(null)',
    ].join('\n'),
    validation: validation(
      14,
      1,
      'services 139 classic against 123 twin (classic: 8 with a database, 14 external, 4 vendors, 0 public domains — null in the twin). Over 2 h: 38 against 37.',
    ),
    differs:
      `${SERVICE_SET}, so the service count moves (down by those services, up by the placeholders). Database bindings, the external flag and public domains have no Smartscape field: withDatabase, external, publicDomain and vendors are null (not measured), never 0.`,
    requiredScope: SMARTSCAPE_SCOPE,
  },

  'svc.topology.mix': {
    dql: [
      'smartscapeNodes SERVICE',
      `| summarize services = count(), by:{label = ${SERVICE_TYPE}}`,
      '| sort services desc',
      '| limit 8',
      '| fieldsAdd tier = "type"',
      '| append [',
      `    ${SERVICE_TECHS}`,
      '    | summarize services = countDistinctExact(sid), by:{label = tech[type]}',
      '    | sort services desc',
      '    | limit 8',
      '    | fieldsAdd tier = "technology"',
      '  ]',
    ].join('\n'),
    validation: validation(
      86,
      15,
      'type tier: UNIFIED 58 = 58, CUSTOM_SERVICE 8 = 8, MESSAGING_SERVICE 7 = 7, BACKGROUND_ACTIVITY 4 = 4, WEB_REQUEST_SERVICE 33 → 28, WEB_SERVICE 15 → 14; DATABASE_SERVICE 8 and QUEUE_LISTENER_SERVICE 6 only classic, UNKNOWN 4 only twin. ' +
        'Technology tier: the same leaders (LIBC 106 → 97, APACHE_TOMCAT 50 → 45, JAVA 68 → 44, QOS_LOGBACK 50 → 44, SPRING 46 → 41, CONTAINERD 25 → 24); OPENTELEMETRY (25 classic) drops out. No database nor domain tier in the twin. Over 2 h the type tier matched but WEB_SERVICE 3 → 2.',
    ),
    differs:
      `${SERVICE_SET}. The technology tier counts the services whose processes report each technology, fewer than the classic tier on the lab (JAVA 68 → 44 services; cause not established) and none for OpenTelemetry-only services, which have no process. The database-vendor and public-domain tiers have no Smartscape field and are not returned.`,
    requiredScope: SMARTSCAPE_SCOPE,
  },

  'svc.topology.calls': {
    dql: [
      SERVICE_CALLS,
      `| fieldsAdd caller = toString(source_id), callee = toString(target_id), source = ${serviceTypeOf('source_id')}, targetType = ${serviceTypeOf('target_id')}`,
      '| fieldsAdd target = targetType',
      '| summarize calls = count(), callers = countDistinctExact(caller), callees = countDistinctExact(callee),',
      '    by:{source, target, targetType}',
      '| fieldsAdd row = "link"',
      '| append [',
      `    ${SERVICE_CALLS}`,
      `    | fieldsAdd source = ${serviceTypeOf('source_id')}`,
      '    | summarize services = countDistinctExact(source_id), by:{source}',
      '    | fieldsAdd row = "caller"',
      '  ]',
      '| append [',
      `    ${SERVICE_CALLS}`,
      `    | fieldsAdd targetType = ${serviceTypeOf('target_id')}`,
      '    | fieldsAdd target = targetType',
      '    | summarize services = countDistinctExact(target_id), by:{target, targetType}',
      '    | fieldsAdd row = "callee"',
      '  ]',
      '| append [',
      '    smartscapeNodes SERVICE',
      '    | fieldsAdd sid = toString(id)',
      `    | lookup [${SERVICE_CALLS} | summarize outgoing = count(), by:{s = toString(source_id)}], sourceField: sid, lookupField: s, fields: {outgoing}`,
      '    | summarize services = count(), withCalls = countIf(isNotNull(outgoing))',
      '    | fieldsAdd row = "total"',
      '  ]',
    ].join('\n'),
    validation: validation(
      220,
      18,
      '35 rows classic, 18 twin. Links equal where both models have the services: UNIFIED → UNIFIED 33 calls (11 callers, 25 callees), MESSAGING → CUSTOM 8, WEB_REQUEST → WEB_SERVICE 11, WEB_REQUEST → UNIFIED 5, UNIFIED → MESSAGING 2; WEB_REQUEST → WEB_REQUEST 29 → 18 (the external ones). ' +
        'Only classic: the links into database vendors (PostgreSQL, SQL Server…) and from queue listeners. Total: services 139 → 123, withCalls 44 → 25. Over 2 h: 20 calls → 18, the two missing into an external web service.',
    ),
    differs:
      `${SERVICE_SET}, so calls into a database vendor, from a queue listener or to an external service do not appear, a link's target is always a service type (never a database vendor), and withCalls counts only services whose calls reach another Smartscape service.`,
    requiredScope: SMARTSCAPE_SCOPE,
  },

  'rca.callers': {
    dql: [
      'timeseries { requests = sum(dt.service.request.count, scalar: true), failures = sum(dt.service.request.failure_count, scalar: true) }, by: {dt.smartscape.service}',
      '| fieldsAdd sid = toString(dt.smartscape.service)',
      `| lookup [smartscapeEdges "calls" | filter source_type == "SERVICE" and target_id == toSmartscapeId({{rootId}}) | fields caller = toString(source_id), rootType = ${serviceTypeOf('target_id')}], sourceField: sid, lookupField: caller, prefix: "root."`,
      '| filter isNotNull(root.caller)',
      '| fieldsAdd id = sid, name = getNodeName(dt.smartscape.service), rootType = root.rootType',
      '| fields id, name, requests, failures, rootType',
      '| sort failures desc, requests desc',
      `| limit ${ROOT_CALLER_LIMIT}`,
    ].join('\n'),
    validation: validation(
      92,
      4,
      'root easytrade-feature-flag-service (SERVICE-695C6FBEE3B323BD) over 7 days, run back to back: the same 4 callers with the same requests, failures and rootType UNIFIED (easytrade-offerservice 798 failures of 958,018 requests, then 36, 36 and 5; the last bin of the window still fills, so runs a minute apart differ in requests); the same 3 over 2 h. ' +
        'The database root TradeManagement (SERVICE-1C3BCE85FF1EBCFE): 4 callers classic, none twin.',
    ),
    differs:
      'A database service has no Smartscape node, so a database root cause returns no callers (rootType is never DATABASE_SERVICE and the trail never opens the database caller that failed most); calls from external or queue-listener services are not listed.',
    // The classic scope (storage:metrics:read) stays: the read is the service metrics; the callers come from smartscapeEdges.
  },

  'rca.edges': {
    dql: [
      SERVICE_CALLS,
      '| filter in(toString(source_id), array({{serviceIds}})) and in(toString(target_id), array({{serviceIds}}))',
      '| fields from = toString(source_id), to = toString(target_id)',
      `| limit ${RCA_EDGE_LIMIT}`,
    ].join('\n'),
    validation: validation(
      46,
      5,
      'over easytrade-frontendreverseproxy, easytrade-broker-service, easytrade-pricing-service and easytrade-feature-flag-service, both returned the same 5 calls among them, over 2 h and over 7 days.',
    ),
    differs: 'Calls to or from database, external and queue-listener services do not exist in Smartscape, so a propagation through one of them loses that hop.',
    requiredScope: SMARTSCAPE_SCOPE,
  },

  'ev.topology.blast': {
    dql: [
      'smartscapeNodes SERVICE',
      '| filter id == toSmartscapeId({{rootId}})',
      `| fieldsAdd rootType = ${SERVICE_TYPE}, rid = toString(id)`,
      `| lookup [${CALLERS_BY_SERVICE}], sourceField: rid, lookupField: t, fields: {up}`,
      '| expand hop1 = up',
      `| lookup [${CALLERS_BY_SERVICE}], sourceField: hop1, lookupField: t, fields: {h1.up = up}`,
      `| lookup [${FRONTENDS_BY_SERVICE}], sourceField: hop1, lookupField: t, fields: {h1.apps = apps}`,
      '| expand hop2 = h1.up',
      `| lookup [${FRONTENDS_BY_SERVICE}], sourceField: hop2, lookupField: t, fields: {h2.apps = apps}`,
      '| summarize roots = countDistinct(rid), rootType = takeAny(rootType), hop1 = countDistinct(hop1), hop2 = countDistinct(hop2), hop1Ids = collectDistinct(hop1), hop2Ids = collectDistinct(hop2), appsNested = collectArray(arrayConcat(coalesce(h1.apps, array()), coalesce(h2.apps, array())))',
      // A root with no Smartscape node (a database service) gives no row, not a row of zeros.
      '| filter roots > 0',
      '| fieldsAdd apps = arrayDistinct(arrayFlatten(appsNested))',
      '| fieldsAdd appCount = arraySize(apps)',
      '| fieldsRemove appsNested, roots',
    ].join('\n'),
    validation: validation(
      161,
      1,
      'root easytrade-pricing-service (SERVICE-FA97319339DC84EA) over 7 days: rootType UNIFIED, 3 direct callers and 1 entry service with the same ids on both sides, 1 frontend (classic APPLICATION-1F31F034940B45EF, twin FRONTEND-1C56BD052D1AD8FF, the same application). ' +
        'A root with no callers (easytrade-frontendreverseproxy): the same row on both sides (UNIFIED, 0, 0, no frontend). The database root TradeManagement: 4 callers and 2 entry services classic, no row twin.',
    ),
    differs:
      'The frontends are Smartscape FRONTEND-… ids (classic APPLICATION-… ids), from FRONTEND → SERVICE calls; database, external and queue-listener callers are not in Smartscape, and a database root has no node, so the twin returns no row for it (the slide then has no blast radius, never one of zeros).',
    requiredScope: SMARTSCAPE_SCOPE,
  },

  'ev.topology.hubs': {
    dql: [
      'smartscapeNodes SERVICE',
      '| fieldsAdd sid = toString(id)',
      `| lookup [${SERVICE_CALLS} | summarize callers = countDistinctExact(source_id), by:{t = toString(target_id)}], sourceField: sid, lookupField: t, fields: {callers}`,
      `| lookup [${SERVICE_CALLS} | summarize callees = countDistinctExact(target_id), by:{s = toString(source_id)}], sourceField: sid, lookupField: s, fields: {callees}`,
      '| fieldsAdd callers = coalesce(callers, 0), callees = coalesce(callees, 0)',
      '| fieldsAdd degree = callers + callees',
      `| fields id = sid, entity.name = name, serviceType = ${SERVICE_TYPE}, callers, callees, degree`,
      '| sort degree desc',
      '| limit 5',
      '| append [',
      '    smartscapeNodes SERVICE',
      '    | fieldsAdd sid = toString(id)',
      `    | lookup [${SERVICE_CALLS} | summarize n = count(), by:{t = toString(target_id)}], sourceField: sid, lookupField: t, fields: {n}`,
      `    | lookup [${SERVICE_CALLS} | summarize m = count(), by:{s = toString(source_id)}], sourceField: sid, lookupField: s, fields: {m}`,
      '    | fieldsAdd d = coalesce(n, 0) + coalesce(m, 0)',
      '    | summarize services = count(), isolated = countIf(d == 0)',
      '    | fieldsAdd dbServices = toLong(null), isTotal = true',
      '  ]',
    ].join('\n'),
    validation: validation(
      180,
      6,
      'hubs :8080 degree 10 = 10 and frontendreverseproxy 7 = 7 in both; :80 13 → 9 (its calls into databases and external services), QueueConsumerHandler and BrokerService (degree 8) leave the top 5 for easytrade-frontendreverseproxy (7) and loan-router (6). ' +
        'Totals: services 139 → 123, isolated 42 → 49, dbServices 8 → null. Over 2 h the first four hubs matched and the fifth was a tie at degree 2; isolated 16 → 18.',
    ),
    differs:
      `${SERVICE_SET}, so a service's degree leaves out its calls into those services, some services read as isolated whose only calls went there, and dbServices is null (not measured), never 0.`,
    requiredScope: SMARTSCAPE_SCOPE,
  },

  'cov.spof': {
    dql: [
      SERVICES_WITH_CALLERS_AND_INSTANCES,
      '| filter callers >= 2 and instances == 1',
      `| fields name, id = sid, serviceType = ${SERVICE_TYPE}, callers, instances`,
      '| sort callers desc',
      '| limit 15',
    ].join('\n'),
    validation: validation(
      319,
      9,
      '14 candidates classic, 9 twin: the 9 are in both with the same callers and instances (easytrade-feature-flag-service 4 callers, FlagController, easytrade-pricing-service and easytrade-loginservice 3, …). ' +
        'The 5 only classic: the database TradeManagement, two messaging services called by queue listeners and two external web services. Over 2 h: 5 against 4, the fifth external.',
    ),
    differs: `${SERVICE_SET}, so a database or external service shared by several callers is never a candidate, and callers count only Smartscape services.`,
    requiredScope: SMARTSCAPE_SCOPE,
  },

  'cov.spof.total': {
    dql: [SERVICES_WITH_CALLERS_AND_INSTANCES, '| summarize candidates = countIf(callers >= 2 and instances == 1), hubs = countIf(callers >= 2)'].join('\n'),
    validation: validation(
      131,
      1,
      'candidates 14 classic against 9 twin and hubs 31 against 18 (the same services as cov.spof); an aggregate over every service, the companion of cov.spof. Over 2 h: 5 and 5 against 4 and 4.',
    ),
    differs: `${SERVICE_SET}, so the totals count only the services Smartscape has.`,
    requiredScope: SMARTSCAPE_SCOPE,
  },
};
