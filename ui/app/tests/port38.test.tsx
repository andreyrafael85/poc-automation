import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { fireEvent, render, screen } from '@testing-library/react';
import { toBucketContext, toQualityRows } from '../models/logQuality';
import { describe, expect, it, vi } from 'vitest';
import { AppRoot } from '@dynatrace/strato-components/core';

import { fromDigest, DIGEST_IDS, grailTimestamp } from '../queries/digest';
import { CATALOG, getQuery } from '../queries/catalog';
import { CLEAN_QUALITY } from '../queries/grailMetadata';
import { BUDGET_WARN_SHARE, budgetState, readSince } from '../features/consumption/economy';
import { catalogIdOf, dayReads } from '../features/consumption/appReads';
import { budgetPct } from '../features/consumption/ConsumptionLayers';
import { parsePocPlan } from '../models/pocPlan';
import { ALL_KEYS, LOCALES, LOCALE_LABELS, LOCALE_TAG, textFor, translate } from '../i18n/strings';
import { ES_STRINGS } from '../i18n/es';
import { triageText } from '../features/triage/triage';
import { weeklyText } from '../features/weekly/weekly';
import { QueryStateBoundary } from '../components/QueryStateBoundary';
import { StudioProvider } from '../config/StudioContext';
import type { CatalogQueryResult } from '../hooks/useCatalogQuery';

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
    // Next release: the records with a service are read in full — an exact count, never a sample shown as final.
    expect(getQuery('log.quality.service').dql).not.toContain('samplingRatio');
    expect(getQuery('log.quality.service').economy).toBe('on-demand');
    const hook = source('ui/app/hooks/useMetricFirst.ts');
    expect(hook).toContain("useCatalogQuery('log.quality', ");
    expect(hook).toContain("useCatalogQuery('rca.logs', ");
  });

  it('shows the counts at once and the records with a service as "not read" until their read answers', () => {
    const hook = source('ui/app/hooks/useMetricFirst.ts');
    expect(hook).toContain("withService: answered ? (withService.get(str(record, 'status') ?? '') ?? 0) : null");
    expect(hook).not.toMatch(/Math\.round\(|samplingRatio|platform-estimate/);
    // A null count stays null through the models: no 0 % for data that was not read.
    expect(toQualityRows([{ status: 'INFO', total: 10, withService: null }])[0]?.withService).toBeNull();
    expect(toQualityRows([{ status: 'INFO', total: 10, withService: 4 }])[0]?.withService).toBe(4);
    expect(toBucketContext([{ bucket: 'b', total: 10, withService: null }])[0]?.withService).toBeNull();
  });

  it('wires the metric-first reads where the log quality and the RCA logs were read', () => {
    for (const path of [
      'ui/app/features/assessment/useAssessment.ts',
      'ui/app/features/logs/ErrorConsole.tsx',
      'ui/app/features/wrapup/useWrapupViewModel.ts',
      'ui/app/hooks/useInsightSignals.ts',
      'ui/app/pages/LogsAndDataQuality.tsx',
    ]) {
      expect(source(path), path).toMatch(/useLogQuality(Parts)?\(/);
      expect(source(path), path).not.toMatch(/useCatalogQuery\(['"]log\.quality['"]/);
    }
    // 3.9.18: the reserve log read waits for an incident that names a namespace.
    expect(source('ui/app/pages/ProblemsRca.tsx')).toContain('useRcaLogs(scope, incidentNamespaces)');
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

describe('economy mode and the PoC read budget', () => {
  it('marks only the heavier billable reads as on demand in economy mode', () => {
    const onDemand = Object.values(CATALOG).filter((entry) => entry.economy === 'on-demand').map((entry) => entry.id).sort();
    // 3.9.10: the AI spans (a 1:10 sample of the traces) wait too.
    expect(onDemand).toEqual(['ai.spans', 'biz.events.total', 'log.errors.grouped', 'log.quality', 'log.quality.service', 'rum.sessions']);
  });

  it('warns at 80 % of the budget and spends it at 100 %; no budget, no level', () => {
    expect(BUDGET_WARN_SHARE).toBe(0.8);
    expect(budgetState(null, 10).level).toBe('none');
    expect(budgetState(100, null).level).toBe('none');
    expect(budgetState(100, 79).level).toBe('ok');
    expect(budgetState(100, 80).level).toBe('warn');
    expect(budgetState(100, 100).level).toBe('spent');
    const day = Date.UTC(2026, 10, 20);
    expect(readSince([{ dayMs: day, readBytes: 2 * 1024 ** 3 }, { dayMs: day + 86_400_000, readBytes: 1024 ** 3 }], day + 1)).toBe(1);
  });

  it('floors the share of the budget shown, never rounding it up', () => {
    expect(budgetPct(budgetState(100, 79.9).pct)).toBe(79);
    expect(budgetPct(budgetState(100, 99.99).pct)).toBe(99);
    expect(budgetPct(null)).toBe(0);
    expect(source('ui/app/features/consumption/ConsumptionLayers.tsx')).not.toMatch(/Math\.round\(state\.pct|Math\.round\(BUDGET/);
  });

  it('keeps the budget and the economy mode inside the plan, refusing a slip of zeros', () => {
    expect(parsePocPlan({ consumption: { budgetGiB: 500, economy: true } })?.consumption).toEqual({ budgetGiB: 500, economy: true });
    expect(parsePocPlan({ consumption: { budgetGiB: 5e9, economy: false } })?.consumption).toBeUndefined();
    expect(parsePocPlan({ consumption: { budgetGiB: null, economy: false } })?.consumption).toBeUndefined();
  });

  it('keeps the budget once in Settings, a tool of its own (3.9.1 on 3.8.8) — volume, not money', () => {
    const settings = source('ui/app/pages/Settings.tsx');
    expect(settings).toContain('<RailSection id="budget" step={step}>\n          <BudgetSettings />');
    expect(settings.split('<BudgetSettings />').length).toBe(2);
  });

  it('waits for "Read now" in economy mode and runs the read on the click', () => {
    const entry = getQuery('log.errors.grouped');
    const release = vi.fn();
    const result: CatalogQueryResult = {
      entry,
      records: [],
      raw: undefined,
      quality: CLEAN_QUALITY,
      outcome: 'deferred',
      provenance: 'loading',
      evidence: { queryId: entry.id, source: entry.domain, timeframe: 'last 24 hours' },
      timeframe: { startIso: '2026-08-30T12:00:00.000Z', endIso: '2026-08-31T12:00:00.000Z', label: 'last 24 hours', expression: 'now-24h' },
      missingScopes: [],
      errorMessage: null,
      isLoading: false,
      refetch: () => undefined,
      release,
    };
    render(
      <AppRoot>
        <StudioProvider>
          <QueryStateBoundary result={result}>
            <div>PAYLOAD</div>
          </QueryStateBoundary>
        </StudioProvider>
      </AppRoot>,
    );
    expect(screen.queryByText('PAYLOAD')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('deferred-read-log.errors.grouped'));
    expect(release).toHaveBeenCalledTimes(1);
  });
});

describe('the data the app read on the tenant', () => {
  it('reads the platform record of its own queries at 0 B', () => {
    for (const id of ['app.query.daily', 'app.query.top'] as const) {
      expect(getQuery(id).validation.scannedBytesOnDemand, id).toBe(0);
      expect(getQuery(id).dql).toContain('"my.poc.automation"');
    }
    expect(getQuery('app.query.top').guards?.maxResultRecords).toBe(15);
  });

  it('orders the days and matches a recorded query to its catalog entry by its text', () => {
    expect(dayReads([{ day: '2026-11-21T00:00:00.000000000Z', queries: 2, readBytes: 5 }, { day: '2026-11-20T00:00:00.000000000Z', queries: 1, readBytes: 3 }]).map((day) => day.readBytes)).toEqual([3, 5]);
    expect(catalogIdOf(getQuery('prob.summary').dql.replace(/\n/g, '\n  '))).toBe('prob.summary');
    expect(catalogIdOf('fetch logs | limit 1')).toBeNull();
  });

  it('shows data read only: no price, no projection, no cost of the app', () => {
    for (const path of ['ui/app/features/consumption/ConsumptionLayers.tsx', 'ui/app/features/consumption/appReads.ts']) {
      const text = source(path);
      expect(text, path).not.toContain('PUBLIC_QUERY_USD_PER_GIB');
      expect(text, path).not.toContain('AppCostProjection');
      expect(text, path).not.toContain('readProjection');
    }
  });
});

describe('Spanish (es)', () => {
  it('is a third language with its own label and number format', () => {
    expect(LOCALES).toContain('es');
    expect(LOCALE_LABELS.es).toBe('Español');
    expect(LOCALE_TAG.es).toBe('es-419');
  });

  it('has a Spanish text for every key, with the same placeholders as English', () => {
    const names = (text: string) => [...text.matchAll(/\{(\w+)(\||\})/g)].map((match) => match[1]).sort().join(',');
    const missing: string[] = [];
    const mismatched: string[] = [];
    for (const key of ALL_KEYS) {
      const es = textFor(key, 'es');
      if (es.trim() === '') missing.push(key);
      if (names(textFor(key, 'en')) !== names(es)) mismatched.push(key);
    }
    expect(missing).toEqual([]);
    expect(mismatched).toEqual([]);
  });

  it('keeps no Spanish entry for a key the dictionary does not have', () => {
    const keys = new Set<string>(ALL_KEYS);
    expect(Object.keys(ES_STRINGS).filter((key) => !keys.has(key))).toEqual([]);
  });

  it('never falls back to English for a key this branch added', () => {
    const fallback = ALL_KEYS.filter((key) => textFor(key, 'es') === textFor(key, 'en') && textFor(key, 'en').length > 45);
    expect(fallback).toEqual([]);
  });

  it('reads Spanish on screen and in the workflow actions', () => {
    expect(translate('shell.refresh', 'es')).toBe('Actualizar');
    expect(translate('nav.settings', 'es')).not.toBe(translate('nav.settings', 'en'));
    expect(translate('stage.manage', 'es')).toBe('Preparación');
    expect(translate('econ.deferred.read', 'es')).toBe('Leer ahora');
    expect(triageText('triage.sec.root', 'es')).not.toBe(triageText('triage.sec.root', 'en'));
    expect(weeklyText('weekly.sec.links', 'es')).toBeTruthy();
  });

  it('names no person in any language', () => {
    for (const key of ALL_KEYS) for (const locale of LOCALES) expect(textFor(key, locale), `${key} / ${locale}`).not.toMatch(/desarrollad[ao] por|developed by|desenvolvid[ao] por|built by/i);
  });

  it('opens Pulse in Spanish when the app speaks Spanish', () => {
    for (const path of ['ui/app/pages/PulseAssessment.tsx', 'ui/app/components/PulseFindings.tsx', 'ui/app/features/valueCycle/ValueCycleGuide.tsx']) {
      expect(source(path), path).toContain("locale === 'es' ? 'es'");
    }
  });
});
