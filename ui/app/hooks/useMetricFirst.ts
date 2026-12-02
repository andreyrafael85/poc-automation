import { useMemo } from 'react';

import { num, str, type GrailRecord } from '../utils/records';
import { useCatalogQuery, type CatalogQueryResult, type UseCatalogQueryOptions } from './useCatalogQuery';

/**
 * "Metrics first" phase 1 (3.8.5; docs/v3.4/CONSUMO-DO-APP.md §11). The log counts come from the default OpenPipeline
 * metric `dt.log.status_per_entity_count` (0 B; the same counts as reading the logs, recorded on 2026-11-18); when the
 * metric does not answer — OpenPipeline off or customised on the customer's tenant — the app reads the logs as before,
 * so every figure stays available. Each hook returns the catalog result its callers already read, the same fields.
 */

/**
 * The log quality (`log.quality`'s fields: status, total, withService, withHost, withK8sNamespace): the counts from the
 * metric, the share with a service from a 1:10 sample of the logs (an estimate, badged as such; floored, never rounded
 * up); the bucket is not in the
 * metric, so `bucket` is null on this path. Reserve: `log.quality`.
 */
export function useLogQuality(scope: UseCatalogQueryOptions): CatalogQueryResult {
  const metric = useCatalogQuery('log.quality.metric', scope);
  const metricOk = metric.outcome === 'ok';
  const service = useCatalogQuery('log.quality.service', { ...scope, enabled: (scope.enabled ?? true) && metricOk });
  const metricFailed = metric.outcome === 'empty' || metric.outcome === 'error' || metric.outcome === 'no-permission' || metric.outcome === 'refused';
  const reserve = useCatalogQuery('log.quality', { ...scope, enabled: (scope.enabled ?? true) && metricFailed });

  return useMemo(() => {
    if (!metricOk) return metricFailed ? reserve : metric;
    if (service.outcome !== 'ok' && service.outcome !== 'empty') return { ...service, entry: metric.entry };
    const shares = new Map<string, number>();
    for (const record of service.records) {
      const total = num(record, 'sampledTotal');
      const withService = num(record, 'sampledWithService');
      if (total !== null && total > 0 && withService !== null) shares.set(str(record, 'status') ?? '', withService / total);
    }
    const records: GrailRecord[] = metric.records.map((record) => {
      const total = num(record, 'total') ?? 0;
      const share = shares.get(str(record, 'status') ?? '') ?? 0;
      return { ...record, bucket: null, withService: Math.floor(total * share) };
    });
    return { ...metric, records, provenance: 'platform-estimate', quality: { ...metric.quality, sampled: true, scannedBytes: service.quality.scannedBytes } };
  }, [metric, metricOk, metricFailed, service, reserve]);
}

/** Error and warning log lines by namespace (`rca.logs`'s fields: namespace, errors, warnings). Reserve: `rca.logs`. */
export function useRcaLogs(scope: UseCatalogQueryOptions): CatalogQueryResult {
  const metric = useCatalogQuery('rca.logs.metric', scope);
  const useReserve = metric.outcome === 'empty' || metric.outcome === 'error' || metric.outcome === 'no-permission' || metric.outcome === 'refused';
  const reserve = useCatalogQuery('rca.logs', { ...scope, enabled: (scope.enabled ?? true) && useReserve });
  return useReserve ? reserve : metric;
}
