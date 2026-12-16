import { CAPACITY_THRESHOLDS } from '../../models/capacity';
import { GIB_PER_HOST_UNIT } from '../../models/licensing';
import type { SmartscapeTwin, ValidationRecord } from '../types';

/**
 * 3.9.17: the Smartscape twins of the catalog's estate reads (see `queries/smartscape/index.ts`) — the inventory, the
 * hosts, capacity, cloud, Kubernetes, processes, OneAgent versions, licensing and the hosts' SLO indicators.
 *
 * What the classic host table carried in one row is spread over three places on Smartscape:
 * - `smartscapeNodes HOST`: name, `os.type` (`OS_TYPE_LINUX`, classic `LINUX`), `cloud.provider` (`aws`, `azure`, `gcp`,
 *   classic `EC2`, `AZURE`, `GOOGLE_CLOUD_PLATFORM`), `cores` (= classic `cpuCores`), `memory` (= `memoryTotal`),
 *   `dt.host_group.id` (= `hostGroupName`, the group's name despite the field's name);
 * - `smartscapeNodes ONEAGENT`, linked to its host by the edge `monitors`: `dt.agent.monitoring_mode`,
 *   `dt.agent.module.version` (= `installerVersion`), `dt.network_zone.id` (= `networkZone`);
 * - nowhere: the host's `state` (RUNNING, …) — output null.
 * The twins write them back under the classic names and values, so the readers stay as they are.
 *
 * Imports: only the models, never `../catalog` (which imports this file through `./index`).
 */

const ENV = 'internal-lab';
const DAY = '2026-12-15';

const validation = (
  durationMs: number,
  records: number,
  notes: string,
  outcome: ValidationRecord['outcome'] = 'ok',
): ValidationRecord => ({
  validatedOn: DAY,
  environmentId: ENV,
  durationMs,
  scannedBytesOnDemand: 0,
  records,
  outcome,
  notes: `Side by side with the classic read on the lab (both models): ${notes}`,
});

/** The classic `osType` enum: Smartscape writes `OS_TYPE_LINUX`, the classic table `LINUX`. */
const OS_TYPE = 'replaceString(os.type, "OS_TYPE_", "")';

/**
 * The classic `cloudType` enum from Smartscape's `cloud.provider` (OpenTelemetry names), so every reader that
 * normalises `EC2` / `AZURE` / `GOOGLE_CLOUD_PLATFORM` keeps working; any other provider is upper-cased.
 */
const CLOUD_TYPE =
  'if(cloud.provider == "aws", "EC2", else: if(cloud.provider == "azure", "AZURE", ' +
  'else: if(cloud.provider == "gcp", "GOOGLE_CLOUD_PLATFORM", else: if(cloud.provider == "alibaba_cloud", "ALIBABA", ' +
  'else: upper(cloud.provider)))))';

/**
 * Added to a `smartscapeNodes HOST` pipeline: `hostId` (the id as a string), and from the OneAgent that monitors the host
 * `monitoringMode`, `agentVersion` and `networkZone`. The mode is the OS agent's only: an application-only (code module)
 * agent reports FULL_STACK on Smartscape, while the classic table leaves such a host's mode empty — so a host seen only
 * by a code module has no mode here either. The version is the OS agent's, else the code module's (as classic
 * `installerVersion`). A host no OneAgent monitors gets nulls, as in the classic table.
 */
const HOST_AGENT = [
  '| fieldsAdd hostId = toString(id)',
  '| lookup [',
  '    smartscapeNodes ONEAGENT',
  '    | fieldsAdd osAgent = coalesce(dt.smartscape_source.sender, "") != "dynatrace_codemodule"',
  '    | traverse monitors, HOST, fieldsKeep:{osAgent, dt.agent.monitoring_mode, dt.agent.module.version, dt.network_zone.id}',
  '    | fieldsAdd agent = dt.traverse.history[0]',
  '    | fields hostId = toString(id), mode = if(agent[osAgent], agent[dt.agent.monitoring_mode]),',
  '        osVersion = if(agent[osAgent], agent[dt.agent.module.version]), anyVersion = agent[dt.agent.module.version],',
  '        zone = agent[dt.network_zone.id]',
  '    | summarize {monitoringMode = takeMax(mode), agentVersion = coalesce(takeMax(osVersion), takeMax(anyVersion)),',
  '        networkZone = takeMax(zone)}, by:{hostId}',
  '  ], sourceField:hostId, lookupField:hostId, fields:{monitoringMode, agentVersion, networkZone}',
].join('\n');

/**
 * Kubernetes workloads as the classic `cloud_application` counts them: deployments, daemon sets, stateful sets, cron
 * jobs and deployment configs, plus the jobs, replica sets and replication controllers that no cron job, deployment or
 * deployment config owns (the edge `is_part_of`), plus the pods that belong to no workload (bare and static pods, each
 * its own workload in the classic table). A type the environment does not have counts 0 (Smartscape answers it empty).
 */
const K8S_WORKLOADS = [
  'smartscapeNodes K8S_DEPLOYMENT, K8S_DAEMONSET, K8S_STATEFULSET, K8S_CRONJOB, K8S_DEPLOYMENTCONFIG, K8S_JOB, K8S_REPLICASET, K8S_REPLICATIONCONTROLLER',
  '    | fieldsAdd nodeId = toString(id)',
  '    | lookup [smartscapeEdges is_part_of',
  '        | filter in(source_type, array("K8S_JOB", "K8S_REPLICASET", "K8S_REPLICATIONCONTROLLER"))',
  '            and in(target_type, array("K8S_CRONJOB", "K8S_DEPLOYMENT", "K8S_DEPLOYMENTCONFIG"))',
  '        | summarize owners = count(), by:{nodeId = toString(source_id)}], sourceField:nodeId, lookupField:nodeId, fields:{owners}',
  '    | filter isNull(owners)',
  '    | fields id',
  '    | append [smartscapeNodes K8S_POD | filter isNull(k8s.workload.kind) | fields id]',
].join('\n');

/** The same categories, names and split as the classic `INVENTORY_DQL` (`queries/catalog.ts`). */
const INVENTORY_DQL = [
  'smartscapeNodes HOST | summarize value = count() | fieldsAdd category = "Hosts"',
  '| append [ smartscapeNodes SERVICE | summarize value = count() | fieldsAdd category = "Services" ]',
  '| append [ smartscapeNodes FRONTEND | filter frontend.type == "web" | summarize value = count() | fieldsAdd category = "Web applications" ]',
  '| append [ smartscapeNodes FRONTEND | filter frontend.type == "mobile" | summarize value = count() | fieldsAdd category = "Mobile applications" ]',
  '| append [ smartscapeNodes PROCESS | summarize value = count() | fieldsAdd category = "Process instances" ]',
  '| append [ smartscapeNodes K8S_CLUSTER | summarize value = count() | fieldsAdd category = "Kubernetes clusters" ]',
  `| append [ ${K8S_WORKLOADS}`,
  '    | summarize value = count() | fieldsAdd category = "Kubernetes workloads" ]',
  '| append [ smartscapeNodes BROWSER_MONITOR, HTTP_MONITOR | summarize value = count() | fieldsAdd category = "Synthetic monitors" ]',
  '| append [ smartscapeNodes BROWSER_MONITOR | summarize value = count() | fieldsAdd category = "Synthetic monitors (browser)" ]',
  '| append [ smartscapeNodes HTTP_MONITOR | summarize value = count() | fieldsAdd category = "Synthetic monitors (HTTP)" ]',
  '| fields category, value',
].join('\n');

/**
 * The technology lists of a Smartscape PROCESS, one field per runtime family (`process.software_technologies.<family>`,
 * each an array of `{type, edition, version}`). DQL cannot read "every field with this prefix" into one array, so the
 * families are listed: the first seven are the ones the lab has (read on 2026-12-15 over its 541 processes); php, ruby,
 * perl, erlang and cpp are GUESSES at other runtimes' family names, not seen anywhere — a field that does not exist
 * reads as null, never an error (checked on the lab). A family missing from this list is left out silently.
 */
const PROCESS_TECH_FAMILIES = ['os', 'java', 'dotnet', 'nodejs', 'python', 'go', 'php', 'ruby', 'webserver', 'perl', 'erlang', 'cpp'];

/** The classic text of one technology: `type:JAVA,edition:Adoptium,version:21.0.8` (an empty part reads `null`). */
const TECH_TEXT =
  'if(isNotNull(tech), concat("type:", tech[type],' +
  ' ",edition:", if(isNull(tech[edition]) or tech[edition] == "", "null", else: tech[edition]),' +
  ' ",version:", if(isNull(tech[version]) or tech[version] == "", "null", else: tech[version])))';

/** The rows the capacity list keeps: the classic read's `CAPACITY_LIST_LIMIT` (catalog.ts; not imported, see above). */
const CAPACITY_LIST_LIMIT = 200;

/**
 * The host of a host-metric series: by its `dt.smartscape.host` id, or — for a host whose metrics carry no such
 * dimension (on the lab the one host on OneAgent 1.325; the cause is not established) — by the series' `host.name`, so no host drops out.
 * The series is read `by:{dt.smartscape.host, host.name}`; `hostKey` is the id, else `name:<host.name>`, and each HOST
 * node answers to both keys. Ids are compared as strings (`toString`): a Smartscape id never equals a plain string.
 */
const HOST_KEY = '| fieldsAdd hostKey = coalesce(toString(dt.smartscape.host), concat("name:", host.name))';
const HOST_LOOKUP = [
  '| lookup [',
  '    smartscapeNodes HOST',
  '    | fields hid = toString(id), name, cores = toLong(cores), memBytes = toLong(memory),',
  '        key = array(toString(id), concat("name:", name))',
  '    | expand key',
];

const HOSTS_ONLY_OS_AGENTS =
  'Smartscape HOST has the hosts an OS OneAgent monitors and a few hosts of application-only agents, while the ' +
  'classic host table also holds one "host" per application-only (code module) agent in a Kubernetes pod — on the lab ' +
  '48 of its 73 hosts, with no monitoring mode, none of them on Smartscape — so the host counts drop (73 → 25) and the ' +
  'hosts without a mode almost disappear (54 → 6). The hosts on both sides carry the same OS, mode, cores, memory, ' +
  'host group and network zone.';

const CLOUD_FROM_PROVIDER =
  'The cloud comes from Smartscape `cloud.provider`, mapped to the classic enum (aws → EC2, azure → AZURE, gcp → ' +
  'GOOGLE_CLOUD_PLATFORM); an application-only host on a cloud (a Fargate task) has no provider there, while the ' +
  'classic table called it EC2.';

const NAME_SHORT =
  'Host names are the Smartscape node names: the short name where the classic table had the fully qualified one ' +
  '(aks-nodepool2-…-vmss000001 for aks-nodepool2-…-vmss000001.….cloudapp.net), and the detected name where a host ' +
  'had been renamed (8 of 25 names on the lab).';

export const TWINS_ESTATE: Readonly<Record<string, SmartscapeTwin>> = {
  'cov.inventory': {
    dql: INVENTORY_DQL,
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      196,
      10,
      'last 2 hours, the same 10 categories. Equal: Kubernetes clusters 7 = 7, Kubernetes workloads 289 = 289 ' +
        '(137 deployments, 121 daemon sets, 21 stateful sets, 1 cron job, 2 jobs, 7 bare or static pods on both sides), ' +
        'synthetic monitors 20 = 20 (10 browser, 10 HTTP). Close: process instances 541 → 543, services 38 → 37. By ' +
        'definition: hosts 73 → 25, web applications 4 → 27, mobile applications 0 → 21. Entity model and Smartscape, ' +
        '0 bytes on both sides.',
    ),
    differs:
      `${HOSTS_ONLY_OS_AGENTS} Smartscape SERVICE has no database, external or queue listener services; and the classic ` +
      'tables list the web and mobile applications seen in the window, Smartscape every configured frontend.',
  },

  'cov.inventory.day0': {
    dql: [INVENTORY_DQL, '| sort category asc'].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      317,
      10,
      'the compare script\'s last 7 days, and one past day (2026-11-24) to prove the window: Smartscape honours it — ' +
        'that day 6 clusters (7 today) and 257 workloads on both sides, synthetic 72 → 74, process instances 651 → 612, ' +
        'services 106 → 78, hosts 93 → 23, web 4 → 27, mobile 0 → 21. The same categories in the same order. 0 bytes.',
    ),
    differs:
      `${HOSTS_ONLY_OS_AGENTS} Smartscape SERVICE has no database, external or queue listener services; and the classic ` +
      'tables list the web and mobile applications seen in the window, Smartscape every configured frontend.',
  },

  'cov.telemetry': {
    dql: [
      // `host.name` stands in for the node name of a host whose metrics carry no `dt.smartscape.host` (seen on the lab).
      'timeseries v = avg(dt.host.cpu.usage), by:{dt.smartscape.host, host.name} | fields k = splitString(lower(coalesce(getNodeName(dt.smartscape.host), host.name)), ".")[0], src = "oa"',
      ...['system.cpu.time', 'system.cpu.utilization', 'system.memory.utilization'].map(
        (metric) =>
          `| append [timeseries v = avg(${metric}), by:{host.name, k8s.node.name, dt.smartscape.host} | filter isNull(dt.smartscape.host) | fields k = splitString(lower(coalesce(k8s.node.name, host.name)), ".")[0], src = "otel"]`,
      ),
      '| append [timeseries v = avg(k8s.node.cpu.usage), by:{k8s.node.name} | fields k = splitString(lower(k8s.node.name), ".")[0], src = "otel"]',
      '| filter isNotNull(k) | summarize s = collectDistinct(src), by:{k}',
      '| summarize oneAgent = countIf(in("oa", s)), otelOnly = countIf(not(in("oa", s))), shared = countIf(in("oa", s) and in("otel", s))',
    ].join('\n'),
    validation: validation(
      111,
      1,
      'last 2 hours: 25 hosts by OneAgent, 3 by OpenTelemetry only, 0 shared on both sides (7 days: 30, 3, 0 on both). ' +
        'One host (OneAgent 1.325) has no `dt.smartscape.host` on its metrics: it is counted by its `host.name`, so no ' +
        'host drops out. Metrics only, 0 bytes.',
    ),
    differs:
      'Hosts are matched by their Smartscape node name, the detected one, where the classic read used the display name ' +
      '(a renamed host is matched under its detected name).',
  },

  'cov.hosts.breakdown': {
    dql: [
      'smartscapeNodes HOST',
      HOST_AGENT,
      `| fieldsAdd osType = ${OS_TYPE}, cloudType = ${CLOUD_TYPE}`,
      '| summarize hosts = count(), by:{osType, cloudType, monitoringMode}',
      '| sort hosts desc',
    ].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      66,
      7,
      'last 2 hours, 8 → 7 rows. Every group of OS-agent hosts is equal (EC2 Linux 8 Full-Stack and 3 Infrastructure, ' +
        'Azure 3 + 1, GCP 3, EC2 Windows 1); the classic 52 Linux hosts without cloud or mode and 2 EC2 without mode ' +
        'are 6 Linux hosts without cloud or mode on Smartscape. 0 bytes.',
    ),
    differs: `${HOSTS_ONLY_OS_AGENTS} ${CLOUD_FROM_PROVIDER}`,
  },

  'cov.hosts.table': {
    dql: [
      'smartscapeNodes HOST',
      HOST_AGENT,
      `| fields id = hostId, name, osType = ${OS_TYPE}, osVersion = os.version, cloudType = ${CLOUD_TYPE}, monitoringMode,`,
      '    cpuCores = cores, memoryTotal = memory, hostGroupName = dt.host_group.id, networkZone, state = null',
      '| sort name asc',
    ].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      89,
      25,
      'last 2 hours, 73 → 25 rows; the 25 hosts are all on both sides with the same id, OS, OS version, mode, cores, ' +
        'memory, host group and network zone; they differ in 8 names, in the cloud of 2 application-only hosts and in ' +
        '`state` (null). 0 bytes.',
    ),
    differs:
      `${HOSTS_ONLY_OS_AGENTS} ${CLOUD_FROM_PROVIDER} ${NAME_SHORT} Smartscape has no host state (RUNNING, …): ` +
      '`state` is null, shown as not reported.',
  },

  'cloud.hosts': {
    dql: [
      'smartscapeNodes HOST',
      '| filter isNotNull(cloud.provider)',
      HOST_AGENT,
      `| fieldsAdd cloudType = ${CLOUD_TYPE}`,
      '| summarize hosts = count(),',
      '    cores = sum(toLong(cores)),',
      '    memBytes = sum(toLong(memory)),',
      '    fullStack = countIf(monitoringMode == "FULL_STACK"),',
      '    infra = countIf(monitoringMode == "INFRASTRUCTURE"),',
      '    by:{cloudType}',
      '| sort hosts desc',
    ].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      68,
      3,
      'last 2 hours: AZURE 4 hosts and GOOGLE_CLOUD_PLATFORM 3 equal in every figure, Full-Stack and Infrastructure ' +
        'equal on all three; EC2 14 → 12 hosts, 41 → 39 cores (the 2 application-only hosts without a provider). 0 bytes.',
    ),
    differs: CLOUD_FROM_PROVIDER,
  },

  'cloud.hosts.detail': {
    dql: [
      'smartscapeNodes HOST',
      '| filter isNotNull(cloud.provider)',
      HOST_AGENT,
      `| fields id = hostId, name, cloudType = ${CLOUD_TYPE}, osType = ${OS_TYPE}, cpuCores = cores,`,
      '    memoryTotal = memory, hostGroupName = dt.host_group.id, monitoringMode, state = null',
      '| sort name asc',
      '| limit 500',
    ].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      65,
      19,
      'last 2 hours, 21 → 19 rows (the 2 application-only EC2 hosts); the 19 equal in id, cloud, OS, cores, memory, host ' +
        'group and mode, differing in 8 names and `state` (null). 0 bytes.',
    ),
    differs:
      `${CLOUD_FROM_PROVIDER} ${NAME_SHORT} Smartscape has no host state (RUNNING, …): \`state\` is null, shown as not reported.`,
  },

  'lic.hosts': {
    dql: [
      'smartscapeNodes HOST',
      HOST_AGENT,
      `| fieldsAdd huBucket = ceil(toDouble(memory) / ${GIB_PER_HOST_UNIT * 1024 ** 3}.0)`,
      '| summarize hosts = count(), memoryBytes = sum(toDouble(memory)), by:{monitoringMode, huBucket}',
      '| sort hosts desc',
    ].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      66,
      6,
      'last 2 hours: the Full-Stack (13 + 2) and Infrastructure (3 + 1) bands equal in hosts and memory; the hosts ' +
        'without a mode 54 → 6 (44 → 2 in the first Host-Unit band, 10 → 4 in the second). 0 bytes.',
    ),
    differs:
      `${HOSTS_ONLY_OS_AGENTS} On the lab the Host-Unit groups without a mode drop from 54 hosts to 6, so the Host Units ` +
      'counted fall with them.',
  },

  'k8s.clusters': {
    dql: 'smartscapeNodes K8S_CLUSTER\n| fields id = toString(id), name\n| sort name asc',
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      13,
      7,
      'last 2 hours, the same 7 clusters by name; only the id differs (K8S_CLUSTER-… for KUBERNETES_CLUSTER-…). On an ' +
        'environment without Kubernetes it answers no row (checked with an absent node type). 0 bytes.',
    ),
    differs: 'The id is the Smartscape one (K8S_CLUSTER-…), where the classic table had KUBERNETES_CLUSTER-….',
  },

  'k8s.inventory': {
    dql: [
      'smartscapeNodes K8S_CLUSTER | summarize value = count() | fieldsAdd kind = "clusters"',
      '| append [ smartscapeNodes K8S_NODE | summarize value = count() | fieldsAdd kind = "nodes" ]',
      '| append [ smartscapeNodes K8S_NAMESPACE | summarize value = count() | fieldsAdd kind = "namespaces" ]',
      `| append [ ${K8S_WORKLOADS}`,
      '    | summarize value = count() | fieldsAdd kind = "workloads" ]',
      '| append [ smartscapeNodes K8S_POD | summarize value = count() | fieldsAdd kind = "pods" ]',
      '| fields kind, value',
    ].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      122,
      5,
      'last 2 hours: clusters 7, nodes 35, namespaces 67 and workloads 289 equal; pods 4,651 → 4,650 (pods churn). ' +
        'Without Kubernetes every kind reads 0, not an error (checked with absent node types). 0 bytes.',
    ),
  },

  'proc.technologies': {
    dql: [
      'smartscapeNodes PROCESS',
      '| fieldsAdd tech = arrayConcat(',
      ...PROCESS_TECH_FAMILIES.map(
        (family, i) =>
          `    coalesce(process.software_technologies.${family}, array())${i < PROCESS_TECH_FAMILIES.length - 1 ? ',' : ')'}`,
      ),
      // A technology two families both list (NODE_JS under os and nodejs) counts once per process, as in the classic
      // list; a process with no technology keeps one row (null), as in the classic read.
      '| fieldsAdd tech = if(arraySize(tech) > 0, arrayDistinct(tech), else: array(null))',
      '| expand tech',
      `| fieldsAdd softwareTechnologies = ${TECH_TEXT}`,
      '| summarize instances = count(), by:{softwareTechnologies}',
      '| sort instances desc',
    ].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      23,
      135,
      'last 2 hours, 157 → 135 rows: 112 rows identical (the 27 processes without a technology included), 22 only ' +
        'classic, 23 with another count; 1,383 → 1,133 technology entries. Traced: of 6 identical LoanFinalizer pods ' +
        'with the whole .NET 8.0.28 stack in the classic table, Smartscape lists it for 4 and only LIBC for 2; and two ' +
        'nameless Smartscape processes with no classic counterpart add glibc 2.36 twice. 0 bytes.',
    ),
    differs:
      'Smartscape PROCESS carries less than the classic list: the classic one also repeated the main runtime without ' +
      'edition and version ("type:DOTNET,edition:null,version:null" beside the versioned one), named Kubernetes on ' +
      'Kubernetes system processes and listed some runtimes (Erlang, "C Container", OneAgent SDK) Smartscape does not ' +
      'carry (22 of 157 rows on the lab), and for some instances Smartscape holds a shorter list than the classic table ' +
      '(why is not known). Families not in the twin\'s list (only seven are known) are left out.',
  },

  'comp.agents': {
    dql: [
      'smartscapeNodes PROCESS',
      '| summarize name = takeAny(coalesce(dt.process_group.name, dt.process_group.detected_name)), by:{pg = dt.process_group.id}',
      '| filter (matchesPhrase(name,"datadog") or matchesPhrase(name,"newrelic") or matchesPhrase(name,"new relic")',
      '  or matchesPhrase(name,"appdynamics") or matchesPhrase(name,"splunk") or matchesPhrase(name,"filebeat")',
      '  or matchesPhrase(name,"metricbeat") or matchesPhrase(name,"elastic-agent") or matchesPhrase(name,"zabbix")',
      '  or matchesPhrase(name,"prometheus") or matchesPhrase(name,"node_exporter") or matchesPhrase(name,"grafana")',
      '  or matchesPhrase(name,"nagios") or matchesPhrase(name,"collectd") or matchesPhrase(name,"logstash"))',
      '  and not matchesPhrase(name,"dynatrace")',
      '| fields name',
    ].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      20,
      5,
      'last 2 hours, the same 5 process groups (New Relic infra ×2, Prometheus ×2, Grafana). 0 bytes.',
    ),
    differs:
      'Smartscape has no process-group node: the groups are read from the processes running in the window, so a group ' +
      'without a running process is not listed.',
  },

  'infra.capacity': {
    dql: [
      'timeseries {',
      '    cpu = avg(dt.host.cpu.usage), cpuMax = max(dt.host.cpu.usage),',
      '    mem = avg(dt.host.memory.usage), memMax = max(dt.host.memory.usage),',
      '    disk = avg(dt.host.disk.used.percent), diskMax = max(dt.host.disk.used.percent)',
      '  }, by:{dt.smartscape.host, host.name}, interval: 1h',
      '| fieldsAdd avgCpuPct = arrayAvg(cpu), maxCpuPct = arrayMax(cpuMax),',
      '    avgMemPct = arrayAvg(mem), maxMemPct = arrayMax(memMax),',
      '    avgDiskPct = arrayAvg(disk), maxDiskPct = arrayMax(diskMax)',
      HOST_KEY,
      '| fields hostKey, avgCpuPct, maxCpuPct, avgMemPct, maxMemPct, avgDiskPct, maxDiskPct',
      ...HOST_LOOKUP,
      '  ], sourceField:hostKey, lookupField:key, fields:{hid, name, cores, memBytes}',
      '| fieldsAdd hostId = hid',
      '| fieldsRemove hostKey, hid',
      '| filter isNotNull(memBytes) and memBytes > 0',
      '| fieldsAdd memUsedBytes = memBytes * avgMemPct / 100.0,',
      '    memHeadroomBytes = memBytes * (100.0 - maxMemPct) / 100.0',
      '| sort memBytes desc',
      `| limit ${CAPACITY_LIST_LIMIT}`,
    ].join('\n'),
    validation: validation(
      45,
      25,
      'last 2 hours, the same 25 hosts with every figure equal (CPU, memory and disk averages and peaks, cores, ' +
        'memory, used and headroom); 8 names differ. Over 7 days the same 30 hosts, none split in two. One host ' +
        '(OneAgent 1.325) has no `dt.smartscape.host` on its metrics and is matched by its `host.name`. Metrics, 0 bytes.',
    ),
    differs: NAME_SHORT,
  },

  'infra.capacity.summary': {
    dql: [
      'timeseries {',
      '    cpuMax = max(dt.host.cpu.usage),',
      '    memMax = max(dt.host.memory.usage),',
      '    memAvg = avg(dt.host.memory.usage)',
      '  }, by:{dt.smartscape.host, host.name}, interval: 1h',
      '| fieldsAdd peakCpu = arrayMax(cpuMax), peakMem = arrayMax(memMax), avgMem = arrayAvg(memAvg)',
      HOST_KEY,
      ...HOST_LOOKUP,
      '  ], sourceField:hostKey, lookupField:key, fields:{cores, memBytes}',
      '| filter isNotNull(memBytes) and memBytes > 0',
      '| fieldsAdd verdict = if(isNull(peakCpu) and isNull(peakMem), "unknown",',
      `    else:if(peakCpu >= ${CAPACITY_THRESHOLDS.saturatedPct} or peakMem >= ${CAPACITY_THRESHOLDS.saturatedPct}, "saturated",`,
      `    else:if(peakCpu >= ${CAPACITY_THRESHOLDS.pressuredPct} or peakMem >= ${CAPACITY_THRESHOLDS.pressuredPct}, "pressured",`,
      `    else:if(peakCpu < ${CAPACITY_THRESHOLDS.oversizedPct} and peakMem < ${CAPACITY_THRESHOLDS.oversizedPct}, "oversized", else:"balanced"))))`,
      '| summarize {',
      '    hosts = count(),',
      '    saturated = countIf(verdict == "saturated"),',
      '    pressured = countIf(verdict == "pressured"),',
      '    balanced = countIf(verdict == "balanced"),',
      '    oversized = countIf(verdict == "oversized"),',
      '    unknown = countIf(verdict == "unknown"),',
      '    declaredMemBytes = sum(memBytes),',
      '    usedMemBytes = sum(memBytes * avgMem / 100.0),',
      '    reclaimableMemBytes = sum(if(verdict == "oversized", memBytes * (100.0 - peakMem) / 100.0, else:0.0)),',
      '    oversizedCores = sum(if(verdict == "oversized", cores, else:0))',
      '  }',
    ].join('\n'),
    validation: validation(
      44,
      1,
      'last 2 hours, every figure equal: 25 hosts, 1 saturated, 1 under pressure, 8 balanced, 15 oversized, the ' +
        'declared, used and reclaimable memory and the oversized cores; over 7 days every figure equal too (30 hosts). ' +
        'Metrics, 0 bytes.',
    ),
  },

  'infra.capacity.total': {
    dql: [
      'smartscapeNodes HOST',
      '| summarize hosts = count(),',
      '    totalCores = sum(toLong(cores)),',
      '    totalMemBytes = sum(toLong(memory))',
    ].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      24,
      1,
      'last 2 hours: 73 → 25 hosts, 138 → 72 cores, 866 → 500 GB — the 25 hosts that report host metrics are the same ' +
        '25 (`infra.capacity.summary` is equal); the 48 classic hosts of application-only agents leave. 0 bytes.',
    ),
    differs: HOSTS_ONLY_OS_AGENTS,
  },

  'cov.oneagent.versions': {
    dql: [
      'smartscapeNodes HOST',
      HOST_AGENT,
      `| fieldsAdd version = agentVersion, osType = ${OS_TYPE}`,
      '| summarize hosts = count(), by: {version, monitoringMode, osType}',
      '| sort hosts desc',
    ].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      66,
      7,
      'last 2 hours, 9 → 7 rows: every version × mode × OS of the 25 Smartscape hosts equal; the classic 42 hosts on ' +
        '1.349 and 6 on 1.347 without a mode (application-only pods) leave. 0 bytes.',
    ),
    differs: HOSTS_ONLY_OS_AGENTS,
  },

  'cov.gaps.groups': {
    dql: [
      'smartscapeNodes HOST',
      HOST_AGENT,
      '| summarize hosts = count(), fullStack = countIf(monitoringMode == "FULL_STACK"), infraOnly = countIf(monitoringMode == "INFRASTRUCTURE"),',
      '    discovery = countIf(monitoringMode == "DISCOVERY"), modeNotReported = countIf(isNull(monitoringMode)),',
      `    by: {hostGroup = dt.host_group.id, cloud = ${CLOUD_TYPE}}`,
      '| sort hosts desc',
    ].join('\n'),
    requiredScope: 'storage:smartscape:read',
    validation: validation(
      66,
      7,
      'last 2 hours: every host group equal (ard-gke 3, ard-aks-atena-teste 2, Bradesco-Lab-Group 1, dotnet-lab 1, ' +
        'Azure without group 2); EC2 without group 12 → 10 hosts (its 2 without a mode go to "no cloud"), and the 52 ' +
        'hosts without group, cloud or mode become 6. 0 bytes.',
    ),
    differs: `${HOSTS_ONLY_OS_AGENTS} ${CLOUD_FROM_PROVIDER}`,
  },

  // The SLO indicators: the platform's SLO service evaluates the text; `sli` is the same series per host. The host
  // dimension is `dt.smartscape.host` and its name `dt.smartscape.host.name` (the classic `dt.entity.host` /
  // `dt.entity.host.name`), which no reader of the app reads.
  'slo.hosts.cpu': {
    dql: [
      'timeseries cpu = avg(dt.host.cpu.usage), by: { dt.smartscape.host }',
      '| fieldsAdd sli = iCollectArray(if(isNull(cpu[]), cpu[], else: if(cpu[] <= 80, 100.0, else: 0.0)))',
      '| fieldsAdd dt.smartscape.host.name = getNodeName(dt.smartscape.host)',
      '| fieldsRemove cpu',
    ].join('\n'),
    validation: validation(
      42,
      25,
      'last 2 hours, 25 series on both sides with the same `sli` values; only the dimension and its name field are ' +
        'renamed. The host whose metrics carry no `dt.smartscape.host` (OneAgent 1.325) is a series without it. ' +
        'Metrics, 0 bytes.',
    ),
    differs:
      'The host dimension is `dt.smartscape.host` (classic `dt.entity.host`) and its name `dt.smartscape.host.name`; a ' +
      'host whose metrics carry no `dt.smartscape.host` (the one host on OneAgent 1.325 on the lab) is a series without ' +
      'the dimension, and several such hosts would share one series.',
  },

  'slo.hosts.memory': {
    dql: [
      'timeseries mem = avg(dt.host.memory.usage), by: { dt.smartscape.host }',
      '| fieldsAdd sli = iCollectArray(if(isNull(mem[]), mem[], else: if(mem[] <= 85, 100.0, else: 0.0)))',
      '| fieldsAdd dt.smartscape.host.name = getNodeName(dt.smartscape.host)',
      '| fieldsRemove mem',
    ].join('\n'),
    validation: validation(
      39,
      25,
      'last 2 hours, 25 series on both sides with the same `sli` values; only the dimension and its name field are ' +
        'renamed. The host whose metrics carry no `dt.smartscape.host` (OneAgent 1.325) is a series without it. ' +
        'Metrics, 0 bytes.',
    ),
    differs:
      'The host dimension is `dt.smartscape.host` (classic `dt.entity.host`) and its name `dt.smartscape.host.name`; a ' +
      'host whose metrics carry no `dt.smartscape.host` (the one host on OneAgent 1.325 on the lab) is a series without ' +
      'the dimension, and several such hosts would share one series.',
  },
};
