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
 * The log quality (`log.quality`'s fields: status, total, withService, withHost, withK8sNamespace). The counts come from
 * the metric and show at once; the records with a service come from a full read of the logs (`log.quality.service`,
 * exact, no sample), which waits for a click in economy mode. Until it answers, `withService` is null — not read, never
 * 0. The bucket is not in the metric, so `bucket` is null on this path. Reserve: `log.quality`.
 */
export function useLogQualityParts(scope: UseCatalogQueryOptions): { quality: CatalogQueryResult; service: CatalogQueryResult } {
  const metric = useCatalogQuery('log.quality.metric', scope);
  const metricOk = metric.outcome === 'ok';
  const service = useCatalogQuery('log.quality.service', { ...scope, enabled: (scope.enabled ?? true) && metricOk });
  const metricFailed = metric.outcome === 'empty' || metric.outcome === 'error' || metric.outcome === 'no-permission' || metric.outcome === 'refused';
  const reserve = useCatalogQuery('log.quality', { ...scope, enabled: (scope.enabled ?? true) && metricFailed });

  const quality = useMemo(() => {
    if (!metricOk) return metricFailed ? reserve : metric;
    const answered = service.outcome === 'ok' || service.outcome === 'empty';
    const withService = new Map<string, number>();
    if (answered) for (const record of service.records) withService.set(str(record, 'status') ?? '', num(record, 'withService') ?? 0);
    const records: GrailRecord[] = metric.records.map((record) => ({
      ...record,
      bucket: null,
      withService: answered ? (withService.get(str(record, 'status') ?? '') ?? 0) : null,
    }));
    return answered ? { ...metric, records, quality: { ...metric.quality, scannedBytes: service.quality.scannedBytes, truncated: service.quality.truncated } } : { ...metric, records };
  }, [metric, metricOk, metricFailed, service, reserve]);

  return { quality, service: metricOk ? service : quality };
}

/** The log quality alone, for callers that do not offer the service read on their own. */
export function useLogQuality(scope: UseCatalogQueryOptions): CatalogQueryResult {
  return useLogQualityParts(scope).quality;
}

/**
 * Error and warning log lines by namespace (`rca.logs`'s fields: namespace, errors, warnings). Reserve: `rca.logs`.
 *
 * 3.9.18: the reserve reads six hours of logs (up to its 10 GB ceiling) only to find the namespaces of the incident, so it
 * runs only when the incident names one (`withNamespaces`); without Kubernetes it could only answer "no namespace" —
 * gigabytes read for that one empty row.
 */
export function useRcaLogs(scope: UseCatalogQueryOptions, withNamespaces = true): CatalogQueryResult {
  const metric = useCatalogQuery('rca.logs.metric', scope);
  const useReserve = withNamespaces && (metric.outcome === 'empty' || metric.outcome === 'error' || metric.outcome === 'no-permission' || metric.outcome === 'refused');
  const reserve = useCatalogQuery('rca.logs', { ...scope, enabled: (scope.enabled ?? true) && useReserve });
  return useReserve ? reserve : metric;
}
