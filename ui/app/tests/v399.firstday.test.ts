import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { firstDaySetup, firstDayWords } from '../features/builder/FirstDayKit';
import { pdfWidthsSource } from '../features/builder/impactPdf';
import {
  buildFirstDayWorkflow,
  FIRSTDAY_ACTOR_POLICY,
  FIRSTDAY_DQL,
  FIRSTDAY_PDF_SOURCE,
  FIRSTDAY_SHAPE_SOURCE,
  FIRSTDAY_TASKS,
  firstDayQueries,
  firstDayReportWords,
  firstDayScript,
  PDF_WRITER_SOURCE,
} from '../features/builder/pocFirstDay';
import { translate, type Locale, type StringKey } from '../i18n/strings';
import { EMPTY_POC_PLAN } from '../models/pocPlan';
import { getQuery } from '../queries/catalog';

/**
 * 3.9.9 — the "First day of the PoC" report (the owner's order of 2026-12-07): a workflow whose one script reads the first 24
 * hours and writes them as a PDF for the customer. Positive in its words, never in its figures: what was not read is left
 * out, a share is cut and never rounded up, a list is never added up, and there is no money. Set PVS_FIRSTDAY_PDF_DIR to
 * keep the PDFs for a look.
 */

const t = (locale: Locale) => (key: StringKey, values?: Record<string, string>) => translate(key, locale, values);
type Lib = Record<string, (...args: never[]) => unknown>;
const lib = (locale: Locale = 'en', thousands: ',' | '.' = ',', setup: string[] = ['PoC planned from 1 Dec to 15 Dec', '4 dashboards ready on the environment'], start: string | null = '2026-12-06') => {
  const words = firstDayWords(t(locale), 'Acme Corp');
  const cfg = { words: firstDayReportWords(words), customer: words.customer, thousands, servicesShown: 5, techShown: 14, setup, start };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const make = new Function(
    'CFG',
    `${FIRSTDAY_SHAPE_SOURCE}\n${pdfWidthsSource()}\n${PDF_WRITER_SOURCE}\n${FIRSTDAY_PDF_SOURCE}\nreturn { firstDayPdf, firstDayEmail, firstDaySubject, fdInventory, fdTech, fdTraffic, fdServices, fdProblems, fdRum, fdLogs, fdCloud, fdSecurity, fdPct, fdDec, fdDuration, fdMs, CFG };`,
  );
  return (make as (config: typeof cfg) => unknown)(cfg) as Lib & { CFG: typeof cfg };
};
const call = <R>(fn: unknown, ...args: unknown[]) => (fn as (...a: unknown[]) => R)(...args);

const FROM = '2026-12-06T12:00:00.000Z';
const TO = '2026-12-07T12:00:00.000Z';
const hourOf = (i: number) => new Date(Date.parse(FROM) + i * 3600e3).toISOString().replace('.000Z', '.000000000Z');

/** A made-up first day, as the reads return it. */
const reads = () => ({
  inventory: [
    { category: 'Hosts', value: 24 },
    { category: 'Services', value: 187 },
    { category: 'Web applications', value: 3 },
    { category: 'Mobile applications', value: 0 },
    { category: 'Process instances', value: 912 },
    { category: 'Kubernetes clusters', value: 2 },
    { category: 'Kubernetes workloads', value: 143 },
    { category: 'Synthetic monitors', value: 6 },
    { category: 'Synthetic monitors (browser)', value: 2 },
    { category: 'Synthetic monitors (HTTP)', value: 4 },
  ],
  technologies: [
    { softwareTechnologies: 'type:JAVA,edition:OpenJDK,version:17.0.2', instances: 40 },
    { softwareTechnologies: 'type:JAVA,edition:OpenJDK,version:11', instances: 12 },
    { softwareTechnologies: 'type:NODE_JS,edition:null,version:20.1', instances: 30 },
    { softwareTechnologies: 'type:DYNATRACE_ONEAGENT,edition:null,version:1.3', instances: 24 },
    { softwareTechnologies: 'type:KAFKA,edition:null,version:3.6.0', instances: 6 },
    { softwareTechnologies: 'type:POSTGRESQL,edition:null,version:15', instances: 4 },
    { softwareTechnologies: null, instances: 3 },
  ],
  traffic: [{ requests: Array.from({ length: 24 }, (_, i) => 150_000 + (i === 14 ? 90_000 : i * 1_000)), failures: Array.from({ length: 24 }, () => 700), responseTime: Array.from({ length: 24 }, (_, i) => (i === 3 ? null : 84_000)) }],
  services: Array.from({ length: 8 }, (_, i) => ({ name: `service-${i + 1}`, serviceId: `SERVICE-${i}`, totalRequests: 900_000 - i * 100_000, totalFailures: i * 1_000, avgResponseTimeUs: 42_000 + i * 310_000 })),
  problems: [
    { hour: hourOf(2), category: 'ERROR', problems: 7, rooted: 5, closed: 6, closedNs: 6 * 18 * 60e9, timed: 6 },
    { hour: hourOf(2), category: 'SLOWDOWN', problems: 3, rooted: 3, closed: 3, closedNs: 3 * 30 * 60e9, timed: 3 },
    { hour: hourOf(17), category: 'RESOURCE_CONTENTION', problems: 2, rooted: 0, closed: 1, closedNs: 95 * 60e9, timed: 1 },
  ],
  rum: [
    { 'frontend.name': 'shop', actions: 37_396, satisfied: 31_950, tolerating: 5_416, frustrated: 30 },
    { 'frontend.name': 'admin', actions: 10_762, satisfied: 4_040, tolerating: 1_362, frustrated: 5_360 },
  ],
  logs: [
    { 'event.type': 'Log Management & Analytics - Ingest & Process', bytes: 22_934_202_611, events: 24 },
    { 'event.type': 'Log Management & Analytics - Query', bytes: 60_754_085_732, events: 24 },
  ],
  cloud: [
    { cloudType: 'EC2', hosts: 14 },
    { cloudType: 'GOOGLE_CLOUD_PLATFORM', hosts: 3 },
    { cloudType: 'AZURE', hosts: 2 },
  ],
  security: [
    { level: 'CRITICAL', technology: 'JAVA', vulnerabilities: 18 },
    { level: 'HIGH', technology: 'JAVA', vulnerabilities: 204 },
    { level: 'MEDIUM', technology: 'NODE_JS', vulnerabilities: 476 },
  ],
});
type Reads = Partial<Record<keyof ReturnType<typeof reads>, unknown>>;
const shaped = (l: ReturnType<typeof lib>, r: Reads = reads()) => ({
  from: FROM,
  to: TO,
  inventory: call(l.fdInventory, r.inventory ?? null),
  technologies: call(l.fdTech, r.technologies ?? null, 14),
  cloud: call(l.fdCloud, r.cloud ?? null),
  traffic: call(l.fdTraffic, r.traffic ?? null),
  services: call(l.fdServices, r.services ?? null, 5),
  problems: call(l.fdProblems, r.problems ?? null, FROM),
  rum: call(l.fdRum, r.rum ?? null),
  logs: call(l.fdLogs, r.logs ?? null),
  security: call(l.fdSecurity, r.security ?? null),
});
const pdfOf = (l: ReturnType<typeof lib>, d: unknown) => call<{ bytes: Uint8Array; pages: number }>(l.firstDayPdf, d, l.CFG);
const textOf = (bytes: Uint8Array) => {
  const raw = Buffer.from(bytes).toString('latin1');
  return [...raw.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1]!.replace(/\\([()\\])/g, '$1')).join('\n');
};
const keep = (name: string, bytes: Uint8Array) => {
  const dir = process.env.PVS_FIRSTDAY_PDF_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), bytes);
};

describe('the first-day reads', () => {
  it('carry the catalog’s own validated queries, and two of their own for the hourly shape', () => {
    const q = firstDayQueries() as unknown as Record<'inventory' | 'technologies' | 'services' | 'rum' | 'logs' | 'cloud' | 'security' | 'traffic', { dql: string; window: string }>;
    expect(q.inventory.dql).toBe(getQuery('cov.inventory').dql);
    expect(q.technologies.dql).toBe(getQuery('proc.technologies').dql);
    expect(q.services.dql).toBe(getQuery('svc.ranking').dql);
    expect(q.rum.dql).toBe(getQuery('rum.funnel').dql);
    expect(q.logs.dql).toBe(getQuery('log.ingest').dql);
    expect(q.cloud.dql).toBe(getQuery('cloud.hosts').dql);
    expect(q.security.dql).toBe(getQuery('sec.posture').dql);
    expect(q.security.window).toBe('recent');
    expect(q.traffic.dql).toBe(FIRSTDAY_DQL.traffic);
    expect(FIRSTDAY_DQL.traffic).toContain('interval: 1h');
    // One record per problem, duplicates out, only those that began in the window.
    expect(FIRSTDAY_DQL.problems).toContain('not(dt.davis.is_duplicate)');
    expect(FIRSTDAY_DQL.problems).toContain('dedup event.id');
    expect(FIRSTDAY_DQL.problems).toContain('event.start >= toTimestamp("{F}")');
  });

  it('never reads money: no cost, price or currency in any query or word', () => {
    const all = Object.values(firstDayQueries()).map((q) => q.dql).join('\n') + JSON.stringify(firstDayReportWords(firstDayWords(t('en'), 'Acme')));
    expect(all).not.toMatch(/\bcost\b|price|currency|USD|R\$|billed_usd/i);
  });
});

describe('the shaping of each read', () => {
  const l = lib();
  it('adds up the inventory categories once (the synthetic split is not counted twice) and leaves an absent read out', () => {
    const inv = call<Record<string, number | null>>(l.fdInventory, reads().inventory);
    expect(inv.total).toBe(24 + 187 + 3 + 0 + 912 + 2 + 143 + 6);
    expect(inv.hosts).toBe(24);
    expect(call(l.fdInventory, null)).toBeNull();
    expect(call(l.fdInventory, [])).toBeNull();
  });

  it('names each technology once, without Dynatrace’s own agent', () => {
    const tech = call<{ count: number; names: string[] }>(l.fdTech, reads().technologies, 14);
    expect(tech.names).toEqual(['JAVA', 'NODE JS', 'KAFKA', 'POSTGRESQL']);
    expect(tech.count).toBe(4);
    expect(call(l.fdTech, [{ softwareTechnologies: 'type:DYNATRACE_ONEAGENT' }], 14)).toBeNull();
  });

  it('reads the traffic hour by hour, and the problems by the hour they began', () => {
    const traffic = call<{ requests: number; failures: number; hourly: number[]; responseUs: number }>(l.fdTraffic, reads().traffic);
    expect(traffic.hourly).toHaveLength(24);
    expect(traffic.requests).toBe(traffic.hourly.reduce((a, b) => a + b, 0));
    expect(traffic.failures).toBe(24 * 700);
    expect(traffic.responseUs).toBe(84_000);
    expect(call(l.fdTraffic, [{ requests: [0, 0], failures: [0, 0] }])).toBeNull();
    const problems = call<{ total: number; rooted: number; closed: number; mttrNs: number; hourly: number[]; categories: { name: string; n: number }[] }>(l.fdProblems, reads().problems, FROM);
    expect(problems.total).toBe(12);
    expect(problems.rooted).toBe(8);
    expect(problems.closed).toBe(10);
    expect(problems.hourly[2]).toBe(10);
    expect(problems.hourly[17]).toBe(2);
    expect(problems.categories[0]).toEqual({ name: 'ERROR', n: 7 });
    expect(Math.round(problems.mttrNs / 60e9)).toBe(Math.round((6 * 18 + 3 * 30 + 95) / 10));
    // A quiet day is a reading (zero problems), not an absence.
    expect(call<{ total: number }>(l.fdProblems, [], FROM).total).toBe(0);
    expect(call(l.fdProblems, null, FROM)).toBeNull();
  });

  it('lists the busiest services only (a list, never a total), and keeps logs to the ingest row', () => {
    expect(call<unknown[]>(l.fdServices, reads().services, 5)).toHaveLength(5);
    expect(call<{ bytes: number }>(l.fdLogs, reads().logs).bytes).toBe(22_934_202_611);
    expect(call(l.fdLogs, [{ 'event.type': 'Log Management & Analytics - Query', bytes: 5 }])).toBeNull();
    expect(call<{ hosts: number; providers: { name: string }[] }>(l.fdCloud, reads().cloud)).toMatchObject({ hosts: 19, providers: [{ name: 'AWS' }, { name: 'Google Cloud' }, { name: 'Azure' }] });
    expect(call(l.fdSecurity, reads().security)).toEqual({ total: 698, critical: 18, high: 204 });
    expect(call(l.fdRum, reads().rum)).toEqual({ actions: 48_158, satisfied: 35_990, apps: 2 });
  });

  it('cuts a share, never rounds it up, and writes durations and times in words', () => {
    expect(call(l.fdPct, 99_996, 100_000, l.CFG)).toBe('99.99');
    expect(call(l.fdPct, 1, 3, l.CFG)).toBe('33.33');
    expect(call(l.fdPct, 5, 5, l.CFG)).toBe('100');
    expect(call(l.fdPct, 5, 0, l.CFG)).toBeNull();
    expect(call(l.fdDec, 21.359, 1, lib('pt-BR', '.').CFG)).toBe('21,3');
    expect(call(l.fdDuration, 95 * 60e9, l.CFG)).toBe('1 h 35 min');
    expect(call(l.fdMs, 84_000, l.CFG)).toBe('84 ms');
    expect(call(l.fdMs, 2_340_000, l.CFG)).toBe('2.34 s');
  });
});

describe('the first-day PDF', () => {
  it.each(['en', 'pt-BR', 'es'] as const)('is a valid PDF with the whole day in %s', (locale) => {
    const l = lib(locale, locale === 'en' ? ',' : '.');
    const pdf = pdfOf(l, shaped(l));
    keep(`first-day-${locale}.pdf`, pdf.bytes);
    const raw = Buffer.from(pdf.bytes).toString('latin1');
    expect(raw.startsWith('%PDF-1.')).toBe(true);
    expect(raw.trimEnd().endsWith('%%EOF')).toBe(true);
    // Every object sits where the cross-reference table says.
    const xref = raw.lastIndexOf('xref\n');
    const offsets = [...raw.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    offsets.forEach((offset, i) => expect(raw.slice(offset, offset + String(i + 1).length + 6)).toBe(`${i + 1} 0 obj`));
    expect(pdf.pages).toBeGreaterThanOrEqual(2);
    expect(pdf.pages).toBeLessThanOrEqual(3);
    const text = textOf(pdf.bytes);
    const sep = locale === 'en' ? ',' : '.';
    expect(text).toContain(`1${sep}277`); // the entities
    expect(text).toContain('Acme Corp');
    expect(text).toContain('service-1');
    expect(text).not.toContain('service-6');
    expect(text).toContain('JAVA');
    expect(text).not.toMatch(/undefined|NaN|\{\w+\}/);
  });

  it('leaves out every part that was not read, and still says what it has', () => {
    const l = lib('en', ',', []);
    const d = shaped(l, { inventory: reads().inventory, problems: [] });
    const pdf = pdfOf(l, d);
    keep('first-day-sparse.pdf', pdf.bytes);
    const text = textOf(pdf.bytes);
    const w = l.CFG.words;
    expect(text).toContain(w.secSees);
    expect(text).not.toContain(w.secServices);
    expect(text).not.toContain(w.secTech);
    expect(text).not.toContain(w.secMore);
    expect(text).not.toContain(w.secSetup);
    expect(text).not.toContain(w.chartRequests);
    expect(text).not.toMatch(/undefined|NaN|\{\w+\}/);
    // Nothing read at all: still a valid page with the lead and the next steps, no figure.
    const none = pdfOf(l, shaped(l, {}));
    expect(none.pages).toBe(1);
    expect(textOf(none.bytes)).not.toContain(w.kpiEntities);
  });

  it('gives the same bytes for the same reading, and survives hostile names', () => {
    const l = lib();
    const a = pdfOf(l, shaped(l));
    const b = pdfOf(l, shaped(l));
    expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
    const r = reads();
    r.services[0]!.name = 'svc (prod) \\ "x" 😀 — ação/çã'.repeat(4);
    const hostile = pdfOf(l, shaped(l, r));
    expect(Buffer.from(hostile.bytes).toString('latin1')).toContain('%%EOF');
  });
});

describe('“first day” is said only of the first day', () => {
  it('titles a later run “24 hours of the PoC”, in the PDF, the subject and the e-mail', () => {
    const first = lib('en');
    expect(textOf(pdfOf(first, shaped(first)).bytes)).toContain('The first day of the PoC');
    expect(textOf(pdfOf(first, shaped(first)).bytes)).toContain('FIRST 24 HOURS');
    // The same reading on a PoC that began a week before: the last 24 hours, never "the first day".
    const later = lib('en', ',', [], '2026-11-29');
    const text = textOf(pdfOf(later, shaped(later)).bytes);
    expect(text).toContain('24 hours of the PoC');
    expect(text).toContain('LAST 24 HOURS');
    expect(text).not.toContain('first day');
    expect(call<string>(later.firstDaySubject, shaped(later), later.CFG)).toBe('24 hours of the PoC · Acme Corp: 1,277 entities observed');
    expect(call<string>(later.firstDayEmail, shaped(later), later.CFG, '', '')).toContain('in the last 24 hours');
    // No start date saved: the SE's own Run is taken as the first day.
    const none = lib('en', ',', [], null);
    expect(call<string>(none.firstDaySubject, shaped(none), none.CFG)).toMatch(/^First day of the PoC/);
    // The lead never says the entities were discovered within the window.
    expect(first.CFG.words.lead).not.toMatch(/^In 24 hours/);
  });
});

describe('the e-mail', () => {
  it('lists only what was read, links the PDF and carries no attachment promise', () => {
    const l = lib('pt-BR', '.');
    const md = call<string>(l.firstDayEmail, shaped(l), l.CFG, 'https://x.apps.dynatrace.com/platform/document/v1/documents/abc/content?filename=poc-first-day.pdf', '');
    expect(md).toContain('**1.277 entidades**');
    expect(md).toContain('(https://x.apps.dynatrace.com/platform/document/v1/documents/abc/content?filename=poc-first-day.pdf)');
    expect(md).not.toMatch(/anex/i);
    expect(md).not.toMatch(/undefined|NaN|\{\w+\}/);
    const bare = call<string>(l.firstDayEmail, shaped(l, {}), l.CFG, '', 'no permission');
    expect(bare).toContain(l.CFG.words.pdfFailed);
    expect(call<string>(l.firstDaySubject, shaped(l), l.CFG)).toBe('Primeiro dia da PoC · Acme Corp: 1.277 entidades observadas');
    expect(call<string>(l.firstDaySubject, shaped(l, {}), l.CFG)).toBe('Primeiro dia da PoC · Acme Corp');
  });
});

describe('the workflow', () => {
  const choice = { recipients: ['se@example.com'], shared: true, timezone: 'America/Sao_Paulo', thousands: '.' as const, setup: ['PoC planejada'], actor: 'a1b2c3d4-0000-4000-8000-000000000000' };
  const body = buildFirstDayWorkflow(choice, firstDayWords(t('pt-BR'), 'Acme Corp'));

  it('is handed with its schedule off (Run sends it), as the saved service user, with two tasks', () => {
    expect(body.trigger.schedule.isActive).toBe(false);
    expect(body.trigger.schedule.timezone).toBe('America/Sao_Paulo');
    expect(body.actor).toBe(choice.actor);
    expect(Object.keys(body.tasks)).toEqual([FIRSTDAY_TASKS.report, FIRSTDAY_TASKS.send]);
    expect(body.tasks[FIRSTDAY_TASKS.send]!.action).toBe('dynatrace.email:send-email');
    expect(body.tasks[FIRSTDAY_TASKS.send]!.input.to).toEqual(['se@example.com']);
    // Every read of the report's result has a fallback (3.9.6).
    expect(String(body.tasks[FIRSTDAY_TASKS.send]!.input.subject)).toContain('| default("")');
    expect(buildFirstDayWorkflow({ ...choice, actor: '' }, firstDayWords(t('en'), 'Acme')).actor).toBeUndefined();
  });

  it('carries a script that parses, writes one PDF document and never writes anything else', () => {
    const script = firstDayScript(firstDayWords(t('es'), 'Acme Corp'), choice);
    const runnable = script.replace(/^import .*$/gm, '').replace('export default async function', 'async function main');
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    expect(() => new Function(runnable)).not.toThrow();
    expect(script).toContain('documentsClient.createDocument');
    expect(script).toContain('"pdfType": "pdf"');
    expect(script).not.toMatch(/deleteDocument|settings|workflowsClient|eventsClient/);
    // The body stays well under what the Workflows intent has carried (the impact report: 71–103 KB).
    expect(new TextEncoder().encode(JSON.stringify(body)).length).toBeLessThan(70 * 1024);
    expect(FIRSTDAY_ACTOR_POLICY).toContain('document:documents:write');
  });

  it('says what this PoC prepared from its plan, and nothing when nothing exists', () => {
    const day = (iso: string) => iso;
    const n = (value: number) => String(value);
    expect(firstDaySetup(EMPTY_POC_PLAN, t('en'), day, n)).toEqual([]);
    const plan = { ...EMPTY_POC_PLAN, startDate: '2026-12-01', endDate: '2026-12-15', notebook: { id: 'n', name: 'n', createdAt: '', shared: true } as never, slos: [{}, {}] as never };
    const lines = firstDaySetup(plan, t('en'), day, n);
    expect(lines[0]).toBe('PoC planned from 2026-12-01 to 2026-12-15');
    expect(lines).toContain('An investigation notebook with the golden signals');
    expect(lines).toContain('2 service-level objectives measuring availability and performance');
  });
});
