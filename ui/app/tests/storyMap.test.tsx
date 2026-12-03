import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AppRoot } from '@dynatrace/strato-components/core';
import { MemoryRouter } from 'react-router-dom';

import { StoryMap } from '../components/StoryMap';
import { StudioProvider, useStudio } from '../config/StudioContext';
import { EXECUTIVE_HIDDEN_ROUTES, STORY_STAGES } from '../config/navigation';

/**
 * The Overview's story map replaced seven neon "chapter" tiles that sent a viewer
 * into one domain page each. These guard what the replacement promises: nine
 * stages, each one real link into a page of that stage, the same executive-mode
 * rule as the sidebar, and a map that is as translated as the rest of the shell.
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

const renderMap = () =>
  render(
    <AppRoot>
      <MemoryRouter initialEntries={['/']}>
        <StudioProvider>
          <StoryMap />
          <Controls />
        </StudioProvider>
      </MemoryRouter>
    </AppRoot>,
  );

const VISIBLE = STORY_STAGES.filter((stage) => stage.id !== 'next');

const getMap = () => screen.getByRole('region', { name: 'The story of this PoC' });

describe('StoryMap', () => {
  it('is a named section with an ordered list of the nine stages', () => {
    renderMap();
    const map = getMap();
    expect(within(map).getByRole('heading', { level: 2, name: 'The story of this PoC' })).toBeInTheDocument();
    expect(within(map).getByText(/the six stages of the Autonomous Value Cycle/)).toBeInTheDocument();
    expect(within(map).getByRole('list').tagName).toBe('OL');
    // 3.7.9: "Next steps" holds only Licensing (SE and partner), so a viewer without commercial data does not see it.
    expect(within(map).getAllByRole('listitem')).toHaveLength(VISIBLE.length);
  });

  it('links each of the nine stages to a page of that stage', () => {
    renderMap();
    const links = within(getMap()).getAllByRole('link');
    expect(links).toHaveLength(VISIBLE.length);
    links.forEach((link, index) => {
      const stage = VISIBLE[index];
      // The first page of the stage, so the link opens the stage from its start.
      expect(stage?.routes, `stage ${index + 1}`).toContain(link.getAttribute('href'));
      expect(link.getAttribute('href'), `stage ${index + 1}`).toBe(stage?.routes[0]);
    });
  });

  it('names each link by its stage, including the stage number, and counts its pages', () => {
    renderMap();
    const links = within(getMap()).getAllByRole('link');
    // 3.9.1 (the menu is the value cycle): 00 Foundation is stage 3 — Pulse's Capabilities, Overall score and Evolution.
    expect(links[2]).toHaveAccessibleName('Open Stage 3 of 11 · Foundation');
    // Name and blurb are visible text; the number is the badge, hidden from the tree.
    expect(links[2]).toHaveTextContent('Foundation');
    expect(links[2]).toHaveTextContent('3 pages');
    expect(links[3]).toHaveAccessibleName('Open Stage 4 of 11 · Context');
    expect(links[3]).toHaveTextContent('7 pages');
    expect(links[6]).toHaveTextContent('1 page');
    expect(links[6]).not.toHaveTextContent('1 pages');
  });

  it('leaves the technical pages out in executive mode, and the stage that only had those', async () => {
    renderMap();
    expect(screen.getByText('Preparation')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'to-exec' }));
    // 3.7.9: Evidence keeps pages for every audience; the last stage (the PoC Builder and Settings) leaves executive mode.
    await waitFor(() => expect(within(getMap()).queryByText('Preparation')).not.toBeInTheDocument());

    const map = getMap();
    const links = within(map).getAllByRole('link');
    expect(within(map).getByText('Context')).toBeInTheDocument();
    // 3.9.1: Preparation, and the stages whose pages are all technical (Impact, Action, the tracks), leave executive mode.
    expect(links).toHaveLength(VISIBLE.length - 4);
    for (const link of links) {
      expect(EXECUTIVE_HIDDEN_ROUTES.has(link.getAttribute('href') ?? ''), link.getAttribute('href') ?? '').toBe(false);
    }

    // Pulse's three pages (00 Foundation) are all shown in executive mode.
    const foundation = links.find((link) => link.getAttribute('href') === '/pulse');
    expect(foundation).toHaveTextContent('3 pages');
    // Numbers are positions in the whole story, so they do not shift when a stage is left out.
    expect(within(map).getByRole('link', { name: /Stage 10 of 11 · Result/ })).toBeInTheDocument();
  });

  it('translates stage names, blurbs and counts to pt-BR', async () => {
    renderMap();
    // 3.9.1: the value cycle's stages carry the check (Foundation / Fundação, Follow-up / Acompanhar).
    expect(screen.getByText('Foundation')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'to-pt' }));

    expect(await screen.findByText('Fundação')).toBeInTheDocument();
    expect(screen.getByText('Acompanhar')).toBeInTheDocument();
    expect(screen.queryByText('Foundation')).not.toBeInTheDocument();
    expect(screen.queryByText('Follow-up')).not.toBeInTheDocument();
    // Next release: stage 4 of nine is Evidence; Assessment holds 4 pages, Impact and Settings & Build 2.
    // Next release (menu in the order a partner runs the PoC): Evidence is stage 5; Assessment holds 4 pages, Preparation 2, Context 1.
    expect(screen.getByRole('link', { name: 'Abrir Etapa 4 de 11 · Contexto' })).toBeInTheDocument();
    expect(screen.getAllByText('7 páginas').length).toBeGreaterThan(0);
    expect(screen.getAllByText('3 páginas').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1 página').length).toBeGreaterThan(0);
  });
});
