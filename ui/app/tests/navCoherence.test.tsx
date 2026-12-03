import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AppRoot } from '@dynatrace/strato-components/core';
import { MemoryRouter } from 'react-router-dom';

import { StageCrumb } from '../components/SectionIntro';
import { StageNav } from '../components/StageNav';
import { OpenAccess } from '../config/AccessContext';
import { StudioProvider } from '../config/StudioContext';
import { menuRouteOf, stageOf } from '../config/navigation';

/**
 * Next release — the owner re-read the whole app and its navigation ("reanalisar toda integridade do aplicativo e
 * Layout de navegação"): every page names its place the way the menu does, every address marks its menu entry, and
 * every Pulse page carries the stage crumb its stage-mate Value cycle carries.
 */

const renderAt = (route: string, node: React.ReactNode) =>
  render(
    <AppRoot>
      <MemoryRouter initialEntries={[route]}>
        <OpenAccess>
          <StudioProvider>{node}</StudioProvider>
        </OpenAccess>
      </MemoryRouter>
    </AppRoot>,
  );

describe('the stage crumb', () => {
  it('names a page of a several-page stage by its stage, as the menu does', () => {
    // 3.9.1: Settings shares Preparation with Bring your data and the PoC Builder.
    renderAt('/settings', <StageCrumb />);
    expect(screen.getByText('Stage 1 of 11 · Preparation')).toBeInTheDocument();
  });

  it.each([
    ['/builder', 'Stage 1 of 11 · Preparation'],
    ['/', 'Stage 2 of 11 · Follow-up'],
    ['/timeline', 'Stage 2 of 11 · Follow-up'],
    ['/automation', 'Stage 7 of 11 · Action · Automation'],
    ['/opportunities', 'Stage 8 of 11 · Prevention · Opportunities'],
  ])('reads %s as "%s"', (route, crumb) => {
    renderAt(route, <StageCrumb />);
    expect(screen.getByText(crumb)).toBeInTheDocument();
  });

  it('keeps the stage name where the stage holds several pages', () => {
    renderAt('/pulse/summary', <StageCrumb />);
    expect(screen.getByText('Stage 3 of 11 · Foundation')).toBeInTheDocument();
  });
});

describe('the Tech Wrapup addresses', () => {
  it('belong to the SE Report: its stage and its menu entry', () => {
    expect(menuRouteOf('/wrapup')).toBe('/report');
    expect(menuRouteOf('/wrapup/prints/')).toBe('/report');
    expect(stageOf('/wrapup')?.stage.id).toBe('result');
    renderAt('/wrapup/prints', <StageNav />);
    expect(screen.getByRole('link', { name: 'SE Report' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('the Pulse pages', () => {
  it('open with the PoC stage crumb, and Capabilities with its menu label as title', () => {
    const source = readFileSync(join(process.cwd(), 'ui/app/pages/PulseAssessment.tsx'), 'utf8');
    expect(source).toContain('<StageCrumb />');
    expect(source).toContain("route === '/pulse' ? sectionFor(route)");
  });
});
