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
    expect(within(map).getByText(/Nine stages, from preparation to next steps/)).toBeInTheDocument();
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
    // Next release: Pulse Assessment is stage 3 of nine and absorbed the Coverage stage: its pages plus /coverage (Platform adoption left: Pulse scores adoption).
    // Next release (menu in the order a partner runs the PoC): Preparation is stage 1, so Assessment is stage 4.
    // Next release (Settings, Bring your data, Assessment, Evolve): Assessment is stage 3 of eleven.
    expect(links[2]).toHaveAccessibleName('Open Stage 3 of 11 · Assessment');
    // Name and blurb are visible text; the number is the badge, hidden from the tree.
    expect(links[2]).toHaveTextContent('Assessment');
    // Capabilities, Overall score, Evolution and the Value cycle — 4 pages.
    expect(links[2]).toHaveTextContent('4 pages');
    expect(links[6]).toHaveAccessibleName('Open Stage 7 of 11 · Evidence');
    expect(links[1]).toHaveTextContent('1 page');
    expect(links[1]).not.toHaveTextContent('1 pages');
  });

  it('leaves the technical pages out in executive mode, and the stage that only had those', async () => {
    renderMap();
    expect(screen.getByText('Preparation')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'to-exec' }));
    // 3.7.9: Evidence keeps pages for every audience; the last stage (the PoC Builder and Settings) leaves executive mode.
    await waitFor(() => expect(within(getMap()).queryByText('Preparation')).not.toBeInTheDocument());

    const map = getMap();
    const links = within(map).getAllByRole('link');
    expect(within(map).getByText('Evidence')).toBeInTheDocument();
    // Next release: Preparation, Bring your data and Evolve (the PoC Builder) all leave executive mode.
    expect(links).toHaveLength(VISIBLE.length - 3);
    for (const link of links) {
      expect(EXECUTIVE_HIDDEN_ROUTES.has(link.getAttribute('href') ?? ''), link.getAttribute('href') ?? '').toBe(false);
    }

    // Next release: Assessment's four pages (Pulse's three, /coverage) are all shown in executive mode.
    const assessmentStage = links.find((link) => link.getAttribute('href') === '/pulse');
    expect(assessmentStage).toHaveTextContent('4 pages');
    // Numbers are positions in the whole story, so they do not shift when a stage is left out.
    // Next release (menu in the order a partner runs the PoC): Result is stage 7 of nine.
    expect(within(map).getByRole('link', { name: /Stage 9 of 11 · Result/ })).toBeInTheDocument();
  });

  it('translates stage names, blurbs and counts to pt-BR', async () => {
    renderMap();
    // Next release: the Coverage stage is gone (Assessment reads the same in both locales), so Evidence carries the check.
    expect(screen.getByText('Evidence')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'to-pt' }));

    expect(await screen.findByText('Evidências')).toBeInTheDocument();
    expect(screen.getByText('Objetivos da PoC')).toBeInTheDocument();
    expect(screen.queryByText('Evidence')).not.toBeInTheDocument();
    expect(screen.queryByText('PoC objectives')).not.toBeInTheDocument();
    // Next release: stage 4 of nine is Evidence; Assessment holds 4 pages, Impact and Settings & Build 2.
    // Next release (menu in the order a partner runs the PoC): Evidence is stage 5; Assessment holds 4 pages, Preparation 2, Context 1.
    expect(screen.getByRole('link', { name: 'Abrir Etapa 7 de 11 · Evidências' })).toBeInTheDocument();
    expect(screen.getAllByText('4 páginas').length).toBeGreaterThan(0);
    expect(screen.getAllByText('3 páginas').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1 página').length).toBeGreaterThan(0);
  });
});
