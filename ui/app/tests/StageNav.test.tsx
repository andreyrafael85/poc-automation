import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AppRoot } from '@dynatrace/strato-components/core';
import { MemoryRouter } from 'react-router-dom';

import { StageNav } from '../components/StageNav';
import { StoryPager } from '../components/StoryPager';
import { StudioProvider, useStudio } from '../config/StudioContext';
import { OpenAccess } from '../config/AccessContext';
import {
  EXECUTIVE_HIDDEN_ROUTES,
  NAVIGATION,
  STORY_STAGES,
  sectionFor,
} from '../config/navigation';

/**
 * The story navigation replaced a 25-entry horizontal bar. These guard what that
 * bar could not promise: every page is still reachable, the viewer can tell where
 * they are without colour, and a customer never sees half a screen translated.
 */

const Controls = () => {
  const { setLocale, setExecutiveMode } = useStudio();
  return (
    <>
      <button type="button" onClick={() => setLocale('pt-BR')}>
        to-pt
      </button>
      <button type="button" onClick={() => setExecutiveMode(true)}>
        to-exec
      </button>
    </>
  );
};

const renderNav = (route = '/') =>
  render(
    <AppRoot>
      <MemoryRouter initialEntries={[route]}>
        {/* 3.3.0: `useAccess()` is fail-closed outside a provider (backlog S11); the navigation
            is asserted as the SE sees it, so the SE value is granted here on purpose. */}
        <OpenAccess>
          <StudioProvider>
            <StageNav />
            <StoryPager />
            <Controls />
          </StudioProvider>
        </OpenAccess>
      </MemoryRouter>
    </AppRoot>,
  );

describe('StageNav', () => {
  it('is a named navigation landmark', () => {
    renderNav();
    expect(screen.getByRole('navigation', { name: 'The story of this PoC' })).toBeInTheDocument();
  });

  it('links to every page of the app exactly once', () => {
    renderNav();
    const nav = screen.getByRole('navigation', { name: 'The story of this PoC' });
    for (const section of NAVIGATION) {
      const links = within(nav)
        .getAllByRole('link')
        .filter((link) => link.getAttribute('href') === section.route);
      expect(links, section.route).toHaveLength(1);
      expect(links[0], section.route).toHaveTextContent(section.label);
    }
  });

  it('groups the pages into the stages, in order, as collapsible groups', () => {
    renderNav();
    const nav = screen.getByRole('navigation', { name: 'The story of this PoC' });
    // Next release: the search box is a group too, so count the stage groups by their heading.
    const groups = within(nav).getAllByRole('group').filter((group) => (group.getAttribute('aria-labelledby') ?? '').startsWith('pvs-stage-'));
    // Next release (the owner: "categoria é apenas para mais de 1 página"): only stages with more than one page are
    // groups; a single-page stage is a direct link to its page, with no heading above it.
    const multi = STORY_STAGES.filter((stage) => stage.routes.length > 1);
    expect(groups).toHaveLength(multi.length);
    for (const stage of STORY_STAGES.filter((entry) => entry.routes.length === 1)) {
      expect(within(nav).getAllByRole('link').some((link) => link.getAttribute('href') === stage.routes[0]), stage.id).toBe(true);
    }
    expect(within(nav).queryByRole('button', { name: /Bring your data/ })).not.toBeInTheDocument();
    expect(within(nav).getAllByText('Bring your data')).toHaveLength(1);
    // Next release (the Infrastructure & Operations explorer model): no numbers in the menu — each group is a button
    // with the stage's name and aria-expanded; the page crumb keeps the stage number.
    groups.forEach((group, index) => {
      const header = within(group).getByRole('button');
      expect(header).toHaveAttribute('aria-expanded', 'true');
      // 3.9.1: the stages of the value cycle carry the framework's code ("02 · Cause"), never a menu position.
      expect(header.textContent ?? '', `stage ${index + 1}`).toMatch(/^(\D|0[0-5] · \D)/);
    });
    expect(within(nav).getByRole('searchbox', { name: 'Search pages' })).toBeInTheDocument();
  });

  it('marks the current page with aria-current', () => {
    renderNav('/coverage');
    const current = screen.getByRole('link', { current: 'page' });
    expect(current).toHaveAttribute('href', '/coverage');
    expect(screen.getAllByRole('link', { current: 'page' })).toHaveLength(1);
  });

  it('translates stage names and page names together', async () => {
    renderNav();
    // 3.9.1: the menu is the value cycle — the check reads the Context stage (with its code) and the Value cycle page.
    expect(screen.getByText('01 · Context')).toBeInTheDocument();
    expect(screen.getByText('Value cycle')).toBeInTheDocument();
    expect(screen.getAllByText('Overview').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'to-pt' }));

    expect(await screen.findByText('01 · Contexto')).toBeInTheDocument();
    expect(screen.getByText('Ciclo de valor')).toBeInTheDocument();
    expect(screen.getAllByText('Visão geral').length).toBeGreaterThan(0);
    expect(screen.queryByText('Evidence')).not.toBeInTheDocument();
    expect(screen.queryByText('Value cycle')).not.toBeInTheDocument();
    expect(screen.queryByText('Overview')).not.toBeInTheDocument();
  });

  it('hides the technical pages in executive mode and says so', async () => {
    renderNav();
    fireEvent.click(screen.getByRole('button', { name: 'to-exec' }));

    const nav = screen.getByRole('navigation', { name: 'The story of this PoC' });
    expect(
      await within(nav).findByText('Technical pages are hidden in executive mode.'),
    ).toBeInTheDocument();

    const hrefs = within(nav)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
    for (const route of EXECUTIVE_HIDDEN_ROUTES) {
      expect(hrefs, route).not.toContain(route);
    }
    // Everything else is still reachable.
    for (const section of NAVIGATION) {
      if (!EXECUTIVE_HIDDEN_ROUTES.has(section.route)) expect(hrefs, section.route).toContain(section.route);
    }
  });

  it('expands and collapses every group with one control', () => {
    // Next release (request: "permitir expandir e recolher tudo de uma vez só").
    window.localStorage.removeItem('pvs.nav.collapsed');
    renderNav();
    const nav = screen.getByRole('navigation', { name: 'The story of this PoC' });
    const titles = () => within(nav).getAllByRole('button').filter((button) => button.hasAttribute('aria-expanded'));
    const toggle = within(nav).getByTestId('nav-toggle-all');
    // All open: the control collapses everything.
    expect(toggle).toHaveAccessibleName('Collapse all');
    fireEvent.click(toggle);
    for (const title of titles()) expect(title).toHaveAttribute('aria-expanded', 'false');
    // Any closed: the control opens everything.
    expect(toggle).toHaveAccessibleName('Expand all');
    fireEvent.click(toggle);
    for (const title of titles()) expect(title).toHaveAttribute('aria-expanded', 'true');
    window.localStorage.removeItem('pvs.nav.collapsed');
  });

  it('omits a stage whose pages are all technical instead of leaving an empty heading', async () => {
    renderNav();
    // 3.7.9: Evidence keeps pages for every audience; the settings stage holds only pages executive mode hides.
    // Next release (menu in the order a partner runs the PoC): it is "Preparation" and opens the menu.
    // Next release: Preparation holds only Settings, so the menu shows the Settings link itself.
    const nav = screen.getByRole('navigation', { name: 'The story of this PoC' });
    expect(within(nav).getByRole('link', { name: 'Settings' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'to-exec' }));
    await within(nav).findByText('Technical pages are hidden in executive mode.');
    expect(within(nav).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
    // Context keeps only Cloud in executive mode: one page, so the menu shows that page and no Context heading.
    expect(within(nav).getByRole('link', { name: 'Cloud' })).toBeInTheDocument();
    expect(within(nav).queryByText('01 · Context')).not.toBeInTheDocument();
  });
});

// The page after the Value cycle in story order: 3.9.1, the first page of 00 Foundation (Pulse's Capabilities).
const NEXT_AFTER_COVERAGE = STORY_STAGES.find((stage) => stage.id === 'foundation')?.routes[0] ?? '';

describe('StoryPager', () => {
  it('offers the previous and next page in story order', () => {
    renderNav('/coverage');
    const pager = screen.getByRole('navigation', { name: 'Continue the story' });
    const links = within(pager).getAllByRole('link');
    // 3.4.12: the Assessment and Coverage are one page, which opens the Coverage stage after the timeline.
    // 3.7.9: the Coverage stage holds Coverage and Platform adoption. Next release: Platform adoption left (Pulse's).
    // Next release: Pulse Assessment's stage comes between the timeline and Coverage.
    // Evolution stays under Assessment, so Coverage follows it.
    // 3.9.1: the Value cycle closes Follow-up (after the timeline) and opens the value cycle's stages.
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/timeline', NEXT_AFTER_COVERAGE]);
    expect(sectionFor('/assessment')).toBeUndefined();
    expect(links[0]).toHaveTextContent(`Previous: ${sectionFor('/timeline')?.label ?? ''}`);
    expect(links[1]).toHaveTextContent(`Next: ${sectionFor(NEXT_AFTER_COVERAGE)?.label ?? ''}`);
  });

  it('has no previous link on the first page', () => {
    // Next release (menu in the order a partner runs the PoC): the story starts with Preparation (Settings).
    renderNav('/settings');
    const pager = screen.getByRole('navigation', { name: 'Continue the story' });
    const links = within(pager).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent(/^Next:/);
  });

  it('skips technical pages in executive mode', async () => {
    renderNav('/coverage');
    fireEvent.click(screen.getByRole('button', { name: 'to-exec' }));
    const pager = await screen.findByRole('navigation', { name: 'Continue the story' });
    // `/topology` follows `/coverage` in the full story but is hidden here.
    const hrefs = within(pager)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
    expect(hrefs).not.toContain('/topology');
  });

  it('renders nothing on a route outside the story', () => {
    renderNav('/wrapup');
    expect(screen.queryByRole('navigation', { name: 'Continue the story' })).not.toBeInTheDocument();
  });

  it('renders nothing on the printable report', () => {
    renderNav('/report');
    expect(screen.queryByRole('navigation', { name: 'Continue the story' })).not.toBeInTheDocument();
  });
});
