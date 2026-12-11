import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppRoot } from '@dynatrace/strato-components/core';

import { WHATS_NEW } from '../components/HelpPanels';
import { RankedBars } from '../engine/chart/RankedBars';
import { StratoModeProvider } from '../engine/strato/mode';
import { firstDayTargets, firstDayReportWords, firstDayScript, FIRSTDAY_PDF_SOURCE, FIRSTDAY_SHAPE_SOURCE, PDF_WRITER_SOURCE } from '../features/builder/pocFirstDay';
import { nameMatches, nameMatchRank } from '../features/builder/pocAdopt';
import { pdfWidthsSource } from '../features/builder/impactPdf';
import { firstDayWords } from '../features/builder/FirstDayKit';
import { parseManifest } from '../features/wrapup/prints/capture/manifest';
import { CROPPED_WARNING, decide, NO_DATA_WARNING, NOT_FOUND_WARNING } from '../features/wrapup/screenauto/autoApprove';
import { App } from '../App';
import { HELP_DOCS, HELP_SECTIONS, helpDocFrom } from '../config/helpDocs';
import { isRouteBlocked, STORY_STAGES } from '../config/navigation';
import { SETUP_OPEN_ROUTES } from '../features/setup/readiness';
import { MemoryRouter } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import type { Identity } from '../config/identity';

const SE: Identity = { id: 'u1', name: 'Sam Engineer', email: 'sam@dynatrace.com', known: true };
import { textFor, translate } from '../i18n/strings';
import type { SuccessCriterion } from '../models/pocPlan';
import { REPORT_PRINT_STYLES } from '../pages/ValueReport';
import { StudioProvider } from '../config/StudioContext';
import { LAB_PLAN, labPrint } from './fixtures/prints.lab';

/**
 * 3.9.14 — the owner's validation of 3.9.13 (2026-12-11): his SE Report print broke a heading from its block (pages 5, 8, 10,
 * 11) and ended on a page holding only the footer (15); his two lens runs (discreet and live, 11 screens each, every label
 * found but the ones cut) were cropped at 200 px with the platform's navigation collapsed to its 48 px rail; and the queue —
 * the register's documents by name anywhere, the plan's targets on the first-day report, the public Hub .zip from one command.
 */

const root = join(__dirname, '..', '..', '..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');

describe('3.9.14 — the SE Report’s page breaks', () => {
  it('keeps each stranded heading with its block, prints the ranked bars as rows and draws the footer inside the last section', () => {
    const report = read('ui/app/pages/ValueReport.tsx');
    // The three sections the owner's print broke: heading + block in one keep.
    expect(report).toMatch(/<Stack gap="group" data-print-keep>\s*<Heading level=\{4\} as="h2">\s*\{t\('report\.s3\.title'\)\}/);
    expect(report).toMatch(/<div data-print-keep>\s*<IncidentStories/);
    expect(report).toMatch(/<Stack gap="group" data-print-keep>\s*<Heading level=\{4\} as="h2">\s*\{t\('report\.s4\.title'\)\}/);
    // The footer is a block's companion (the last recommendation + the disclaimer, or the last gap), never a panel of its own.
    expect(report).not.toContain('data-print-foot');
    expect(report).toContain("{!hasGaps && footer}");
    expect(report).toMatch(/\{showTopologyGap && \([\s\S]*?\)\}\s*\{footer\}/);
    expect(REPORT_PRINT_STYLES).not.toContain('[data-print-foot]');
    // The platform's canvas chart printed cut or with a gap under it: the rows print instead.
    expect(read('ui/app/engine/chart/RankedBars.tsx')).toContain("if (mode !== 'screen') return <RankedRows");
    const { container } = render(
      <AppRoot>
        <StudioProvider>
          <StratoModeProvider mode="print">
            <RankedBars ariaLabel="slowest" items={[{ key: 'a', label: 'svc-a', value: 1200, display: '1.2 s', status: 'warning' }]} line={{ value: 1000, label: '1 s' }} />
          </StratoModeProvider>
        </StudioProvider>
      </AppRoot>,
    );
    expect(container.querySelector('.pvs-ranked[data-mode="capture"]')).not.toBeNull();
    expect(container.querySelector('[data-pvs-chart="bars"]')).toBeNull();
  });

  it('is checked by the harness on every page: no page ends on a heading, the last page holds more than the footer, three top margins', () => {
    const harness = read('scripts/visual/capture.mjs');
    expect(harness).toContain("execFileSync('pdftotext', ['-layout', '-', '-']");
    expect(harness).toContain('ends on the heading');
    expect(harness).toContain('the last page holds only');
    expect(harness).toMatch(/for \(const top of \['20mm', '28mm'\]\)/);
    expect(harness).toContain("breakProblems(bare, 'no margin')");
    expect(harness).toContain("querySelectorAll('main h2, main h3')");
  });
});

describe('3.9.14 — the Lens 0.3.3 (the owner’s run of 2026-12-11: a plan from before, a "Dashboard not found" screen)', () => {
  const lens = (file: string) => read(join('scripts', 'deck-screen-auto', 'lens', file));
  const frameReadOf = (engine: string) => engine.slice(engine.indexOf('function frameRead('), engine.indexOf('function topLayout('));

  it('marks the platform’s not-found page inside the page’s own walk, whole sentences only, as `not_found`', () => {
    const engine = lens('engine.js');
    const frameRead = frameReadOf(engine);
    const match = /if \((\/\^\(\?:.*?\$\/i)\.test\(text\)\) out\.notFound \+= 1;/.exec(frameRead);
    expect(match).not.toBeNull();
    const notFound = new RegExp(match![1]!.slice(1, -2), 'i');
    for (const page of ['Dashboard not found', "Can't load dashboard with requested ID: 0f0f0f0f-1111-4222-8333-444444444444", 'We can’t find this page', 'This page doesn’t exist.', 'Notebook not found']) expect(notFound.test(page), page).toBe(true);
    for (const cell of ['not found', 'Endpoint not found in 3 traces', 'No data available', 'Dashboard not found yet? Create one', 'Service not found by name']) expect(notFound.test(cell), cell).toBe(false);
    expect(engine).toContain("const NOT_FOUND_WARNING = 'not_found';");
    expect(engine).toContain('entry.warnings.push(' + 'NOT_FOUND_WARNING)');
  });

  it('says in the log which plan ran and how old it is, and each screen’s window, empty panel and not-found page, in the three languages', () => {
    const engine = lens('engine.js');
    for (const key of ['log.window', 'log.noData', 'log.notFound', 'log.plan', 'log.planOld']) expect(engine).toContain(`'${key}':`);
    expect(engine).toContain('const PLAN_OLD_DAYS = 7;');
    expect(engine).toContain("log(say('log.plan',");
    expect(engine).toContain("if (age !== null && age > PLAN_OLD_DAYS) log(say('log.planOld'");
    const i18n = lens('i18n.js');
    for (const key of ['log.window', 'log.noData', 'log.notFound', 'log.plan', 'log.planOld', 'plan.date', 'plan.old']) {
      const block = i18n.slice(i18n.indexOf(`'${key}':`), i18n.indexOf(`'${key}':`) + 600);
      for (const locale of ["en:", "'pt-BR':", 'es:']) expect(block, `${key} ${locale}`).toContain(locale);
    }
    // The lens page shows when the plan was generated and warns past a week.
    const page = lens('lens.js');
    expect(page).toContain("say('plan.date'");
    expect(page).toContain('age > PvsLens.PLAN_OLD_DAYS');
  });

  it('counts a plan’s age in whole days from its generatedAt, none without one or in the future', () => {
    const engine = lens('engine.js');
    const source = engine.slice(engine.indexOf('function planAgeDays('), engine.indexOf('async function runBatch('));
    // The engine's own pure function, tried here.
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const build = new Function(`${source}; return planAgeDays;`) as () => (plan: unknown, now?: number) => number | null;
    const planAgeDays = build();
    const now = Date.parse('2026-12-11T12:00:00Z');
    expect(planAgeDays({ generatedAt: '2026-12-06T22:44:00.000Z' }, now)).toBe(4);
    expect(planAgeDays({ generatedAt: '2026-11-30T12:00:00.000Z' }, now)).toBe(11);
    expect(planAgeDays({}, now)).toBeNull();
    expect(planAgeDays({ generatedAt: '2026-12-20T00:00:00Z' }, now)).toBeNull();
  });

  it('makes the tab wait for a look at a not-found screen, keeps the warning through the import, and is 0.3.3 on engine 1.5.2', () => {
    const slot = LAB_PLAN.slots.find((item) => item.kind === 'root-cause') ?? LAB_PLAN.slots.find((item) => item.kind === 'problem');
    if (slot === undefined) throw new Error('lab slot missing');
    const record = labPrint(slot);
    const gone = decide(slot, { ...record, warnings: [...record.warnings, NOT_FOUND_WARNING] }, { maskFreeText: true });
    expect(gone.state === 'waiting' ? gone.reasons : []).toEqual(['not-found']);
    for (const locale of ['en', 'pt-BR', 'es'] as const) {
      expect(textFor('sa.why.notFound', locale)).not.toBe('');
      expect(textFor('sa.otherPlan.title', locale)).not.toBe('');
    }
    const host = 'abc12345.apps.dynatrace.com';
    const address = `https://${host}/ui/apps/dynatrace.dashboards/dashboard/0f0f0f0f-1111-4222-8333-444444444444`;
    const result = parseManifest(
      {
        schema: 'pvs.capture.manifest.v1', tenantHost: host, shotlistGeneratedAt: '2026-12-06T22:44:00.000Z', browser: 'Chrome', viewport: { width: 1920, height: 1080 }, crop: { mode: 'auto' },
        startedAt: '2026-12-11T11:57:40.000Z', finishedAt: '2026-12-11T11:59:06.000Z', companionVersion: '1.5.2', planId: '0123456789ab', mode: 'capture',
        shots: [{ id: 'built-dashboard--0f0f0f0f-1111-4222-8333-444444444444', title: 'Dashboard', requestedUrl: address, finalUrl: address, finalAppId: 'dynatrace.dashboards', status: 'ok', offTenant: false, file: 'shots/10_built.jpg', width: 1720, height: 1080, bytes: 10, sha256: 'b'.repeat(64), clipX: 48, anchors: [], maskSuggestions: [], timeframeLabel: null, pageTitle: null, capturedAt: '2026-12-11T11:58:55.000Z', warnings: ['not_found'] }],
      },
      host,
    );
    if (!result.ok) throw new Error(result.reason);
    expect(result.manifest.shots[0]?.warnings).toEqual([NOT_FOUND_WARNING]);
    const manifest = JSON.parse(lens('manifest.json')) as { version: string; permissions: string[] };
    expect(manifest.version).toBe('0.3.3');
    expect(lens('engine.js')).toContain("const VERSION = '1.5.2';");
    expect(manifest.permissions.sort()).toEqual(['debugger', 'storage']);
    // The tab says a package came from another plan (it computed the match before, and said nothing).
    const tab = read('ui/app/features/wrapup/screenauto/ScreenAutoTab.tsx');
    expect(tab).toContain('setOtherPlan(result.report.planIdMatch === false);');
    expect(tab).toContain('data-testid="sa-other-plan"');
  });
});

describe('3.9.14 — the Lens 0.3.2 (kept by 0.3.3)', () => {
  const lens = (file: string) => read(join('scripts', 'deck-screen-auto', 'lens', file));

  it('reads the content’s edge past 40 px (the 48 px rail), counts "No data available" inside the page’s own walk (0.3.2, kept in 0.3.3)', () => {
    const engine = lens('engine.js');
    expect(engine).toContain("const VERSION = '1.5.2';");
    expect(engine).toContain('r.x > 40 && r.x < 300');
    expect(engine).not.toContain('r.x > 100 && r.x < 300');
    // Inside `frameRead`, which runs serialised in the page: the words are written there, not in a constant of the module.
    const frameRead = engine.slice(engine.indexOf('function frameRead('), engine.indexOf('function topLayout('));
    expect(frameRead).toContain('/^no data available$/i.test(text)');
    expect(engine).toContain("const NO_DATA_WARNING = 'no_data';");
    expect(engine).toContain('entry.warnings.push(' + 'NO_DATA_WARNING)');
    const manifest = JSON.parse(lens('manifest.json')) as { version: string; permissions: string[] };
    expect(manifest.version).toBe('0.3.3');
    expect(manifest.permissions.sort()).toEqual(['debugger', 'storage']);
  });

  it('makes the tab wait for a look at a screen cropped at 200 px (the 0.3.1 on a collapsed navigation) and at one whose page says "No data available"', () => {
    const slot = LAB_PLAN.slots.find((item) => item.kind === 'root-cause') ?? LAB_PLAN.slots.find((item) => item.kind === 'problem');
    if (slot === undefined) throw new Error('lab slot missing');
    const record = labPrint(slot);
    expect(decide(slot, record, { maskFreeText: true }).state).toBe('approved');
    const cropped = decide(slot, { ...record, warnings: [...record.warnings, CROPPED_WARNING] }, { maskFreeText: true });
    expect(cropped.state === 'waiting' ? cropped.reasons : []).toEqual(['cropped']);
    const noData = decide(slot, { ...record, warnings: [...record.warnings, NO_DATA_WARNING] }, { maskFreeText: true });
    expect(noData.state === 'waiting' ? noData.reasons : []).toEqual(['no-data']);
    for (const locale of ['en', 'pt-BR', 'es'] as const) {
      expect(textFor('sa.why.cropped', locale)).toContain('0.3.2');
      expect(textFor('sa.why.noData', locale)).toContain('No data available');
    }
  });

  it('keeps the two warnings through the import, as the owner’s 0.3.1 package wrote them', () => {
    const host = 'abc12345.apps.dynatrace.com';
    const address = `https://${host}/ui/apps/dynatrace.services/explorer/services?detailsId=` + 'SERVICE-4ADEB64396A4CC49';
    const shot = {
      id: 'root-cause--service-4adeb64396a4cc49', title: 'Causa raiz', requestedUrl: address,
      finalUrl: address, finalAppId: 'dynatrace.services', status: 'ok', offTenant: false,
      file: 'shots/02_root-cause.jpg', width: 1720, height: 1080, bytes: 10, sha256: 'a'.repeat(64), clipX: 200, anchors: [], maskSuggestions: [], timeframeLabel: null, pageTitle: null, capturedAt: '2026-12-11T00:34:40.000Z',
      warnings: ['navigation edge not detected; cropped at 200 px', 'no_data'],
    };
    const result = parseManifest(
      {
        schema: 'pvs.capture.manifest.v1', tenantHost: host, shotlistGeneratedAt: '2026-12-11T00:00:00.000Z', browser: 'Chrome', viewport: { width: 1920, height: 1080 }, crop: { mode: 'auto' },
        startedAt: '2026-12-11T00:34:27.000Z', finishedAt: '2026-12-11T00:36:31.000Z', companionVersion: '1.5.0', planId: '0123456789ab', mode: 'capture', shots: [shot],
      },
      host,
    );
    if (!result.ok) throw new Error(result.reason);
    expect(result.manifest.shots[0]?.warnings).toEqual([CROPPED_WARNING, NO_DATA_WARNING]);
  });

  it('is exercised end to end: a 48 px rail read as the edge, a no-data screen kept waiting', () => {
    const e2e = read('scripts/deck-screen-auto/lens-e2e.mjs');
    expect(e2e).toContain('fakeState.rail === key ? 48 : 229');
    expect(e2e).toContain('railShot.clipX === 48 && railShot.width === 1720');
    expect(e2e).toContain("(noDataRow?.why ?? '').includes('no-data')");
  });
});

describe('3.9.14 — the register’s documents by name anywhere', () => {
  it('ranks the Builder’s own form first, a name carrying the kit’s name anywhere second, and nothing else', () => {
    expect(nameMatchRank('Investigação da PoC', ['Investigação da PoC'])).toBe(2);
    expect(nameMatchRank('Investigação da PoC — Acme', ['Investigação da PoC'])).toBe(2);
    expect(nameMatchRank('Poc Automation - Investigação da PoC — acme', ['Investigação da PoC'])).toBe(1);
    expect(nameMatchRank('INVESTIGAÇÃO DA POC (cópia)', ['Investigação da PoC'])).toBe(1);
    expect(nameMatchRank('Investigação', ['Investigação da PoC'])).toBe(0);
    expect(nameMatches('Poc Automation - Investigação da PoC — acme', ['Investigação da PoC'])).toBe(true);
    expect(nameMatchRank('anything', [''])).toBe(0);
  });
});

describe('3.9.14 — the plan’s targets on the first-day report', () => {
  const criterion = (metric: SuccessCriterion['metric'], operator: '>=' | '<=', target: number | null): SuccessCriterion =>
    ({ id: `c-${metric}`, metric, operator, target, text: '', origin: 'kick-off', manualStatus: 'pending' } as unknown as SuccessCriterion);

  it('takes the first numeric criterion of each metric the report reads, and nothing else', () => {
    const targets = firstDayTargets([
      criterion('problems.closed', '>=', 95),
      criterion('problems.closed', '>=', 80),
      criterion('problems.open', '<=', 3),
      criterion('coverage.categories', '>=', 75),
      criterion('manual', '>=', null),
      criterion('security.critical', '<=', null),
    ]);
    expect(targets).toEqual([
      { metric: 'problems.closed', operator: '>=', target: 95 },
      { metric: 'problems.open', operator: '<=', target: 3 },
    ]);
    const script = firstDayScript(firstDayWords((key, values) => translate(key, 'en', values), 'Acme'), { shared: true, thousands: ',', setup: [], start: '2026-12-01', end: '2026-12-30', targets });
    expect(script).toContain('"metric": "problems.closed"');
    expect(script).toContain('"target": 95');
  });

  it('draws each target beside the figure the workflow read — reached or not yet, a tick on the closed share’s bar — in the three languages', () => {
    for (const locale of ['en', 'pt-BR', 'es'] as const) {
      const words = firstDayWords((key, values) => translate(key, locale, values), 'Acme');
      const targets = [
        { metric: 'problems.closed', operator: '>=', target: 95 },
        { metric: 'problems.mttr', operator: '<=', target: 2 },
        { metric: 'services.traced', operator: '>=', target: 50 },
        { metric: 'security.critical', operator: '<=', target: 0 },
      ];
      const cfg = { words: firstDayReportWords(words), customer: 'Acme', thousands: ',', servicesShown: 5, techShown: 14, setup: [], start: '2026-12-01', end: '2026-12-30', targets, env: 'https://abc12345.apps.dynatrace.com' };
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const make = new Function('CFG', `${FIRSTDAY_SHAPE_SOURCE}\n${pdfWidthsSource()}\n${PDF_WRITER_SOURCE}\n${FIRSTDAY_PDF_SOURCE}\nreturn firstDayPdf;`) as (c: unknown) => (d: unknown, c: unknown) => { bytes: Uint8Array; pages: number };
      const d = {
        from: '2026-12-10T12:00:00.000Z', to: '2026-12-11T12:00:00.000Z',
        inventory: { total: 100, hosts: 10, services: 20, processes: 30, clusters: 1, workloads: 5, webApps: 1, mobileApps: 0, synthetic: 2 }, relations: 400,
        traffic: { requests: 1000, failures: 10, hourly: Array.from({ length: 24 }, (_, i) => 40 + i) },
        problems: { total: 10, closed: 8, active: 2, rooted: 1, withUsers: 1, mttrNs: 3600e9, hourly: Array.from({ length: 24 }, (_, i) => (i === 3 ? 4 : 0)), categories: [{ name: 'ERROR', n: 7 }, { name: 'AVAILABILITY', n: 3 }] },
        technologies: { count: 3, names: ['JAVA', 'GO', 'NODE JS'] },
        services: [{ name: 'svc-a', requests: 500, failures: 0, responseUs: 1200 }],
        events: 50, spots: null, impact: null, rum: null, logs: null, cloud: null, security: { total: 12, critical: 0, high: 4 },
      };
      const out = make(cfg)(d, cfg);
      const raw = Buffer.from(out.bytes).toString('latin1');
      const text = [...raw.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)]
        .map((m) => m[1]!.replace(/\\(\d{3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8))).replace(/\\([()\\])/g, '$1'))
        .join('\n');
      const w = firstDayReportWords(words);
      const met = (op: string, target: string) => w.targetMet.replace('{op}', op).replace('{target}', target);
      const notYet = (op: string, target: string) => w.targetNotYet.replace('{op}', op).replace('{target}', target);
      // 8 of 10 closed = 80 % against >= 95 %: not yet; 1 h to close against <= 2 h: reached; 20 services against >= 50: not yet; 0 critical against <= 0: reached.
      expect(text).toContain(notYet('>=', '95%'));
      expect(text).toContain(met('<=', w.targetHours.replace('{n}', '2')));
      expect(text).toContain(notYet('>=', '50'));
      expect(text).toContain(met('<=', '0'));
      // Without targets, none of these words is drawn.
      const plain = make({ ...cfg, targets: [] })({ ...d }, { ...cfg, targets: [] });
      const plainText = Buffer.from(plain.bytes).toString('latin1');
      expect(plainText).not.toContain(w.targetMet.split('{op}')[0]!.trim());
    }
  });
});

describe('3.9.14 — What’s new', () => {
  it('opens on 3.9.14 in three languages and keeps ten', () => {
    expect(WHATS_NEW[1]).toEqual({ key: 'help.whatsNew.i142', published: '2026-12-11' }); // 3.9.15 opens it now
    expect(WHATS_NEW).toHaveLength(10);
    expect(WHATS_NEW.some((entry) => entry.key === 'help.whatsNew.i132')).toBe(false);
    for (const locale of ['en', 'pt-BR', 'es'] as const) expect(textFor('help.whatsNew.i142', locale)).toMatch(/^3\.9\.14 — /);
  });
});

describe('3.9.14 — the Help page (the (?) menu’s Get started and the guides)', () => {
  const renderApp = (route: string) =>
    render(
      <AppRoot>
        <MemoryRouter initialEntries={[route]}>
          <App store={null} identity={SE} />
        </MemoryRouter>
      </AppRoot>,
    );

  it('names six guides and eight overview sections, reads the guide from the address, and is open to every viewer, even while the PoC is prepared', () => {
    expect(HELP_DOCS.map((doc) => doc.id)).toEqual(['settings', 'builder', 'reports', 'workflows', 'lens', 'access']);
    expect(HELP_SECTIONS.map((section) => section.id)).toEqual(['get-started', 'concepts', 'path', 'daily', 'writes', 'shortcuts', 'troubleshooting', 'privacy']);
    expect(helpDocFrom('?doc=builder')).toBe('builder');
    expect(helpDocFrom('?doc=nothing')).toBe('overview');
    expect(helpDocFrom('')).toBe('overview');
    expect(isRouteBlocked('/help', { commercialVisible: false, restricted: true })).toBe(false);
    expect(SETUP_OPEN_ROUTES).toContain('/help');
    // The header: "Get started" opens the page, the guides come first under Documentation.
    const header = read('ui/app/components/StudioHeader.tsx');
    expect(header).toContain("getStarted: { onSelect: () => { void navigate('/help#get-started'); } }");
    expect(header).toContain('...HELP_DOCS.map((doc) => ({ label: t(doc.titleKey), onSelect: () => { void navigate(`/help?doc=${doc.id}`); } }))');
  });

  it('lists the preparation’s own steps, ticked from what is saved, each linking where it is done, then the two deliverable steps', async () => {
    renderApp('/help#get-started');
    const steps = await screen.findByTestId('help-start-steps', {}, { timeout: 15_000 });
    const items = steps.querySelectorAll('li');
    // An empty store: the SE's 8 readiness steps, none done; then the Overview and the SE Report as what comes next.
    expect(items.length).toBe(8);
    expect(steps.querySelectorAll('li[data-done="true"]').length).toBe(0);
    expect(screen.getByTestId('help-start-progress').textContent).toContain('0 of 8');
    expect(screen.getByTestId('help-start-next').querySelectorAll('li').length).toBe(2);
    expect(steps.querySelector('[data-testid="help-start-customer"] a')?.getAttribute('href')).toContain('/settings?tab=customer');
    expect(steps.querySelector('[data-testid="help-start-dashboard"] a')?.getAttribute('href')).toContain('/builder');
    expect(screen.getByTestId('help-start-next').querySelector('[data-testid="help-start-report"] a')?.getAttribute('href')).toBe('/report');
    expect(screen.getByTestId('help-toc').querySelectorAll('a').length).toBe(14);
    expect(screen.getByTestId('help-page').querySelectorAll('section h2').length).toBe(8);
    // The path names the stages as the menu shows them today, not a number written by hand.
    expect(screen.getByText(/stages/).textContent).toContain(String(STORY_STAGES.length));
  });

  it('draws a guide as a table (or steps) from the address, with the way back', async () => {
    renderApp('/help?doc=workflows');
    const guide = await screen.findByTestId('help-guide-workflows', {}, { timeout: 15_000 });
    expect(guide.querySelectorAll('tbody tr').length).toBe(7);
    expect(guide.querySelectorAll('thead th').length).toBe(3);
    expect(guide.textContent).toContain('Token security agent');
    expect(guide.querySelector('a[href="/help"]')).not.toBeNull();
    await waitFor(() => expect(screen.getByTestId('help-page').getAttribute('data-doc')).toBe('workflows'));
  });
});

