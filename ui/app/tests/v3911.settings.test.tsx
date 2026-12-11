import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AppRoot } from '@dynatrace/strato-components/core';

import { Settings } from '../pages/Settings';
import { StudioProvider } from '../config/StudioContext';
import { OpenAccess } from '../config/AccessContext';

/**
 * 3.9.11 (the owner, setting a new install up from scratch: "o 'Apply all changes' mesmo clicando não dá um aviso que foi
 * salvo"): after Apply the bar must say the changes are saved — never stay on "Unsaved changes".
 */
const setup = () =>
  render(
    <AppRoot>
      <OpenAccess>
        <StudioProvider>
          <Settings />
        </StudioProvider>
      </OpenAccess>
    </AppRoot>,
  );

const field = (label: string) => document.querySelector(`input[aria-labelledby="${label}"]`) as HTMLInputElement;

describe('3.9.11 — Apply leaves nothing unsaved', () => {
  it('clears the bar after saving the rates (text with a trailing space included)', { timeout: 30_000 }, async () => {
    const user = userEvent.setup();
    setup();
    fireEvent.click(screen.getByTestId('settings-step-value'));
    await user.type(field('rate-label'), '500');
    await user.type(field('currency-label'), 'BRL ');
    await user.type(field('downtime-rate-label'), '10000');
    expect(screen.getByTestId('settings-savebar').getAttribute('data-dirty')).toBe('true');
    await user.click(screen.getByTestId('settings-apply-all'));
    expect(screen.getByTestId('settings-savebar').getAttribute('data-dirty')).toBe('false');
    expect(screen.getByTestId('settings-saved')).toBeInTheDocument();
  });

  it('clears the bar after saving the PoC plan on a new install', async () => {
    const user = userEvent.setup();
    setup();
    fireEvent.click(screen.getByTestId('settings-step-plan'));
    const date = document.querySelector<HTMLInputElement>('input[type="date"]');
    if (date !== null) fireEvent.change(date, { target: { value: '2026-12-01' } });
    else await user.type(field('rate-label'), '1');
    await user.click(screen.getByTestId('settings-apply-all'));
    expect(screen.getByTestId('settings-savebar').getAttribute('data-dirty')).toBe('false');
  });
});
