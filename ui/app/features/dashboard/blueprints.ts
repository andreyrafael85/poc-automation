import Colors from '@dynatrace/strato-design-tokens/colors';
import { assumed } from '../../config/assumptions';
import { CAPACITY_ROWS, DQL, WEEKDAY_CHAIN, type DashboardBlueprint, type DashboardTilePlan, type FigureUnit, type ReviewLine } from './pocDashboard';
import { VALIDATED_DQL_SMARTSCAPE, registerDashboardTwins } from './smartscapeDql';

/**
 * The three specialty dashboards (3.3.4, the owner's order of 2026-11-03, repeated 2026-11-16):
 * besides "Value of the PoC", an SE or partner can deploy on the tenant a dashboard for
 * SRE/DevOps, for Cloud & Infra engineers and for Business analytics & user experience.
 *
 * Every tile reads either a catalog query, as the app runs it (with its own window and scan
 * ceiling), or a query registered below with the record of its live validation. Nothing commercial
 * (no `lic.*`, no `cons.*`: rule 6), no total taken from a capped list (rule 7), and — as for the
 * PoC dashboard — never created on the app's own: only on the SE's click in Settings (rule 10).
 */

// 3.6.7 (the owner: "Seguir com a 3.6.7 com suas recomendações"): two more for the teams every PoC meets — runtime
// security and logs & data quality —, from catalog queries only.
// 3.7.1 (the owner: "Conseguimos criar um dashboard interessante de performance ou observabilidade geral do ambiente mediante
// a criação dos SLOs?"): the environment overview with the PoC's SLOs comes first.
// 3.8.5 (the owner: "mais 2 novos dashboards … AIOps - Command Center focado na parte de alertas … preciso que pense para criar o 10
// identificando como trazer valor ao cliente"): the AIOps command center and capacity & efficiency — ten in all.
export type SpecialtyId = 'overview' | 'sre' | 'infra' | 'experience' | 'security' | 'logs' | 'kubernetes' | 'database' | 'aiops' | 'cloud' | 'capacity';

export const SPECIALTY_IDS: readonly SpecialtyId[] = ['overview', 'sre', 'infra', 'experience', 'security', 'logs', 'kubernetes', 'database', 'aiops', 'cloud'];
/**
 * 3.8.6 (the owner's validation of 3.8.5: "Capacidade e eficiência … muito parecido com o de infraestrutura"): the Cloud
 * dashboard took its card. "Capacity and efficiency" is no longer offered, but a PoC that created it keeps it in the
 * register, the launchpad and the clean-up.
 */
export const RETIRED_SPECIALTY_IDS: readonly SpecialtyId[] = ['capacity'];

/** How a dashboard query was validated on the lab tenant before a tile could use it. */
export interface DashboardValidation {
  validatedOn: string;
  window: string;
  records: number;
  scannedBytes: number;
  notes: string;
}

export interface ValidatedDql {
  dql: string;
  validation: DashboardValidation;
}

/**
 * The dashboard queries that are not catalog entries, each run read-only on the lab tenant on
 * 2026-11-16 with a cost estimate first (the owner's read window). Metric queries read 0 bytes.
 */
export const VALIDATED_DQL = {
  successPct: {
    dql: [
      'timeseries {req = sum(dt.service.request.count, scalar: true), fail = sum(dt.service.request.failure_count, scalar: true)}',
      '| fieldsAdd successPct = round(100.0 * (req - fail) / req, decimals: 2)',
    ].join('\n'),
    validation: { validatedOn: '2026-11-16', window: '7 d', records: 1, scannedBytes: 0, notes: 'One row: requests, failures and the success share over the window (96.42 % on the lab tenant).' },
  },
  // 3.9.18 (the dashboard skills): the success share with its own series, drawn as a sparkline under the figure — the figure
  // is the same arithmetic as `successPct`.
  successTrend: {
    dql: [
      'timeseries {req = sum(dt.service.request.count), fail = sum(dt.service.request.failure_count)}',
      '| fieldsAdd success = 100.0 * (req[] - fail[]) / req[]',
      '| fieldsAdd successPct = round(100.0 * (arraySum(req) - arraySum(fail)) / arraySum(req), decimals: 2)',
      '| fieldsKeep timeframe, interval, successPct, success',
    ].join('\n'),
    validation: { validatedOn: '2026-12-15', window: '7 d', records: 1, scannedBytes: 0, notes: 'One row with the series: 99.43 % on the lab, and it answered on the Smartscape-only tenant; the sparkline seen drawn in the Dashboards app on the lab (area and line). Metrics, 0 B, both models.' },
  },
  // 3.9.18: where the real users are — requests of real users by country (a world map).
  countryRequests: {
    dql: [
      'timeseries requests = sum(dt.frontend.request.count, scalar: true), by: {geo.country.iso_code}, filter: (dt.rum.user_type == "real_user")',
      '| filter isNotNull(geo.country.iso_code)',
      '| fields country = geo.country.iso_code, requests',
      '| sort requests desc',
    ].join('\n'),
    validation: { validatedOn: '2026-12-15', window: '7 d', records: 8, scannedBytes: 0, notes: 'Lab: 8 countries (the first 370,591 requests); it answered on the Smartscape-only tenant too. Drawn as a `choropleth` in the Dashboards app on the lab (`choroplethMap` fell back to a table). Metrics, 0 B, both models.' },
  },
  // 3.9.18: when problems begin, weekday × hour (UTC) — a heat map; the weekday names follow the dashboard's language.
  problemsHeatmap: {
    dql: [
      'fetch dt.davis.problems',
      '| filter isNull(dt.davis.is_duplicate) or not(dt.davis.is_duplicate)',
      '| dedup event.id, sort: {timestamp desc}',
      '| fieldsAdd weekday = getDayOfWeek(event.start), hour = formatTimestamp(event.start, format: "HH", timezone: "UTC")',
      '| summarize problems = count(), by: {weekday, hour}',
      // 3.9.18: "1·Seg", no spaces — "3 · Qua" and "7 · Dom" were cut on the heat map's axis (seen in the Dashboards app on the lab).
      `| fieldsAdd day = concat(toString(weekday), "·", ${WEEKDAY_CHAIN})`,
      '| fields hour = concat(hour, ":00"), day, problems',
      '| sort day asc, hour asc',
    ].join('\n'),
    validation: { validatedOn: '2026-12-15', window: '7 d', records: 168, scannedBytes: 278600000, notes: 'Lab: 168 cells (7 × 24), 278.6 MB; it answered on the Smartscape-only tenant too. Drawn as a heatmap in the Dashboards app on the lab. One record per problem, duplicates out; both models.' },
  },
  problemsByHour: {
    // 3.9.18: the hour is a label ("08:00"), so the bar chart draws one bar per hour; as a number (`getHour`) the chart
    // drew the hour itself as a second series beside the count, with no category (seen in the Dashboards app on the lab).
    dql: [
      'fetch dt.davis.problems',
      '| filter isNull(dt.davis.is_duplicate) or not(dt.davis.is_duplicate)',
      '| fieldsAdd hour = concat(formatTimestamp(event.start, format: "HH", timezone: "UTC"), ":00")',
      '| summarize problems = count(), by: {hour}',
      '| sort hour asc',
    ].join('\n'),
    validation: {
      validatedOn: '2026-12-15',
      window: '7 d',
      records: 24,
      scannedBytes: 287_266_491,
      notes: 'One row per hour of the day (UTC), the hour as a label. Lab 2026-12-15: 24 rows (00:00–23:00); the same read as the 2026-11-16 one (0.29 GB). It parses on a Smartscape-only tenant too (no entity field). The hours when problems start: the on-call window as it really is.',
    },
  },
  cpuTop: {
    dql: [
      'timeseries cpu = avg(dt.host.cpu.usage), by: {dt.entity.host}, interval: 1h',
      '| fieldsAdd host = entityName(dt.entity.host), peak = arrayMax(cpu)',
      '| sort peak desc',
      '| limit 10',
      '| fields timeframe, interval, host, cpu',
    ].join('\n'),
    validation: { validatedOn: '2026-11-16', window: '24 h', records: 10, scannedBytes: 0, notes: 'The ten hosts with the highest CPU peak, hourly. A top 10: never summed.' },
  },
  memoryTop: {
    dql: [
      'timeseries memory = avg(dt.host.memory.usage), by: {dt.entity.host}, interval: 1h',
      '| fieldsAdd host = entityName(dt.entity.host), peak = arrayMax(memory)',
      '| sort peak desc',
      '| limit 10',
      '| fields timeframe, interval, host, memory',
    ].join('\n'),
    validation: { validatedOn: '2026-11-16', window: '24 h', records: 10, scannedBytes: 0, notes: 'The ten hosts with the highest memory peak, hourly. A top 10: never summed.' },
  },
  diskTop: {
    dql: [
      'timeseries used = max(dt.host.disk.used.percent), by: {dt.entity.host}, interval: 1h',
      '| fieldsAdd host = entityName(dt.entity.host), peak = arrayMax(used)',
      '| sort peak desc',
      '| limit 10',
      '| fields timeframe, interval, host, used',
    ].join('\n'),
    validation: { validatedOn: '2026-11-16', window: '24 h', records: 10, scannedBytes: 0, notes: 'The ten hosts with the fullest disk, hourly (two lab hosts sat at 100 %). A top 10: never summed.' },
  },
  network: {
    dql: 'timeseries {received = sum(dt.host.net.nic.bytes_rx), sent = sum(dt.host.net.nic.bytes_tx)}, interval: 1h',
    validation: { validatedOn: '2026-11-16', window: '24 h', records: 1, scannedBytes: 0, notes: 'Bytes received and sent by every monitored NIC, hourly.' },
  },
  browserAvailability: {
    dql: [
      'timeseries availability = avg(dt.synthetic.browser.availability), by: {dt.entity.synthetic_test}, interval: 1h',
      '| fieldsAdd monitor = entityName(dt.entity.synthetic_test), avgAvailability = round(arrayAvg(availability), decimals: 1)',
      '| fields monitor, avgAvailability',
      '| sort avgAvailability asc',
    ].join('\n'),
    validation: { validatedOn: '2026-11-16', window: '24 h', records: 21, scannedBytes: 0, notes: 'Average availability per browser monitor, the least available first.' },
  },
  httpAvailability: {
    dql: [
      'timeseries availability = avg(dt.synthetic.http.availability), by: {dt.entity.http_check}, interval: 1h',
      '| fieldsAdd monitor = entityName(dt.entity.http_check), avgAvailability = round(arrayAvg(availability), decimals: 1)',
      '| fields monitor, avgAvailability',
      '| sort avgAvailability asc',
    ].join('\n'),
    validation: { validatedOn: '2026-11-16', window: '24 h', records: 11, scannedBytes: 0, notes: 'Average availability per HTTP monitor, the least available first.' },
  },
  // ---------------------------------------------------------------- 3.7.1 (the owner's examples of 2026-11-22: services
  // overview, infrastructure & capacity, log analytics, vulnerability tracker), each run on the lab on 2026-11-22, 2 h.
  serviceHealth: {
    dql: [
      'fetch dt.entity.service',
      '| lookup [',
      '    fetch dt.davis.problems',
      '    | filter event.status == "ACTIVE" and not dt.davis.is_duplicate',
      '    | expand affected_entity_ids',
      '    | fieldsAdd severity = if(event.category == "AVAILABILITY", 1, else: if(event.category == "ERROR", 2, else: if(event.category == "SLOWDOWN", 3, else: 4)))',
      '    | sort severity asc',
      '  ], sourceField: id, lookupField: affected_entity_ids, fields: {event.category, severity}',
      '| fieldsAdd status = coalesce(event.category, "OK"), severity = coalesce(severity, 10)',
      '| sort severity asc, entity.name asc',
      '| limit 300',
      '| fields entity.name, status',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 300, scannedBytes: 22_041_222, notes: 'Every service with the category of its active problem, OK otherwise (one service in AVAILABILITY on the lab). A map of at most 300: never summed.' },
  },
  hostHealth: {
    dql: [
      'fetch dt.entity.host',
      '| lookup [',
      '    fetch dt.davis.problems',
      '    | filter event.status == "ACTIVE" and not dt.davis.is_duplicate',
      '    | expand affected_entity_ids',
      '    | fieldsAdd severity = if(event.category == "AVAILABILITY", 1, else: if(event.category == "ERROR", 2, else: if(event.category == "SLOWDOWN", 3, else: 4)))',
      '    | sort severity asc',
      '  ], sourceField: id, lookupField: affected_entity_ids, fields: {event.category, severity}',
      '| fieldsAdd status = coalesce(event.category, "OK"), severity = coalesce(severity, 10)',
      '| sort severity asc, entity.name asc',
      '| limit 300',
      '| fields entity.name, status',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 69, scannedBytes: 22_041_222, notes: 'The same map for hosts (the service form validated; the entity model and the active problems). At most 300: never summed.' },
  },
  serviceThroughput: {
    dql: [
      'timeseries requests = sum(dt.service.request.count), by: {dt.entity.service}',
      '| fieldsAdd name = entityName(dt.entity.service)',
      '| sort arraySum(requests) desc',
      '| limit 10',
      '| fields timeframe, interval, name, requests',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 10, scannedBytes: 0, notes: 'The ten busiest services, per minute. A top 10: never summed.' },
  },
  serviceFailureRate: {
    dql: [
      'timeseries {failures = sum(dt.service.request.failure_count, default: 0), requests = sum(dt.service.request.count, default: 0)}, by: {dt.entity.service}',
      '| fieldsAdd failurePct = 100.0 * failures[] / requests[], name = entityName(dt.entity.service)',
      '| sort arraySum(failures) desc',
      '| limit 10',
      '| fields timeframe, interval, name, failurePct',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 10, scannedBytes: 0, notes: 'Failure rate of the ten services with most failures (easyTradeManager, TradeManagement, loan-checker on the lab).' },
  },
  responsePercentiles: {
    dql: [
      'timeseries {p50 = percentile(dt.service.request.response_time, 50), p90 = percentile(dt.service.request.response_time, 90), p99 = percentile(dt.service.request.response_time, 99)}',
      '| fieldsAdd p50Ms = round(arrayAvg(p50) / 1000, decimals: 0), p90Ms = round(arrayAvg(p90) / 1000, decimals: 0), p99Ms = round(arrayAvg(p99) / 1000, decimals: 0)',
      '| fields p50Ms, p90Ms, p99Ms',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 1, scannedBytes: 0, notes: 'Response time percentiles over every service, in ms (p50 2, p90 717, p99 45,420 on the lab).' },
  },
  processCpu: {
    dql: [
      'timeseries cpu = avg(dt.process.cpu.usage), by: {dt.entity.process_group_instance}',
      '| fieldsAdd name = entityName(dt.entity.process_group_instance)',
      '| sort arrayAvg(cpu) desc',
      '| limit 10',
      '| fields timeframe, interval, name, cpu',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 10, scannedBytes: 0, notes: 'The ten processes with the highest CPU (metrics, as the host form). A top 10: never summed.' },
  },
  hostInventory: {
    dql: [
      'fetch dt.entity.host',
      '| fieldsAdd osType, osVersion, cpuCores, memoryTotal, monitoringMode, cloudType',
      '| fieldsAdd memoryGB = round(toDouble(memoryTotal) / 1073741824, decimals: 1)',
      '| fields host = entity.name, osType, osVersion, cpuCores, memoryGB, monitoringMode, cloudType',
      '| sort host asc',
      '| limit 200',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 69, scannedBytes: 0, notes: 'Every monitored host with OS, cores, memory, monitoring mode and cloud (69 on the lab). At most 200: a list, never summed.' },
  },
  monitoringTypes: {
    dql: [
      'fetch dt.entity.host',
      '| fieldsAdd monitoringMode, paasVendorType, cloudType, isMonitoringCandidate',
      '| fieldsAdd mode = if(isNotNull(monitoringMode), monitoringMode, else: if(paasVendorType == "KUBERNETES", "KUBERNETES_POD", else: if(isNotNull(cloudType), "CLOUD_INTEGRATION", else: if(isMonitoringCandidate == true, "MONITORING_CANDIDATE", else: "UNMONITORED"))))',
      '| summarize hosts = count(), by: {mode}',
      '| sort hosts desc',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 5, scannedBytes: 0, notes: "Hosts by how they are monitored (the owner's infrastructure example), from the entity model." },
  },
  cpuTable: {
    dql: [
      'timeseries usage = avg(dt.host.cpu.usage), by: {dt.entity.host}',
      '| fieldsAdd usage = round(arrayAvg(usage), decimals: 1), host = entityName(dt.entity.host)',
      '| sort usage desc',
      '| limit 20',
      '| fields host, usage',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 20, scannedBytes: 0, notes: 'The twenty hosts with the highest mean CPU (%). A top 20: never summed.' },
  },
  memoryTable: {
    dql: [
      'timeseries usage = avg(dt.host.memory.usage), by: {dt.entity.host}',
      '| fieldsAdd usage = round(arrayAvg(usage), decimals: 1), host = entityName(dt.entity.host)',
      '| sort usage desc',
      '| limit 20',
      '| fields host, usage',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 20, scannedBytes: 0, notes: 'The twenty hosts with the highest mean memory use (%). A top 20: never summed.' },
  },
  diskTable: {
    dql: [
      'timeseries percent = avg(dt.host.disk.used.percent), by: {dt.entity.disk, dt.entity.host}',
      '| fieldsAdd percent = round(arrayAvg(percent), decimals: 1), host = entityName(dt.entity.host), disk = entityName(dt.entity.disk)',
      '| sort percent desc',
      '| limit 30',
      '| fields host, disk, percent',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 30, scannedBytes: 0, notes: 'The thirty fullest disks with their host and mount (several at 100 % on the lab). A top 30: never summed.' },
  },
  networkTable: {
    dql: [
      'timeseries {rx = sum(dt.host.net.nic.bytes_rx), tx = sum(dt.host.net.nic.bytes_tx)}, by: {dt.entity.host}',
      '| fieldsAdd rxMbps = round(arrayAvg(rx) * 8 / 1000000, decimals: 2), txMbps = round(arrayAvg(tx) * 8 / 1000000, decimals: 2), host = entityName(dt.entity.host)',
      '| sort rxMbps desc',
      '| limit 20',
      '| fields host, rxMbps, txMbps',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 20, scannedBytes: 0, notes: 'Mean received and sent Mbit/s per host, the twenty busiest. A top 20: never summed.' },
  },
  techVersions: {
    dql: [
      'fetch dt.entity.process_group',
      '| fieldsAdd softwareTechnologies',
      '| expand softwareTechnologies',
      `| parse softwareTechnologies, """'type:' LD:technology ',edition:' LD:edition ',version:' LD:version"""`,
      '| summarize processGroups = countDistinct(id), by: {technology, version}',
      '| sort processGroups desc',
      '| limit 20',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 20, scannedBytes: 0, notes: "Technologies and versions by process groups (the owner's vulnerability-tracker example), from the entity model." },
  },
  // 3.7.3 (the owner: sessions as a figure with the week's change, more experience metrics): real users only, metrics only
  // (0 B); the previous window by `shift: -7d`. user.sessions is not read (not readable on the lab).
  expPulse: {
    dql: [
      'timeseries { sessions = countDistinct(dt.frontend.session.active.estimated_count, scalar: true), actions = sum(dt.frontend.user_action.count, scalar: true, default: 0), requests = sum(dt.frontend.request.count, scalar: true, default: 0), errors = sum(dt.frontend.error.count, scalar: true, default: 0) }, filter: (dt.rum.user_type == "real_user"), union: true',
      '| append [ timeseries { prevSessions = countDistinct(dt.frontend.session.active.estimated_count, scalar: true), prevActions = sum(dt.frontend.user_action.count, scalar: true) }, shift: -7d, filter: (dt.rum.user_type == "real_user") ]',
      '| append [ timeseries { w = sum(dt.frontend.experience.weight, scalar: true) }, by: {experience.level}, filter: (dt.rum.user_type == "real_user") | summarize satisfied = sum(if(experience.level == "satisfied", w, else: 0)), frustrated = sum(if(experience.level == "frustrated", w, else: 0)), weight = sum(w) ]',
      '| append [ timeseries lcp = percentile(dt.frontend.web.page.largest_contentful_paint, 75, rollup: avg, scalar: true), filter: (dt.rum.user_type == "real_user") ]',
      '| summarize sessions = sum(sessions), actions = sum(actions), requests = sum(requests), errors = sum(errors), prevSessions = sum(prevSessions), prevActions = sum(prevActions), satisfied = sum(satisfied), frustrated = sum(frustrated), weight = sum(weight), lcpMs = round(max(lcp), decimals: 0)',
      '| fieldsAdd sessionsChangePct = if(prevSessions > 0, round(100.0 * (sessions - prevSessions) / prevSessions, decimals: 1)), actionsChangePct = if(prevActions > 0, round(100.0 * (actions - prevActions) / prevActions, decimals: 1)), satisfiedPct = if(weight > 0, round(100.0 * satisfied / weight, decimals: 1)), frustratedPct = if(weight > 0, round(100.0 * frustrated / weight, decimals: 1)), errorRatePct = if(requests > 0, round(100.0 * errors / requests, decimals: 2))',
    ].join('\n'),
    validation: { validatedOn: '2026-12-15', window: '7 d', records: 1, scannedBytes: 0, notes: '3.9.18: `union: true` and `default: 0` on the counts — with no frontend error series in the window the intersection emptied the first part (lab 24 h: 131,920 requests, 747 errors, 0.57 %; it answered on the Smartscape-only tenant too, 0 B). Before: Lab: 98,723 sessions (+8.5 % on the week before), actions +2.5 %, 78 % satisfied, 7.1 % frustrated, 1.75 % request errors, LCP p75 833 ms.' },
  },
  // 3.7.3 — Kubernetes and containers, Databases and dependencies (the owner's two examples, in the app's mould; no variables).
  k8sPulse: {
    dql: [
      'timeseries cpu = sum(dt.kubernetes.container.cpu_usage), by: {k8s.cluster.name, k8s.namespace.name, k8s.workload.name}',
      '| summarize clusters = countDistinct(k8s.cluster.name), namespaces = countDistinct(k8s.namespace.name), workloads = count()',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 1, scannedBytes: 0, notes: "Clusters, namespaces and workloads reporting container CPU (lab: 6, 18, 175)." },
  },
  k8sCpuByWorkload: {
    dql: [
      'timeseries cpu = sum(dt.kubernetes.container.cpu_usage, rollup: avg), by: {k8s.namespace.name, k8s.workload.name}',
      '| fieldsAdd workload = concat(k8s.namespace.name, "/", k8s.workload.name)',
      '| sort arrayAvg(cpu) desc',
      '| limit 10',
      '| fields timeframe, interval, workload, cpu',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 10, scannedBytes: 0, notes: "The ten workloads using most CPU (namespace/workload)." },
  },
  k8sMemByWorkload: {
    dql: [
      'timeseries memory = sum(dt.kubernetes.container.memory_working_set, rollup: avg), by: {k8s.namespace.name, k8s.workload.name}',
      '| fieldsAdd workload = concat(k8s.namespace.name, "/", k8s.workload.name)',
      '| sort arrayAvg(memory) desc',
      '| limit 10',
      '| fields timeframe, interval, workload, memory',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 10, scannedBytes: 0, notes: "The ten workloads using most memory (working set)." },
  },
  k8sByKind: {
    dql: [
      'timeseries { cpu = sum(dt.kubernetes.container.cpu_usage, scalar: true), memory = sum(dt.kubernetes.container.memory_working_set, scalar: true) }, by: {k8s.workload.kind}',
      '| fieldsAdd total = cpu',
      '| summarize cpuShare = sum(cpu), by: {kind = k8s.workload.kind}',
      '| sort cpuShare desc',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 5, scannedBytes: 0, notes: "CPU by workload kind (deployment, daemonset, statefulset\u2026) \u2014 a share." },
  },
  k8sNetwork: {
    dql: [
      'timeseries received = sum(dt.kubernetes.pod.network_received_data, rollup: avg), by: {k8s.namespace.name, k8s.workload.name}',
      '| fieldsAdd workload = concat(k8s.namespace.name, "/", k8s.workload.name)',
      '| sort arrayAvg(received) desc',
      '| limit 10',
      '| fields timeframe, interval, workload, received',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 10, scannedBytes: 0, notes: "The ten workloads receiving most network data." },
  },
  k8sNetworkTx: {
    dql: [
      'timeseries transmitted = sum(dt.kubernetes.pod.network_transmitted_data, rollup: avg), by: {k8s.namespace.name, k8s.workload.name}',
      '| fieldsAdd workload = concat(k8s.namespace.name, "/", k8s.workload.name)',
      '| sort arrayAvg(transmitted) desc',
      '| limit 10',
      '| fields timeframe, interval, workload, transmitted',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 10, scannedBytes: 0, notes: "The ten workloads sending most network data." },
  },
  dbHealth: {
    dql: [
      'fetch dt.entity.service',
      '| filter serviceType == "DATABASE_SERVICE"',
      '| lookup [',
      '    fetch dt.davis.problems',
      '    | filter event.status == "ACTIVE" and not dt.davis.is_duplicate',
      '    | expand affected_entity_ids',
      '    | fieldsAdd severity = if(event.category == "AVAILABILITY", 1, else: if(event.category == "ERROR", 2, else: if(event.category == "SLOWDOWN", 3, else: 4)))',
      '    | sort severity asc',
      '  ], sourceField: id, lookupField: affected_entity_ids, fields: {event.category, severity}',
      '| fieldsAdd status = coalesce(event.category, "OK")',
      '| limit 300',
      '| fields entity.name, status',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 5, scannedBytes: 21595723, notes: "Every database service coloured by the category of its active problem (OK when none)." },
  },
  dbPulse: {
    dql: [
      'timeseries { calls = sum(dt.service.request.count, scalar: true), failures = sum(dt.service.request.failure_count, scalar: true), p90 = percentile(dt.service.request.response_time, 90, scalar: true) }, filter: { in(dt.entity.service, classicEntitySelector("type(service),servicetype(\\"DATABASE_SERVICE\\")")) }',
      '| fieldsAdd failurePct = if(calls > 0, round(100.0 * failures / calls, decimals: 2)), p90Ms = round(p90 / 1000, decimals: 1)',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 1, scannedBytes: 0, notes: "Database calls, failures and p90 response time (lab: 100,479 calls, 0.19 % failing, p90 461 ms)." },
  },
  dbCount: {
    dql: [
      'fetch dt.entity.service',
      '| filter serviceType == "DATABASE_SERVICE"',
      '| summarize databases = count(), vendors = countDistinct(databaseVendor)',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 1, scannedBytes: 0, notes: "Database services and their vendors (lab: 5 and 4)." },
  },
  dbCallsTop: {
    dql: [
      'timeseries calls = sum(dt.service.request.count, scalar: true), by: {dt.entity.service}, filter: { in(dt.entity.service, classicEntitySelector("type(service),servicetype(\\"DATABASE_SERVICE\\")")) }',
      '| fieldsAdd database = entityName(dt.entity.service)',
      '| sort calls desc',
      '| limit 10',
      '| fields database, calls',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 5, scannedBytes: 0, notes: "The databases called most." },
  },
  dbCallsTrend: {
    dql: [
      'timeseries calls = sum(dt.service.request.count), by: {dt.entity.service}, filter: { in(dt.entity.service, classicEntitySelector("type(service),servicetype(\\"DATABASE_SERVICE\\")")) }',
      '| fieldsAdd database = entityName(dt.entity.service)',
      '| sort arraySum(calls) desc',
      '| limit 10',
      '| fields timeframe, interval, database, calls',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 5, scannedBytes: 0, notes: "Calls per database over time." },
  },
  dbLatencyTop: {
    dql: [
      'timeseries p90 = percentile(dt.service.request.response_time, 90, scalar: true), by: {dt.entity.service}, filter: { in(dt.entity.service, classicEntitySelector("type(service),servicetype(\\"DATABASE_SERVICE\\")")) }',
      '| fieldsAdd database = entityName(dt.entity.service), p90Ms = round(p90 / 1000, decimals: 1)',
      '| sort p90Ms desc',
      '| limit 10',
      '| fields database, p90Ms',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 5, scannedBytes: 0, notes: "The slowest databases by p90 response time." },
  },
  dbLatencyTrend: {
    dql: [
      'timeseries p90 = percentile(dt.service.request.response_time, 90), by: {dt.entity.service}, filter: { in(dt.entity.service, classicEntitySelector("type(service),servicetype(\\"DATABASE_SERVICE\\")")) }',
      '| fieldsAdd database = entityName(dt.entity.service), p90Ms = p90[] / 1000',
      '| sort arrayAvg(p90) desc',
      '| limit 10',
      '| fields timeframe, interval, database, p90Ms',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 5, scannedBytes: 0, notes: "p90 response time per database over time." },
  },
  // 3.9.18: one unit per bar chart — the failure rate alone (the counts drew beside it as bars of other scales, seen when
  // every bar and donut tile was run on the lab), and only over 100 calls, as the weekly summary's failing services: a
  // database with one failed call led the ranking at 100 %.
  dbFailuresTop: {
    dql: [
      'timeseries { failures = sum(dt.service.request.failure_count, scalar: true), calls = sum(dt.service.request.count, scalar: true) }, by: {dt.entity.service}, filter: { in(dt.entity.service, classicEntitySelector("type(service),servicetype(\\"DATABASE_SERVICE\\")")) }',
      '| filter calls >= 100',
      '| fieldsAdd database = entityName(dt.entity.service), failurePct = round(100.0 * failures / calls, decimals: 2)',
      '| sort failurePct desc',
      '| limit 10',
      '| fields database, failurePct',
    ].join('\n'),
    validation: { validatedOn: '2026-12-15', window: '7 d', records: 6, scannedBytes: 0, notes: 'The databases with the highest failure rate, over 100 calls. Lab 2026-12-15 over 7 days: 6 of its 8 databases (two had fewer calls), 0 B.' },
  },
  dbFailuresTrend: {
    dql: [
      'timeseries failures = sum(dt.service.request.failure_count), by: {dt.entity.service}, filter: { in(dt.entity.service, classicEntitySelector("type(service),servicetype(\\"DATABASE_SERVICE\\")")) }',
      '| fieldsAdd database = entityName(dt.entity.service)',
      '| sort arraySum(failures) desc',
      '| limit 10',
      '| fields timeframe, interval, database, failures',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 5, scannedBytes: 0, notes: "Failures per database over time." },
  },
  dbTable: {
    dql: [
      'timeseries { avg = avg(dt.service.request.response_time, scalar: true), p99 = percentile(dt.service.request.response_time, 99, scalar: true), calls = sum(dt.service.request.count, scalar: true), failures = sum(dt.service.request.failure_count, scalar: true) }, by: {dt.entity.service}, filter: { in(dt.entity.service, classicEntitySelector("type(service),servicetype(\\"DATABASE_SERVICE\\")")) }, union: true',
      '| fieldsAdd database = entityName(dt.entity.service), avgMs = round(avg / 1000, decimals: 1), p99Ms = round(p99 / 1000, decimals: 1)',
      '| fields database, calls, failures, avgMs, p99Ms',
      '| sort calls desc',
      '| limit 20',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 5, scannedBytes: 0, notes: "Each database: calls, failures, mean and p99 response time." },
  },
  dbCallers: {
    dql: [
      'fetch dt.entity.service',
      '| filter serviceType == "DATABASE_SERVICE"',
      '| fieldsAdd callers = called_by[dt.entity.service]',
      '| expand callers',
      '| filter isNotNull(callers)',
      '| lookup [ fetch dt.entity.service | fields id, caller = entity.name ], sourceField: callers, lookupField: id, fields: {caller}',
      '| summarize callers = countDistinct(callers), names = collectDistinct(caller), by: {database = entity.name, vendor = databaseVendor}',
      '| fieldsAdd callingServices = arrayToString(arraySlice(names, from: 0, to: 5), delimiter: ", ")',
      '| fields database, vendor, callers, callingServices',
      '| sort callers desc',
      '| limit 20',
    ].join('\n'),
    validation: { validatedOn: '2026-11-23', window: '2 h', records: 4, scannedBytes: 0, notes: "Which services call each database (from the entity model; up to five names each)." },
  },
  logMonthly: {
    dql: [
      'fetch dt.system.events, from: now()-180d',
      '| filter event.kind == "BILLING_USAGE_EVENT"',
      '| filter event.type == "Log Management & Analytics - Ingest & Process"',
      '| fieldsAdd month = formatTimestamp(timestamp, format: "yyyy-MM")',
      '| summarize gib = round(sum(billed_bytes) / 1073741824.0, decimals: 1), by: {month}',
      '| sort month asc',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '180 d', records: 7, scannedBytes: 0, notes: 'Logs ingested per month in GiB, from the billing usage events (89 to 700 GiB a month on the lab). Volume only: no price.' },
  },
  logStatusTrend: {
    dql: ['fetch logs, samplingRatio: 100', '| makeTimeseries records = count(), by: {status}, interval: 5m'].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 4, scannedBytes: 65_356_320, notes: 'A 1:100 sample of every record by status — the shape of the curve, not its count (read unsampled, the 2 hours hit a 3 GB ceiling on the lab).' },
  },
  // 3.7.2 (the owner: tables full of "null"): every record's origin — the log source, else the service, the workload, the
  // host or the ingest path — so no row is empty (100 % of the lab's records carry one).
  logSources: {
    dql: [
      'fetch logs, samplingRatio: 100',
      '| fieldsAdd origin = coalesce(log.source, service.name, k8s.workload.name, host.name, dt.openpipeline.source)',
      '| summarize sampled = count(), errors = countIf(status == "ERROR"), warnings = countIf(status == "WARN"), by: {origin}',
      '| fieldsAdd errorPct = round(100.0 * errors / sampled, decimals: 2), warnPct = round(100.0 * warnings / sampled, decimals: 2)',
      '| sort sampled desc',
      '| limit 15',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 15, scannedBytes: 64_813_747, notes: '3.7.2: the fifteen origins of a 1:100 sample with their error and warning shares (proportions, not counts); no null row (bytes as the 3.7.1 sampled read).' },
  },
  // 3.7.2: the shares the owner's log-analytics example counts by level, as proportions of the 1:100 sample.
  logContextShare: {
    dql: [
      'fetch logs, samplingRatio: 100',
      '| summarize sampled = count(), errors = countIf(status == "ERROR"), warnings = countIf(status == "WARN"), noLevel = countIf(status == "NONE"), withTrace = countIf(isNotNull(trace_id)), withService = countIf(isNotNull(dt.entity.service))',
      '| fieldsAdd errorPct = round(100.0 * errors / sampled, decimals: 2), warnPct = round(100.0 * warnings / sampled, decimals: 2), noLevelPct = round(100.0 * noLevel / sampled, decimals: 1), withTracePct = round(100.0 * withTrace / sampled, decimals: 1), withServicePct = round(100.0 * withService / sampled, decimals: 1)',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 1, scannedBytes: 64_813_932, notes: 'Shares of a 1:100 sample: errors 0.04 %, warnings 0.7 %, no level 87 %, with a trace 4.8 %, with a service 0.7 % on the lab.' },
  },
  logLevels: {
    dql: ['fetch logs, samplingRatio: 100', '| summarize sampled = count(), by: {status}', '| sort sampled desc'].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 4, scannedBytes: 64_813_932, notes: '3.7.2: a 1:100 sample by level (NONE, INFO, WARN, ERROR) — the mix, not the count.' },
  },
  logTopMessages: {
    dql: [
      'fetch logs, samplingRatio: 100',
      '| fieldsAdd message = substring(replacePattern(replacePattern(content, "[0-9a-fA-F\\\\-]{8,}", "<id>"), "DIGIT+", "#"), from: 0, to: 160), origin = coalesce(log.source, service.name, k8s.workload.name, host.name, dt.openpipeline.source)',
      '| summarize sampled = count(), by: {status, origin, message}',
      '| sort sampled desc',
      '| limit 20',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 20, scannedBytes: 64_813_932, notes: '3.7.2, after the owner\'s log-analytics example: the twenty most frequent messages (numbers as #, ids as <id>) with their level and origin, from a 1:100 sample.' },
  },
  logExceptions: {
    dql: [
      'fetch logs, samplingRatio: 100',
      '| filter contains(content, "Exception") or contains(content, "exception")',
      '| fieldsAdd message = substring(replacePattern(replacePattern(content, "[0-9a-fA-F\\\\-]{8,}", "<id>"), "DIGIT+", "#"), from: 0, to: 160), origin = coalesce(log.source, service.name, k8s.workload.name, host.name, dt.openpipeline.source)',
      '| summarize sampled = count(), by: {status, origin, message}',
      '| sort sampled desc',
      '| limit 10',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 2, scannedBytes: 3_887_400, notes: 'Exceptions grouped by message (numbers as #, ids as <id>) with their origin, in a 1:100 sample — whatever their level says; 3.7.2 no null column.' },
  },
  logHiddenErrors: {
    dql: [
      'fetch logs, samplingRatio: 100',
      '| filter status == "NONE" and (contains(content, "error") or contains(content, "Error") or contains(content, "fail"))',
      '| fieldsAdd origin = coalesce(log.source, service.name, k8s.workload.name, host.name, dt.openpipeline.source)',
      '| summarize sampled = count(), by: {origin}',
      '| sort sampled desc',
      '| limit 10',
    ].join('\n'),
    validation: { validatedOn: '2026-11-22', window: '2 h', records: 3, scannedBytes: 21_419_879, notes: 'Origins of records with no level that read like errors (a 1:100 sample): where a log level is missing; 3.7.2 no null row.' },
  },
  // 3.8.5 — the AIOps command center (the owner's "AIOps - Centro de Operações de TI" and "Eventos Problemas x MTTR" examples,
  // reworked: one record per problem, duplicates out, the dashboard's own window instead of the year, MTTR in minutes). Each
  // read of the problems scanned 0.26 GB on the lab over 7 days (problems are queried at no charge with Full-Stack).
  aiopsKpis: {
    dql: [
      'fetch dt.davis.problems',
      '| filter isNull(dt.davis.is_duplicate) or not(dt.davis.is_duplicate)',
      '| dedup event.id, sort: {timestamp desc}',
      '| summarize problems = count(), open = countIf(event.status == "ACTIVE"), closed = countIf(event.status == "CLOSED"),',
      '    withRca = countIf(isNotNull(root_cause_entity_id)),',
      '    mttrNs = avg(if(event.status == "CLOSED", toDouble(resolved_problem_duration)))',
      '| fieldsAdd mttrMin = round(mttrNs / 60000000000.0, decimals: 1), rcaPct = round(100.0 * withRca / problems, decimals: 1)',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '7 d', records: 1, scannedBytes: 263124567, notes: 'One row: 1,266 problems, 106 open, 1,160 closed, 51 with a root cause (4 %), MTTR 565.4 min.' },
  },
  aiopsActive: {
    dql: [
      'fetch dt.davis.problems',
      '| filter isNull(dt.davis.is_duplicate) or not(dt.davis.is_duplicate)',
      '| dedup event.id, sort: {timestamp desc}',
      '| makeTimeseries active = count(), spread: timeframe(from: event.start, to: coalesce(event.end, now())), by: {event.category}, interval: 6h',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '7 d', records: 5, scannedBytes: 263124567, notes: 'Problems open at the same time, per category, in 6-hour bins (ERROR 64–97, RESOURCE_CONTENTION 30–40, AVAILABILITY 25–33).' },
  },
  aiopsOpenList: {
    dql: [
      'fetch dt.davis.problems',
      '| filter isNull(dt.davis.is_duplicate) or not(dt.davis.is_duplicate)',
      '| dedup event.id, sort: {timestamp desc}',
      '| filter event.status == "ACTIVE"',
      '| fieldsAdd reach = arraySize(affected_entity_ids), openHours = round(toDouble(now() - event.start) / 3600000000000.0, decimals: 1)',
      '| fields display_id, event.name, event.category, root_cause_entity_name, reach, openHours',
      '| sort openHours desc',
      '| limit 20',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '7 d', records: 20, scannedBytes: 263124567, notes: 'The 20 problems open longest (a list, never counted): the oldest open for 1,404 h ("Monitoring not available").' },
  },
  aiopsWeekday: {
    dql: [
      'fetch dt.davis.problems',
      '| filter isNull(dt.davis.is_duplicate) or not(dt.davis.is_duplicate)',
      '| dedup event.id, sort: {timestamp desc}',
      '| fieldsAdd weekday = getDayOfWeek(event.start)',
      '| summarize problems = count(), mttrMin = round(avg(if(event.status == "CLOSED", toDouble(resolved_problem_duration))) / 60000000000.0, decimals: 1), by: {weekday}',
      '| fieldsAdd day = concat(toString(weekday), " · ", if(weekday == 1, "Mon", else: if(weekday == 2, "Tue", else: if(weekday == 3, "Wed", else: if(weekday == 4, "Thu", else: if(weekday == 5, "Fri", else: if(weekday == 6, "Sat", else: "Sun")))))))',
      '| fields day, problems, mttrMin',
      '| sort day asc',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '7 d', records: 7, scannedBytes: 263124567, notes: 'Problems and MTTR by weekday of their start (Thursday 209 problems, MTTR 1,621.6 min; Monday 138, 135.4 min).' },
  },
  aiopsTopNames: {
    dql: [
      'fetch dt.davis.problems',
      '| filter isNull(dt.davis.is_duplicate) or not(dt.davis.is_duplicate)',
      '| dedup event.id, sort: {timestamp desc}',
      '| summarize problems = count(), open = countIf(event.status == "ACTIVE"), by: {event.name}',
      '| sort problems desc',
      '| limit 10',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '7 d', records: 10, scannedBytes: 263124567, notes: 'The ten problem names seen most (a list): the noise to tune first.' },
  },
  aiopsMttrTrend: {
    dql: [
      'fetch dt.davis.problems',
      '| filter isNull(dt.davis.is_duplicate) or not(dt.davis.is_duplicate)',
      '| dedup event.id, sort: {timestamp desc}',
      '| filter event.status == "CLOSED"',
      '| makeTimeseries mttrMin = avg(toDouble(resolved_problem_duration) / 60000000000.0), time: event.start, interval: 1d',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '7 d', records: 1, scannedBytes: 263124567, notes: 'MTTR of the problems closed, by day of their start, in minutes.' },
  },

  // 3.8.6 — the Cloud dashboard (the owner: "focado na integração com a cloud e métricas de saúde do que tiver conectado
  // seja aws, gcp ou azure … inteligente em descobrir"): what each connected cloud sends, read from the metric catalog, and
  // the health signals of the services found — each cloud read on its own (`append`), so a cloud or a service that is not
  // connected simply drops out. Metrics and entities only (0 B), validated on the lab on 2026-11-28 over 24 h.
  cloudPulse: {
    dql: [
      'metrics',
      '| filter startsWith(metric.key, "cloud.aws.") or startsWith(metric.key, "cloud.azure.") or startsWith(metric.key, "cloud.gcp.")',
      '| fieldsAdd part = splitString(metric.key, ".")',
      '| fieldsAdd provider = arrayElement(part, 1), service = concat(arrayElement(part, 1), ".", arrayElement(part, 2))',
      '| summarize clouds = countDistinct(provider), services = countDistinct(service), metrics = countDistinct(metric.key), series = count()',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '24 h', records: 1, scannedBytes: 0, notes: 'On the lab: 3 clouds, 33 services, 342 metrics, 74,338 series.' },
  },
  cloudCatalog: {
    dql: [
      'metrics',
      '| filter startsWith(metric.key, "cloud.aws.") or startsWith(metric.key, "cloud.azure.") or startsWith(metric.key, "cloud.gcp.")',
      '| fieldsAdd part = splitString(metric.key, ".")',
      '| fieldsAdd provider = arrayElement(part, 1), service = arrayElement(part, 2)',
      '| summarize series = count(), metrics = countDistinct(metric.key), by: {provider, service}',
      '| fieldsAdd cloud = if(provider == "aws", "AWS", else: if(provider == "azure", "Azure", else: "Google Cloud"))',
      '| fields cloud, service, metrics, series',
      '| sort series desc',
      '| limit 40',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '24 h', records: 33, scannedBytes: 0, notes: 'Every cloud service sending metrics (a list): AKS 22,219 series, EBS 14,768, GKE 9,648, EC2 7,815…' },
  },
  cloudCompute: {
    dql: [
      'timeseries cpu = avg(cloud.aws.ec2.cpuUtilizationByAccountIdInstanceIdRegion), interval: 1h',
      '| fieldsAdd cloud = "AWS · EC2"',
      '| append [ timeseries cpu = avg(cloud.azure.microsoft_compute.virtualmachines.PercentageCPU), interval: 1h | fieldsAdd cloud = "Azure · virtual machines" ]',
      '| append [ timeseries cpu = avg(cloud.azure.microsoft_compute.virtualmachinescalesets.PercentageCPU), interval: 1h | fieldsAdd cloud = "Azure · scale sets" ]',
      '| append [ timeseries cpu = avg(cloud.gcp.compute_googleapis_com.instance.cpu.utilization), interval: 1h | fieldsAdd cloud = "Google Cloud · Compute Engine" ]',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '24 h', records: 4, scannedBytes: 0, notes: 'The mean CPU each cloud reports for its virtual machines, hourly (on the lab: EC2 10.1 %, Azure VMs 13.4 %).' },
  },
  cloudOneAgent: {
    dql: [
      'timeseries { cpu = avg(dt.host.cpu.usage), mem = avg(dt.host.memory.usage) }, by: {dt.entity.host}, interval: 1h',
      '| lookup [ fetch dt.entity.host | filter isNotNull(cloudType) | fields id, cloudType ], sourceField: dt.entity.host, lookupField: id, fields: {cloudType}',
      '| filter isNotNull(cloudType)',
      '| fieldsAdd meanCpu = arrayAvg(cpu), peakCpu = arrayMax(cpu), meanMem = arrayAvg(mem)',
      '| summarize hosts = count(), meanCpu = round(avg(meanCpu), decimals: 1), peakCpu = round(max(peakCpu), decimals: 1), meanMemory = round(avg(meanMem), decimals: 1), by: {cloudType}',
      '| sort hosts desc',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '24 h', records: 3, scannedBytes: 0, notes: 'The hosts with OneAgent in each cloud: EC2 14 (mean CPU 13.8 %), Azure 2, Google Cloud 3.' },
  },
  cloudManaged: {
    dql: [
      'timeseries v = sum(cloud.aws.lambda.Invocations.By.FunctionName), interval: 1h | fields cloud = "AWS", service = "Lambda", signal = "Invocations", value = arraySum(v)',
      '| append [ timeseries v = sum(cloud.aws.lambda.Errors.By.FunctionName), interval: 1h | fields cloud = "AWS", service = "Lambda", signal = "Errors", value = arraySum(v) ]',
      '| append [ timeseries v = sum(cloud.aws.applicationelb.RequestCount.By.LoadBalancer), interval: 1h | fields cloud = "AWS", service = "Application Load Balancer", signal = "Requests", value = arraySum(v) ]',
      // eslint-disable-next-line noSecrets/no-secrets -- a CloudWatch metric key, not a secret
      '| append [ timeseries v = sum(cloud.aws.applicationelb.HTTPCode_ELB_5XX_Count.By.LoadBalancer), interval: 1h | fields cloud = "AWS", service = "Application Load Balancer", signal = "5xx answers", value = arraySum(v) ]',
      '| append [ timeseries v = max(cloud.aws.sqs.ApproximateNumberOfMessagesVisible.By.QueueName), interval: 1h | fields cloud = "AWS", service = "SQS", signal = "Messages waiting (peak)", value = arrayMax(v) ]',
      '| append [ timeseries v = max(cloud.aws.rds.CPUUtilization.By.DBInstanceIdentifier), interval: 1h | fields cloud = "AWS", service = "RDS", signal = "CPU % (peak)", value = round(arrayMax(v), decimals: 1) ]',
      '| append [ timeseries v = max(cloud.azure.microsoft_containerservice.managedclusters.node_cpu_usage_percentage), interval: 1h | fields cloud = "Azure", service = "AKS", signal = "Node CPU % (peak)", value = round(arrayMax(v), decimals: 1) ]',
      '| append [ timeseries v = max(cloud.azure.microsoft_web.serverfarms.CpuPercentage), interval: 1h | fields cloud = "Azure", service = "App Service plans", signal = "CPU % (peak)", value = round(arrayMax(v), decimals: 1) ]',
      '| append [ timeseries v = sum(cloud.azure.microsoft_eventhub.namespaces.UserErrors), interval: 1h | fields cloud = "Azure", service = "Event Hubs", signal = "User errors", value = arraySum(v) ]',
      '| append [ timeseries v = max(cloud.gcp.kubernetes_io.node.cpu.allocatable_utilization), interval: 1h | fields cloud = "Google Cloud", service = "GKE", signal = "Node CPU % (peak)", value = round(arrayMax(v) * 100, decimals: 1) ]',
      '| append [ timeseries v = sum(cloud.gcp.loadbalancing_googleapis_com.https.request_count), interval: 1h | fields cloud = "Google Cloud", service = "HTTPS Load Balancing", signal = "Requests", value = arraySum(v) ]',
      '| append [ timeseries v = max(cloud.gcp.pubsub_googleapis_com.subscription.num_undelivered_messages), interval: 1h | fields cloud = "Google Cloud", service = "Pub/Sub", signal = "Undelivered (peak)", value = arrayMax(v) ]',
    ].join('\n'),
    validation: {
      validatedOn: '2026-11-28',
      window: '24 h',
      records: 12,
      scannedBytes: 0,
      notes: 'The health signals of the managed services found, one read per service (a missing one drops out): Lambda 1,525 invocations and 72 errors, ALB 338 5xx of 5,399, AKS nodes at 98 % CPU at peak…',
    },
  },

  // 3.8.5 — capacity and efficiency: where the estate has room to give back and where it will run out. Metrics only (0 B).
  capReclaim: {
    dql: [
      'timeseries { cpuMax = max(dt.host.cpu.usage), memMax = max(dt.host.memory.usage) }, by: {dt.entity.host}, interval: 1h',
      '| fieldsAdd peakCpu = round(arrayMax(cpuMax), decimals: 1), peakMem = round(arrayMax(memMax), decimals: 1)',
      '| lookup [ fetch dt.entity.host | fields id, name = entity.name, cores = toLong(cpuCores), memBytes = toLong(memoryTotal) ], sourceField: dt.entity.host, lookupField: id, fields: {name, cores, memBytes}',
      '| filter isNotNull(memBytes) and memBytes > 0 and peakCpu < 20 and peakMem < 20',
      '| fieldsAdd memGiB = round(memBytes / 1073741824.0, decimals: 1), idleMemGiB = round(memBytes * (100.0 - peakMem) / 100.0 / 1073741824.0, decimals: 1)',
      '| fields name, cores, memGiB, peakCpu, peakMem, idleMemGiB',
      '| sort idleMemGiB desc',
      '| limit 20',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '7 d', records: 20, scannedBytes: 0, notes: 'Hosts whose peak CPU and peak memory stayed under 20 % (a list): their size and the memory that was never used.' },
  },
  capAtRisk: {
    dql: [
      'timeseries { cpuMax = max(dt.host.cpu.usage), memMax = max(dt.host.memory.usage) }, by: {dt.entity.host}, interval: 1h',
      '| fieldsAdd peakCpu = round(arrayMax(cpuMax), decimals: 1), peakMem = round(arrayMax(memMax), decimals: 1), name = entityName(dt.entity.host)',
      '| filter peakCpu >= 80 or peakMem >= 80',
      '| fields name, peakCpu, peakMem',
      '| sort peakCpu desc',
      '| limit 20',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '7 d', records: 20, scannedBytes: 0, notes: 'Hosts whose peak CPU or memory reached 80 % (a list), busiest first.' },
  },
  capFleetTrend: {
    dql: 'timeseries { fleetCpu = avg(dt.host.cpu.usage), busiestCpu = max(dt.host.cpu.usage), fleetMemory = avg(dt.host.memory.usage) }, interval: 1h',
    validation: { validatedOn: '2026-11-28', window: '7 d', records: 1, scannedBytes: 0, notes: 'The fleet mean CPU and memory and the busiest host CPU, hourly.' },
  },
  capDiskGrowth: {
    dql: [
      'timeseries used = avg(dt.host.disk.used.percent), by: {dt.entity.host, dt.entity.disk}, interval: 1h',
      '| fieldsAdd disk = entityName(dt.entity.disk, type: "dt.entity.disk"), host = entityName(dt.entity.host)',
      '| filter not(contains(disk, "/var/lib/docker")) and not(contains(disk, "containerd")) and not(contains(disk, "kubelet")) and not(contains(disk, "/snap/")) and not(contains(disk, "/managed-agents/"))',
      '| fieldsAdd firstPct = arrayFirst(used), lastPct = arrayLast(used)',
      '| fieldsAdd growthPts = round(lastPct - firstPct, decimals: 1), lastPct = round(lastPct, decimals: 1)',
      '| filter isNotNull(growthPts) and growthPts > 0',
      '| fields host, disk, lastPct, growthPts',
      '| sort growthPts desc',
      '| limit 10',
    ].join('\n'),
    validation: { validatedOn: '2026-11-28', window: '7 d', records: 10, scannedBytes: 0, notes: 'The disks that filled most over the window (a list): one "/" volume grew 6.5 points to 92.5 %.' },
  },
  capK8sIdle: {
    dql: [
      // 3.9.18: union — a workload that requests CPU and reported no usage at all (the idlest) was left out by the intersection.
      // 3.9.19: with union a series with no values averages NaN; both averages are guarded, so the list never rests on
      // `round()` turning that NaN into 0 (it does, measured: the same rows in the same order with and without the guard).
      'timeseries { req = sum(dt.kubernetes.container.requests_cpu), use = sum(dt.kubernetes.container.cpu_usage) }, by: {k8s.namespace.name, k8s.workload.name}, interval: 1h, union: true',
      '| fieldsAdd requestedMillicores = if(arraySize(arrayRemoveNulls(req)) > 0, round(arrayAvg(req), decimals: 0)), usedMillicores = if(arraySize(arrayRemoveNulls(use)) > 0, round(arrayAvg(use), decimals: 0), else: 0)',
      '| filter isNotNull(requestedMillicores) and requestedMillicores > 0',
      '| fieldsAdd usedPct = round(100.0 * usedMillicores / requestedMillicores, decimals: 1), idleMillicores = requestedMillicores - usedMillicores',
      '| fields k8s.namespace.name, k8s.workload.name, requestedMillicores, usedMillicores, usedPct, idleMillicores',
      '| sort idleMillicores desc',
      '| limit 15',
    ].join('\n'),
    validation: { validatedOn: '2026-12-16', window: '24 h', records: 15, scannedBytes: 0, notes: '3.9.19: both averages guarded (`if(arraySize(arrayRemoveNulls(x)) > 0, …)`); lab 24 h: the same 15 rows in the same order as the 3.9.18 text, first a workload requesting 341,212 m and using none — `round()` had already turned the NaN of a series with no values into 0; it parsed and ran on a Smartscape-only tenant too (no Kubernetes there, no rows). 3.9.18: `union: true` — a workload requesting CPU with no usage series at all (the idlest) was left out; lab 24 h: 15 rows, first a workload requesting 344,182 m and using none. Before: Workloads with most CPU requested and unused (millicores; a list): a 1,250 m request using 120 m.' },
  },
  // 3.9.18 (the owner's order of 2026-12-16, "Preciso que seja entregue na 3.9.18"): the three improvements the analysis of
  // the dashboard skills had left for later. None reads an entity, so one text serves both entity models.
  // The services' response time as a band: the median of every request of every service inside its p10–p90.
  responseBand: {
    dql: [
      'timeseries {p10 = percentile(dt.service.request.response_time, 10), p50 = percentile(dt.service.request.response_time, 50), p90 = percentile(dt.service.request.response_time, 90)}, interval: 1h',
      '| fieldsAdd medianMs = p50[] / 1000, p10Ms = p10[] / 1000, p90Ms = p90[] / 1000',
      '| fields timeframe, interval, medianMs, p10Ms, p90Ms',
    ].join('\n'),
    validation: { validatedOn: '2026-12-16', window: '7 d', records: 1, scannedBytes: 0, notes: 'Lab 2026-12-16 over 7 days: one series of 169 hours, the median about 3 ms inside p10 about 0.5 ms and p90 about 265 ms (at most 1.2 s), 0 B. No entity in the text: it answered on a Smartscape-only tenant too.' },
  },
  // 3.9.19 (the review of the internal library's pull request 107): the root-cause trend of the SRE and AIOps dashboards.
  // They read `rca.trend`, the app's sparklines — pinned there to the last 7 days, where `event.start >= now() - 7d` is the
  // window itself. On a dashboard the window is the one chosen: a past window drew nothing, a longer one only its last
  // week, and past 8 days the catalog's record limit cut the days to the oldest 8 again. `makeTimeseries … time:
  // event.start` counts each problem on the day it began inside the query's own window, whatever it is, in one record (no
  // row limit) — as `problemTimeline` does on the overview. The mean of affected entities (about 1) is left out: drawn on
  // one axis beside counts of hundreds it was a flat line.
  rcaTrend: {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| makeTimeseries {opened = count(), rootCaused = countIf(isNotNull(root_cause_entity_name))}, time: event.start, interval: 1d',
    ].join('\n'),
    validation: { validatedOn: '2026-12-16', window: '3 d (past) and 30 d', records: 1, scannedBytes: 1_112_199_354, notes: 'Lab 2026-12-16, read with the request\'s own window as a dashboard sends it: over the past window 2026-12-08 to 2026-12-11, 3 days of opened 890 / 805 / 433 and root-caused 7 / 20 / 10 — exactly the problems that began in that window (the same read with `event.start` bounded to it and `bin(event.start, 1d)`), 147,974,682 B; over the last 30 days one record of 31 days from midnight UTC, 1,112,199,354 B. The 3.9.18 text answered nothing over a past window.' },
  },
  // The problems closed within 24 hours, by the half hour they took to close (a histogram; `range()` gives each bucket its
  // start and end). The same problems as the other problem tiles: one record per problem, duplicates out.
  problemsToClose: {
    dql: [
      'fetch dt.davis.problems',
      '| filter isNull(dt.davis.is_duplicate) or not(dt.davis.is_duplicate)',
      '| filter event.status == "CLOSED" and isNotNull(resolved_problem_duration)',
      '| fieldsAdd minutes = toDouble(resolved_problem_duration) / 60000000000.0',
      '| filter minutes < 1440',
      '| summarize problems = count(), by: {bucket = range(minutes, 30)}',
    ].join('\n'),
    validation: { validatedOn: '2026-12-16', window: '7 d', records: 41, scannedBytes: 279_828_712, notes: 'Lab 2026-12-16 over 7 days: 41 half-hour buckets, 2,060 problems closed within the first 30 minutes, 0.28 GB (the problems read of the other problem tiles). It answered on a Smartscape-only tenant too.' },
  },
  // Each database as the services that call it report it: its vendor, mean time and failure share. These metrics count a
  // query once per calling service (3.9.17), so no count is shown — the mean and the share agree with the classic read;
  // `error` is the metric's own failure dimension. Over 100 calls, as the databases' failure ranking.
  dbByCalls: {
    dql: [
      'timeseries {calls = sum(dt.service.database.query.count, scalar: true), failures = sum(dt.service.database.query.count, scalar: true, filter: error == true, default: 0), rt = avg(dt.service.database.query.response_time, scalar: true)}, by: {db.system, db.namespace}, union: true',
      '| filter calls >= 100',
      '| fieldsAdd database = coalesce(db.namespace, db.system), meanMs = round(rt / 1000, decimals: 1), failurePct = round(100.0 * failures / calls, decimals: 2)',
      '| fields database, vendor = db.system, meanMs, failurePct',
      '| sort meanMs desc',
      '| limit 20',
    ].join('\n'),
    validation: { validatedOn: '2026-12-16', window: '7 d', records: 4, scannedBytes: 0, notes: 'Lab 2026-12-16 over 7 days: 4 databases over 100 calls (two with fewer left out), each with its vendor, mean time and failure share, 0 B. The unit is µs: over 1–8 Dec (the classic database services still reported) the same database read 20 ms here and 19.6 ms by the classic read. It answered on a Smartscape-only tenant too, where the database services of the classic read do not exist; the `error` dimension is there too, so its failure share is measured.' },
  },
} as const satisfies Record<string, ValidatedDql>;

// 3.9.17: the Smartscape twin of each query above, for a dashboard built on a Smartscape-only environment.
registerDashboardTwins(VALIDATED_DQL, VALIDATED_DQL_SMARTSCAPE);

const V = VALIDATED_DQL;

// ------------------------------------------------------------------ 3.7.1: shared looks

/** The health tones (exported for the notebook's health map, 3.7.2). */
export const TOKEN = {
  ideal: Colors.Charts.Status.Ideal.Default,
  warning: Colors.Charts.Status.Warning.Default,
  critical: Colors.Charts.Status.Critical.Default,
  availability: Colors.Charts.Categorical.Color15.Default,
  error: Colors.Charts.Categorical.Color12.Default,
  slowdown: Colors.Charts.Categorical.Color06.Default,
  resource: Colors.Charts.Categorical.Color01.Default,
  ok: Colors.Charts.Status.Ideal.Default,
} as const;

/** A health map: each entity a cell, coloured by the category of its active problem (OK in the ideal tone). */
const HEALTH_MAP: Readonly<Record<string, unknown>> = {
  honeycomb: { legend: { hidden: false }, dataMappings: { value: 'status' }, displayedFields: ['entity.name'] },
  coloring: {
    colorRules: [
      { colorMode: 'custom-color', customColor: { Default: TOKEN.ok }, field: 'status', value: 'OK', comparator: '=' },
      { colorMode: 'custom-color', customColor: { Default: TOKEN.availability }, field: 'status', value: 'AVAILABILITY', comparator: '=' },
      { colorMode: 'custom-color', customColor: { Default: TOKEN.error }, field: 'status', value: 'ERROR', comparator: '=' },
      { colorMode: 'custom-color', customColor: { Default: TOKEN.slowdown }, field: 'status', value: 'SLOWDOWN', comparator: '=' },
      { colorMode: 'custom-color', customColor: { Default: TOKEN.resource }, field: 'status', value: 'RESOURCE_CONTENTION', comparator: '=' },
    ],
  },
};

/** A table whose numeric column turns amber from `warn` and red from `bad` (the last matching rule wins). */
/**
 * 3.9.5 (proposal v10, item 4): the review lines the dashboards draw — only lines the app already reads its figures by
 * (rule 8): the assumptions register (failure rate, response time, host capacity) and the lines the tables already used
 * since 3.7.1 (disks at 80 / 95 %) and 3.8.5–3.8.6 (a host's or a cloud's peak CPU at 80 / 90 %, a disk's last reading
 * at 80 / 90 %), and the figures' own lines (a database's p90 at 100 ms / 1 s, the mean time to resolve at 60 / 480 min).
 * Values in the field's own unit.
 */
export const REVIEW_LINES = {
  /** `services.failure.good` / `services.failure.attention`. */
  failure: { good: assumed('services.failure.good'), bad: assumed('services.failure.attention') },
  /** `services.latency.good` / `services.latency.attention`. */
  latency: { good: assumed('services.latency.good'), bad: assumed('services.latency.attention') },
  /** `capacity.pressured` / `capacity.saturated` — the CPU and memory tables' lines since 3.7.1 (75 / 90 %). */
  capacity: { good: assumed('capacity.pressured'), bad: assumed('capacity.saturated') },
  /** The disk table's line since 3.7.1. */
  disk: { good: 80, bad: 95 },
  /** The peak-CPU and disk-growth tables' line since 3.8.5 / 3.8.6. */
  peak: { good: 80, bad: 90 },
  /** The database p90 figure's line since 3.7.3 (`db.p90Ms`). */
  dbLatency: { good: 100, bad: 1000 },
  /** The mean time to resolve figure's line since 3.8.5 (`aiops.mttrMin`). */
  mttrMin: { good: 60, bad: 480 },
} as const;

/** A review line on a field, lower being better. */
const lowerLine = (field: string, line: { good: number; bad: number }, unit: FigureUnit, mode?: 'line' | 'range'): ReviewLine => ({
  field,
  better: 'lower',
  good: line.good,
  bad: line.bad,
  unit,
  ...(mode === undefined ? {} : { mode }),
});

/** The banner colours of the dashboards (categorical chart tokens, as the platform's own dashboards). */
const BANNER = {
  overview: Colors.Charts.CategoricalThemed.BlueSteel.Color05.Default,
  sre: Colors.Charts.CategoricalThemed.BlueSteel.Color04.Default,
  infra: Colors.Charts.CategoricalThemed.BlueSteel.Color02.Default,
  // 3.7.2, the owner: the green was too strong — the deep pine of the Swamps theme.
  experience: Colors.Charts.CategoricalThemed.Swamps.Color01.Default,
  // 3.7.1, the owner before the deploy: orange and red read as "everything is a problem" — calm tones instead.
  security: Colors.Charts.CategoricalThemed.BlueSteel.Color06.Default,
  logs: Colors.Charts.CategoricalThemed.Tide.Color04.Default,
  // 3.7.3: the two new dashboards, in calm tones of their own.
  kubernetes: Colors.Charts.CategoricalThemed.BlueSteel.Color03.Default,
  database: Colors.Charts.CategoricalThemed.Swamps.Color04.Default,
  // 3.8.5: calm tones again (no status colour on a banner).
  aiops: Colors.Charts.CategoricalThemed.BlueSteel.Color01.Default,
  capacity: Colors.Charts.CategoricalThemed.Tide.Color02.Default,
  // 3.8.6: the Cloud dashboard.
  cloud: Colors.Charts.CategoricalThemed.Tide.Color02.Default,
} as const;

const LOG_WINDOW = { from: 'now()-2h', to: 'now()' } as const;

/** 3.9.5: the services ranking's failure rate (%) and mean response time (µs: the line in ms × 1,000) on their cells. */
/**
 * 3.9.18 (the dashboard skills): the problems by category as one bar per category, closed and still open stacked in it
 * (the bars read "ERROR • CLOSED", one per pair). The same read (`prob.summary`); seen drawn in the Dashboards app on the lab.
 */
const PROBLEMS_BY_STATUS = {
  chartSettings: {
    categoricalBarChartSettings: { categoryAxis: ['event.category'], valueAxis: ['problems'], layout: 'horizontal', groupMode: 'stacked', subcategory: 'event.status' },
  },
} as const;

/**
 * 3.9.18 (2026-12-16): the response time's band — the median as the line, p10 and p90 as the band's edges, on a log axis:
 * on a linear one the median (a few ms) lay flat on the axis under a p90 of hundreds of ms (seen in the Dashboards app on
 * the lab).
 */
const RESPONSE_BAND = {
  chartSettings: { bandChartSettings: { lower: 'p10Ms', upper: 'p90Ms' }, leftYAxisSettings: { scale: 'log' } },
  dataMapping: { min: 'p10Ms', max: 'p90Ms' },
} as const;

const SVC_RANKING_LINES: readonly ReviewLine[] = [
  lowerLine('failureRatePct', REVIEW_LINES.failure, 'pct'),
  lowerLine('avgResponseTimeUs', { good: REVIEW_LINES.latency.good * 1000, bad: REVIEW_LINES.latency.bad * 1000 }, 'us'),
];

// ------------------------------------------------------------------ SRE / DevOps

/** "Operation and reliability": what hurts now, who gets paged and what can already be automated. */
const SRE_TILES: readonly DashboardTilePlan[] = [
  { key: 'sre.successPct', section: 'pulse', dql: V.successTrend.dql, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'successPct', better: 'higher', good: 99, bad: 95, sparkline: { field: 'success', variant: 'area' } } },
  { key: 'svcTraffic', section: 'pulse', queryId: 'svc.ranking.total', visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'services', better: 'none' } },
  {
    key: 'svcResponse',
    section: 'pulse',
    queryId: 'svc.ranking.total',
    tail: ['| fieldsAdd responseMs = round(weightedResponseUs / 1000, decimals: 0)'],
    visualization: 'singleValue',
    w: 6,
    h: 3,
    singleValue: { field: 'responseMs', better: 'lower', good: 300, bad: 1000 },
  },
  { key: 'problemsActive', section: 'pulse', dql: DQL.problemKpis, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'active', better: 'lower', good: 1, bad: 10 } },
  // 3.7.1 (the owner's services-overview example): the health map, the percentiles and what each service carries.
  { key: 'serviceHealth', section: 'health', dql: V.serviceHealth.dql, visualization: 'honeycomb', w: 12, h: 7, settings: HEALTH_MAP },
  { key: 'p50', section: 'health', dql: V.responsePercentiles.dql, visualization: 'singleValue', w: 4, h: 7, singleValue: { field: 'p50Ms', better: 'lower', good: 300, bad: 1000 } },
  { key: 'p90', section: 'health', dql: V.responsePercentiles.dql, visualization: 'singleValue', w: 4, h: 7, singleValue: { field: 'p90Ms', better: 'lower', good: 1000, bad: 3000 } },
  { key: 'p99', section: 'health', dql: V.responsePercentiles.dql, visualization: 'singleValue', w: 4, h: 7, singleValue: { field: 'p99Ms', better: 'lower', good: 3000, bad: 10000 } },
  { key: 'serviceThroughput', section: 'health', dql: V.serviceThroughput.dql, visualization: 'areaChart', w: 12, h: 5 },
  { key: 'serviceFailureRate', section: 'health', dql: V.serviceFailureRate.dql, visualization: 'lineChart', w: 12, h: 5, lines: [lowerLine('failurePct', REVIEW_LINES.failure, 'pct')] },
  // 3.9.18 (the dashboard skills): the 50 busiest services as points, failure rate × mean response time — the services up and
  // to the right are the ones to look at first. The catalog's ranking, so its Smartscape form comes with it.
  { key: 'sre.servicesScatter', section: 'health', queryId: 'svc.ranking', tail: ['| fieldsAdd avgResponseMs = round(avgResponseTimeUs / 1000, decimals: 1)', '| fields name, failureRatePct, avgResponseMs, totalRequests'], visualization: 'scatterplot', w: 24, h: 5, settings: { dataMapping: { xAxis: 'failureRatePct', yAxis: 'avgResponseMs', displayedFields: ['name'] } } },
  { key: 'problemTimeline', section: 'problems', dql: DQL.problemTimeline, visualization: 'lineChart', w: 12, h: 5 },
  { key: 'sre.problemsByHour', section: 'problems', dql: V.problemsByHour.dql, visualization: 'categoricalBarChart', w: 12, h: 5 },
  { key: 'problemMix', section: 'problems', queryId: 'prob.summary', visualization: 'categoricalBarChart', w: 12, h: 6, settings: PROBLEMS_BY_STATUS },
  { key: 'mttx', section: 'problems', queryId: 'prob.mttx', visualization: 'table', w: 12, h: 6 },
  { key: 'sre.recurringPatterns', section: 'problems', queryId: 'prob.recurrent.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'patterns', better: 'lower', good: 1, bad: 10 } },
  { key: 'sre.automationCandidates', section: 'problems', queryId: 'prob.recurrent.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'candidates', better: 'none' } },
  // 3.9.18: the most frequent pattern under its own name (the dashboard skills), from every pattern — no list cut by a limit.
  { key: 'sre.worstPattern', section: 'problems', queryId: 'prob.recurrent.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'worst', better: 'none' } },
  { key: 'sre.recurring', section: 'problems', queryId: 'prob.recurrent', visualization: 'table', w: 24, h: 6 },
  // 3.7.2: the owner's resize left out the root-cause share — the trend and the mix tell it.
  // 3.9.19: the dashboard's own window (`rcaTrend`), not the app's pinned `rca.trend`.
  { key: 'sre.rcaTrend', section: 'rca', dql: V.rcaTrend.dql, visualization: 'lineChart', w: 16, h: 5 },
  { key: 'sre.rcaMix', section: 'rca', queryId: 'rca.catmix', visualization: 'categoricalBarChart', w: 24, h: 5 },
  { key: 'golden', section: 'services', dql: DQL.golden, visualization: 'lineChart', w: 12, h: 5 },
  { key: 'responseBand', section: 'services', dql: V.responseBand.dql, visualization: 'bandChart', w: 12, h: 5, units: { medianMs: 'ms', p10Ms: 'ms', p90Ms: 'ms' }, settings: RESPONSE_BAND },
  { key: 'svcRanking', section: 'services', queryId: 'svc.ranking', visualization: 'table', w: 24, h: 7, lines: SVC_RANKING_LINES, hide: ['serviceId'] },
  { key: 'sre.calls', section: 'services', queryId: 'svc.topology.calls', visualization: 'table', w: 24, h: 6 },
  { key: 'processCpu', section: 'services', dql: V.processCpu.dql, visualization: 'lineChart', w: 24, h: 5 },
  { key: 'sre.logTrend', section: 'logs', queryId: 'log.ingest.trend', visualization: 'lineChart', w: 12, h: 5 },
  { key: 'sre.logQuality', section: 'logs', queryId: 'log.quality', visualization: 'table', w: 12, h: 5 },
  { key: 'wfCount', section: 'automation', queryId: 'auto.workflows.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'workflows', better: 'none' } },
  { key: 'wfExecutions', section: 'automation', queryId: 'auto.workflows.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'executions', better: 'none' } },
  {
    key: 'wfSuccess',
    section: 'automation',
    queryId: 'auto.workflows.total',
    tail: ['| fieldsAdd successPct = round(100.0 * succeeded / executions, decimals: 1)'],
    visualization: 'singleValue',
    w: 8,
    h: 3,
    singleValue: { field: 'successPct', better: 'higher', good: 95, bad: 80 },
  },
  { key: 'sre.failingWorkflows', section: 'automation', queryId: 'auto.failing', visualization: 'table', w: 24, h: 5 },
];

// ------------------------------------------------------------------ Cloud & Infra

/** "Infrastructure and cloud": where the estate is tight, what Kubernetes suffers, what fills up first. */
const INFRA_TILES: readonly DashboardTilePlan[] = [
  // 3.7.1 (the owner's infrastructure-and-capacity example): the inventory and how each host is monitored, then the maps.
  { key: 'hostInventory', section: 'inventory', dql: V.hostInventory.dql, visualization: 'table', w: 17, h: 7 },
  { key: 'monitoringTypes', section: 'inventory', dql: V.monitoringTypes.dql, visualization: 'donutChart', w: 7, h: 7 },
  { key: 'hostHealth', section: 'inventory', dql: V.hostHealth.dql, visualization: 'honeycomb', w: 24, h: 6, settings: HEALTH_MAP },
  { key: 'hosts', section: 'estate', dql: DQL.hosts, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'hosts', better: 'none' } },
  { key: 'processes', section: 'estate', dql: DQL.processes, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'processes', better: 'none' } },
  // 3.9.18: one unit per chart — the read also carries cores and memory bytes, which the chart drew beside the host counts.
  { key: 'infra.cloudHosts', section: 'estate', queryId: 'cloud.hosts', tail: ['| fields cloudType, hosts'], visualization: 'categoricalBarChart', w: 12, h: 6 },
  // 3.9.18: hosts by operating system (it drew every OS × cloud × mode combination, under the donut's own title).
  { key: 'infra.hostsByOs', section: 'estate', queryId: 'cov.hosts.breakdown', tail: ['| summarize hosts = sum(hosts), by: {osType}', '| sort hosts desc'], visualization: 'categoricalBarChart', w: 12, h: 6 },
  { key: 'infra.cloudServices', section: 'estate', queryId: 'cloud.services', visualization: 'table', w: 12, h: 6 },
  // 3.9.18: the host counts of each class only (the read's memory bytes were drawn beside them).
  { key: 'infra.capacityClasses', section: 'saturation', queryId: 'infra.capacity.summary', tail: [CAPACITY_ROWS, '| expand classes', '| fields capacity = classes[name], hosts = classes[hosts]'], visualization: 'categoricalBarChart', w: 12, h: 5 },
  { key: 'infra.cpuTop', section: 'saturation', dql: V.cpuTop.dql, visualization: 'lineChart', w: 12, h: 5, lines: [lowerLine('cpu', REVIEW_LINES.capacity, 'pct', 'line')], percentAxis: true },
  { key: 'infra.memoryTop', section: 'saturation', dql: V.memoryTop.dql, visualization: 'lineChart', w: 12, h: 5, lines: [lowerLine('memory', REVIEW_LINES.capacity, 'pct', 'line')], percentAxis: true },
  { key: 'infra.diskTop', section: 'saturation', dql: V.diskTop.dql, visualization: 'lineChart', w: 12, h: 5, lines: [lowerLine('used', REVIEW_LINES.disk, 'pct', 'line')], percentAxis: true },
  { key: 'cpuTable', section: 'saturation', dql: V.cpuTable.dql, visualization: 'table', w: 12, h: 7, lines: [lowerLine('usage', REVIEW_LINES.capacity, 'pct')] },
  { key: 'memoryTable', section: 'saturation', dql: V.memoryTable.dql, visualization: 'table', w: 12, h: 7, lines: [lowerLine('usage', REVIEW_LINES.capacity, 'pct')] },
  { key: 'diskTable', section: 'saturation', dql: V.diskTable.dql, visualization: 'table', w: 24, h: 7, lines: [lowerLine('percent', REVIEW_LINES.disk, 'pct')] },
  // 3.9.18: the host's name first and its id left out (the table opened on HOST-… ids, the name in the eighth column).
  { key: 'infra.capacity', section: 'saturation', queryId: 'infra.capacity', tail: ['| fields host = name, avgCpuPct, maxCpuPct, avgMemPct, maxMemPct, avgDiskPct, maxDiskPct, cores, memBytes, memUsedBytes, memHeadroomBytes'], visualization: 'table', w: 24, h: 7 },
  { key: 'infra.network', section: 'network', dql: V.network.dql, visualization: 'lineChart', w: 12, h: 6 },
  { key: 'networkTable', section: 'network', dql: V.networkTable.dql, visualization: 'table', w: 12, h: 6 },
  { key: 'infra.restartsTotal', section: 'kubernetes', queryId: 'k8s.restarts.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'restarts', better: 'lower', good: 10, bad: 100 } },
  { key: 'infra.oomKills', section: 'kubernetes', queryId: 'k8s.pressure.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'oomKills', better: 'lower', good: 1, bad: 10 } },
  { key: 'infra.restartingWorkloads', section: 'kubernetes', queryId: 'k8s.restarts.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'workloads', better: 'none' } },
  { key: 'infra.restartsTrend', section: 'kubernetes', queryId: 'k8s.restarts.trend', visualization: 'lineChart', w: 24, h: 5 },
  { key: 'infra.pressure', section: 'kubernetes', queryId: 'k8s.pressure', visualization: 'table', w: 12, h: 6 },
  { key: 'infra.k8sInventory', section: 'kubernetes', queryId: 'k8s.inventory', visualization: 'table', w: 12, h: 6 },
  { key: 'topEntities', section: 'problems', queryId: 'prob.topentities', visualization: 'table', w: 24, h: 6 },
  { key: 'infra.logBuckets', section: 'data', queryId: 'log.buckets', visualization: 'table', w: 24, h: 5 },
];

// ------------------------------------------------------------------ Business analytics & experience

/** "Digital experience and business": who used it, what they felt, and what it means for the business. */
const EXPERIENCE_TILES: readonly DashboardTilePlan[] = [
  // 3.7.3: the pulse of the real users — figures with the week's change.
  { key: 'exp.sessionsTotal', section: 'pulse', dql: V.expPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'sessions', better: 'none', trendField: 'prevSessions' } },
  { key: 'exp.sessionsChange', section: 'pulse', dql: V.expPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'sessionsChangePct', better: 'none' } },
  { key: 'exp.satisfiedPct', section: 'pulse', dql: V.expPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'satisfiedPct', better: 'higher', good: 85, bad: 70 } },
  { key: 'exp.frustratedPct', section: 'pulse', dql: V.expPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'frustratedPct', better: 'lower', good: 5, bad: 15 } },
  { key: 'exp.errorRatePct', section: 'pulse', dql: V.expPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'errorRatePct', better: 'lower', good: 1, bad: 5 } },
  { key: 'exp.lcpMs', section: 'pulse', dql: V.expPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'lcpMs', better: 'lower', good: 2500, bad: 4000 } },
  { key: 'exp.audience', section: 'audience', queryId: 'rum.audience', visualization: 'table', w: 12, h: 6 },
  { key: 'exp.dailyRum', section: 'audience', queryId: 'poc.daily.rum', visualization: 'lineChart', w: 12, h: 5 },
  // 3.9.18: where the real users are, on a world map.
  { key: 'exp.countries', section: 'audience', dql: V.countryRequests.dql, visualization: 'choropleth', w: 24, h: 5, settings: { dataMapping: { countryCode: 'country', displayedFields: ['requests'] } } },
  { key: 'rumScorecard', section: 'health', queryId: 'rum.scorecard', visualization: 'table', w: 12, h: 6 },
  { key: 'rumVitals', section: 'health', queryId: 'rum.webvitals', visualization: 'table', w: 12, h: 6 },
  { key: 'exp.appFlow', section: 'journeys', queryId: 'rum.app.flow', visualization: 'table', w: 24, h: 6, hide: ['frontendId', 'entry', 'hop'] },
  { key: 'exp.browserMonitors', section: 'synthetic', dql: V.browserAvailability.dql, visualization: 'table', w: 12, h: 6 },
  { key: 'exp.httpMonitors', section: 'synthetic', dql: V.httpAvailability.dql, visualization: 'table', w: 12, h: 6 },
  { key: 'exp.bizTotal', section: 'business', queryId: 'biz.events.total', visualization: 'singleValue', w: 12, h: 3, singleValue: { field: 'events', better: 'none' } },
  { key: 'exp.bizTypes', section: 'business', queryId: 'biz.events.total', visualization: 'singleValue', w: 12, h: 3, singleValue: { field: 'types', better: 'none' } },
  // 3.7.3 (the owner: "poderia estar em 12x5 e ter mais um outro ao lado"): the events beside the experience funnel.
  { key: 'exp.bizEvents', section: 'business', queryId: 'biz.events', visualization: 'categoricalBarChart', w: 12, h: 5 },
  { key: 'exp.funnel', section: 'business', queryId: 'rum.funnel', visualization: 'table', w: 12, h: 6 },
  { key: 'golden', section: 'backend', dql: DQL.golden, visualization: 'lineChart', w: 12, h: 5 },
  { key: 'responseTime', section: 'backend', dql: DQL.responseTime, visualization: 'lineChart', w: 12, h: 5, lines: [lowerLine('responseTimeMs', REVIEW_LINES.latency, 'ms', 'line')] },
  { key: 'svcRanking', section: 'backend', queryId: 'svc.ranking', visualization: 'table', w: 24, h: 7, lines: SVC_RANKING_LINES, hide: ['serviceId'] },
];

/**
 * "Runtime security" (3.6.7; 3.7.1 after the owner's vulnerability-tracker example, and without the evidence gate that left
 * it empty): the posture by severity, what to act on, by technology, the queue, where each runs and the versions in use.
 */
const POSTURE_SUM = (field: string, level?: string) => [
  `| summarize ${field} = sum(${level === undefined ? 'vulnerabilities' : `if(level == "${level}", vulnerabilities, else: 0)`})`,
];
const SECURITY_TILES: readonly DashboardTilePlan[] = [
  { key: 'secTotal', section: 'posture', queryId: 'sec.posture', tail: POSTURE_SUM('total'), visualization: 'singleValue', w: 4, h: 3, singleValue: { field: 'total', better: 'lower', good: 1, bad: 1 } },
  { key: 'secCritical', section: 'posture', queryId: 'sec.posture', tail: POSTURE_SUM('critical', 'CRITICAL'), visualization: 'singleValue', w: 4, h: 3, singleValue: { field: 'critical', better: 'lower', good: 1, bad: 1 } },
  { key: 'secHigh', section: 'posture', queryId: 'sec.posture', tail: POSTURE_SUM('high', 'HIGH'), visualization: 'singleValue', w: 4, h: 3, singleValue: { field: 'high', better: 'lower', good: 1, bad: 10 } },
  { key: 'secActNow', section: 'posture', queryId: 'sec.posture', tail: ['| summarize actNow = sum(actNow)'], visualization: 'singleValue', w: 4, h: 3, singleValue: { field: 'actNow', better: 'lower', good: 1, bad: 1 } },
  { key: 'secExploitable', section: 'posture', queryId: 'sec.posture', tail: ['| summarize exploitable = sum(exploitable)'], visualization: 'singleValue', w: 4, h: 3, singleValue: { field: 'exploitable', better: 'lower', good: 1, bad: 10 } },
  { key: 'sec.public', section: 'posture', queryId: 'sec.posture', tail: ['| summarize publicExposed = sum(publicExposed)'], visualization: 'singleValue', w: 4, h: 3, singleValue: { field: 'publicExposed', better: 'lower', good: 1, bad: 10 } },
  { key: 'secByLevel', section: 'distribution', queryId: 'sec.posture', tail: ['| summarize vulnerabilities = sum(vulnerabilities), by: {level}'], visualization: 'donutChart', w: 9, h: 6 },
  { key: 'secByTechnology', section: 'distribution', queryId: 'sec.posture', tail: ['| summarize vulnerabilities = sum(vulnerabilities), by: {technology}', '| sort vulnerabilities desc'], visualization: 'categoricalBarChart', w: 15, h: 6 },
  { key: 'secPosture', section: 'distribution', queryId: 'sec.posture', visualization: 'table', w: 24, h: 6 },
  { key: 'sec.list', section: 'queue', queryId: 'sec.vulnerabilities', visualization: 'table', w: 24, h: 8 },
  { key: 'sec.context', section: 'context', queryId: 'sec.context', visualization: 'table', w: 24, h: 7 },
  { key: 'techVersions', section: 'technology', dql: V.techVersions.dql, visualization: 'table', w: 24, h: 6 },
];

/**
 * "Logs and data quality" (3.6.7; 3.7.1 after the owner's log-analytics example, for SRE troubleshooting): volume by month,
 * the records by status, the error patterns, exceptions and errors without a level, sources, context and retention. Reads
 * of every record use a 1:100 sample (labelled so: shapes and shares, never counts); the dashboard opens on the last 2 h.
 */
const ORIGIN_TAIL = (fields: string, origin: string) => [`| fieldsAdd origin = coalesce(${origin})`, `| fields ${fields}`];
const LOGS_TILES: readonly DashboardTilePlan[] = [
  { key: 'logMonthly', section: 'volume', dql: V.logMonthly.dql, visualization: 'categoricalBarChart', w: 12, h: 5 },
  { key: 'sre.logTrend', section: 'volume', queryId: 'log.ingest.trend', visualization: 'lineChart', w: 12, h: 5 },
  { key: 'logErrorPct', section: 'status', dql: V.logContextShare.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'errorPct', better: 'lower', good: 1, bad: 5 } },
  { key: 'logWarnPct', section: 'status', dql: V.logContextShare.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'warnPct', better: 'lower', good: 5, bad: 15 } },
  { key: 'logNoLevelPct', section: 'status', dql: V.logContextShare.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'noLevelPct', better: 'lower', good: 20, bad: 60 } },
  { key: 'logTracePct', section: 'status', dql: V.logContextShare.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'withTracePct', better: 'higher', good: 50, bad: 10 } },
  { key: 'logServicePct', section: 'status', dql: V.logContextShare.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'withServicePct', better: 'higher', good: 50, bad: 10 } },
  { key: 'logStatusTrend', section: 'status', dql: V.logStatusTrend.dql, visualization: 'barChart', w: 12, h: 5 },
  { key: 'logLevels', section: 'status', dql: V.logLevels.dql, visualization: 'donutChart', w: 12, h: 5, donutShare: true },
  // 3.7.2 (the owner: tables full of "null"): the catalog reads keep their columns, the dashboard shows one origin instead.
  { key: 'logPatterns', section: 'patterns', queryId: 'log.errors.grouped', tail: ORIGIN_TAIL('last, origin, message, count, hosts', 'service, workload, bucket'), visualization: 'table', w: 12, h: 6 },
  { key: 'logTopMessages', section: 'patterns', dql: V.logTopMessages.dql, visualization: 'table', w: 12, h: 6 },
  { key: 'logExceptions', section: 'patterns', dql: V.logExceptions.dql, visualization: 'table', w: 12, h: 6 },
  { key: 'logHiddenErrors', section: 'patterns', dql: V.logHiddenErrors.dql, visualization: 'table', w: 12, h: 6 },
  { key: 'logs.errors', section: 'patterns', queryId: 'log.errors.recent', tail: ORIGIN_TAIL('timestamp, origin, content', 'service, workload, host, bucket'), visualization: 'table', w: 24, h: 6 },
  { key: 'logSources', section: 'sources', dql: V.logSources.dql, visualization: 'table', w: 12, h: 6 },
  { key: 'sre.logQuality', section: 'sources', queryId: 'log.quality', visualization: 'table', w: 12, h: 6 },
  { key: 'logs.buckets', section: 'retention', queryId: 'log.buckets', visualization: 'table', w: 12, h: 6 },
  { key: 'logs.sfm', section: 'retention', queryId: 'log.sfm', visualization: 'table', w: 12, h: 6 },
];

/**
 * 3.7.1 — "Environment overview and SLOs" (the owner: a general overview with the SLOs the PoC Builder created, its SLO
 * part filled once they exist; it takes the place of "Value of the PoC" on the Builder). The SLOs on the platform's own
 * SLO tiles, then the pulse, the health maps, services, the estate, Kubernetes, the latest log errors and security.
 */
const OVERVIEW_TILES: readonly DashboardTilePlan[] = [
  { key: 'sre.successPct', section: 'pulse', dql: V.successTrend.dql, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'successPct', better: 'higher', good: 99, bad: 95, sparkline: { field: 'success', variant: 'area' } } },
  { key: 'p90', section: 'pulse', dql: V.responsePercentiles.dql, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'p90Ms', better: 'lower', good: 1000, bad: 3000 } },
  { key: 'problemsActive', section: 'pulse', dql: DQL.problemKpis, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'active', better: 'lower', good: 1, bad: 10 } },
  { key: 'hosts', section: 'pulse', dql: DQL.hosts, visualization: 'singleValue', w: 6, h: 3, singleValue: { field: 'hosts', better: 'none' } },
  { key: 'serviceHealth', section: 'health', dql: V.serviceHealth.dql, visualization: 'honeycomb', w: 12, h: 7, settings: HEALTH_MAP },
  { key: 'hostHealth', section: 'health', dql: V.hostHealth.dql, visualization: 'honeycomb', w: 12, h: 7, settings: HEALTH_MAP },
  { key: 'serviceFailureRate', section: 'services', dql: V.serviceFailureRate.dql, visualization: 'lineChart', w: 12, h: 5, lines: [lowerLine('failurePct', REVIEW_LINES.failure, 'pct')] },
  { key: 'serviceThroughput', section: 'services', dql: V.serviceThroughput.dql, visualization: 'areaChart', w: 12, h: 5 },
  { key: 'cpuTable', section: 'estate', dql: V.cpuTable.dql, visualization: 'table', w: 8, h: 6, lines: [lowerLine('usage', REVIEW_LINES.capacity, 'pct')] },
  { key: 'memoryTable', section: 'estate', dql: V.memoryTable.dql, visualization: 'table', w: 8, h: 6, lines: [lowerLine('usage', REVIEW_LINES.capacity, 'pct')] },
  { key: 'diskTable', section: 'estate', dql: V.diskTable.dql, visualization: 'table', w: 8, h: 6, lines: [lowerLine('percent', REVIEW_LINES.disk, 'pct')] },
  { key: 'infra.restartsTotal', section: 'kubernetes', queryId: 'k8s.restarts.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'restarts', better: 'lower', good: 10, bad: 100 } },
  { key: 'infra.oomKills', section: 'kubernetes', queryId: 'k8s.pressure.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'oomKills', better: 'lower', good: 1, bad: 10 } },
  { key: 'infra.restartingWorkloads', section: 'kubernetes', queryId: 'k8s.restarts.total', visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'workloads', better: 'none' } },
  { key: 'infra.restartsTrend', section: 'kubernetes', queryId: 'k8s.restarts.trend', visualization: 'lineChart', w: 16, h: 5 },
  { key: 'logs.errors', section: 'logs', queryId: 'log.errors.recent', tail: ORIGIN_TAIL('timestamp, origin, content', 'service, workload, host, bucket'), visualization: 'table', w: 24, h: 6 },
  { key: 'secCritical', section: 'security', queryId: 'sec.posture', tail: POSTURE_SUM('critical', 'CRITICAL'), visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'critical', better: 'lower', good: 1, bad: 1 } },
  { key: 'secActNow', section: 'security', queryId: 'sec.posture', tail: ['| summarize actNow = sum(actNow)'], visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'actNow', better: 'lower', good: 1, bad: 1 } },
  { key: 'secTotal', section: 'security', queryId: 'sec.posture', tail: POSTURE_SUM('total'), visualization: 'singleValue', w: 8, h: 3, singleValue: { field: 'total', better: 'lower', good: 1, bad: 1 } },
];

/** 3.7.3 — "Kubernetes and containers" (the owner's namespace-workloads example, cluster-wide and without variables). */
const KUBERNETES_TILES: readonly DashboardTilePlan[] = [
  { key: 'k8s.clusters', section: 'pulse', dql: V.k8sPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'clusters', better: 'none' } },
  { key: 'k8s.namespaces', section: 'pulse', dql: V.k8sPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'namespaces', better: 'none' } },
  { key: 'k8s.workloads', section: 'pulse', dql: V.k8sPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'workloads', better: 'none' } },
  { key: 'infra.restartsTotal', section: 'pulse', queryId: 'k8s.restarts.total', visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'restarts', better: 'lower', good: 10, bad: 100 } },
  { key: 'infra.oomKills', section: 'pulse', queryId: 'k8s.pressure.total', visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'oomKills', better: 'lower', good: 1, bad: 10 } },
  { key: 'infra.restartingWorkloads', section: 'pulse', queryId: 'k8s.restarts.total', visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'workloads', better: 'none' } },
  { key: 'k8s.cpuByWorkload', section: 'usage', dql: V.k8sCpuByWorkload.dql, visualization: 'areaChart', w: 12, h: 5 },
  { key: 'k8s.memByWorkload', section: 'usage', dql: V.k8sMemByWorkload.dql, visualization: 'areaChart', w: 12, h: 5 },
  { key: 'k8s.byKind', section: 'usage', dql: V.k8sByKind.dql, visualization: 'donutChart', w: 12, h: 5 },
  { key: 'infra.k8sInventory', section: 'usage', queryId: 'k8s.inventory', visualization: 'table', w: 12, h: 6 },
  { key: 'k8s.networkRx', section: 'network', dql: V.k8sNetwork.dql, visualization: 'areaChart', w: 12, h: 5 },
  { key: 'k8s.networkTx', section: 'network', dql: V.k8sNetworkTx.dql, visualization: 'areaChart', w: 12, h: 5 },
  { key: 'infra.restartsTrend', section: 'stability', queryId: 'k8s.restarts.trend', visualization: 'lineChart', w: 12, h: 5 },
  { key: 'infra.pressure', section: 'stability', queryId: 'k8s.pressure', visualization: 'table', w: 12, h: 6 },
];

/** 3.7.3 — "Databases and dependencies" (the owner's database-observability and front/back-end examples, in the app's mould). */
const DATABASE_TILES: readonly DashboardTilePlan[] = [
  { key: 'db.byCalls', section: 'byCalls', dql: V.dbByCalls.dql, visualization: 'table', w: 24, h: 6, units: { meanMs: 'ms' }, lines: [lowerLine('failurePct', REVIEW_LINES.failure, 'pct')] },
  { key: 'db.health', section: 'health', dql: V.dbHealth.dql, visualization: 'honeycomb', w: 12, h: 3, settings: HEALTH_MAP },
  { key: 'db.calls', section: 'health', dql: V.dbPulse.dql, visualization: 'singleValue', w: 4, h: 3, singleValue: { field: 'calls', better: 'none' } },
  { key: 'db.failurePct', section: 'health', dql: V.dbPulse.dql, visualization: 'singleValue', w: 4, h: 3, singleValue: { field: 'failurePct', better: 'lower', good: 1, bad: 5 } },
  { key: 'db.p90Ms', section: 'health', dql: V.dbPulse.dql, visualization: 'singleValue', w: 4, h: 3, singleValue: { field: 'p90Ms', better: 'lower', good: 100, bad: 1000 } },
  { key: 'db.callsTop', section: 'traffic', dql: V.dbCallsTop.dql, visualization: 'categoricalBarChart', w: 12, h: 5 },
  { key: 'db.callsTrend', section: 'traffic', dql: V.dbCallsTrend.dql, visualization: 'lineChart', w: 12, h: 5 },
  { key: 'db.latencyTop', section: 'latency', dql: V.dbLatencyTop.dql, visualization: 'categoricalBarChart', w: 12, h: 5, lines: [lowerLine('p90Ms', REVIEW_LINES.dbLatency, 'ms')] },
  { key: 'db.latencyTrend', section: 'latency', dql: V.dbLatencyTrend.dql, visualization: 'lineChart', w: 12, h: 5, lines: [lowerLine('p90Ms', REVIEW_LINES.dbLatency, 'ms', 'line')] },
  { key: 'db.failuresTop', section: 'failures', dql: V.dbFailuresTop.dql, visualization: 'categoricalBarChart', w: 12, h: 5, lines: [lowerLine('failurePct', REVIEW_LINES.failure, 'pct')] },
  { key: 'db.failuresTrend', section: 'failures', dql: V.dbFailuresTrend.dql, visualization: 'barChart', w: 12, h: 5 },
  { key: 'db.table', section: 'consumers', dql: V.dbTable.dql, visualization: 'table', w: 12, h: 6 },
  { key: 'db.callers', section: 'consumers', dql: V.dbCallers.dql, visualization: 'table', w: 12, h: 6 },
  { key: 'sre.calls', section: 'consumers', queryId: 'svc.topology.calls', visualization: 'table', w: 24, h: 6 },
];

/** 3.8.5 — "AIOps command center": what is open now, how long it takes to close, where the noise comes from. */
const AIOPS_TILES: readonly DashboardTilePlan[] = [
  { key: 'aiops.problems', section: 'pulse', dql: V.aiopsKpis.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'problems', better: 'none' } },
  { key: 'aiops.open', section: 'pulse', dql: V.aiopsKpis.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'open', better: 'lower', good: 10, bad: 50 } },
  { key: 'aiops.closed', section: 'pulse', dql: V.aiopsKpis.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'closed', better: 'none' } },
  { key: 'aiops.mttrMin', section: 'pulse', dql: V.aiopsKpis.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'mttrMin', better: 'lower', good: 60, bad: 480 } },
  { key: 'aiops.withRca', section: 'pulse', dql: V.aiopsKpis.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'withRca', better: 'none' } },
  { key: 'aiops.rcaPct', section: 'pulse', dql: V.aiopsKpis.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'rcaPct', better: 'higher', good: 50, bad: 10 } },
  { key: 'aiops.active', section: 'now', dql: V.aiopsActive.dql, visualization: 'barChart', w: 24, h: 5 },
  { key: 'aiops.openList', section: 'now', dql: V.aiopsOpenList.dql, visualization: 'table', w: 24, h: 6 },
  { key: 'aiops.byCategory', section: 'behaviour', queryId: 'prob.summary', visualization: 'categoricalBarChart', w: 12, h: 5, settings: PROBLEMS_BY_STATUS },
  { key: 'aiops.mttrByCategory', section: 'behaviour', queryId: 'prob.mttx', tail: ['| fieldsAdd mttrMin = round(toDouble(mttrNs) / 60000000000.0, decimals: 1), p90Min = round(toDouble(p90Ns) / 60000000000.0, decimals: 1)', '| fields event.category, problems, mttrMin, p90Min'], visualization: 'table', w: 12, h: 5 },
  { key: 'aiops.mttrTrend', section: 'behaviour', dql: V.aiopsMttrTrend.dql, visualization: 'lineChart', w: 12, h: 5, lines: [lowerLine('mttrMin', REVIEW_LINES.mttrMin, 'min', 'line')] },
  { key: 'aiops.weekday', section: 'behaviour', dql: V.aiopsWeekday.dql, visualization: 'table', w: 12, h: 5 },
  // 3.9.18: the time to close as a histogram, the counts on a log axis (most problems close in the first half hour).
  {
    key: 'aiops.toClose',
    section: 'behaviour',
    dql: V.problemsToClose.dql,
    visualization: 'histogram',
    w: 12,
    h: 5,
    histogram: { range: 'bucket', value: 'problems', x: 'minutesToClose', y: 'problemsLog', logY: true },
  },
  // 3.9.18: when problems begin, weekday × hour — the heat map the dashboard skills draw (was a bar chart by hour alone).
  { key: 'aiops.heatmap', section: 'behaviour', dql: V.problemsHeatmap.dql, visualization: 'heatmap', w: 24, h: 5, wide: true, settings: { dataMapping: { xAxis: 'hour', yAxis: 'day', bucketValue: 'problems' } } },
  { key: 'aiops.topNames', section: 'noise', dql: V.aiopsTopNames.dql, visualization: 'table', w: 12, h: 6 },
  { key: 'aiops.recurrent', section: 'noise', queryId: 'prob.recurrent', visualization: 'table', w: 12, h: 6 },
  { key: 'aiops.topEntities', section: 'impact', queryId: 'prob.topentities', visualization: 'table', w: 12, h: 6 },
  { key: 'aiops.rcaTrend', section: 'impact', dql: V.rcaTrend.dql, visualization: 'lineChart', w: 12, h: 6 },
];

/** 3.8.5 — "Capacity and efficiency": room to give back, hosts at their ceiling and what will run out first. */
const CAPACITY_TILES: readonly DashboardTilePlan[] = [
  { key: 'cap.hosts', section: 'pulse', queryId: 'infra.capacity.summary', visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'hosts', better: 'none' } },
  { key: 'cap.saturated', section: 'pulse', queryId: 'infra.capacity.summary', visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'saturated', better: 'lower', good: 1, bad: 3 } },
  { key: 'cap.pressured', section: 'pulse', queryId: 'infra.capacity.summary', visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'pressured', better: 'none' } },
  { key: 'cap.oversized', section: 'pulse', queryId: 'infra.capacity.summary', visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'oversized', better: 'none' } },
  { key: 'cap.oversizedCores', section: 'pulse', queryId: 'infra.capacity.summary', visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'oversizedCores', better: 'none' } },
  { key: 'cap.reclaimGiB', section: 'pulse', queryId: 'infra.capacity.summary', tail: ['| fieldsAdd reclaimGiB = round(reclaimableMemBytes / 1073741824.0, decimals: 1)'], visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'reclaimGiB', better: 'none' } },
  { key: 'cap.reclaimList', section: 'reclaim', dql: V.capReclaim.dql, visualization: 'table', w: 24, h: 6 },
  { key: 'cap.atRisk', section: 'risk', dql: V.capAtRisk.dql, visualization: 'table', w: 12, h: 6, lines: [lowerLine('peakCpu', REVIEW_LINES.peak, 'pct')] },
  { key: 'cap.diskGrowth', section: 'risk', dql: V.capDiskGrowth.dql, visualization: 'table', w: 12, h: 6, lines: [lowerLine('lastPct', REVIEW_LINES.peak, 'pct')] },
  { key: 'cap.fleetTrend', section: 'trend', dql: V.capFleetTrend.dql, visualization: 'lineChart', w: 24, h: 5 },
  { key: 'cap.k8sIdle', section: 'kubernetes', dql: V.capK8sIdle.dql, visualization: 'table', w: 24, h: 6 },
];

/** 3.8.6 — "Cloud": what each connected cloud sends and how its services are doing — whatever is connected. */
const CLOUD_TILES: readonly DashboardTilePlan[] = [
  { key: 'cloud.clouds', section: 'pulse', dql: V.cloudPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'clouds', better: 'none' } },
  { key: 'cloud.services', section: 'pulse', dql: V.cloudPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'services', better: 'none' } },
  { key: 'cloud.metrics', section: 'pulse', dql: V.cloudPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'metrics', better: 'none' } },
  { key: 'cloud.series', section: 'pulse', dql: V.cloudPulse.dql, visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'series', better: 'none' } },
  { key: 'cloud.oneAgentHosts', section: 'pulse', queryId: 'cloud.hosts', tail: ['| summarize hosts = sum(hosts)'], visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'hosts', better: 'none' } },
  { key: 'cloud.resources', section: 'pulse', queryId: 'cloud.services', tail: ['| summarize resources = sum(resources)'], visualization: 'singleValue', w: 4, h: 2, singleValue: { field: 'resources', better: 'none' } },
  { key: 'cloud.catalog', section: 'discovery', dql: V.cloudCatalog.dql, visualization: 'table', w: 12, h: 7 },
  { key: 'cloud.hostsByCloud', section: 'discovery', queryId: 'cloud.hosts', tail: ['| fields cloudType, hosts'], visualization: 'donutChart', w: 12, h: 7 },
  { key: 'cloud.compute', section: 'compute', dql: V.cloudCompute.dql, visualization: 'lineChart', w: 12, h: 5, lines: [lowerLine('cpu', REVIEW_LINES.peak, 'pct', 'line')] },
  { key: 'cloud.oneAgent', section: 'compute', dql: V.cloudOneAgent.dql, visualization: 'table', w: 12, h: 5, lines: [lowerLine('peakCpu', REVIEW_LINES.peak, 'pct')] },
  { key: 'cloud.managed', section: 'managed', dql: V.cloudManaged.dql, visualization: 'table', w: 24, h: 7 },
  { key: 'cloud.mapped', section: 'mapped', queryId: 'cloud.services', visualization: 'table', w: 24, h: 6 },
];

export const SPECIALTY_BLUEPRINTS: Readonly<Record<SpecialtyId, DashboardBlueprint>> = {
  overview: {
    id: 'overview',
    sections: ['slos', 'pulse', 'health', 'services', 'estate', 'kubernetes', 'logs', 'security'],
    tiles: OVERVIEW_TILES,
    sectionEvidence: { kubernetes: 'kubernetes' },
    goals: false,
    sloSection: 'slos',
    banner: BANNER.overview,
    icons: { slos: 'ServiceLevelObjectivesIcon', pulse: 'HeartIcon', health: 'HexagonIcon', services: 'ServicesIcon', estate: 'HostsIcon', kubernetes: 'ContainerIcon', logs: 'LogsIcon', security: 'SecurityHighIcon' },
  },
  sre: {
    id: 'sre',
    sections: ['pulse', 'health', 'problems', 'rca', 'services', 'logs', 'automation'],
    tiles: SRE_TILES,
    sectionEvidence: { automation: 'automation' },
    goals: false,
    banner: BANNER.sre,
    icons: { pulse: 'HeartIcon', health: 'HexagonIcon', problems: 'WarningIcon', rca: 'AiIcon', services: 'ServicesIcon', logs: 'LogsIcon', automation: 'WorkflowsIcon' },
  },
  infra: {
    id: 'infra',
    sections: ['inventory', 'estate', 'saturation', 'network', 'kubernetes', 'problems', 'data'],
    tiles: INFRA_TILES,
    sectionEvidence: { kubernetes: 'kubernetes' },
    goals: false,
    banner: BANNER.infra,
    // eslint-disable-next-line noSecrets/no-secrets -- a Strato icon's name
    icons: { inventory: 'InfrastructureObservabilitySignetIcon', estate: 'HostsIcon', saturation: 'BandChartIcon', network: 'NetworkIcon', kubernetes: 'ContainerIcon', problems: 'WarningIcon', data: 'DatabaseIcon' },
  },
  experience: {
    id: 'experience',
    sections: ['slos', 'pulse', 'audience', 'health', 'journeys', 'synthetic', 'business', 'backend'],
    tiles: EXPERIENCE_TILES,
    sectionEvidence: { pulse: 'experience', audience: 'experience', health: 'experience', journeys: 'experience', synthetic: 'synthetic' },
    goals: false,
    // 3.7.3: the main availability and performance SLOs (the overview keeps them all).
    sloSection: 'slos',
    sloKinds: ['availability', 'performance'],
    banner: BANNER.experience,
    icons: { slos: 'ServiceLevelObjectivesIcon', pulse: 'HeartIcon', audience: 'UserSessionsIcon', health: 'HeartIcon', journeys: 'FlowIcon', synthetic: 'SyntheticMonitoringSignetIcon', business: 'BusinessAnalyticsSignetIcon', backend: 'ServicesIcon' },
  },
  // 3.7.1: no evidence gate — the posture shows what the platform reports, zero included (3.6.7's gate left it empty).
  security: {
    id: 'security',
    sections: ['posture', 'distribution', 'queue', 'context', 'technology'],
    tiles: SECURITY_TILES,
    sectionEvidence: {},
    goals: false,
    banner: BANNER.security,
    icons: { posture: 'SecurityHighIcon', distribution: 'DonutChartIcon', queue: 'WarningIcon', context: 'HostsIcon', technology: 'TechnologiesIcon' },
  },
  logs: {
    id: 'logs',
    sections: ['volume', 'status', 'patterns', 'sources', 'retention'],
    tiles: LOGS_TILES,
    sectionEvidence: {},
    goals: false,
    banner: BANNER.logs,
    icons: { volume: 'BarChartIcon', status: 'LogsIcon', patterns: 'MagnifyingGlassIcon', sources: 'DataTableIcon', retention: 'DatabaseIcon' },
    timeframe: LOG_WINDOW,
  },
  kubernetes: {
    id: 'kubernetes',
    sections: ['pulse', 'usage', 'network', 'stability'],
    tiles: KUBERNETES_TILES,
    sectionEvidence: { pulse: 'kubernetes', usage: 'kubernetes', network: 'kubernetes', stability: 'kubernetes' },
    goals: false,
    banner: BANNER.kubernetes,
    icons: { pulse: 'HeartIcon', usage: 'ContainerIcon', network: 'NetworkIcon', stability: 'WarningIcon' },
    timeframe: { from: 'now()-2h', to: 'now()' },
  },
  database: {
    id: 'database',
    sections: ['byCalls', 'health', 'traffic', 'latency', 'failures', 'consumers'],
    tiles: DATABASE_TILES,
    sectionEvidence: {},
    goals: false,
    banner: BANNER.database,
    icons: { byCalls: 'ServicesIcon', health: 'DatabaseIcon', traffic: 'BarChartIcon', latency: 'StopwatchIcon', failures: 'WarningIcon', consumers: 'FlowIcon' },
  },
  // 3.8.5: the AIOps command center and capacity & efficiency.
  aiops: {
    id: 'aiops',
    sections: ['pulse', 'now', 'behaviour', 'noise', 'impact'],
    tiles: AIOPS_TILES,
    sectionEvidence: {},
    goals: false,
    banner: BANNER.aiops,
    icons: { pulse: 'HeartIcon', now: 'WarningIcon', behaviour: 'StopwatchIcon', noise: 'FilterIcon', impact: 'AiIcon' },
  },
  // 3.8.6: Cloud took the card of "Capacity and efficiency" (kept below for the PoCs that created it).
  cloud: {
    id: 'cloud',
    sections: ['pulse', 'discovery', 'compute', 'managed', 'mapped'],
    tiles: CLOUD_TILES,
    sectionEvidence: {},
    goals: false,
    banner: BANNER.cloud,
    icons: { pulse: 'HeartIcon', discovery: 'ServicesIcon', compute: 'HostsIcon', managed: 'FlowIcon', mapped: 'BarChartGroupedIcon' },
  },
  capacity: {
    id: 'capacity',
    sections: ['pulse', 'reclaim', 'risk', 'trend', 'kubernetes'],
    tiles: CAPACITY_TILES,
    sectionEvidence: { kubernetes: 'kubernetes' },
    goals: false,
    banner: BANNER.capacity,
    icons: { pulse: 'HeartIcon', reclaim: 'HostsIcon', risk: 'WarningIcon', trend: 'BandChartIcon', kubernetes: 'ContainerIcon' },
  },
};
