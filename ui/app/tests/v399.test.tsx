import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { WHATS_NEW } from '../components/HelpPanels';
import { textFor } from '../i18n/strings';
import { SE_REPORT_TAB_ORDER, seReportTabIndex } from '../pages/SeReport';

/**
 * 3.9.9 (the owner's order of 2026-12-07): the SE Report's tabs under the names of what they do — Tech Wrapup Auto (the lens,
 * first), Tech Wrapup App, Tech Wrapup Manual (optional, pointing to the Auto one) —, First day in two steps (the message, the
 * workflow), the first-day kit on the PoC Builder, and the problem-impact kit short enough for its window.
 */

const read = (...parts: string[]) => readFileSync(join(__dirname, '..', ...parts), 'utf8');

describe('the SE Report’s tabs', () => {
  it('are General report · First day · Tech Wrapup Auto · Tech Wrapup App · Tech Wrapup Manual, in the three languages', () => {
    expect([...SE_REPORT_TAB_ORDER]).toEqual(['general', 'firstDay', 'screenAuto', 'deck', 'prints']);
    for (const locale of ['en', 'pt-BR', 'es'] as const) {
      expect(textFor('sereport.tab.screenAuto', locale)).toBe('Tech Wrapup Auto');
      expect(textFor('sereport.tab.deck', locale)).toBe('Tech Wrapup App');
      expect(textFor('sereport.tab.prints', locale)).toBe('Tech Wrapup Manual');
    }
    const report = read('pages', 'SeReport.tsx');
    const order = ['sereport.tab.general', 'sereport.tab.firstday', 'sereport.tab.screenAuto', 'sereport.tab.deck', 'sereport.tab.prints'].map((key) => report.indexOf(`t('${key}')`));
    expect(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1]!))).toBe(true);
  });

  it('open the right tab for each viewer: the Auto tab exists only for who may work', () => {
    // An SE or a partner: five tabs.
    expect((['general', 'firstDay', 'screenAuto', 'deck', 'prints'] as const).map((tab) => seReportTabIndex(tab, true))).toEqual([0, 1, 2, 3, 4]);
    // Anyone else: four tabs — the App deck and the Manual tab one place earlier, and the Auto address opens the Manual tab.
    expect((['general', 'firstDay', 'deck', 'prints', 'screenAuto'] as const).map((tab) => seReportTabIndex(tab, false))).toEqual([0, 1, 2, 3, 3]);
    // A new address on the same page opens its tab (the tab bar is mounted again).
    expect(read('pages', 'SeReport.tsx')).toContain('<Tabs key={initialTab} defaultIndex={seReportTabIndex(initialTab, canWork)}>');
  });

  it('says the manual path is optional and points to the Auto tab, without touching its store or profile', () => {
    const tab = read('features', 'wrapup', 'prints', 'ui', 'PrintDeckTab.tsx');
    expect(tab).toContain('data-testid="prt-manual-optional"');
    expect(tab).toContain('to="/wrapup/screen-auto"');
    expect(tab).toContain('{autoAvailable && (');
    expect(read('pages', 'SeReport.tsx')).toContain('<PrintDeckTab autoAvailable={canWork} />');
    for (const locale of ['en', 'pt-BR', 'es'] as const) {
      expect(textFor('prt.manual.body', locale)).toContain('Tech Wrapup Auto');
      expect(textFor('prt.manual.title', locale)).toMatch(/optional|opcional/);
    }
  });
});

describe('First day', () => {
  it('has its two steps: the message to copy, and the workflow to create on the PoC Builder (for who may build)', () => {
    const page = read('components', 'FirstDayContent.tsx');
    expect(page).toContain('data-testid="fd-step-1"');
    expect(page).toContain('{canBuild && (');
    expect(page).toContain('to="/builder?kit=workflows&item=firstday"');
    expect(page.indexOf('fd.step1.title')).toBeLessThan(page.indexOf('fd.step2.title'));
    expect(textFor('fd.step1.title', 'pt-BR')).toBe('1 · Conteúdo de primeiro dia para seu cliente');
    expect(textFor('fd.step2.title', 'pt-BR')).toMatch(/^2 · /);
  });

  it('is a kit of the Workflows page, after the problem-impact report', () => {
    const builder = read('pages', 'PocBuilder.tsx');
    expect(builder).toContain("{ key: 'firstday', feature: 'workflows', title: t('fdk.title')");
    expect(builder.indexOf("key: 'impact'")).toBeLessThan(builder.indexOf("key: 'firstday'"));
    // Handed to Workflows, never written by the app: neither in the register nor in the clean-up (rule 10).
    const kit = read('features', 'builder', 'FirstDayKit.tsx');
    expect(kit).toContain('openInWorkflows(body())');
    expect(kit).not.toMatch(/updatePlan|createPocDocument|createSettingsObject/);
  });
});

describe('the kit that fits its window', () => {
  it('folds what is read once — how it works, what the actor needs — and keeps the choices and their test ids', () => {
    const kit = read('features', 'builder', 'ImpactKit.tsx');
    for (const id of ['builder-impact-kit', 'builder-impact-steps', 'builder-impact-needs', 'builder-impact-actor', 'builder-impact-to', 'builder-impact-pdf', 'builder-impact-dashboard', 'builder-impact-look', 'builder-impact-shared', 'builder-impact-private', 'builder-impact-open', 'builder-impact-download']) {
      expect(kit, id).toContain(`"${id}"`);
    }
    expect(kit.match(/<KitFold /g)?.length).toBe(3);
    // The window's title already names the kit: no second heading in the form.
    expect(kit).not.toContain('<Heading');
    const fold = read('features', 'builder', 'KitFold.tsx');
    expect(fold).toContain('<details');
    expect(fold).toContain('<summary');
  });
});

describe('the lens 0.3.1', () => {
  it('carries the tab’s new name, and a stop ends the run even when the engine does not come back', () => {
    const lens = (file: string) => readFileSync(join(__dirname, '..', '..', '..', 'scripts', 'deck-screen-auto', 'lens', file), 'utf8');
    expect((JSON.parse(lens('manifest.json')) as { version: string; permissions: string[] }).version).toBe('0.3.3');
    expect((JSON.parse(lens('manifest.json')) as { permissions: string[] }).permissions.sort()).toEqual(['debugger', 'storage']);
    expect(lens('i18n.js')).not.toContain('Deck Screen Auto');
    expect(lens('lens.html')).toContain('Tech Wrapup Auto');
    const worker = lens('background.js');
    expect(worker).toContain('const CANCEL_GRACE_MS = 2000;');
    expect(worker).toContain('const result = await Promise.race([batch, halted]);');
    // The lens stays busy until the stopped engine ended (15 s at most): a new capture never runs beside it.
    expect(worker).toContain('const CANCEL_BUSY_MS = 15000;');
    expect(worker).toContain('if (result === null) await Promise.race([batch.catch(() => undefined), new Promise((resolve) => setTimeout(resolve, CANCEL_BUSY_MS))]);');
  });
});

describe('What’s new', () => {
  it('opens on 3.9.9, in three languages, and keeps ten', () => {
    // 3.9.19 opens the list now, and 3.9.9 left the ten (its text stays in the dictionary).
    expect(WHATS_NEW.map((entry) => entry.key)).not.toContain('help.whatsNew.i137');
    expect(WHATS_NEW).toHaveLength(10);
    for (const locale of ['en', 'pt-BR', 'es'] as const) expect(textFor('help.whatsNew.i137', locale)).toMatch(/^3\.9\.9 — /);
  });
});
