import { describe, expect, it } from 'vitest';
import { serviceSignals } from '../features/wrapup/prints/analysis/anomalies';
import type { MinuteSeries } from '../features/wrapup/prints/types';

const START = '2026-12-08T10:00:00.000Z';
const series = (values: (number | null)[]): MinuteSeries => ({ startIso: START, stepMs: 60_000, values });

/** 40 minutes: 100 requests a minute with a 50 ms p90, except the minutes given. */
function service(over: Record<number, { req: number; p90Ms: number }>) {
  const req = Array.from({ length: 40 }, (_, i) => over[i]?.req ?? 100);
  const p90 = Array.from({ length: 40 }, (_, i) => (over[i]?.p90Ms ?? 50) * 1000);
  return {
    id: 'SERVICE-1',
    name: 'svc',
    requests: series(req),
    failures: series(req.map(() => 0)),
    p90Us: series(p90),
    totals: { requests: req.reduce((a, b) => a + b, 0), failures: 0 },
  };
}

const anchor = Date.parse(START) + 30 * 60_000;

describe('3.9.10 — the p90 of a quiet minute', () => {
  it('a single slow request on a quiet minute is not a spike', () => {
    const signals = serviceSignals(service({ 33: { req: 1, p90Ms: 3_774_000 } }), anchor);
    expect(signals.p90?.spike).toBe(false);
    expect(signals.p90?.worstMs).toBe(50);
  });

  it('quiet minutes never make the usual p90', () => {
    const quiet: Record<number, { req: number; p90Ms: number }> = {};
    for (let i = 0; i < 30; i += 2) quiet[i] = { req: 3, p90Ms: 86_100 };
    const signals = serviceSignals(service(quiet), anchor);
    expect(signals.p90?.baselineMs).toBe(50);
  });

  it('an incident minute with a few requests still shows its spike', () => {
    const signals = serviceSignals(service({ 33: { req: 8, p90Ms: 20_000 } }), anchor);
    expect(signals.p90?.spike).toBe(true);
    expect(signals.p90?.worstMs).toBe(20_000);
    expect(signals.p90?.baselineMs).toBe(50);
  });
});

import { aiSpanNames, aiSpanRows } from '../models/aiObservability';
import { getQuery } from '../queries/catalog';

describe('3.9.10 — the AI spans', () => {
  it('reads a 1:10 sample over a pinned 24 h, a list of 30, on the spans scope already declared', () => {
    const entry = getQuery('ai.spans');
    expect(entry.dql).toContain('fetch spans, samplingRatio: 10');
    expect(entry.dql).toMatch(/\| limit 30$/);
    expect(entry.requiredScope).toBe('storage:spans:read');
    expect(entry.timeframe).toEqual({ relative: 'now-24h', label: 'timeframe.pinned.24h' });
    expect(entry.economy).toBe('on-demand');
    expect(entry.dql).not.toMatch(/usage\.(input|output)_tokens/);
  });

  it('shapes the rows: nanoseconds to ms, a name not reported kept null, the failed share', () => {
    const rows = aiSpanRows([
      { operation: 'chat', agent: null, tool: null, provider: 'anthropic', model: 'm1', service: 'svc', spans: 4, failed: 1, p50: 69_081_816_832, p90: 149_595_005_952 },
      { operation: null, agent: null, tool: null, provider: 'anthropic', model: null, service: 'svc', spans: 0, failed: 0, p50: null, p90: null },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.failedPct).toBe(25);
    expect(Math.round(rows[0]!.p50Ms!)).toBe(69_082);
    expect(rows[0]!.agent).toBeNull();
    expect(aiSpanNames(rows)).toEqual({ agents: 0, tools: 0 });
  });
});

import { isFirefox } from '../features/wrapup/screenauto/ScreenAutoTab';

describe('3.9.10 — the lens in Firefox', () => {
  it('knows Firefox from its user agent, never Chrome or Edge', () => {
    expect(isFirefox('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0')).toBe(true);
    expect(isFirefox('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0')).toBe(false);
    expect(isFirefox('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')).toBe(false);
  });
});

import { WHATS_NEW } from '../components/HelpPanels';
import { textFor } from '../i18n/strings';

describe('3.9.10 — What’s new', () => {
  it('opens on 3.9.10 in three languages and keeps ten', () => {
    // 3.9.20 opens it now: 3.9.10's own entry (i138) left the ten; its text stays in the dictionary.
    expect(WHATS_NEW.some((entry) => entry.key === 'help.whatsNew.i138')).toBe(false);
    expect(WHATS_NEW[9]).toEqual({ key: 'help.whatsNew.i139', published: '2026-12-08' });
    expect(WHATS_NEW[8]).toEqual({ key: 'help.whatsNew.i140', published: '2026-12-08' });
    expect(WHATS_NEW).toHaveLength(10);
    for (const locale of ['en', 'pt-BR', 'es'] as const) expect(textFor('help.whatsNew.i138', locale)).toMatch(/^3\.9\.10 — /);
  });
});

import { pocDay } from '../models/pocDay';

describe('3.9.10 — the header’s PoC day (proposal v13, option A)', () => {
  it('counts calendar days from the plan, says nothing without a start date', () => {
    expect(pocDay(null, null, '2026-12-08')).toBeNull();
    expect(pocDay('2026-12-03', '2026-12-16', '2026-12-08')).toEqual({ kind: 'day', day: 6, total: 14 });
    expect(pocDay('2026-12-03', null, '2026-12-03')).toEqual({ kind: 'day', day: 1, total: null });
    expect(pocDay('2026-12-10', '2026-12-20', '2026-12-08')).toEqual({ kind: 'before', start: '2026-12-10' });
    expect(pocDay('2026-11-01', '2026-11-14', '2026-12-08')).toEqual({ kind: 'after', end: '2026-11-14' });
    expect(pocDay('2026-12-03', '2026-12-16', '2026-12-16')).toEqual({ kind: 'day', day: 14, total: 14 });
  });
});

import { readFileSync } from 'node:fs';

describe('3.9.11 — the header compact again', () => {
  it('keeps the customer card as tall as the fields, and gives language and window their icons', () => {
    const css = readFileSync('ui/app/engine/shell.css', 'utf8');
    expect(css).toMatch(/\.pvs-hdr__card \{[^}]*block-size: var\(--dt-spacings-size-32\);/);
    expect(css).toMatch(/\.pvs-hdr__tile \{[^}]*inline-size: 24px;[^}]*block-size: 24px;/);
    const header = readFileSync('ui/app/components/StudioHeader.tsx', 'utf8');
    expect(header).toContain('<WorldmapIcon aria-hidden="true" />');
    expect(header).toContain('<ClockIcon aria-hidden="true" />');
  });
});
