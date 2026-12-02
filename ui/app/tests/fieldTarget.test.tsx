import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { controlFor, fieldPath, goToField } from '../utils/fieldTarget';

/**
 * Next release (the owner: "ao clicar e navegar, levar para os campos exatos a serem preenchidos"): every "Fill in" of
 * the setup guide names the exact field, and the page puts the cursor in it.
 */

describe('a "Fill in" address', () => {
  it('adds the field to the page address', () => {
    expect(fieldPath('/settings?tab=plan', 'plan-start-label')).toBe('/settings?tab=plan&field=plan-start-label');
    expect(fieldPath('/builder', 'x')).toBe('/builder?field=x');
  });

  it('names a field for every step of the guide, and each field exists where it lands', () => {
    const readiness = readFileSync(join(process.cwd(), 'ui/app/features/setup/readiness.ts'), 'utf8');
    const targets: [string, string][] = [
      ['customer-name-label', 'ui/app/pages/Settings.tsx'],
      ['logo-label', 'ui/app/pages/Settings.tsx'],
      ['poc-description-label', 'ui/app/pages/Settings.tsx'],
      ['rate-label', 'ui/app/pages/Settings.tsx'],
      ['plan-start-label', 'ui/app/features/pocPlan/PocPlanEditor.tsx'],
      ['plan-criteria-add', 'ui/app/features/pocPlan/PocPlanEditor.tsx'],
      ['service-user-field', 'ui/app/pages/Settings.tsx'],
    ];
    for (const [id, file] of targets) {
      expect(readiness, id).toContain(`'${id}'`);
      expect(readFileSync(join(process.cwd(), file), 'utf8'), `${id} in ${file}`).toContain(`id="${id}"`);
    }
    // 3.9.1: each feature page of the PoC Builder carries its id (`builder-page-<feature>`), and `?kit=` opens it.
    expect(readiness).toContain("'builder-page-dashboards'");
    expect(readFileSync(join(process.cwd(), 'ui/app/pages/PocBuilder.tsx'), 'utf8')).toContain('id={`builder-page-${props.feature}`}');
    expect(readiness).not.toMatch(/path: '\/settings\?tab=\w+' \}/);
  });
});

describe('landing on the field', () => {
  // jsdom has no layout, so no scrollIntoView; the browser has it.
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('focuses the control its label names', () => {
    render(
      <div>
        <span id="name-label">Customer name</span>
        <input aria-labelledby="name-label" data-testid="name" />
      </div>,
    );
    expect(controlFor('name-label')?.getAttribute('data-testid')).toBe('name');
    expect(goToField('name-label')).toBe(true);
    expect(document.activeElement?.getAttribute('data-testid')).toBe('name');
  });

  it('focuses the first control inside a block with no label', () => {
    render(
      <div id="kits">
        <button type="button" data-testid="first">Create</button>
      </div>,
    );
    expect(goToField('kits')).toBe(true);
    expect(document.activeElement?.getAttribute('data-testid')).toBe('first');
  });

  it('reports a field that is not on the page', () => {
    expect(goToField('nowhere')).toBe(false);
  });
});
