import React from 'react';

import { AppRoot } from '@dynatrace/strato-components/core';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { OpenAccess } from '../config/AccessContext';
import { StudioProvider } from '../config/StudioContext';
import { DASHBOARD_VERSION } from '../features/dashboard/pocDashboard';
import { ImpactKit, impactWords } from '../features/builder/ImpactKit';
import { RUN_AGENT_ACTION, SRE_AGENT } from '../features/builder/pocAutomation';
import {
  IMPACT_ACTOR_POLICY,
  IMPACT_ANSWER_SHAPE,
  IMPACT_BANNER_DEFAULT,
  IMPACT_CRON,
  IMPACT_FOUND,
  IMPACT_LOGO_MAX_CHARS,
  IMPACT_RANK_SOURCE,
  IMPACT_REPORT_SOURCE,
  buildImpactWorkflow,
  buildScript,
  impactLook,
  reportWordsOf,
  safeDocumentName,
  selectScript,
  type ImpactChoice,
} from '../features/builder/pocImpact';
import { translate, type Locale, type StringKey } from '../i18n/strings';

/**
 * 3.9.8 — the daily problem-impact report (the owner's workflow of 2026-12-06, validated on the lab the same day): built in the
 * screen's language, the answers matched to their problems by the id the agent echoes, user impacts named as such, no extra
 * day of look-back, totals only from a whole list, a quiet day skipping the agent, the report and the e-mail (measured on the
 * lab: a skipped report still ran the e-mail until it had its own condition), and every cross-task read with a fallback.
 */

const t = (locale: Locale) => (key: StringKey, values?: Record<string, string>) => translate(key, locale, values);
// A made-up service user (the harness's own), never a real id.
const SERVICE_USER = 'a1b2c3d4-0000-4000-8000-000000000000';
const choice = (over: Partial<ImpactChoice> = {}): ImpactChoice => ({
  recipients: ['team@example.com'],
  shared: true,
  dashboard: true,
  pdf: true,
  timezone: 'America/Sao_Paulo',
  thousands: ',',
  dashboardVersion: DASHBOARD_VERSION,
  ...over,
});
const flow = (locale: Locale = 'en', over: Partial<ImpactChoice> = {}) => buildImpactWorkflow(choice(over), impactWords(t(locale), 'Acme'));

/** The report's functions, from the same source the workflow runs. */
type Lib = Record<string, (...args: never[]) => unknown>;
const lib = (locale: Locale = 'en', thousands: ',' | '.' = ',') => {
  const cfg = { words: reportWordsOf(impactWords(t(locale), 'Acme')), thousands, scanLimitGb: 25, dashboardVersion: DASHBOARD_VERSION };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const make = new Function('CFG', `${IMPACT_RANK_SOURCE}\n${IMPACT_REPORT_SOURCE}\nreturn { rankGroups, topOf, totalsOf, matchAnalyses, extractJson, teamOf, delta, fmt, impactEmail, impactDashboard, impactSubject, analysisMd, CFG };`);
  return (make as (config: typeof cfg) => unknown)(cfg) as Lib & { CFG: typeof cfg };
};
const call = <R,>(fn: unknown, ...args: unknown[]) => (fn as (...a: unknown[]) => R)(...args);

const group = (name: string, where: string, occurrences: number, users: number, entities: number, id: string) => ({
  name,
  category: 'SLOWDOWN',
  where,
  occurrences,
  users,
  peak: Math.ceil(users / Math.max(occurrences, 1)),
  entities,
  open: 0,
  worst: { display_id: id, 'event.id': `${id}-event`, 'event.start': '2026-12-06T10:44:00.000000000Z', 'event.end': '2026-12-06T10:57:00.000000000Z', affected_entity_names: [where], root_cause_entity_name: where, entity_tags: ['owner:payments-team', 'team:sre-core', 'env:lab'] },
});
const answer = (problem: string, extra: Record<string, unknown> = {}) =>
  '```json\n' +
  JSON.stringify({
    problem,
    summary: 'What happened.',
    root_cause: `Lock contention behind ${problem}.`,
    confidence: 'medium',
    hypotheses: [
      { hypothesis: 'Database locks', verdict: 'confirmed', evidence: 'p90 up 10x' },
      { hypothesis: 'Load increase', verdict: 'ruled out', evidence: 'flat throughput' },
    ],
    team: { name: 'Checkout team', component: 'checkout-api', why: 'owns the service' },
    fixes: [{ kind: 'immediate', action: `Release the locks behind ${problem}.`, check: 'p90 back under 100 ms' }],
    ...extra,
  }) +
  '\n```';

describe('the workflow as the app builds it', () => {
  it('runs every day at 08:00 in the SE’s time zone, as the saved service user, shared or private as chosen', () => {
    const wf = flow('en', { actor: SERVICE_USER });
    expect(wf.trigger.schedule).toMatchObject({ isActive: true, timezone: 'America/Sao_Paulo', trigger: { type: 'cron', cron: IMPACT_CRON } });
    expect(IMPACT_CRON).toBe('0 8 * * *');
    expect(wf.actor).toBe(SERVICE_USER);
    expect('actor' in flow()).toBe(false);
    expect(flow('en', { shared: false }).isPrivate).toBe(true);
    expect(Object.keys(wf.tasks)).toEqual(['select_problems', 'analyze', 'build_report', 'send_report']);
  });

  it('asks the SRE Agent once per top group, three at a time, retrying only the failed ones', () => {
    const analyze = flow().tasks.analyze;
    expect(analyze).toMatchObject({ action: RUN_AGENT_ACTION, withItems: 'p in {{ result("select_problems")["top"] | default([]) }}', concurrency: 3, retry: { count: 2, delay: 30, failedLoopIterationsOnly: true } });
    expect(analyze?.input).toMatchObject(SRE_AGENT);
  });

  it('skips the agent, the report and the e-mail on a quiet day, and reads every other task’s result with a fallback', () => {
    const { tasks } = flow();
    expect(IMPACT_FOUND).toBe('{{ (result("select_problems")["count"] | default(0)) > 0 }}');
    for (const name of ['analyze', 'build_report', 'send_report'] as const) expect(tasks[name]?.conditions).toMatchObject({ custom: IMPACT_FOUND, else: 'SKIP' });
    expect(tasks.build_report?.conditions?.states).toEqual({ analyze: 'ANY' });
    expect(tasks.send_report?.input).toMatchObject({ to: ['team@example.com'], subject: '{{ result("build_report")["subject"] | default("") }}', content: '{{ result("build_report")["markdown"] | default("") }}' });
    const reads = [...JSON.stringify(tasks).matchAll(/result\(\\"[a-z_]+\\"\)\[\\"[a-z]+\\"\]( \| default)?/g)];
    expect(reads.length).toBeGreaterThan(4);
    // The report's own script reads the results through the API; in Jinja, every read has a fallback.
    expect(reads.filter((read) => read[1] === undefined)).toEqual([]);
  });

  it('reads from the window itself, the latest record per problem with duplicates out, and never adds up a cut list', () => {
    const script = selectScript(impactWords(t('en'), 'Acme'));
    expect(script).toContain('fetch dt.davis.problems, from:toTimestamp(\\"" + F + "\\"), to:toTimestamp(\\"" + T + "\\")');
    expect(script).not.toMatch(/- 1d/);
    expect(script).toContain('| filter not(dt.davis.is_duplicate)');
    expect(script).toContain('| dedup event.id, sort:{timestamp desc}');
    expect(script).toContain('peak = max(users)');
    expect(script).toContain('if (groups.length >= CFG.groupLimit)');
    expect(script).toContain('"top": 5');
  });

  it('keeps the dashboard optional, private with a private workflow, under a name the filter can hold', () => {
    const script = buildScript(impactWords(t('pt-BR'), 'Acme’s "Lab"'), { shared: false, dashboard: true, pdf: true, thousands: '.', dashboardVersion: DASHBOARD_VERSION });
    expect(script).toContain('"dashboardPrivate": true');
    expect(script).toContain(`"dashboardVersion": ${DASHBOARD_VERSION}`);
    expect(script).toContain('"dashboardName": "Relatório de impacto dos problemas · Acme’s Lab"');
    expect(buildScript(impactWords(t('en'), 'Acme'), { shared: true, dashboard: false, pdf: false, thousands: ',', dashboardVersion: 22 })).toContain('"dashboard": false');
    expect(safeDocumentName(`a'b"c\\d ${'x'.repeat(200)}`)).toMatch(/^abcd x+$/);
    expect(safeDocumentName('y'.repeat(300))).toHaveLength(128);
  });

  it('writes the PDF as one shared document refreshed on every run, links it, and never returns its bytes', () => {
    const script = buildScript(impactWords(t('pt-BR'), 'Acme'), choice());
    expect(script).toContain('var PDF_WIDTHS = {');
    expect(script).toContain('function impactPdf(sel, analyses, cfg)');
    expect(script).toContain('"pdfType": "pdf"');
    expect(script).toContain('"pdfName": "Relatório de impacto dos problemas · Acme (PDF)"');
    expect(script).toContain('await publish(CFG.pdfName, CFG.pdfType, new Blob([pdf.bytes], { type: "application/pdf" }), false)');
    expect(script).toContain('"/platform/document/v1/documents/" + id + "/content?filename="');
    // The PDF goes into the document; the task's result keeps its link, its pages and its size only.
    const result = script.slice(script.lastIndexOf('  return {'));
    expect(result).toContain('pdf: pdfLink,');
    expect(result).toContain('pdf_bytes: pdfBytes,');
    expect(result).not.toMatch(/pdf\.bytes[,\s]/);
    expect(buildScript(impactWords(t('en'), 'Acme'), choice({ pdf: false }))).toContain('"pdf": false');
  });

  it('reads the hours and the day before in one read of both days, and the entities of both days in another', () => {
    const script = selectScript(impactWords(t('en'), 'Acme'));
    expect(script).toContain('const both = baseOf(P, T);');
    expect(script).toContain('| summarize problems = count(), impacts = sum(users), by:{hour = bin(event.start, 1h)}');
    expect(script).toContain('| expand e = affected_entity_names\\n| summarize n = countDistinct(e), by:{period}');
    // Three reads of the problems a run (the groups' one, and the two of both days); a fourth only for a cut group list.
    expect(script.match(/await runDql\(/g)).toHaveLength(4);
  });

  it('asks the agent, in the screen’s language, to name its problem and keep the listed values in English', () => {
    for (const [locale, language] of [['en', 'in English.'], ['pt-BR', 'em português do Brasil.'], ['es', 'en español.']] as const) {
      const prompt = String(flow(locale).tasks.analyze?.input.prompt);
      expect(prompt).toContain('{{ _.p.display_id }}');
      expect(prompt).toContain('{{ _.p.owners | join(", ") }}');
      expect(prompt.endsWith(IMPACT_ANSWER_SHAPE)).toBe(true);
      expect(prompt).toContain(language);
      expect(prompt).not.toMatch(/\{%|\{#/);
      // Only the loop item's Jinja: no placeholder left unfilled.
      expect(prompt.replace(/\{\{[^}]*\}\}/g, '').replace(IMPACT_ANSWER_SHAPE, '')).not.toMatch(/\{\w+\}/);
    }
    expect(IMPACT_ANSWER_SHAPE).toContain('"problem"');
  });

  it('names what the actor needs beyond the SRE Agent: the workflow’s results, the dashboard and the spans', () => {
    expect(IMPACT_ACTOR_POLICY.split('\n')).toEqual(['ALLOW automation:workflows:read;', 'ALLOW document:documents:read;', 'ALLOW document:documents:write;', 'ALLOW storage:spans:read;']);
  });

  it('writes the two scripts as JavaScript that parses', () => {
    const words = impactWords(t('es'), 'Acme');
    for (const script of [selectScript(words), buildScript(words, choice())]) {
      const body = script.replace(/^import .*$/gm, '').replace('export default async function', 'async function main');
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      expect(() => new Function(body)).not.toThrow();
    }
  });
});

describe('the report', () => {
  it('ranks the groups that reached the most users first, then the widest and most recurrent, five at most', () => {
    const { topOf, CFG } = lib();
    const groups = [
      group('Slow', 'checkout', 7, 397, 2, 'P-1'),
      group('Errors', 'cart', 2, 65, 2, 'P-2'),
      group('Restarts', 'pod-a', 46, 0, 1, 'P-3'),
      group('Wide', 'gateway', 1, 0, 9, 'P-4'),
      group('Down', 'db', 3, 0, 1, 'P-5'),
      group('Other', 'queue', 1, 0, 1, 'P-6'),
    ];
    const top = call<{ display_id: string; owners: string[]; team_tags: string[]; peak: number }[]>(topOf, groups, { ...CFG, top: 5, ownerKeys: ['dt.owner', 'owner'], teamKeys: ['team'], noRoot: '—' });
    expect(top.map((p) => p.display_id)).toEqual(['P-1', 'P-2', 'P-4', 'P-3', 'P-5']);
    expect(top[0]).toMatchObject({ owners: ['payments-team'], team_tags: ['sre-core'], peak: 57 });
  });

  it('adds up the totals from the groups only while the list is whole', () => {
    const { totalsOf } = lib();
    expect(call(totalsOf, [group('a', 'x', 3, 10, 1, 'P-1'), group('b', 'y', 2, 5, 1, 'P-2')])).toEqual({ problems: 5, open: 0, impacts: 15, groups: 2 });
  });

  it('matches each answer to its problem by the id it names, whatever the order and with one missing', () => {
    const { matchAnalyses } = lib();
    const top = [{ display_id: 'P-1' }, { display_id: 'P-2' }, { display_id: 'P-3' }];
    const items = [{ text: answer('P-3') }, { text: answer('P-1') }];
    const out = call<{ analyses: ({ root_cause: string } | null)[]; byPosition: number }>(matchAnalyses, top, items);
    expect(out.analyses.map((a) => a?.root_cause ?? null)).toEqual(['Lock contention behind P-1.', null, 'Lock contention behind P-3.']);
    expect(out.byPosition).toBe(0);
    // By position only when the loop gave one answer per group and the answer names no other analysed problem.
    const unnamed = call<{ analyses: ({ problem: string } | null)[]; byPosition: number }>(matchAnalyses, [{ display_id: 'P-1' }, { display_id: 'P-2' }], [{ text: answer('') }, { text: answer('P-1') }]);
    expect(unnamed.analyses.map((a) => a?.problem ?? null)).toEqual(['P-1', null]);
    expect(call(matchAnalyses, [{ display_id: 'P-1' }], [{ text: 'no json here' }])).toEqual({ analyses: [null], byPosition: 0 });
  });

  it('writes the e-mail in the screen’s language: the counts, who acts and where that came from, the first step, the method', () => {
    const { impactEmail, impactSubject, topOf, CFG } = lib('pt-BR', '.');
    const top = call<{ display_id: string }[]>(topOf, [group('Slow', 'checkout', 7, 1397, 2, 'P-1')], { ...CFG, top: 5, ownerKeys: [], teamKeys: [], noRoot: '—' });
    const sel = { from: '2026-12-05T13:00:00.000Z', to: '2026-12-06T13:00:00.000Z', top, totals: { problems: 1649, open: 18, impacts: 1462, entities: 41, groups: 56 }, previous: { problems: 1619, impacts: 37 } };
    const analyses = [JSON.parse(answer('P-1').slice(8, -4)) as unknown];
    const md = call<string>(impactEmail, sel, analyses, 'https://env.example/ui/apps/dynatrace.dashboards/dashboard/x', '', CFG);
    expect(md).toContain('## 1.649 problemas · 1.462 impactos em usuários · 18 ainda abertos');
    expect(md).toContain('▲ 30 (1%) em relação às 24 horas anteriores');
    expect(md).toContain('| 1 | **Checkout team** _(sugerido pelo Agente SRE)_ | Slow em checkout | 1.397 | Release the locks behind P-1. |');
    expect(md).toContain('**[Abrir o relatório completo →](https://env.example/ui/apps/dynatrace.dashboards/dashboard/x)**');
    expect(md).toContain('Impactos em usuários somam os usuários afetados de cada problema');
    expect(md).not.toMatch(/<[a-z]+/i);
    // The PDF's link comes first, with a hint to sign in; a PDF not written says so instead.
    const withPdf = call<string>(impactEmail, sel, analyses, 'https://env.example/d', '', CFG, 'https://env.example/platform/document/v1/documents/p/content?filename=r.pdf', '');
    expect(withPdf.indexOf('**[Baixar o relatório em PDF →](https://env.example/platform/document/v1/documents/p/content?filename=r.pdf)** _(entre no Dynatrace no navegador antes)_')).toBeGreaterThan(0);
    expect(withPdf.indexOf('Baixar o relatório em PDF')).toBeLessThan(withPdf.indexOf('Abrir o relatório completo'));
    expect(call<string>(impactEmail, sel, analyses, '', '', CFG, '', 'Forbidden')).toContain('_Desta vez o relatório em PDF não foi escrito: Forbidden_');
    // Short on purpose (the owner: the whole report in the body "ficou muito grande"): the figures against the day before,
    // who acts with the first step and the links; the detail is in the PDF (no Dynatrace e-mail attaches a file).
    for (const part of ['| Problemas | Impactos em usuários | Entidades afetadas | Ainda abertos |', '| **1.649** | **1.462** | **41** | **18** |', '▲ 30 (1%) vs as 24 h anteriores', 'em 56 grupos de problemas'])
      expect(md, part).toContain(part);
    expect(md).not.toContain('## O que precisa ser corrigido, e por quem');
    expect(md).not.toContain('| Veredito |');
    expect(call(impactSubject, sel, analyses, CFG)).toBe('Impacto dos problemas · Acme: 1.649 problemas, 1.462 impactos em usuários · primeiro: Checkout team (sugerido pelo Agente SRE)');
  });

  it('gives a percentage only over a base of ten or more, and says when the agent gave nothing', () => {
    const { delta, analysisMd, CFG } = lib();
    expect(call(delta, 12, 2, CFG)).toBe('▲ 10 against the 24 hours before');
    expect(call(delta, 30, 20, CFG)).toBe('▲ 10 (50%) against the 24 hours before');
    expect(call(delta, 5, 5, CFG)).toBe('the same as the 24 hours before');
    const card = call<string>(analysisMd, { rank: 1, name: 'Slow', where: 'checkout', occurrences: 2, users: 9, peak: 5, entities: 1, display_id: 'P-9', start: '2026-12-06T10:44:00Z', owners: [], team_tags: [] }, null, CFG);
    expect(card).toContain('This time the SRE Agent’s analysis did not finish for this group. Open P-9 in Problems');
    expect(card).toContain('**Who acts:** Team to confirm');
  });

  it('lays the dashboard out as the owner resized it on the lab, the header and the SRE Agent’s banner in the brand colour', () => {
    const { impactDashboard, CFG } = lib('pt-BR', '.');
    const top = [1, 2, 3, 4, 5].map((n) => ({ rank: n, name: 'G' + String(n), where: 'svc', occurrences: 1, users: 0, peak: 0, entities: 1, display_id: 'P-' + String(n), start: '2026-12-06T10:00:00Z', owners: [], team_tags: [] }));
    const sel = { base: 'fetch dt.davis.problems', from: 'F', to: 'T', top, totals: { problems: 5, open: 0, impacts: 0, entities: 5, groups: 5 } };
    type Dash = { tiles: Record<string, { type: string; content?: string; markdownSettings?: Record<string, string> }>; layouts: Record<string, { x: number; y: number; w: number; h: number }> };
    const box = (dash: Dash) => Object.keys(dash.tiles).map((id) => { const l = dash.layouts[id]; return l === undefined ? '' : `${String(l.x)},${String(l.y)},${String(l.w)},${String(l.h)}`; });
    // His file, "Copy of Relatório de impacto dos problemas · [PoC Automation test] Lab" (2026-12-06), tile by tile.
    const his = ['0,0,24,2', '0,2,6,2', '6,2,6,2', '12,2,6,2', '18,2,6,2', '0,4,16,5', '16,4,8,5', '0,9,12,5', '12,9,12,5', '0,14,24,2', '0,16,12,14', '12,16,12,14', '0,30,12,14', '12,30,12,14', '0,44,12,14', '0,58,24,8', '0,66,24,2'];
    const plain = call<Dash>(impactDashboard, sel, [], { ...CFG, banner: 'var(--brand, #000)', logo: '' });
    expect(box(plain)).toEqual(his);
    const coloured = Object.values(plain.tiles).filter((tile) => tile.markdownSettings !== undefined);
    expect(coloured).toHaveLength(2);
    for (const tile of coloured) expect(tile.markdownSettings).toEqual({ horizontalAlignment: 'left', verticalAlignment: 'center', backgroundColor: 'var(--brand, #000)' });
    // With the customer's logo: the PoC Builder's header — the logo 4 × 3 in the corner, the header 20 × 3 beside it — and
    // everything below one row lower.
    const logo = call<Dash>(impactDashboard, sel, [], { ...CFG, banner: 'var(--brand, #000)', logo: '![Acme](data:image/png;base64,AAAA)' });
    const shifted = his.slice(1).map((b) => { const [x, y, w, h] = b.split(',').map(Number); return `${String(x)},${String((y ?? 0) + 1)},${String(w)},${String(h)}`; });
    expect(box(logo)).toEqual(['0,0,4,3', '4,0,20,3', ...shifted]);
    expect(logo.tiles['1']?.content).toBe('![Acme](data:image/png;base64,AAAA)');
    expect(logo.tiles['1']?.markdownSettings).toBeUndefined();
  });

  it('takes the customer’s brand colour and logo from the kit, the blue he chose when there is none, and leaves out a logo too large', () => {
    const words = impactWords(t('en'), 'Acme');
    const base = { shared: true, dashboard: true, pdf: true, thousands: ',' as const, dashboardVersion: DASHBOARD_VERSION };
    expect(IMPACT_BANNER_DEFAULT).toBe('var(--dt-colors-charts-loglevel-info-default, #0057bf)');
    expect(buildScript(words, base)).toContain(`"banner": "${IMPACT_BANNER_DEFAULT}"`);
    expect(buildScript(words, base)).toContain('"logo": ""');
    const small = { src: `data:image/png;base64,${'A'.repeat(1000)}`, alt: 'Acme' };
    const script = buildScript(words, { ...base, banner: 'var(--x, #123456)', logo: small });
    expect(script).toContain('"banner": "var(--x, #123456)"');
    expect(script).toContain(`"logo": "![Acme](${small.src})"`);
    const large = { src: `data:image/png;base64,${'A'.repeat(IMPACT_LOGO_MAX_CHARS)}`, alt: 'Acme' };
    expect(impactLook({ logo: large })).toEqual({ banner: IMPACT_BANNER_DEFAULT, logo: '', logoLeftOut: true });
    // Never anything but a safe raster image.
    expect(impactLook({ logo: { src: 'javascript:alert(1)', alt: 'x' } })).toEqual({ banner: IMPACT_BANNER_DEFAULT, logo: '', logoLeftOut: false });
  });

  it('builds the dashboard on the app’s content version, over the same window, with fixed field names', () => {
    const { impactDashboard, CFG } = lib('es');
    const sel = { base: 'fetch dt.davis.problems', from: 'F', to: 'T', top: [], totals: { problems: 1, open: 0, impacts: 0, entities: 1, groups: 1 } };
    const dash = call<{ version: number; settings: unknown; tiles: Record<string, { type: string; query?: string; visualization?: string; visualizationSettings?: Record<string, unknown> }> }>(impactDashboard, sel, [], CFG);
    expect(dash.version).toBe(DASHBOARD_VERSION);
    expect(dash.settings).toEqual({ defaultTimeframe: { enabled: true, value: { from: 'F', to: 'T' } } });
    const tiles = Object.values(dash.tiles);
    const singles = tiles.filter((tile) => tile.visualization === 'singleValue');
    expect(singles).toHaveLength(4);
    for (const tile of singles) expect(tile.query).toMatch(/summarize value = /);
    expect(tiles.map((tile) => tile.query ?? '').join('\n')).toContain('`Impactos en usuarios` = sum(users)');
    expect(tiles.every((tile) => tile.type === 'markdown' || tile.visualizationSettings?.['autoSelectVisualization'] === false)).toBe(true);
  });
});

describe('the kit', () => {
  it('shows who it runs as, what the actor needs and the dashboard choice, and opens with the SE’s address', () => {
    render(
      <AppRoot>
        <MemoryRouter>
          <OpenAccess>
            <StudioProvider>
              <ImpactKit />
            </StudioProvider>
          </OpenAccess>
        </MemoryRouter>
      </AppRoot>,
    );
    expect(screen.getByTestId('builder-impact-actor').getAttribute('data-state')).toBe('none');
    expect(screen.getByTestId('builder-impact-needs').textContent).toContain('ALLOW document:documents:write;');
    expect(screen.getByTestId('builder-impact-steps').querySelectorAll('li')).toHaveLength(4);
    expect(screen.getByTestId('builder-impact-dashboard')).toBeTruthy();
    expect(screen.getByTestId('builder-impact-pdf')).toBeTruthy();
    // Shared by default: no note that the links open only for the actor.
    expect(screen.queryByTestId('builder-impact-private')).toBeNull();
    // 3.9.8: the dashboard's look, said — here no brand colour (Settings' default) and no logo.
    const look = screen.getByTestId('builder-impact-look');
    expect(look.getAttribute('data-banner')).toBe('default');
    expect(look.getAttribute('data-logo')).toBe('none');
    expect(look.textContent).toContain('The PDF carries the Dynatrace logo.');
  });
});
