import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { fromDigest, DIGEST_IDS, grailTimestamp } from '../queries/digest';
import { getQuery } from '../queries/catalog';

/**
 * Pieces of release 3.8.5 ported into this branch (adapted from its `v385.test.tsx`): "metrics first", economy mode and
 * the PoC read budget, the data the app read on the tenant, and Spanish.
 */

const root = (() => {
  let dir = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    try {
      readFileSync(join(dir, 'app.config.json'));
      return dir;
    } catch {
      dir = join(dir, '..');
    }
  }
  throw new Error('app.config.json not found');
})();
const source = (path: string) => readFileSync(join(root, path), 'utf8');

describe('"metrics first" (phases 1 and 2)', () => {
  it('reads the log counts from the metric, with the old read as the reserve', () => {
    expect(getQuery('log.quality.metric').dql).toContain('dt.log.status_per_entity_count');
    expect(getQuery('log.quality.metric').validation.scannedBytesOnDemand).toBe(0);
    expect(getQuery('rca.logs.metric').dql).toContain('dt.log.status_per_entity_count');
    expect(getQuery('log.quality.service').dql).toContain('samplingRatio: 10');
    const hook = source('ui/app/hooks/useMetricFirst.ts');
    expect(hook).toContain("useCatalogQuery('log.quality', ");
    expect(hook).toContain("useCatalogQuery('rca.logs', ");
  });

  it('floors the estimated count with a service, never rounding it up', () => {
    const hook = source('ui/app/hooks/useMetricFirst.ts');
    expect(hook).toContain('withService: Math.floor(total * share)');
    expect(hook).not.toMatch(/Math\.round\(/);
  });

  it('wires the metric-first reads where the log quality and the RCA logs were read', () => {
    for (const path of [
      'ui/app/features/assessment/useAssessment.ts',
      'ui/app/features/logs/ErrorConsole.tsx',
      'ui/app/features/wrapup/useWrapupViewModel.ts',
      'ui/app/hooks/useInsightSignals.ts',
      'ui/app/pages/LogsAndDataQuality.tsx',
    ]) {
      expect(source(path), path).toContain('useLogQuality(');
      expect(source(path), path).not.toMatch(/useCatalogQuery\(['"]log\.quality['"]/);
    }
    expect(source('ui/app/pages/ProblemsRca.tsx')).toContain('useRcaLogs(scope)');
  });

  it('derives the six problem panels from one digest, exactly as their queries', () => {
    const rows = [
      { name: 'CPU saturation', category: 'RESOURCE_CONTENTION', status: 'ACTIVE', start: '2026-11-27T01:30:00.000000000Z', openNs: 7200e9, rcaId: 'HOST-1', rcaName: 'host-a', affected: ['host-a'] },
      { name: 'CPU saturation', category: 'RESOURCE_CONTENTION', status: 'CLOSED', start: '2026-11-27T02:10:00.000000000Z', openNs: null, rcaId: 'HOST-1', rcaName: 'host-a', affected: ['host-a', 'svc-b'] },
      { name: 'Failure rate', category: 'ERROR', status: 'ACTIVE', start: '2026-11-27T08:00:00.000000000Z', openNs: 3600e9, rcaId: null, rcaName: null, affected: [] },
    ];
    expect([...DIGEST_IDS].sort()).toEqual(['prob.exposure', 'prob.exposure.rca', 'prob.recurrent.total', 'prob.summary', 'prob.timeline', 'prob.topentities.total']);
    expect(fromDigest('prob.summary', rows)).toEqual([
      { 'event.category': 'RESOURCE_CONTENTION', 'event.status': 'ACTIVE', problems: 1 },
      { 'event.category': 'RESOURCE_CONTENTION', 'event.status': 'CLOSED', problems: 1 },
      { 'event.category': 'ERROR', 'event.status': 'ACTIVE', problems: 1 },
    ]);
    expect(fromDigest('prob.timeline', rows)).toEqual([
      { interval: '2026-11-27T00:00:00.000000000Z', problems: 2 },
      { interval: '2026-11-27T06:00:00.000000000Z', problems: 1 },
    ]);
    expect(fromDigest('prob.exposure', rows)).toEqual([{ activeProblems: 2, totalOpenNs: 10800e9, avgOpenNs: 5400e9, oldestOpenNs: 7200e9 }]);
    expect(fromDigest('prob.exposure.rca', rows)).toEqual([{ activeProblems: 1, totalOpenNs: 7200e9, avgOpenNs: 7200e9, oldestOpenNs: 7200e9 }]);
    expect(fromDigest('prob.recurrent.total', rows)).toEqual([{ patterns: 1, candidates: 0, recurringVolume: 2, allVolume: 3, worst: 2 }]);
    expect(fromDigest('prob.topentities.total', rows)).toEqual([{ entities: 2, problems: 3 }]);
    expect(fromDigest('prob.mttx', rows)).toBeNull();
    expect(grailTimestamp(Date.UTC(2026, 10, 27) * 1e6)).toBe('2026-11-27T00:00:00.000000000Z');
  });

  it('reads the digest over the same 7 days and the same records as the panels it replaces', () => {
    const digest = getQuery('prob.digest');
    expect(digest.dql).toContain('filter not dt.davis.is_duplicate');
    expect(digest.timeframe).toEqual({ relative: 'now-7d', label: 'timeframe.pinned.7d' });
    expect(digest.guards?.maxResultRecords).toBe(20000);
  });
});
