import { readFileSync } from 'node:fs';
import React from 'react';
import { join } from 'node:path';

import { AppRoot } from '@dynatrace/strato-components/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { WHATS_NEW } from '../components/HelpPanels';
import { OpenAccess } from '../config/AccessContext';
import { StudioProvider } from '../config/StudioContext';
import { textFor, translate } from '../i18n/strings';
import { PocBuilder } from '../pages/PocBuilder';

/**
 * 3.8.8 — the fix of 3.8.7 (the owner's validation of 3.8.7, 2026-11-29): the cards no longer cover the row below them,
 * a kit's page has its way back at its foot, and the story pager left the foot of the pages.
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

/** The CSS of one rule, by its exact selector line. */
function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
}

describe('the cards (3.8.8)', () => {
  it('take the height of their content: no percentage height and no fixed minimum', () => {
    const css = source('ui/app/features/v9/v9.css');
    for (const selector of ['.pvs-v9-card', '.pvs-v9-step']) {
      const body = rule(css, selector);
      expect(body).not.toBe('');
      expect(body).not.toMatch(/height:\s*100%/);
      expect(body).not.toMatch(/min-height/);
      expect(body).toMatch(/flex:\s*1 1 auto/);
    }
    expect(css).toMatch(/\.pvs-v9-cards > li,\s*\.pvs-v9-steps > li \{\s*display: flex;/);
  });
});

describe('the way back (3.8.8)', () => {
  it('sits at the foot of a kit’s page, beside the feature’s next kit', () => {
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
    fireEvent.click(screen.getByTestId('builder-feature-workflows'));
    fireEvent.click(screen.getByTestId('builder-open-triage'));
    const foot = screen.getByTestId('builder-kit-foot');
    expect(foot.contains(screen.getByTestId('builder-sheet-close'))).toBe(true);
    // 3.9.5 (proposal v10, item 3): the kit is a window over its feature's page now, so its way back reads "Close".
    expect(screen.getByTestId('builder-sheet-close').textContent).toBe('Close');
    expect(screen.getByTestId('builder-kit-next').textContent).toContain('Next kit:');
    fireEvent.click(screen.getByTestId('builder-kit-next'));
    // 3.9.5: the SRE Agent sits after the triage.
    expect(screen.getByTestId('builder-kit-page').getAttribute('data-kit')).toBe('sre');
    fireEvent.click(screen.getByTestId('builder-sheet-close'));
    expect(screen.getByTestId('builder-page-workflows')).toBeTruthy();
  });

  it('no longer draws the story pager at the foot of the pages', () => {
    expect(source('ui/app/App.tsx')).not.toContain('<StoryPager />');
  });
});

describe('What’s new', () => {
  it('opens on 3.8.8 and keeps ten', () => {
    expect(WHATS_NEW.some((entry) => entry.key === 'help.whatsNew.i130')).toBe(false); // 3.9.12 pushed 3.8.8 out of the ten
    expect(WHATS_NEW).toHaveLength(10);
    expect(translate('help.whatsNew.i130', 'pt-BR')).toMatch(/^3\.8\.8 — A correção da 3\.8\.7/);
    expect(textFor('help.whatsNew.i130', 'es')).toMatch(/^3\.8\.8 — /);
  });
});
