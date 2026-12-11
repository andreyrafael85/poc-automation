import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AppRoot } from '@dynatrace/strato-components/core';

import { WHATS_NEW } from '../components/HelpPanels';
import { OpenAccess } from '../config/AccessContext';
import { StudioProvider } from '../config/StudioContext';
import { safeWebUrl } from '../config/persistence';
import { firstDayWords } from '../features/builder/FirstDayKit';
import { impactWords } from '../features/builder/ImpactKit';
import { adoptFound, detectorKindOf, matchFound, nameMatches, namePatterns, sloFromExternalId, type TenantObjects } from '../features/builder/pocAdopt';
import { buildFirstDayWorkflow } from '../features/builder/pocFirstDay';
import { buildScript } from '../features/builder/pocImpact';
import { detectorQuery, detectorServiceIds, withCurrentQuery } from '../features/builder/pocSettings';
import { translate, textFor, type StringKey } from '../i18n/strings';
import { incidentScreenWindow } from '../features/wrapup/prints/plan/planner';
import { urlTemplateKey } from '../features/wrapup/prints/plan/linkChecks';
import { servicePath } from '../utils/deepLinks';
import { EMPTY_POC_PLAN, type PocPlan } from '../models/pocPlan';
import { Settings } from '../pages/Settings';
import { REPORT_PRINT_STYLES } from '../pages/ValueReport';
import { PRINT_STYLES } from '../engine/printStyles';

const t = (key: StringKey, params?: Record<string, string>) => translate(key, 'en', params);

describe('3.9.13 — the register recovered from the environment', () => {
  const SVC = 'SERVICE-465C3BFC3AB9DDBD';
  const objects: TenantObjects = {
    slos: [
      { id: 'slo-a', name: 'Availability — easyTradeManager (PoC Acme)', externalId: `poc-automation-availability-${SVC.toLowerCase()}` },
      { id: 'slo-b', name: 'Host CPU (PoC Acme)', externalId: 'poc-automation-hostCpu' },
      { id: 'slo-c', name: 'Somebody else’s SLO', externalId: 'team-x-latency' },
    ],
    guardians: [
      { objectId: 'grd-1', value: { name: 'PoC Automation · Infrastructure performance (Acme)', tags: ['poc-automation'] } },
      { objectId: 'grd-2', value: { name: 'PoC Automation · Desempenho da infraestrutura (Acme)', tags: ['poc-automation'] } },
      { objectId: 'grd-3', value: { name: 'Another guardian', tags: ['poc-automation'] } },
      { objectId: 'grd-4', value: { name: 'PoC Automation · Security (Acme)', tags: [] } },
    ],
    detectors: [
      { objectId: 'det-1', value: { title: 'Response time — golden signal (PoC of Acme)', source: 'PoC Automation (poc-automation)', analyzer: { input: [{ key: 'query.expression', value: detectorQuery('responseTime', []) }] } } },
      { objectId: 'det-2', value: { title: 'Failure rate — svc', source: 'PoC Automation (poc-automation)', analyzer: { input: [{ key: 'query.expression', value: detectorQuery('failureRate', [SVC]) }] } } },
      { objectId: 'det-3', value: { title: 'Not ours', source: 'Someone', analyzer: { input: [{ key: 'query.expression', value: detectorQuery('traffic', []) }] } } },
    ],
    pipelines: [
      { objectId: 'pipe-1', value: { customId: 'pipeline_poc_automation_log_levels', displayName: 'PoC Automation — log levels (Acme)' } },
      { objectId: 'pipe-2', value: { customId: 'other', displayName: 'Other' } },
    ],
    documents: [
      { id: 'd-1', name: 'Saúde do ambiente e SLOs — Acme', type: 'dashboard', owner: 'u', isPrivate: false, createdMs: 1, modifiedMs: 1 },
      { id: 'd-2', name: 'Environment health and SLOs — Acme', type: 'dashboard', owner: 'u', isPrivate: false, createdMs: 5, modifiedMs: 5 },
      { id: 'd-3', name: 'Runtime security', type: 'dashboard', owner: 'u', isPrivate: true, createdMs: 2, modifiedMs: 2 },
      { id: 'd-4', name: 'My own dashboard', type: 'dashboard', owner: 'u', isPrivate: false, createdMs: 3, modifiedMs: 3 },
      { id: 'n-1', name: 'Investigação da PoC — Acme', type: 'notebook', owner: 'u', isPrivate: false, createdMs: 3, modifiedMs: 3 },
      { id: 'l-1', name: 'PoC launchpad — Acme', type: 'launchpad', owner: 'u', isPrivate: false, createdMs: 3, modifiedMs: 3 },
    ],
  };

  it('reads the Builder’s marks: externalId, tag and name, source, customId, document names', () => {
    expect(sloFromExternalId(`poc-automation-performance-${SVC.toLowerCase()}`)).toEqual({ kind: 'performance', serviceId: SVC });
    expect(sloFromExternalId('poc-automation-k8sRestarts')).toEqual({ kind: 'k8sRestarts', serviceId: '' });
    expect(sloFromExternalId('poc-automation-availability-not-a-service')).toBeNull();
    expect(sloFromExternalId('team-x')).toBeNull();
    expect(detectorKindOf(detectorQuery('failureRate', []))).toBe('failureRate');
    expect(detectorKindOf(detectorQuery('responseTime', []))).toBe('responseTime');
    expect(detectorKindOf(detectorQuery('traffic', []))).toBe('traffic');
    expect(nameMatches('Runtime security — Acme', ['Runtime security'])).toBe(true);
    expect(nameMatches('Runtime security dashboards of mine', ['Runtime security'])).toBe(true); // 3.9.14: anywhere in the name
    const names = namePatterns();
    expect(names.dashboards['overview']).toContain('Environment health and SLOs');
    expect(names.dashboards['overview']).toContain('Environment overview and SLOs');
    expect(names.guardians['infra']).toContain('PoC Automation · Infrastructure performance (');
    expect(names.guardians['infra']).toContain('PoC Automation · Desempenho da infraestrutura (');
  });

  it('finds what the register lacks, one per kit, the newest document, nothing twice', () => {
    const found = matchFound(EMPTY_POC_PLAN, objects, namePatterns());
    const keys = found.map((item) => item.key).sort();
    expect(keys).toEqual(['dash-overview', 'dash-security', 'det-det-1', 'det-det-2', 'grd-grd-1', 'launchpad', 'notebook', 'pipeline', 'slo-slo-a', 'slo-slo-b'].sort());
    expect(found.find((item) => item.key === 'dash-overview')?.ref.id).toBe('d-2');
    const slo = found.find((item) => item.key === 'slo-slo-a')?.ref as { kind: string; serviceId: string };
    expect(slo).toMatchObject({ kind: 'availability', serviceId: SVC });
    const det = found.find((item) => item.key === 'det-det-2')?.ref as { kind: string; serviceId?: string };
    expect(det).toMatchObject({ kind: 'failureRate', serviceId: SVC });
    expect(found.find((item) => item.key === 'det-det-1')?.ref).not.toHaveProperty('serviceId');
    expect(found.find((item) => item.key === 'dash-security')?.ref.shared).toBe(false);
    // Already in the register: not found again.
    const plan: PocPlan = { ...EMPTY_POC_PLAN, slos: [{ id: 'slo-a', name: 'x', createdAt: '', createdBy: null, shared: true, kind: 'availability', serviceId: SVC }], pipeline: { id: 'pipe-1', name: 'p', createdAt: '', createdBy: null, shared: true } };
    const again = matchFound(plan, objects, namePatterns()).map((item) => item.key);
    expect(again).not.toContain('slo-slo-a');
    expect(again).not.toContain('pipeline');
  });

  it('brings the chosen items into the register, within each kit’s limits', () => {
    const found = matchFound(EMPTY_POC_PLAN, objects, namePatterns());
    const plan = adoptFound(EMPTY_POC_PLAN, found);
    expect(plan.specialtyDashboards?.['overview']?.id).toBe('d-2');
    expect(plan.specialtyDashboards?.['security']?.id).toBe('d-3');
    expect(plan.notebook?.id).toBe('n-1');
    expect(plan.launchpad?.id).toBe('l-1');
    expect(plan.slos?.map((slo) => slo.id).sort()).toEqual(['slo-a', 'slo-b']);
    expect(plan.detectors?.map((detector) => detector.id).sort()).toEqual(['det-1', 'det-2']);
    expect(plan.guardians?.map((guardian) => guardian.id)).toEqual(['grd-1']);
    expect(plan.pipeline?.id).toBe('pipe-1');
    // A subset: only what was ticked.
    const some = adoptFound(EMPTY_POC_PLAN, found.filter((item) => item.type === 'slo'));
    expect(some.slos).toHaveLength(2);
    expect(some.specialtyDashboards).toBeUndefined();
    expect(some.pipeline).toBeUndefined();
  });
});

describe('3.9.13 — the response-time detector and “Update”', () => {
  it('reads the mean response time of the services with enough traffic, at one-minute samples', () => {
    const query = detectorQuery('responseTime', []);
    expect(query).toContain('interval: 1m');
    expect(query).toContain('timeseries {rt = avg(dt.service.request.response_time), r = sum(dt.service.request.count)}, by: {dt.entity.service}, interval: 1m');
    expect(query).toContain('| filter arrayAvg(r) >= 10\n| fields timeframe, interval, dt.entity.service, rt');
    // A percentile never let the adaptive model train, and an array rebuilt after the command is refused (the lab, 2026-12-10).
    expect(query).not.toContain('percentile(');
    expect(query).not.toContain('iCollectArray');
    expect(query).not.toContain('fieldsAdd');
  });

  it('rewrites only the query of a stored detector, over the same services', () => {
    const SVC = 'SERVICE-0000000000000ABC';
    const stored = {
      title: 'old', enabled: true, executionSettings: { actor: 'a' },
      analyzer: { name: 'x', input: [{ key: 'query.expression', value: `timeseries old, by: {dt.entity.service}, filter: in(dt.entity.service, array("${SVC}"))` }, { key: 'threshold', value: '5' }] },
    };
    const next = withCurrentQuery('failureRate', stored) as typeof stored;
    expect(next.analyzer.input[0]?.value).toBe(detectorQuery('failureRate', [SVC]));
    expect(next.analyzer.input[1]).toEqual({ key: 'threshold', value: '5' });
    expect(next.title).toBe('old');
    expect(next.executionSettings).toEqual({ actor: 'a' });
    expect(detectorServiceIds(`array("${SVC}", "${SVC}")`)).toEqual([SVC]);
    expect(withCurrentQuery('traffic', { title: 'not a detector' })).toBeNull();
  });
});

describe('3.9.13 — the report PDFs readable by everyone', () => {
  it('the first-day PDF is created shared and a private copy is skipped, whatever the workflow’s privacy', () => {
    const words = firstDayWords(t, 'Acme');
    const body = buildFirstDayWorkflow({ recipients: ['se@example.com'], shared: false, timezone: 'UTC', thousands: ',', setup: [], start: null }, words);
    const script = String(body.tasks['first_day_report']?.input['script']);
    expect(body.isPrivate).toBe(true);
    expect(script).toContain('isPrivate: false, content: blob');
    expect(script).toContain('if (d.isPrivate === true) continue;');
    expect(script).not.toContain('pdfPrivate');
  });

  it('the problem-impact PDF is shared while its dashboard follows the workflow', () => {
    const script = buildScript(impactWords(t, 'Acme'), { shared: false, dashboard: true, pdf: true, thousands: ',', dashboardVersion: 22 });
    expect(script).toContain('"dashboardPrivate": true');
    expect(script).toContain('{ type: "application/pdf" }), false)');
    expect(script).toContain('{ type: "application/json" }), CFG.dashboardPrivate)');
    expect(script).toContain('if (!isPrivate && d.isPrivate === true) continue;');
  });

  it('a later run is “the first days of the PoC” in three languages', () => {
    for (const locale of ['en', 'pt-BR', 'es'] as const) {
      expect(textFor('fdw.pdfTitleLater', locale)).not.toContain('24');
      expect(textFor('fdw.subjectLater', locale)).not.toContain('24');
      expect(textFor('fdw.mailHeadingLater', locale)).not.toContain('24');
      expect(textFor('fdk.private', locale)).toMatch(/PDF/);
    }
    expect(textFor('fdw.pdfTitleLater', 'pt-BR')).toBe('Os primeiros dias da PoC');
  });
});

describe('3.9.13 — an address typed without https', () => {
  const setup = () =>
    render(
      <AppRoot>
        <OpenAccess>
          <StudioProvider>
            <Settings />
          </StudioProvider>
        </OpenAccess>
      </AppRoot>,
    );

  it('is read as https, enables Apply and is saved', async () => {
    const user = userEvent.setup();
    setup();
    fireEvent.click(screen.getByTestId('settings-step-customer'));
    const field = document.querySelector('input[aria-labelledby="customer-url-label"]') as HTMLInputElement;
    await user.type(field, 'www.example.com');
    expect(screen.getByTestId('settings-savebar').getAttribute('data-dirty')).toBe('true');
    expect(screen.queryByText(/http:\/\/ and anything else/)).toBeNull();
    await user.click(screen.getByTestId('settings-apply-all'));
    // Saved as https (the draft compares as it is stored), and the bar says so.
    expect(screen.getByTestId('settings-savebar').getAttribute('data-dirty')).toBe('false');
    expect(screen.getByTestId('settings-saved')).toBeInTheDocument();
    expect(safeWebUrl('www.example.com')).toBe('https://www.example.com/');
  });

  it('says why http:// is not kept', () => {
    setup();
    fireEvent.click(screen.getByTestId('settings-step-customer'));
    const field = document.querySelector('input[aria-labelledby="customer-url-label"]') as HTMLInputElement;
    fireEvent.change(field, { target: { value: 'http://www.example.com' } });
    expect(screen.getByText(/http:\/\/ and anything else are not kept/)).toBeInTheDocument();
  });
});

describe('3.9.13 — the SE Report on landscape pages', () => {
  it('declares its page and keeps rows, cards, bars and the footer whole; the ring stacks only on portrait', () => {
    expect(REPORT_PRINT_STYLES).toContain('@page { size: A4 landscape;');
    for (const n of [3, 4, 5, 6]) expect(REPORT_PRINT_STYLES).toContain(`[data-print-cols='${n}'] { grid-template-columns: repeat(${n}, minmax(0, 1fr)) !important; }`);
    expect(REPORT_PRINT_STYLES).toMatch(/\.pvs-chain__link, \.pvs-pillar, \.pvs-bars__row, \.pvs-rfig[^{]*\{ break-inside: avoid/);
    // 3.9.14: the footer travels inside the last section (Chrome ignored `break-before: avoid` on a block of its own).
    expect(REPORT_PRINT_STYLES).not.toContain('[data-print-foot]');
    expect(REPORT_PRINT_STYLES).toContain('.pvs-report__footer { border-top:');
    expect(PRINT_STYLES).toContain('@media (orientation: portrait)');
    expect(PRINT_STYLES).not.toContain('@page { size');
  });
});

describe('3.9.13 — the root-cause screens open on the incident’s window (tf, read from the Services app on the lab)', () => {
  it('writes the Services app’s own window parameter, tf=<start>;<end>, around the incident', () => {
    const SVC = 'SERVICE-4ADEB64396A4CC49';
    expect(servicePath(SVC)).not.toContain('tf=');
    const window = incidentScreenWindow({ startIso: '2026-12-03T23:10:00.000Z', endIso: '2026-12-03T23:11:00.000Z' }, Date.parse('2026-12-09T20:14:00Z'));
    expect(window).toEqual({ startIso: '2026-12-03T22:40:00.000Z', endIso: '2026-12-04T00:10:00.000Z' });
    expect(servicePath(SVC, window)).toContain(`detailsId=${SVC}&sidebarOpen=false&tf=2026-12-03T22%3A40%3A00.000Z%3B2026-12-04T00%3A10%3A00.000Z`);
    // An open incident runs to the plan's clock, with its half hour of air.
    const open = incidentScreenWindow({ startIso: '2026-12-09T19:00:00.000Z', endIso: null }, Date.parse('2026-12-09T20:14:00Z'));
    expect(open).toEqual({ startIso: '2026-12-09T18:30:00.000Z', endIso: '2026-12-09T20:44:00.000Z' });
    expect(incidentScreenWindow({ startIso: 'not a date', endIso: null }, 0)).toBeNull();
    // The window names no shape: the link checks of a service screen are shared whatever the window.
    const a = urlTemplateKey('root-cause', `https://abc12345.apps.dynatrace.com/ui/apps/${servicePath(SVC)}`);
    const b = urlTemplateKey('root-cause', `https://abc12345.apps.dynatrace.com/ui/apps/${servicePath(SVC, window)}`);
    expect(a).toBe(b);
    expect(a).not.toContain('tf');
  });
});

describe('3.9.13 — What’s new', () => {
  it('opens on 3.9.13 in three languages and keeps ten', () => {
    expect(WHATS_NEW[2]).toEqual({ key: 'help.whatsNew.i141', published: '2026-12-10' }); // 3.9.15 opens it now
    expect(WHATS_NEW).toHaveLength(10);
    expect(WHATS_NEW.some((entry) => entry.key === 'help.whatsNew.i131')).toBe(false);
    for (const locale of ['en', 'pt-BR', 'es'] as const) expect(textFor('help.whatsNew.i141', locale)).toMatch(/^3\.9\.13 — /);
  });
});

// 3.9.13: the redesign of the two PDFs the workflows write (the owner's approval of proposal v14, 2026-12-10).
describe('3.9.13 — the PDFs redesigned', () => {
  it('draws the first-day report with the PoC day strip, the category donut and a chip per service, in the three languages', async () => {
    const { FIRSTDAY_PDF_SOURCE, FIRSTDAY_SHAPE_SOURCE, PDF_WRITER_SOURCE, firstDayReportWords, firstDayScript } = await import('../features/builder/pocFirstDay');
    const { pdfWidthsSource } = await import('../features/builder/impactPdf');
    const { firstDayWords } = await import('../features/builder/FirstDayKit');
    expect(PDF_WRITER_SOURCE).toContain('doc.sector = function');
    expect(PDF_WRITER_SOURCE).toContain('function pdfDonut(');
    expect(PDF_WRITER_SOURCE).toContain('function pdfChip(');
    expect(FIRSTDAY_PDF_SOURCE).toContain('function fdPocStrip(');
    for (const locale of ['en', 'pt-BR', 'es'] as const) {
      const words = firstDayWords((key, values) => translate(key, locale, values), 'Acme');
      const cfg = { words: firstDayReportWords(words), customer: 'Acme', thousands: ',', servicesShown: 5, techShown: 14, setup: [], start: '2026-12-01', end: '2026-12-30', env: 'https://abc12345.apps.dynatrace.com' };
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const make = new Function('CFG', `${FIRSTDAY_SHAPE_SOURCE}\n${pdfWidthsSource()}\n${PDF_WRITER_SOURCE}\n${FIRSTDAY_PDF_SOURCE}\nreturn firstDayPdf;`) as (c: unknown) => (d: unknown, c: unknown) => { bytes: Uint8Array; pages: number };
      const d = {
        from: '2026-12-10T12:00:00.000Z', to: '2026-12-11T12:00:00.000Z',
        inventory: { total: 100, hosts: 10, services: 20, processes: 30, clusters: 1, workloads: 5, webApps: 1, mobileApps: 0, synthetic: 2 }, relations: 400,
        traffic: { requests: 1000, failures: 10, hourly: Array.from({ length: 24 }, (_, i) => 40 + i) },
        problems: { total: 10, closed: 8, active: 2, rooted: 1, withUsers: 1, mttrNs: 60e9, hourly: Array.from({ length: 24 }, (_, i) => (i === 3 ? 4 : 0)), categories: [{ name: 'ERROR', n: 7 }, { name: 'AVAILABILITY', n: 3 }] },
        technologies: { count: 3, names: ['JAVA', 'GO', 'NODE JS'] },
        services: [{ name: 'svc-a', requests: 500, failures: 0, responseUs: 1200 }, { name: 'svc-b', requests: 300, failures: 3, responseUs: 25000 }],
        events: 50, spots: null, impact: null, rum: null, logs: null, cloud: null, security: null,
      };
      const out = make(cfg)(d, cfg);
      const raw = Buffer.from(out.bytes).toString('latin1');
      const text = [...raw.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)]
        .map((m) => m[1]!.replace(/\\(\d{3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8))).replace(/\\([()\\])/g, '$1'))
        .join('\n');
      const w = firstDayReportWords(words);
      // the strip: day 11 of 30 (the window ends on the 11th, the plan on the 30th)
      expect(text).toContain(w.stripDayOf.replace('{n}', '11').replace('{total}', '30'));
      expect(text).toContain(w.legendCategory);
      expect(text).toContain(w.legendShare);
      // the donut: curve operators inside a filled path; the chip of the success share
      expect(raw).toMatch(/ c [\d. -]+ l [\d. ]+ [\d. ]+ [\d. ]+ [\d. ]+ [\d. ]+ [\d. ]+ c/);
      expect(text).toContain('100%');
      expect(out.pages).toBeGreaterThanOrEqual(1);
    }
    // the kit's script carries the plan's end date
    const script = firstDayScript(firstDayWords((key, values) => translate(key, 'en', values), 'Acme'), { shared: true, thousands: ',', setup: [], start: '2026-12-01', end: '2026-12-30' });
    expect(script).toContain('"end": "2026-12-30"');
  });

  it('lays the impact report out with the groups at a glance and the hypotheses inside each group', async () => {
    const { IMPACT_PDF_SOURCE } = await import('../features/builder/impactPdf');
    expect(IMPACT_PDF_SOURCE).toContain('w.pdfIndexHeading');
    expect(IMPACT_PDF_SOURCE).toContain('pdfMeter(doc, cImp');
    expect(IMPACT_PDF_SOURCE).not.toContain('function pdfWhy(');
    expect(IMPACT_PDF_SOURCE).toContain('hrows.forEach');
    for (const locale of ['en', 'pt-BR', 'es'] as const) {
      expect(translate('imp.pdf.indexHeading', locale)).not.toBe('imp.pdf.indexHeading');
      expect(translate('imp.pdf.closed', locale)).not.toBe('imp.pdf.closed');
      expect(translate('fdw.stripDayOf', locale)).toContain('{total}');
    }
  });
});
