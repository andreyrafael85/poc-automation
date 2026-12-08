import { readFileSync } from 'node:fs';
import React from 'react';
import { join } from 'node:path';

import { AppRoot } from '@dynatrace/strato-components/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { WHATS_NEW } from '../components/HelpPanels';
import { OpenAccess } from '../config/AccessContext';
import { StudioProvider } from '../config/StudioContext';
import { textFor, translate } from '../i18n/strings';
import { PocBuilder } from '../pages/PocBuilder';
import { Settings } from '../pages/Settings';

/**
 * 3.8.7 — v9 (the owner approved the v9 proposal, 2026-11-29): the PoC Builder and Settings with a row of pill menus on top,
 * each a whole page; the kits and the steps no longer open in a side panel.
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
  return process.cwd();
})();
const source = (file: string) => readFileSync(join(root, file), 'utf8');

const builder = () =>
  render(
    <AppRoot>
      <MemoryRouter>
        <OpenAccess>
          <StudioProvider>
            <PocBuilder />
          </StudioProvider>
        </OpenAccess>
      </MemoryRouter>
    </AppRoot>,
  );

const settings = () =>
  render(
    <AppRoot>
      <OpenAccess>
        <StudioProvider>
          <Settings />
        </StudioProvider>
      </OpenAccess>
    </AppRoot>,
  );

describe('the PoC Builder (v9)', () => {
  it('opens on an overview — six figures from the plan and where to pick up — under a row of pill menus', () => {
    builder();
    const menu = screen.getByTestId('builder-menu');
    const pills = [...menu.querySelectorAll('[data-testid^="builder-feature-"]')].map((pill) => pill.getAttribute('data-testid'));
    expect(pills[0]).toBe('builder-feature-home');
    expect(pills).toHaveLength(10);
    expect(screen.getByTestId('builder-feature-home').getAttribute('aria-current')).toBe('page');
    expect(screen.getByTestId('builder-summary').querySelectorAll('li')).toHaveLength(6);
    expect(screen.getByTestId('builder-next')).toBeTruthy();
    expect(screen.getByTestId('builder-next-open').textContent).toBe('See and create');
  });

  // 3.9.5 (proposal v10, item 3): the kit opens in a window over its feature's page, which stays drawn beneath it.
  it('opens a feature as a page — cards or a list, a search, the state — and a kit on a page of its own', async () => {
    builder();
    fireEvent.click(screen.getByTestId('builder-feature-dashboards'));
    expect(screen.getByTestId('builder-page-dashboards')).toBeTruthy();
    expect(screen.getAllByTestId(/^builder-kit-/)).toHaveLength(10);
    fireEvent.change(screen.getByTestId('builder-search').querySelector('input') ?? screen.getByTestId('builder-search'), { target: { value: 'Kubernetes' } });
    expect(screen.getAllByTestId(/^builder-kit-/)).toHaveLength(1);
    fireEvent.change(screen.getByTestId('builder-search').querySelector('input') ?? screen.getByTestId('builder-search'), { target: { value: '' } });
    fireEvent.click(within(screen.getByTestId('builder-view')).getAllByText('List')[0]!);
    expect(screen.getByTestId('builder-list').querySelectorAll('tbody tr')).toHaveLength(10);
    fireEvent.click(screen.getByTestId('builder-row-open-sre'));
    // The kit is a page: its form, what it creates beside it, and the way back above it — no side panel.
    expect(screen.getByTestId('builder-kit-page').getAttribute('data-kit')).toBe('dash-sre');
    expect(screen.getByTestId('dash3-create-sre')).toBeTruthy();
    expect(screen.getByTestId('builder-kit-about').textContent).toContain('What it creates');
    expect(screen.getByTestId('v9-crumbs').textContent).toContain('Dashboards');
    expect(source('ui/app/pages/PocBuilder.tsx')).not.toContain('<Sheet');
    fireEvent.click(screen.getByTestId('builder-sheet-close'));
    await waitFor(() => expect(screen.queryByTestId('builder-kit-page')).toBeNull());
    expect(screen.getByTestId('builder-page-dashboards')).toBeTruthy();
  });

  it('counts only what the plan holds — a workflow the Workflows app saved is never counted as saved', () => {
    const page = source('ui/app/pages/PocBuilder.tsx');
    expect(page).toContain("unit: t('v9.kpi.toWorkflows')");
    expect(translate('v9.kpi.toWorkflows', 'pt-BR')).toBe('prontos para levar ao Workflows');
  });
});

describe('Settings (v9)', () => {
  it('opens on the five steps as cards, the next one highlighted, and the tools', () => {
    settings();
    expect(screen.getByTestId('settings-overview')).toBeTruthy();
    expect(screen.getByTestId('settings-step-overview').getAttribute('aria-current')).toBe('page');
    expect(screen.getAllByTestId(/^settings-card-(customer|plan|automation|value|partner)$/)).toHaveLength(5);
    expect(document.querySelectorAll('[data-next="true"]').length).toBeLessThanOrEqual(1);
    expect(screen.getByTestId('settings-card-assumptions')).toBeTruthy();
    // On the overview nothing is unsaved, so the save bar waits for a step.
    expect(screen.queryByTestId('settings-savebar')).toBeNull();
  });

  it('opens a step as a page with the customer preview beside it and the bar to save and go on', () => {
    settings();
    fireEvent.click(screen.getByTestId('settings-card-customer'));
    expect(screen.getByTestId('settings-panel').hidden).toBe(false);
    expect(screen.getByTestId('settings-preview')).toBeTruthy();
    expect(screen.getByTestId('settings-why').textContent).toContain('Why this step');
    expect(screen.getByTestId('settings-next').textContent).toBe('Go to PoC plan →');
    expect(screen.getByTestId('settings-prev').textContent).toContain('Overview');
    fireEvent.click(screen.getByTestId('settings-next'));
    expect(screen.getByTestId('settings-step-plan').getAttribute('aria-current')).toBe('page');
  });

  it('gives the tools a page of their own, reached from the Tools menu', () => {
    settings();
    fireEvent.click(screen.getByTestId('settings-step-tools'));
    expect(screen.getByTestId('settings-tools')).toBeTruthy();
    fireEvent.click(screen.getByTestId('settings-step-assumptions'));
    expect(screen.getByTestId('settings-step-tools').getAttribute('aria-current')).toBe('page');
    expect(screen.getByTestId('settings-prev').textContent).toContain('Tools');
  });

  it('still opens the step an old address names', () => {
    const page = source('ui/app/pages/Settings.tsx');
    expect(page).toContain("SETTINGS_STEP_OF[tab] ?? 'overview'");
    expect(page).toContain("rate: 'value'");
  });
});

describe('What’s new', () => {
  it('keeps 3.8.7 second, under 3.8.8, and ten in all', () => {
    expect(WHATS_NEW.some((entry) => entry.key === 'help.whatsNew.i129')).toBe(false); // 3.9.11 pushed 3.8.7 out of the ten
    expect(WHATS_NEW).toHaveLength(10);
    expect(translate('help.whatsNew.i129', 'pt-BR')).toMatch(/^3\.8\.7 — /);
    expect(textFor('help.whatsNew.i129', 'es')).toMatch(/^3\.8\.7 — /);
  });
});
