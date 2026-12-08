import React, { useEffect } from 'react';
import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoot } from '@dynatrace/strato-components/core';
import { MemoryRouter } from 'react-router-dom';

import { StudioHeader } from '../components/StudioHeader';
import { type AccessLevel, type AccessValue } from '../config/AccessContext';
import { StudioProvider, useStudio, type PocParameters } from '../config/StudioContext';
import { BRAND_TONES, type BrandTone } from '../design/palette';
import { CustomerPreview } from '../features/v7/SettingsRail';
import { bannerFor } from '../features/dashboard/dashboardLogo';
import { PresentationProvider, usePresentation } from '../features/presentation/Presentation';
import { LOCALES, textFor } from '../i18n/strings';

/**
 * PoC Automation 3.0 — 3.9.5, proposal v10 items 1 and 2 (approved by the owner):
 * "No colour (Dynatrace default)" as the first brand swatch and the default of a new PoC, and the header — the
 * customer chip with its logo and a thin brand line, no "Internal view" chip, Present and the partner's sign-out in
 * the Help menu.
 */

// The access level is the real provider's job; here a mutable stand-in picks it per test.
let level: AccessLevel = 'se';
const lock = vi.fn(() => Promise.resolve());
vi.mock('../config/AccessContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../config/AccessContext')>();
  return {
    ...actual,
    useAccess: (): AccessValue =>
      ({
        level,
        identity: { id: '', name: '', email: '', known: true },
        canWork: level === 'se' || level === 'partner',
        canManageAccess: level === 'se',
        canBuild: level === 'se' || level === 'partner',
        restrictedView: level === 'customer',
        enterRestrictedView: () => undefined,
        leaveRestrictedView: () => undefined,
        commercialVisible: level === 'se' || level === 'partner',
        lock,
      }) as unknown as AccessValue,
  };
});

const source = (file: string) => readFileSync(file, 'utf8');

// A short PNG data URL that passes the app's raster check, as Settings keeps it.
const LOGO = 'data:image/png;base64,AAAA';

const Seed = ({ tone, logo }: { tone: BrandTone; logo: string | null }) => {
  const { parameters, setParameters } = useStudio();
  useEffect(() => {
    const next: PocParameters = { ...parameters, customerName: 'Acme Corp', brandTone: tone, customerLogoDataUrl: logo };
    setParameters(next);
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
};

const Presenting = () => <span data-testid="presenting">{String(usePresentation().presenting)}</span>;

const renderHeader = (tone: BrandTone = 'default', logo: string | null = null) =>
  render(
    <AppRoot>
      <MemoryRouter>
        <StudioProvider>
          <PresentationProvider>
            <Seed tone={tone} logo={logo} />
            <StudioHeader />
            <Presenting />
          </PresentationProvider>
        </StudioProvider>
      </MemoryRouter>
    </AppRoot>,
  );

/** Opens a Strato menu with plain events (`userEvent`'s pointer checks are slow over the whole header). */
const openMenu = async (trigger: HTMLElement | null) => {
  expect(trigger).not.toBeNull();
  fireEvent.pointerDown(trigger as HTMLElement, { button: 0, ctrlKey: false, pointerType: 'mouse' });
  fireEvent.keyDown(trigger as HTMLElement, { key: 'Enter' });
  return waitFor(() => {
    const menu = document.querySelector<HTMLElement>('[role="menu"]');
    expect(menu).not.toBeNull();
    return menu as HTMLElement;
  });
};
const openHelp = () => openMenu(document.querySelector<HTMLButtonElement>('button[aria-label="Help"]'));

beforeEach(() => {
  level = 'se';
  lock.mockClear();
});

describe('item 1 — "No colour" is the first brand tone and the default', () => {
  it('offers "No colour (Dynatrace default)" first, in every language, as an empty dashed square', () => {
    expect(BRAND_TONES[0]).toBe('default');
    expect(textFor('v395a.brand.none', 'en')).toBe('No colour (Dynatrace default)');
    expect(textFor('v395a.brand.none', 'pt-BR')).toBe('Sem cor (padrão Dynatrace)');
    expect(textFor('v395a.brand.none', 'es')).toBe('Sin color (predeterminado de Dynatrace)');
    for (const locale of LOCALES) expect(textFor('v395a.help.presentation', locale)).not.toBe('');

    const settings = source('ui/app/pages/Settings.tsx');
    expect(settings).toContain("tone === 'default' ? t('v395a.brand.none')");
    expect(settings).toContain("data-none={none ? 'true' : undefined}");
    expect(settings).toContain('style={none ? undefined : { backgroundColor: BRAND_COLOR[tone] }}');
    const css = source('ui/app/features/v7/v7.css');
    expect(css).toMatch(
      /\.pvs-v7-swatch\[data-none='true'\] \{\n {2}background-color: transparent;\n {2}border: 2px dashed var\(--dt-colors-border-neutral-default\);/,
    );
  });

  it("starts a new PoC on \"No colour\" — the stored value stays 'default', no migration", () => {
    const Probe = () => <span data-testid="tone">{useStudio().parameters.brandTone}</span>;
    render(
      <StudioProvider>
        <Probe />
      </StudioProvider>,
    );
    expect(screen.getByTestId('tone')).toHaveTextContent('default');
  });

  it("keeps each dashboard's own banner colour with no colour chosen", () => {
    expect(bannerFor('default')).toBeUndefined();
    expect(bannerFor('orange')).toBeDefined();
  });

  it('shows no colour accent on the customer preview with no colour chosen', () => {
    const preview = (tone: BrandTone) =>
      render(
        <AppRoot>
          <StudioProvider>
            <CustomerPreview name="Acme" engagement="" scope="" logo={null} brandTone={tone} startDate={null} endDate={null} criteria={0} />
          </StudioProvider>
        </AppRoot>,
      );
    const none = preview('default');
    const name = none.container.querySelector('.pvs-v7-preview__name') as HTMLElement;
    expect(name.dataset['tone']).toBe('default');
    expect(name.style.getPropertyValue('--pvs-brand')).toBe('');
    none.unmount();
    const orange = preview('orange');
    const named = orange.container.querySelector('.pvs-v7-preview__name') as HTMLElement;
    expect(named.style.getPropertyValue('--pvs-brand')).not.toBe('');
  });
});

describe('item 2 — the header', () => {
  // jsdom has no top layer, and its selector engine takes tens of seconds to answer `:modal` (it recurses through
  // `:fullscreen` — measured: 90 million calls for one open menu) when Strato's menu asks where to float. The answer
  // in jsdom is always "no", so these tests give it directly.
  const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'matches') as PropertyDescriptor;
  beforeAll(() => {
    const original = descriptor.value as (this: Element, selector: string) => boolean;
    Object.defineProperty(Element.prototype, 'matches', {
      ...descriptor,
      value(this: Element, selector: string) {
        if (selector === ':modal' || selector === ':popover-open' || selector === ':fullscreen') return false;
        return original.call(this, selector);
      },
    });
  });
  afterAll(() => {
    Object.defineProperty(Element.prototype, 'matches', descriptor);
  });

  it("shows the customer's logo on the chip and no coloured dot", async () => {
    const { container } = renderHeader('default', LOGO);
    const chip = await screen.findByTestId('header-customer');
    // The card keeps its spoken name (3.9.10: on the card itself, with the PoC's day when the plan has dates).
    expect(chip.getAttribute('aria-label')).toMatch(new RegExp(`^${textFor('shell.customer', 'en')}: Acme Corp`));
    const img = chip.querySelector('.pvs-hdr__tile img.pvs-hdr__logo');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe(LOGO);
    expect(container.querySelector('.pvs-brand-dot')).toBeNull();
  });

  it('draws nothing extra without a logo, and the brand line only for a chosen colour', async () => {
    const plain = renderHeader('default', null);
    const chip = await screen.findByTestId('header-customer');
    expect(chip.querySelector('img')).toBeNull();
    expect(chip.className).not.toContain('pvs-hdr__customer--brand');
    expect(chip.style.getPropertyValue('--pvs-hdr-brand')).toBe('');
    plain.unmount();

    renderHeader('orange', null);
    const branded = await screen.findByTestId('header-customer');
    await waitFor(() => expect(branded.className).toContain('pvs-hdr__customer--brand'));
    expect(branded.style.getPropertyValue('--pvs-hdr-brand')).not.toBe('');
    expect(source('ui/app/engine/shell.css')).toMatch(
      /\.pvs-hdr__customer\.pvs-hdr__customer--brand \{\n {2}box-shadow: inset 0 -2px 0 var\(--pvs-hdr-brand\);/,
    );
  });

  it('has no "Internal view" chip and no Present button in the strip', () => {
    renderHeader();
    expect(screen.queryByText(textFor('access.internal.chip', 'en'))).toBeNull();
    expect(Array.from(document.querySelectorAll('button')).some((button) => button.textContent?.trim() === 'Present')).toBe(false);
    expect(document.querySelector('[data-testid="present-start"]')).toBeNull();
    const header = source('ui/app/components/StudioHeader.tsx');
    expect(header).not.toContain("t('access.internal.chip')");
    expect(header).not.toContain('pvs-hdr__commercial');
  });

  it('starts the presentation mode from the Help menu, and offers no sign-out to an SE', async () => {
    renderHeader();
    const menu = await openHelp();
    const present = menu.querySelector<HTMLElement>('[data-testid="present-start"]');
    expect(present?.getAttribute('role')).toBe('menuitem');
    expect(present?.textContent).toBe('Presentation mode');
    expect(menu.querySelector('[data-testid="access-sign-out"]')).toBeNull();
    fireEvent.click(present as HTMLElement);
    await waitFor(() => expect(screen.getByTestId('presenting')).toHaveTextContent('true'));
  });

  it('lets a partner sign out from the Help menu, and takes the access chip off the strip', async () => {
    level = 'partner';
    renderHeader();
    expect(screen.queryByTestId('access-state')).toBeNull();
    const menu = await openHelp();
    const signOut = menu.querySelector<HTMLElement>('[data-testid="access-sign-out"]');
    expect(signOut?.getAttribute('role')).toBe('menuitem');
    expect(signOut?.textContent).toBe(textFor('access.signOut', 'en'));
    fireEvent.click(signOut as HTMLElement);
    await waitFor(() => expect(lock).toHaveBeenCalledTimes(1));
  });

  it("keeps the read-only viewer's way to sign in on its chip", async () => {
    level = 'customer';
    renderHeader();
    const menu = await openMenu(screen.getByTestId('access-state'));
    expect(menu.querySelector('[data-testid="access-sign-in"]')).not.toBeNull();
  });
});
