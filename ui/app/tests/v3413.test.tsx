import { readFileSync } from 'node:fs';
import { EXECUTIVE_HIDDEN_ROUTES } from '../config/navigation';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { formatMoneyFine } from '../models/cost';
import { setActiveLocaleTag } from '../utils/activeLocale';
import { EXAMPLE_ADDRESSES, FIREWALL_STEPS, PREREQ_DOCS, PREREQ_SECTIONS } from '../features/prerequisites/content';
import { entryFor } from '../i18n/strings';

/**
 * 3.4.13 — from the owner's requests of 2026-11-19: the app's consumption moves from Settings to Licensing with
 * its expected cost at the public list price, and Settings gains "Prerequisites". No new query, no new scope;
 * money only in Licensing's cost projection (rule 6).
 */

const read = (file: string) => readFileSync(join(process.cwd(), file), 'utf8');


describe('what the app reads is never priced', () => {
  it('has no "cost of using this app" panel: data read is load on Grail, not the bill', () => {
    const licensing = read('ui/app/pages/Licensing.tsx');
    expect(licensing).not.toContain('data-testid="lic-appcost"');
    expect(licensing).not.toContain('PUBLIC_QUERY_USD_PER_GIB');
    const panel = read('ui/app/features/consumption/ConsumptionPanel.tsx');
    // The session's reads are shown in GiB; only bytes the billing events say were billed are priced.
    expect(panel).not.toContain('sessionCeilingUsd');
    expect(panel).toContain("usdOf(billed.currentBytes)");
  });

  it('keeps a small amount readable instead of rounding it to zero', () => {
    setActiveLocaleTag('en-US');
    expect(formatMoneyFine(0.004655, 'USD')).toBe('USD 0.0047');
    expect(formatMoneyFine(14.8, 'USD')).toBe('USD 14.8');
    expect(formatMoneyFine(0, 'USD')).toBe('USD 0');
  });
});

describe('where it lives', () => {
  it('is a Licensing tab in GiB and no longer a Settings tab', () => {
    const licensing = read('ui/app/pages/Licensing.tsx');
    expect(licensing).toContain("<Tab title={t('settings.tab.consumption')}>");
    expect(licensing).toContain('<ConsumptionPanel />');
    expect(read('ui/app/pages/Settings.tsx')).not.toContain('ConsumptionPanel');
    // 3.7.6 (the owner asked for the app's consumption in money on this tab): money only inside Licensing, only through the
    // rate card (localValue answers null with the rate card off) — the panel is rendered by Licensing alone (rule 6).
    const panel = read('ui/app/features/consumption/ConsumptionPanel.tsx');
    expect(panel).not.toMatch(/PUBLIC_DPS_RATES|formatMoney\(/);
    expect(panel).toMatch(/localValue\(usd, rateCard\)/);
  });
});

describe('Settings → Prerequisites', () => {
  it('left Settings for its own section, Bring your data, for the SE and the partner only', () => {
    // Next release (the owner: a "Traga seus dados" section after Settings): the guide moved, its content unchanged.
    expect(read('ui/app/pages/Settings.tsx')).not.toContain('<PrerequisitesGuide />');
    expect(read('ui/app/pages/BringYourData.tsx')).toContain('<PrerequisitesGuide />');
    expect(EXECUTIVE_HIDDEN_ROUTES.has('/data')).toBe(true);
  });

  it('links every line to a docs.dynatrace.com page and keeps the figures the documentation gives', () => {
    // docs.dynatrace.com, plus the free-trial sign-up page the owner asked for in 3.4.17.
    for (const docEntry of Object.values(PREREQ_DOCS)) expect(docEntry.url).toMatch(/^https:\/\/(docs\.dynatrace\.com\/docs\/[a-z0-9/#-]+|www\.dynatrace\.com\/signup\/)$/);
    const items = [...PREREQ_SECTIONS.flatMap((section) => section.items), ...FIREWALL_STEPS];
    expect(PREREQ_SECTIONS.map((section) => section.id)).toEqual(['tenant', 'network', 'activegate', 'oneagent', 'rum', 'access']);
    for (const item of items) {
      expect(item.docs.length, item.key).toBeGreaterThan(0);
      const entry = entryFor(item.key);
      expect(entry.en.length, item.key).toBeGreaterThan(20);
      expect(entry['pt-BR'].length, item.key).toBeGreaterThan(20);
    }
    // The owner's three pages are cited.
    const urls = Object.values(PREREQ_DOCS).map((docEntry) => docEntry.url);
    expect(urls).toContain('https://docs.dynatrace.com/docs/ingest-from/dynatrace-activegate/supported-connectivity-schemes-for-activegates#saas-scheme');
    expect(urls).toContain('https://docs.dynatrace.com/docs/observe/digital-experience-classic/rum-classic/web-applications/initial-setup/infrastructure-pass-through-requirements-classic');
    expect(urls).toContain('https://docs.dynatrace.com/docs/ingest-from/dynatrace-oneagent/installation-and-operation');
    // Figures as the documentation states them (not an older slide's).
    expect(entryFor('prq.activegate.machine').en).toContain('2 GB of RAM (4 GB recommended)');
    expect(entryFor('prq.oneagent.disk').en).toContain('11.5 GB');
    expect(entryFor('prq.network.9999').en).toContain('port 9999');
    // The drawing's addresses are documentation examples only (RFC 5737), never real ones.
    for (const address of EXAMPLE_ADDRESSES) expect(address).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d+$/);
  });

});

describe('Bring your data', () => {
  it("opens the platform's own onboarding in Hub, on the tenant the app runs on", async () => {
    const { HUB_APP_ID, HUB_ONBOARDING_PAGE } = await import('../pages/BringYourData');
    expect(HUB_APP_ID).toBe('dynatrace.hub');
    expect(HUB_ONBOARDING_PAGE).toBe('/browse/onboarding');
    const page = read('ui/app/pages/BringYourData.tsx');
    expect(page).toContain('openAppInNewTab(HUB_APP_ID, HUB_ONBOARDING_PAGE)');
    expect(page).not.toMatch(/\.apps\.dynatrace\.com/);
    // Loading a whole page module: under the full suite's load it took over the default 5 s.
  }, 30_000);
});

describe('another app always opens in a new tab', () => {
  it("never hands the current tab to another app: no openApp, openDocument or sendIntent outside Pulse's generated copy", async () => {
    const { readdirSync, statSync } = await import('node:fs');
    const root = join(process.cwd(), 'ui/app');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (name === 'tests' || name === 'pulse-assessment' || name === 'node_modules') continue;
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name)) files.push(path);
      }
    };
    walk(root);
    for (const file of files) expect(readFileSync(file, 'utf8'), file).not.toMatch(/\b(openApp|openDocument|sendIntent)\(/);
    expect(read('ui/app/utils/newTab.ts')).toContain("window.open(url, '_blank', 'noopener,noreferrer')");
  });
});
