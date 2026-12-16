/**
 * 3.9.17: the Smartscape twins of the dashboard queries written for the classic entity model — `VALIDATED_DQL`
 * (`blueprints.ts`) and the PoC dashboard's `DQL` (`pocDashboard.ts`). A dashboard the PoC Builder creates on an
 * environment with only Smartscape carries these texts; everywhere else, the classic ones. Each returns the same fields
 * under the same names as its classic query and was run side by side with it on an environment that has both models.
 *
 * Three classic queries have no twin, because Smartscape has nothing that answers them:
 * - `dbHealth`: Smartscape has no node for a database the services call (no database service), so no problem names it.
 *   Only cloud-managed databases are nodes (e.g. `AWS_RDS_DBINSTANCE`, named on the metric as
 *   `dt.smartscape.aws_rds_dbinstance` for loandb on the validation environment) — a partial path, not taken here.
 * - `dbLatencyTop`, `dbLatencyTrend`: the p90 of a database's calls. The database metric
 *   (`dt.service.database.query.response_time`) answers no percentile on the validation environment.
 *
 * The databases (`db*`) come from the calling services' database metrics (`dt.service.database.query.*`, by `db.system`
 * and `db.namespace`), not from database services: Smartscape SERVICE has none.
 */
export interface DashboardTwin {
  dql: string;
  validation: { validatedOn: string; window: string; records: number; scannedBytes: number | null; notes: string };
}

const ON = '2026-12-15';

/** A host's cloud in the classic `cloudType` words (aws → EC2, azure → AZURE, gcp → GOOGLE_CLOUD_PLATFORM, else as read). */
const CLOUD_TYPE =
  'if(cloud.provider == "aws", "EC2", else: if(cloud.provider == "azure", "AZURE", else: if(cloud.provider == "gcp", "GOOGLE_CLOUD_PLATFORM", else: upper(cloud.provider))))';

/** The monitoring mode of each host, from the OneAgent that monitors it (`ONEAGENT -monitors-> HOST`). */
const HOST_MODE_LOOKUP =
  '| lookup [ smartscapeNodes ONEAGENT | traverse monitors, HOST, fieldsKeep: {dt.agent.monitoring_mode} | fields hid = toString(id), monitoringMode = dt.traverse.history[0][dt.agent.monitoring_mode] ], sourceField: hid, lookupField: hid, fields: {monitoringMode}';

/** The active problems, one row per affected Smartscape entity, with the classic severity order. */
const ACTIVE_PROBLEMS = [
  '| lookup [',
  '    fetch dt.davis.problems',
  '    | filter event.status == "ACTIVE" and not dt.davis.is_duplicate',
  '    | expand smartscape.affected_entities',
  '    | fieldsAdd affected = toString(smartscape.affected_entities[id])',
  '    | fieldsAdd severity = if(event.category == "AVAILABILITY", 1, else: if(event.category == "ERROR", 2, else: if(event.category == "SLOWDOWN", 3, else: 4)))',
  '    | sort severity asc',
  '  ], sourceField: sid, lookupField: affected, fields: {event.category, severity}',
];

/** The technology families Smartscape PROCESS nodes carry on the validation environment (the key set varies per environment). */
const TECH_FAMILIES = ['os', 'java', 'dotnet', 'nodejs', 'python', 'webserver', 'go'];

/** A database: its name (`db.namespace`, else the system) from the calling services' database metrics. */
const DATABASE = 'database = coalesce(db.namespace, db.system)';

/**
 * Left out on purpose (3.9.17): `dbPulse`, `dbCallsTop`, `dbCallsTrend`, `dbFailuresTop`, `dbFailuresTrend` and `dbTable`.
 * On Smartscape a database is read from `dt.service.database.query.*`, which counts each query as every calling service
 * reports it — on the lab one database read 7,203 calls against the classic 2,401 (its caller reported every query under
 * three spellings of its address) and another about 1.5 times its classic count. A count that can be three times the
 * truth is not drawn; the failure share and the mean time agree, but these tiles show the counts beside them. `dbHealth`,
 * `dbLatencyTop` and `dbLatencyTrend` have no Smartscape form at all (a database is no node; the metric answers no
 * percentile). On a Smartscape-only environment those tiles are not drawn.
 */
export const VALIDATED_DQL_SMARTSCAPE: Readonly<Record<string, DashboardTwin>> = {
  cpuTop: {
    dql: [
      'timeseries cpu = avg(dt.host.cpu.usage), by: {dt.smartscape.host, host.name}, interval: 1h',
      '| filter isNotNull(dt.smartscape.host) or isNotNull(host.name)',
      '| fieldsAdd host = coalesce(getNodeName(dt.smartscape.host), host.name), peak = arrayMax(cpu)',
      '| sort peak desc',
      '| limit 10',
      '| fields timeframe, interval, host, cpu',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 10,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 10 → 10 rows; every CPU series identical; only host differs. Host names are the Smartscape node names: Azure and Google Cloud hosts without their domain suffix, and a host renamed in the classic model under its detected name (8 of 25 hosts read differently). One lab host sends its metrics without dt.smartscape.host (the only one on OneAgent 1.325, the others run 1.333 or 1.351 — a correlation, not a measured cause); grouping also by host.name keeps it, named from host.name.',
    },
  },
  memoryTop: {
    dql: [
      'timeseries memory = avg(dt.host.memory.usage), by: {dt.smartscape.host, host.name}, interval: 1h',
      '| filter isNotNull(dt.smartscape.host) or isNotNull(host.name)',
      '| fieldsAdd host = coalesce(getNodeName(dt.smartscape.host), host.name), peak = arrayMax(memory)',
      '| sort peak desc',
      '| limit 10',
      '| fields timeframe, interval, host, memory',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 10,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 10 → 10 rows; every memory series identical; only host differs. Host names are the Smartscape node names: Azure and Google Cloud hosts without their domain suffix, and a host renamed in the classic model under its detected name (8 of 25 hosts read differently). One lab host sends its metrics without dt.smartscape.host (the only one on OneAgent 1.325, the others run 1.333 or 1.351 — a correlation, not a measured cause); grouping also by host.name keeps it, named from host.name.',
    },
  },
  diskTop: {
    dql: [
      'timeseries used = max(dt.host.disk.used.percent), by: {dt.smartscape.host, host.name}, interval: 1h',
      '| filter isNotNull(dt.smartscape.host) or isNotNull(host.name)',
      '| fieldsAdd host = coalesce(getNodeName(dt.smartscape.host), host.name), peak = arrayMax(used)',
      '| sort peak desc',
      '| limit 10',
      '| fields timeframe, interval, host, used',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 10,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 10 → 10 rows; every disk series identical; only host differs. Host names are the Smartscape node names: Azure and Google Cloud hosts without their domain suffix, and a host renamed in the classic model under its detected name (8 of 25 hosts read differently). One lab host sends its metrics without dt.smartscape.host (the only one on OneAgent 1.325, the others run 1.333 or 1.351 — a correlation, not a measured cause); grouping also by host.name keeps it, named from host.name.',
    },
  },
  browserAvailability: {
    dql: [
      'timeseries availability = avg(dt.synthetic.browser.availability), by: {dt.smartscape.browser_monitor}, interval: 1h',
      '| filter isNotNull(dt.smartscape.browser_monitor)',
      '| fieldsAdd monitor = getNodeName(dt.smartscape.browser_monitor), avgAvailability = round(arrayAvg(availability), decimals: 1)',
      '| fields monitor, avgAvailability',
      '| sort avgAvailability asc',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 10,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 10 → 10 rows, same: monitor names and availability identical (dt.smartscape.browser_monitor).',
    },
  },
  httpAvailability: {
    dql: [
      'timeseries availability = avg(dt.synthetic.http.availability), by: {dt.smartscape.http_monitor}, interval: 1h',
      '| filter isNotNull(dt.smartscape.http_monitor)',
      '| fieldsAdd monitor = getNodeName(dt.smartscape.http_monitor), avgAvailability = round(arrayAvg(availability), decimals: 1)',
      '| fields monitor, avgAvailability',
      '| sort avgAvailability asc',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 10,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 10 → 10 rows, same: monitor names and availability identical (dt.smartscape.http_monitor).',
    },
  },
  serviceHealth: {
    dql: [
      'smartscapeNodes SERVICE',
      '| fieldsAdd sid = toString(id), entity.name = name',
      ...ACTIVE_PROBLEMS,
      '| fieldsAdd status = coalesce(event.category, "OK"), severity = coalesce(severity, 10)',
      '| sort severity asc, entity.name asc',
      '| limit 300',
      '| fields entity.name, status',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 37,
      scannedBytes: 25585649,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 38 → 37 services, all OK in both (no active problem touched a service or host in 7 days on the lab, in either model). The join was proven on HTTP_MONITOR with the same lookup: 6 AVAILABILITY + 4 OK in both models. Missing: one classic WEB_SERVICE with no SERVICE node. Smartscape SERVICE has no database, external or queue listener services. Reads the active problems; scannedBytes is from the HTTP_MONITOR proof over the same 2 h, approximate.',
    },
  },
  hostHealth: {
    dql: [
      'smartscapeNodes HOST',
      '| fieldsAdd sid = toString(id), entity.name = name',
      ...ACTIVE_PROBLEMS,
      '| fieldsAdd status = coalesce(event.category, "OK"), severity = coalesce(severity, 10)',
      '| sort severity asc, entity.name asc',
      '| limit 300',
      '| fields entity.name, status',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 25,
      scannedBytes: 25585649,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 73 → 25 hosts, all OK in both: Smartscape HOST holds 25 hosts; the 48 other classic hosts are Kubernetes pod hosts (paasVendorType KUBERNETES, a OneAgent installer version recorded) that have no HOST node and send no host metric series. Same lookup as serviceHealth, proven on HTTP_MONITOR; scannedBytes approximate, as there. Host names are the Smartscape node names: Azure and Google Cloud hosts without their domain suffix, and a host renamed in the classic model under its detected name (8 of 25 hosts read differently).',
    },
  },
  serviceThroughput: {
    dql: [
      'timeseries requests = sum(dt.service.request.count), by: {dt.smartscape.service}',
      '| filter isNotNull(dt.smartscape.service)',
      '| fieldsAdd name = getNodeName(dt.smartscape.service)',
      '| sort arraySum(requests) desc',
      '| limit 10',
      '| fields timeframe, interval, name, requests',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 10,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 10 → 10 rows; the same series for the same services. One classic WEB_SERVICE ("/services/ConfigurationService/ on port 8091") reports metrics without dt.smartscape.service and has no SERVICE node, so the 11th service enters.',
    },
  },
  serviceFailureRate: {
    dql: [
      'timeseries {failures = sum(dt.service.request.failure_count, default: 0), requests = sum(dt.service.request.count, default: 0)}, by: {dt.smartscape.service}',
      '| filter isNotNull(dt.smartscape.service)',
      '| fieldsAdd failurePct = 100.0 * failures[] / requests[], name = getNodeName(dt.smartscape.service)',
      '| sort arraySum(failures) desc',
      '| limit 10',
      '| fields timeframe, interval, name, failurePct',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 10,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 10 → 10 rows, same: names and failure-rate series identical.',
    },
  },
  processCpu: {
    dql: [
      'timeseries cpu = avg(dt.process.cpu.usage), by: {dt.smartscape.process}',
      '| filter isNotNull(dt.smartscape.process)',
      '| fieldsAdd name = getNodeName(dt.smartscape.process)',
      '| sort arrayAvg(cpu) desc',
      '| limit 10',
      '| fields timeframe, interval, name, cpu',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 10,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 10 → 10 rows; CPU identical for the same processes. Smartscape names a process without the classic "(pod name)" suffix ("easyTradeManager.dll manager-*"), so two processes may read alike. The 16 processes whose series carry no dt.smartscape.process are all on the one host whose metrics carry no Smartscape dimension (OneAgent 1.325); "hercules" (6.4 %) is one of them and is left out.',
    },
  },
  hostInventory: {
    dql: [
      'smartscapeNodes HOST',
      '| fieldsAdd hid = toString(id)',
      HOST_MODE_LOOKUP,
      `| fieldsAdd osType = if(startsWith(os.type, "OS_TYPE_"), substring(os.type, from: 8), else: os.type), cloudType = ${CLOUD_TYPE}`,
      '| fieldsAdd memoryGB = round(toDouble(memory) / 1073741824, decimals: 1)',
      '| fields host = name, osType, osVersion = os.version, cpuCores = toLong(cores), memoryGB, monitoringMode, cloudType',
      '| sort host asc',
      '| limit 200',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 25,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 73 → 25 hosts: the 48 other classic hosts are Kubernetes pod hosts (paasVendorType KUBERNETES, a OneAgent installer version recorded) that have no HOST node and send no host metric series. For the 25: cores = cpuCores and memory = memoryTotal on every host; osType from os.type without "OS_TYPE_"; cloudType mapped aws → EC2, azure → AZURE, gcp → GOOGLE_CLOUD_PLATFORM (1:1 on the 18 cloud hosts; another provider passes through upper-cased); monitoringMode from the ONEAGENT that monitors the host (ONEAGENT -monitors-> HOST). Differs: the 6 PaaS hosts (4 Kubernetes pods, an ECS Fargate task, an ECS service) read FULL_STACK where classic had no mode, and the 2 ECS hosts have no cloud.provider (classic EC2). Host names are the Smartscape node names: Azure and Google Cloud hosts without their domain suffix, and a host renamed in the classic model under its detected name (8 of 25 hosts read differently).',
    },
  },
  monitoringTypes: {
    dql: [
      'smartscapeNodes HOST',
      '| fieldsAdd hid = toString(id)',
      HOST_MODE_LOOKUP,
      '| summarize hosts = count(), by: {mode = monitoringMode}',
      '| sort hosts desc',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 2,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: classic KUBERNETES_POD 52, FULL_STACK 15, INFRASTRUCTURE 4, CLOUD_INTEGRATION 2 → FULL_STACK 21, INFRASTRUCTURE 4. Smartscape knows only the OneAgent mode (dt.agent.monitoring_mode on ONEAGENT -monitors-> HOST); the classic categories built from paasVendorType, cloudType and isMonitoringCandidate have no Smartscape field, and the 6 PaaS hosts read FULL_STACK.',
    },
  },
  cpuTable: {
    dql: [
      'timeseries usage = avg(dt.host.cpu.usage), by: {dt.smartscape.host, host.name}',
      '| filter isNotNull(dt.smartscape.host) or isNotNull(host.name)',
      '| fieldsAdd usage = round(arrayAvg(usage), decimals: 1), host = coalesce(getNodeName(dt.smartscape.host), host.name)',
      '| sort usage desc',
      '| limit 20',
      '| fields host, usage',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 20,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 20 → 20 rows; every usage identical; only host differs. Host names are the Smartscape node names: Azure and Google Cloud hosts without their domain suffix, and a host renamed in the classic model under its detected name (8 of 25 hosts read differently). One lab host sends its metrics without dt.smartscape.host (the only one on OneAgent 1.325, the others run 1.333 or 1.351 — a correlation, not a measured cause); grouping also by host.name keeps it, named from host.name.',
    },
  },
  memoryTable: {
    dql: [
      'timeseries usage = avg(dt.host.memory.usage), by: {dt.smartscape.host, host.name}',
      '| filter isNotNull(dt.smartscape.host) or isNotNull(host.name)',
      '| fieldsAdd usage = round(arrayAvg(usage), decimals: 1), host = coalesce(getNodeName(dt.smartscape.host), host.name)',
      '| sort usage desc',
      '| limit 20',
      '| fields host, usage',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 20,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 20 → 20 rows; every usage identical; only host differs. Host names are the Smartscape node names: Azure and Google Cloud hosts without their domain suffix, and a host renamed in the classic model under its detected name (8 of 25 hosts read differently). One lab host sends its metrics without dt.smartscape.host (the only one on OneAgent 1.325, the others run 1.333 or 1.351 — a correlation, not a measured cause); grouping also by host.name keeps it, named from host.name.',
    },
  },
  diskTable: {
    dql: [
      'timeseries percent = avg(dt.host.disk.used.percent), by: {dt.smartscape.disk, dt.smartscape.host}',
      '| filter isNotNull(dt.smartscape.disk) and isNotNull(dt.smartscape.host)',
      '| fieldsAdd percent = round(arrayAvg(percent), decimals: 1), host = getNodeName(dt.smartscape.host), disk = getNodeName(dt.smartscape.disk)',
      '| sort percent desc',
      '| limit 30',
      '| fields host, disk, percent',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 30,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 30 → 30 rows; the same percent disk by disk where both name the disk. Smartscape has no DISK node for the disks of the 6 PaaS hosts (Kubernetes pods, ECS tasks): their series carry no dt.smartscape.disk and no other disk name, so they are left out, as are the disks of the host whose metrics carry no Smartscape dimension. Host names are the Smartscape node names: Azure and Google Cloud hosts without their domain suffix, and a host renamed in the classic model under its detected name (8 of 25 hosts read differently).',
    },
  },
  networkTable: {
    dql: [
      'timeseries {rx = sum(dt.host.net.nic.bytes_rx), tx = sum(dt.host.net.nic.bytes_tx)}, by: {dt.smartscape.host, host.name}',
      '| filter isNotNull(dt.smartscape.host) or isNotNull(host.name)',
      '| fieldsAdd rxMbps = round(arrayAvg(rx) * 8 / 1000000, decimals: 2), txMbps = round(arrayAvg(tx) * 8 / 1000000, decimals: 2), host = coalesce(getNodeName(dt.smartscape.host), host.name)',
      '| sort rxMbps desc',
      '| limit 20',
      '| fields host, rxMbps, txMbps',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 20,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 20 → 20 rows; rx and tx identical host by host; only host differs. Host names are the Smartscape node names: Azure and Google Cloud hosts without their domain suffix, and a host renamed in the classic model under its detected name (8 of 25 hosts read differently). One lab host sends its metrics without dt.smartscape.host (the only one on OneAgent 1.325, the others run 1.333 or 1.351 — a correlation, not a measured cause); grouping also by host.name keeps it, named from host.name.',
    },
  },
  techVersions: {
    dql: [
      'smartscapeNodes PROCESS',
      `| fieldsAdd techs = arrayConcat(${TECH_FAMILIES.map((family) => `process.software_technologies.${family}`).join(', ')})`,
      '| expand techs',
      '| fieldsAdd technology = techs[type], version = if(techs[version] == "", null, else: techs[version])',
      '| filter isNotNull(technology)',
      '| summarize processGroups = countDistinct(dt.process_group.id), by: {technology, version}',
      '| sort processGroups desc',
      '| limit 20',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 20,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 20 → 20 rows. Process groups are dt.process_group.id on PROCESS; technologies come from process.software_technologies.<family> for the families seen on the lab (os, java, dotnet, nodejs, python, webserver, go — a family not listed is missed). Differs: no KUBERNETES type in Smartscape (59 groups in classic); a missing version is null (classic printed "null"); per type a few groups apart (GO 135 vs 132, JAVA without version 38 vs 20).',
    },
  },
  dbCount: {
    dql: [
      'timeseries calls = sum(dt.service.database.query.count, scalar: true), by: {db.system, db.namespace}',
      '| summarize databases = count(), vendors = countDistinct(db.system)',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 1,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-06 12:00–14:00 UTC (the last days the lab still had classic database services; since 2026-12-09 the classic read is empty): databases 6 → 2, vendors 4 → 2: classic counted every database-service entity of the window (two per database here, plus "<unavailable>" and "<default>"), the twin counts the db.system + db.namespace pairs with calls in the window. Vendors are db.system ("mssql", "postgresql"), not the classic "SQL Server" / "PostgreSQL".',
    },
  },
  dbCallers: {
    dql: [
      'timeseries calls = sum(dt.service.database.query.count, scalar: true), by: {db.system, db.namespace, dt.smartscape.service}',
      '| filter isNotNull(dt.smartscape.service)',
      `| fieldsAdd ${DATABASE}, vendor = db.system, caller = getNodeName(dt.smartscape.service)`,
      '| summarize callers = countDistinct(dt.smartscape.service), names = collectDistinct(caller), by: {database, vendor}',
      '| fieldsAdd callingServices = arrayToString(arraySlice(names, from: 0, to: 5), delimiter: ", ")',
      '| fields database, vendor, callers, callingServices',
      '| sort callers desc',
      '| limit 20',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 2,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-06 12:00–14:00 UTC (the last days the lab still had classic database services; since 2026-12-09 the classic read is empty): 3 → 2 rows: TradeManagement 9 → 8 callers (classic also counted credit-card-order-service-*, a relationship without calls in the window), loandb 1 → 1. Callers are the services that reported queries in the window (dt.smartscape.service on the metric), named as SERVICE nodes ("tier5-loan-finalizer (LoanFinalizer)"); classic read called_by relationships. vendor is db.system.',
    },
  },
  logContextShare: {
    dql: [
      'fetch logs, samplingRatio: 100',
      '| summarize sampled = count(), errors = countIf(status == "ERROR"), warnings = countIf(status == "WARN"), noLevel = countIf(status == "NONE"), withTrace = countIf(isNotNull(trace_id)), withService = countIf(isNotNull(dt.smartscape.service))',
      '| fieldsAdd errorPct = round(100.0 * errors / sampled, decimals: 2), warnPct = round(100.0 * warnings / sampled, decimals: 2), noLevelPct = round(100.0 * noLevel / sampled, decimals: 1), withTracePct = round(100.0 * withTrace / sampled, decimals: 1), withServicePct = round(100.0 * withService / sampled, decimals: 1)',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 1,
      scannedBytes: 69965370,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 1 → 1 row, every figure identical (72,028 sampled, 343 with a service, 0.5 %): logs carry dt.smartscape.service exactly where they carry the classic service. Each side read 69,965,370 bytes.',
    },
  },
  cloudOneAgent: {
    dql: [
      'timeseries { cpu = avg(dt.host.cpu.usage), mem = avg(dt.host.memory.usage) }, by: {dt.smartscape.host}, interval: 1h',
      '| filter isNotNull(dt.smartscape.host)',
      '| fieldsAdd hid = toString(dt.smartscape.host)',
      `| lookup [ smartscapeNodes HOST | filter isNotNull(cloud.provider) | fields hid = toString(id), cloudType = ${CLOUD_TYPE} ], sourceField: hid, lookupField: hid, fields: {cloudType}`,
      '| filter isNotNull(cloudType)',
      '| fieldsAdd meanCpu = arrayAvg(cpu), peakCpu = arrayMax(cpu), meanMem = arrayAvg(mem)',
      '| summarize hosts = count(), meanCpu = round(avg(meanCpu), decimals: 1), peakCpu = round(max(peakCpu), decimals: 1), meanMemory = round(avg(meanMem), decimals: 1), by: {cloudType}',
      '| sort hosts desc',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 3,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 3 → 3 clouds; AZURE 4 and GOOGLE_CLOUD_PLATFORM 3 identical, EC2 14 → 11: the two ECS hosts (a Fargate task, an ECS service) have no cloud.provider on Smartscape HOST, and one host sends its metrics without dt.smartscape.host (the only one on OneAgent 1.325 — a correlation) so it cannot be joined. Cloud words mapped aws → EC2, azure → AZURE, gcp → GOOGLE_CLOUD_PLATFORM (1:1 on the 18 cloud hosts).',
    },
  },
  capReclaim: {
    dql: [
      'timeseries { cpuMax = max(dt.host.cpu.usage), memMax = max(dt.host.memory.usage) }, by: {dt.smartscape.host}, interval: 1h',
      '| filter isNotNull(dt.smartscape.host)',
      '| fieldsAdd peakCpu = round(arrayMax(cpuMax), decimals: 1), peakMem = round(arrayMax(memMax), decimals: 1), hid = toString(dt.smartscape.host)',
      '| lookup [ smartscapeNodes HOST | fields hid = toString(id), name, cores = toLong(cores), memBytes = toLong(memory) ], sourceField: hid, lookupField: hid, fields: {name, cores, memBytes}',
      '| filter isNotNull(memBytes) and memBytes > 0 and peakCpu < 20 and peakMem < 20',
      '| fieldsAdd memGiB = round(memBytes / 1073741824.0, decimals: 1), idleMemGiB = round(memBytes * (100.0 - peakMem) / 100.0 / 1073741824.0, decimals: 1)',
      '| fields name, cores, memGiB, peakCpu, peakMem, idleMemGiB',
      '| sort idleMemGiB desc',
      '| limit 20',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 12,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 13 → 12 rows; cores, memory and peaks identical host by host. Host names are the Smartscape node names: Azure and Google Cloud hosts without their domain suffix, and a host renamed in the classic model under its detected name (8 of 25 hosts read differently). One lab host sends its metrics without dt.smartscape.host (the only one on OneAgent 1.325 — a correlation, not a measured cause), so its row cannot be joined to its HOST node and is left out.',
    },
  },
  capAtRisk: {
    dql: [
      'timeseries { cpuMax = max(dt.host.cpu.usage), memMax = max(dt.host.memory.usage) }, by: {dt.smartscape.host, host.name}, interval: 1h',
      '| filter isNotNull(dt.smartscape.host) or isNotNull(host.name)',
      '| fieldsAdd peakCpu = round(arrayMax(cpuMax), decimals: 1), peakMem = round(arrayMax(memMax), decimals: 1), name = coalesce(getNodeName(dt.smartscape.host), host.name)',
      '| filter peakCpu >= 80 or peakMem >= 80',
      '| fields name, peakCpu, peakMem',
      '| sort peakCpu desc',
      '| limit 20',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 1,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 1 → 1 row, same (name, peak CPU and memory identical). One lab host sends its metrics without dt.smartscape.host (the only one on OneAgent 1.325, the others run 1.333 or 1.351 — a correlation, not a measured cause); grouping also by host.name keeps it, named from host.name.',
    },
  },
  capDiskGrowth: {
    dql: [
      'timeseries used = avg(dt.host.disk.used.percent), by: {dt.smartscape.host, dt.smartscape.disk}, interval: 1h',
      '| filter isNotNull(dt.smartscape.host) and isNotNull(dt.smartscape.disk)',
      '| fieldsAdd disk = getNodeName(dt.smartscape.disk), host = getNodeName(dt.smartscape.host)',
      '| filter not(contains(disk, "/var/lib/docker")) and not(contains(disk, "containerd")) and not(contains(disk, "kubelet")) and not(contains(disk, "/snap/")) and not(contains(disk, "/managed-agents/"))',
      '| fieldsAdd firstPct = arrayFirst(used), lastPct = arrayLast(used)',
      '| fieldsAdd growthPts = round(lastPct - firstPct, decimals: 1), lastPct = round(lastPct, decimals: 1)',
      '| filter isNotNull(growthPts) and growthPts > 0',
      '| fields host, disk, lastPct, growthPts',
      '| sort growthPts desc',
      '| limit 10',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '7 d',
      records: 10,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models). 2 h on 2026-12-15: 4 → 0 — the four classic rows were "/" and "/etc/hosts" of two Kubernetes pod hosts, which have no DISK node (no dt.smartscape.disk on their series), and no real disk grew by 0.1 point in 2 h. 7 d (2026-12-08 → 12-15): 10 → 10 with the same growth on every real host disk ("/" of a lab host +3.7 points to 84.4 %); the pod-host disks are left out. Host names are the Smartscape node names: Azure and Google Cloud hosts without their domain suffix, and a host renamed in the classic model under its detected name (8 of 25 hosts read differently).',
    },
  },
  // The problem reads (3.9.17): on a Smartscape-only environment a problem's classic entity fields are null on every
  // problem (no error, only empty), and it names its root cause in `root_cause.smartscape_entity` and its affected
  // entities in `smartscape.affected_entities` (see `queries/smartscape/problems.ts`).
  aiopsKpis: {
    dql: [
      'fetch dt.davis.problems',
      '| filter isNull(dt.davis.is_duplicate) or not(dt.davis.is_duplicate)',
      '| dedup event.id, sort: {timestamp desc}',
      '| summarize problems = count(), open = countIf(event.status == "ACTIVE"), closed = countIf(event.status == "CLOSED"),',
      '    withRca = countIf(isNotNull(root_cause.smartscape_entity[id])),',
      '    mttrNs = avg(if(event.status == "CLOSED", toDouble(resolved_problem_duration)))',
      '| fieldsAdd mttrMin = round(mttrNs / 60000000000.0, decimals: 1), rcaPct = round(100.0 * withRca / problems, decimals: 1)',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '1 h',
      records: 1,
      scannedBytes: 32619775,
      notes:
        'Side by side with the classic read on the lab (both models), 1 h on 2026-12-15: 1 → 1 row; problems, open, closed and the MTTR equal; withRca and rcaPct differ: over 15:14–17:14Z the same day the root causes on the lab differed only where the classic one was a web application or an OpenTelemetry host (no root_cause.smartscape_entity there), the service root causes identical. Alone on a Smartscape-only tenant (2026-12-15, 7 days), where the classic read counts no root cause: the twin counts the problems with a root cause.',
    },
  },
  aiopsOpenList: {
    dql: [
      'fetch dt.davis.problems',
      '| filter isNull(dt.davis.is_duplicate) or not(dt.davis.is_duplicate)',
      '| dedup event.id, sort: {timestamp desc}',
      '| filter event.status == "ACTIVE"',
      '| fieldsAdd reach = arraySize(smartscape.affected_entities), openHours = round(toDouble(now() - event.start) / 3600000000000.0, decimals: 1)',
      '| fields display_id, event.name, event.category, rootCause = coalesce(root_cause.smartscape_entity[name], toString(root_cause.smartscape_entity[id])), reach, openHours',
      '| sort openHours desc',
      '| limit 20',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '1 h',
      records: 20,
      scannedBytes: 32619775,
      notes:
        'Side by side with the classic read on the lab (both models), 1 h on 2026-12-15: 20 → 20 rows; display_id, event.name, event.category and openHours equal. The classic column root_cause_entity_name is rootCause here (a twin does not write a classic field name): the Smartscape root cause, its id when it has no name. reach differs on some rows, not inspected one by one to keep the scan low; measured on the lab over 6 h, 5 of 298 problems have no Smartscape affected entity (their classic one was a web application, the environment or an OpenTelemetry host). Alone on a Smartscape-only tenant (2026-12-15, 7 d): it parsed and ran; the same expressions answer in the catalog twins (rca.top).',
    },
  },
  // 3.9.19: the root-cause trend of the SRE and AIOps dashboards, on the dashboard's own window (`blueprints.ts`).
  rcaTrend: {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| makeTimeseries {opened = count(), rootCaused = countIf(isNotNull(root_cause.smartscape_entity[id]))}, time: event.start, interval: 1d',
    ].join('\n'),
    validation: {
      validatedOn: '2026-12-16',
      window: '3 d (past)',
      records: 1,
      scannedBytes: 147_974_682,
      notes:
        'Side by side with the classic read on the lab (both models), over the past window 2026-12-08 to 2026-12-11: one record of 3 days, opened equal ' +
        '(890 / 805 / 433); rootCaused 5 / 20 / 9 against the classic 7 / 20 / 10 — the root causes Smartscape names, as `rca.trend`\'s twin. ' +
        'On a Smartscape-only tenant (2026-12-16, 3 d) it answered one record with the same fields.',
    },
  },
};

export const DQL_SMARTSCAPE: Readonly<Record<string, DashboardTwin>> = {
  hosts: {
    dql: ['smartscapeNodes HOST', '| summarize hosts = count()'].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 1,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 73 → 25: Smartscape HOST holds 25 hosts; the 48 other classic hosts are Kubernetes pod hosts (paasVendorType KUBERNETES, a OneAgent installer version recorded) that have no HOST node and send no host metric series.',
    },
  },
  services: {
    dql: ['smartscapeNodes SERVICE', '| summarize services = count()'].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 1,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 38 → 37: Smartscape SERVICE has no database, external or queue listener services; on the lab one classic WEB_SERVICE has no SERVICE node.',
    },
  },
  processes: {
    dql: ['smartscapeNodes PROCESS', '| summarize processes = count()'].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 1,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 543 → 545: PROCESS nodes include short-lived processes the classic model does not keep.',
    },
  },
  webApps: {
    dql: ['smartscapeNodes FRONTEND', '| filter frontend.type == "web"', '| summarize webApps = count()'].join('\n'),
    validation: {
      validatedOn: ON,
      window: '2 h',
      records: 1,
      scannedBytes: 0,
      notes:
        'Side by side with the classic read on the lab (both models), 2 h on 2026-12-15: 4 → 27: classic counts the web applications seen in the window, Smartscape every configured web FRONTEND (frontend.type "web"; the 21 mobile frontends are not counted).',
    },
  },
  problemKpis: {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| summarize total = count(), rootCaused = countIf(isNotNull(root_cause.smartscape_entity[id])),',
      '    active = countIf(event.status == "ACTIVE"), closed = countIf(event.status == "CLOSED"),',
      '    resolvedNs = sum(if(event.status == "CLOSED", resolved_problem_duration))',
      '| fieldsAdd rootCausePct = round(100.0 * rootCaused / total, decimals: 1),',
      '    mttrHours = round(toDouble(resolvedNs) / closed / 3600000000000.0, decimals: 1)',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '1 h',
      records: 1,
      scannedBytes: 32619775,
      notes:
        'Side by side with the classic read on the lab (both models), 1 h on 2026-12-15: 1 → 1 row; total, active, closed, resolvedNs and mttrHours equal; rootCaused and rootCausePct differ: over 15:14–17:14Z the same day the root causes on the lab differed only where the classic one was a web application or an OpenTelemetry host (no root_cause.smartscape_entity there), the service root causes identical. Alone on a Smartscape-only tenant (2026-12-15, 7 days), where the classic read counts no root cause: the twin counts the root-caused problems and their MTTR.',
    },
  },
  problemTimeline: {
    dql: [
      'fetch dt.davis.problems',
      '| filter not dt.davis.is_duplicate',
      '| makeTimeseries {problems = count(), rootCaused = countIf(isNotNull(root_cause.smartscape_entity[id]))}, time: event.start, interval: 6h',
    ].join('\n'),
    validation: {
      validatedOn: ON,
      window: '1 h',
      records: 1,
      scannedBytes: 32619775,
      notes:
        'Side by side with the classic read on the lab (both models), 1 h on 2026-12-15: one series row, problems equal; rootCaused differs: over 15:14–17:14Z the same day the root causes on the lab differed only where the classic one was a web application or an OpenTelemetry host (no root_cause.smartscape_entity there), the service root causes identical. Alone on a Smartscape-only tenant (2026-12-15, 7 days): the series of both counts.',
    },
  },
};

/**
 * 3.9.17: the twin of a dashboard query, by its classic text. `blueprints.ts` and `pocDashboard.ts` register their pairs
 * when they load (this module imports neither, so there is no import cycle); `buildDashboard` swaps a tile's text through
 * it when it builds for a Smartscape-only environment.
 */
const BY_TEXT = new Map<string, string>();

export function registerDashboardTwins(classic: Readonly<Record<string, string | { dql: string }>>, twins: Readonly<Record<string, DashboardTwin>>): void {
  for (const [key, value] of Object.entries(classic)) {
    const twin = twins[key];
    if (twin !== undefined) BY_TEXT.set(typeof value === 'string' ? value : value.dql, twin.dql);
  }
}

/** The Smartscape text of a dashboard query, or undefined when none was registered for it. */
export const dashboardTwinOf = (classicText: string): string | undefined => BY_TEXT.get(classicText);
