import React, { useState } from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { Menu } from '@dynatrace/strato-components/navigation';

import { Chip, InformationOverlay } from '@dynatrace/strato-components/content';
import { Select, Switch } from '@dynatrace/strato-components/forms';
import { AppHeader, Flex, HelpMenu, InputGroup } from '@dynatrace/strato-components/layouts';
import { Paragraph, Text } from '@dynatrace/strato-components/typography';
import {
  ClockIcon,
  LockIcon,
  LogoutIcon,
  PlayIcon,
  RefreshIcon,
  WarningIcon,
  WorldmapIcon,
} from '@dynatrace/strato-icons';
import { Link, useNavigate } from 'react-router-dom';

import { useAccess } from '../config/AccessContext';
import { useStudio } from '../config/StudioContext';
import {
  APP_DISPLAY_NAME,
  OFFICIAL_REFERENCES,
  feedbackMailto,
  installedVersion,
} from '../config/appInfo';
import { BRAND_COLOR } from '../design/palette';
import { isSafeImageDataUrl } from '../utils/logo';
import { localToday, pocDay } from '../models/pocDay';
import { LOCALES, LOCALE_LABELS, type StringKey } from '../i18n/strings';
import { useTranslation } from '../i18n/useTranslation';
import { TIMEFRAME_PRESETS, hasCostWarning } from '../utils/time';
import '../engine/shell.css';
import { HELP_DOCS } from '../config/helpDocs';
import { HelpPanels, type HelpPanelId } from './HelpPanels';
import { usePresentation } from '../features/presentation/Presentation';

/** The version whose "What's new" this viewer has opened (browser storage, per viewer). */
const WHATS_NEW_SEEN_KEY = 'pvs.whatsNew.seenVersion';

/**
 * Application shell header — the global controls.
 *
 * Navigation moved to the story sidebar in v3.1, so the header now carries only
 * what applies to the whole session, in the order a presenter reaches for it:
 * engagement, audience (executive mode), window, language, refresh, help.
 *
 * The window picker is restricted to the app's presets. An unbounded custom
 * window would let a single click scan far more data than intended, and the
 * widest preset the app offers is 30 days.
 *
 * Refresh is explicit. The analysis window is resolved to absolute timestamps
 * once, so figures stay stable while an audience discusses them; pressing
 * refresh is what moves the window forward.
 *
 * Help uses Strato's own `HelpMenu` — the platform's pattern for an app's help
 * entry point — with the app's guide, methodology, data sources, release notes
 * and About opening in a `Sheet`.
 *
 * Next release (Strato): the window stays a `Select`, not Strato's `TimeframeSelector`. In 3.18 the
 * selector's overlay always renders a custom from/to editor and the platform-wide "recent timeframes"
 * list (`TimeframeSelectorOverlay`, no prop turns either off), so it would offer windows that are not
 * presets — which `StudioContext.setTimeframe` rejects by design (only `now-<n><unit>` presets, max 30
 * days). The picker would snap back silently; the Select offers exactly the presets and nothing else.
 */

/**
 * The Executive-mode switch: the presentation mode (3.2.6), which narrows `CommercialScope` for
 * the whole app. Rendered twice — in the header strip above 640 px (`strip`) and in the row under
 * it below that width (`bar`) — so each instance owns its ids and the stylesheet shows exactly one.
 */
const ExecutiveToggle = ({
  where,
  executiveMode,
  setExecutiveMode,
}: {
  where: 'strip' | 'bar';
  executiveMode: boolean;
  setExecutiveMode: (value: boolean) => void;
}) => {
  const { t } = useTranslation();
  const labelId = `exec-mode-label-${where}`;
  const helpId = `exec-mode-help-${where}`;
  return (
    <Flex className={`pvs-hdr__group pvs-hdr__executive--${where}`} alignItems="center" gap={4}>
      <Text className={where === 'strip' ? 'pvs-hdr__label' : 'pvs-hdr__barlabel'} id={labelId}>
        {t('shell.executiveMode')}
      </Text>
      <Switch value={executiveMode} onChange={setExecutiveMode} aria-labelledby={labelId} aria-describedby={helpId} />
      <span className="pvs-sr-only" id={helpId}>
        {t('shell.executiveMode.help')}
      </span>
    </Flex>
  );
};

/**
 * 3.9.5 (proposal v10, item 2): the Help menu's own entries, after Strato's — the discreet presentation mode (3.6.4),
 * which left the header strip (the bar, the arrows and Esc work as before), and the partner's sign-out (it was the
 * access chip's menu). Rendered inside `HelpMenu`, so inside its `Menu.Content`.
 */
export const HelpMenuExtras = () => {
  const presentation = usePresentation();
  const access = useAccess();
  const { t } = useTranslation();
  return (
    <>
      {!presentation.presenting && (
        <Menu.Item onSelect={presentation.start} data-testid="present-start">
          <Menu.Prefix>
            <PlayIcon />
          </Menu.Prefix>
          {t('v395a.help.presentation')}
        </Menu.Item>
      )}
      {access.level === 'partner' && (
        <Menu.Item onSelect={() => void access.lock()} data-testid="access-sign-out">
          <Menu.Prefix>
            <LogoutIcon />
          </Menu.Prefix>
          {t('access.signOut')}
        </Menu.Item>
      )}
    </>
  );
};

export const StudioHeader = () => {
  const navigate = useNavigate();
  const {
    timeframe,
    setTimeframe,
    parameters,
    resolvedTimeframe,
    refresh,
    locale,
    setLocale,
    executiveMode,
    setExecutiveMode,
    persistence,
    pocPlan,
  } = useStudio();
  const { t, formatTime, formatDay, formatNumber } = useTranslation();
  // 3.9.10 (proposal v13, option A): the PoC's day under the customer's name, from the plan's dates; nothing without them.
  const day = pocDay(pocPlan.startDate, pocPlan.endDate, localToday());
  const dayLine =
    day === null
      ? null
      : day.kind === 'before'
        ? t('hdr.poc.before', { day: formatDay(day.start) })
        : day.kind === 'after'
          ? t('hdr.poc.after', { day: formatDay(day.end) })
          : day.total === null
            ? t('hdr.poc.day', { n: formatNumber(day.day) })
            : t('hdr.poc.dayOf', { n: formatNumber(day.day), total: formatNumber(day.total) });
  const logo = parameters.customerLogoDataUrl !== null && isSafeImageDataUrl(parameters.customerLogoDataUrl) ? parameters.customerLogoDataUrl : null;
  const access = useAccess();
  const [panel, setPanel] = useState<HelpPanelId | null>(null);

  // 3.8.5 (G-D2, approved by the owner): "What's new" lives in the Help menu only — the header keeps two actions. The
  // version last opened is still kept (per-viewer, browser storage) for the panel's own use.
  const [, setSeenVersion] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(WHATS_NEW_SEEN_KEY);
    } catch {
      return null;
    }
  });
  const openWhatsNew = () => {
    setPanel('whatsNew');
    setSeenVersion(version);
    try {
      window.localStorage.setItem(WHATS_NEW_SEEN_KEY, version);
    } catch {
      // Private window or blocked storage: the button reappears next time, nothing breaks.
    }
  };
  const version = installedVersion();

  return (
    <>
      <AppHeader>
        {/* Next release (Strato): the app name is the header's home link, through the router, to "/". */}
        <AppHeader.Navigation>
          <AppHeader.Logo as={Link} to="/" appName={APP_DISPLAY_NAME} />
        </AppHeader.Navigation>

        {/*
          Direct children, not a wrapping `Flex`: AppHeader folds only its *direct*
          `ActionButton`s into the "more actions" menu when the strip does not fit,
          and only an `ActionButton` that is a direct child gets its icon. A nested
          button lost its icon and leaked `prefixIcon` to the DOM.
        */}
        <AppHeader.ActionItems>
          {/*
            3.9.10 (proposal v13, option A — the owner's choice of 2026-12-08: "hoje com a logo do cliente parece solta com
            o nome"): the customer is a card — the logo on a light tile of its own (dark, light and transparent logos all
            read), the name, and the PoC's day under it. The brand colour, when one is chosen, is a 2 px line along the
            card's bottom; "No colour" ('default') draws none. Below 640 px the card hides, as the chip did (the strip is full there).
          */}
          {parameters.customerName !== '' && (
            <div
              role="group"
              className={[
                'pvs-hdr__customer',
                'pvs-hdr__card',
                parameters.brandTone === 'default' ? '' : 'pvs-hdr__customer--brand',
                logo === null ? 'pvs-hdr__card--nologo' : '',
              ]
                .filter((name) => name !== '')
                .join(' ')}
              style={parameters.brandTone === 'default' ? undefined : { ['--pvs-hdr-brand' as string]: BRAND_COLOR[parameters.brandTone] }}
              aria-label={`${t('shell.customer')}: ${parameters.customerName}${dayLine === null ? '' : ` · ${dayLine}`}`}
              data-testid="header-customer"
              data-day={day === null ? 'none' : day.kind}
            >
              {logo !== null && (
                <span className="pvs-hdr__tile" aria-hidden="true">
                  <img className="pvs-hdr__logo" src={logo} alt="" />
                </span>
              )}
              <span className="pvs-hdr__who" aria-hidden="true">
                <span className="pvs-hdr__name">{parameters.customerName}</span>
                {dayLine !== null && (
                  <span className="pvs-hdr__day" data-testid="header-poc-day">
                    {dayLine}
                  </span>
                )}
              </span>
            </div>
          )}

          {(persistence.status === 'forbidden' || persistence.status === 'error' || persistence.status === 'conflict') && (
            // The configuration is not being kept: said in the header, on every page, not only in Settings.
            // Next release (Strato): a warning, so the chip carries Strato's warning colour, not neutral.
            <Chip className="pvs-hdr__customer" color="warning" variant="accent" size="condensed">
              <Chip.Prefix>
                <WarningIcon aria-hidden="true" />
              </Chip.Prefix>
              {t('persist.header.problem')}
            </Chip>
          )}

          {/* Who is looking: a viewer in the read-only view can ask to sign in.
              3.8.5 (G-D2): the state is a chip with its menu. 3.9.5 (proposal v10, item 2): the partner's sign-out
              moved to the Help menu, and the header keeps one action (Refresh). */}
          {access.level === 'customer' && (
            <Menu>
              <Menu.Trigger>
                <Button size="condensed" variant="default" className="pvs-hdr__customer pvs-hdr__state" data-testid="access-state">
                  <Button.Prefix>
                    <LockIcon aria-hidden="true" />
                  </Button.Prefix>
                  {t('access.chip.customer')}
                </Button>
              </Menu.Trigger>
              <Menu.Content>
                <Menu.Item onSelect={access.leaveRestrictedView} data-testid="access-sign-in">
                  {t('access.signIn')}
                </Menu.Item>
              </Menu.Content>
            </Menu>
          )}

          {/* 3.9.5 (proposal v10, item 2): the "Internal view" chip left the header — the app is used only by SEs
              and partners, so it said nothing new; executive mode still puts commercial data away. */}

          <ExecutiveToggle where="strip" executiveMode={executiveMode} setExecutiveMode={setExecutiveMode} />

          <InformationOverlay>
            {/* 3.9.10 (proposal v13, option A): the read time moved into Refresh, which is what moves it; the detail stays here. */}
            <InformationOverlay.Trigger className="pvs-hdr__asof" aria-label={t('shell.asOf', { time: formatTime(resolvedTimeframe.endIso) })} />
            <InformationOverlay.Content>
              <Flex flexDirection="column" gap={4}>
                <Paragraph>{t('shell.windowExplain')}</Paragraph>
                <Text>
                  {t('shell.from')}: {resolvedTimeframe.startIso}
                </Text>
                <Text>
                  {t('shell.to')}: {resolvedTimeframe.endIso}
                </Text>
                <Paragraph>{t('shell.windowRefreshHint')}</Paragraph>
              </Flex>
            </InformationOverlay.Content>
          </InformationOverlay>

          {/* Language applies to every section at once, so a customer never sees
              a half-translated screen while navigating. */}
          {/* Next release (Strato): named by `aria-label`, as Strato's header controls are; a visible
              label beside it broke mid-word ("Langu age") when the strip was tight. */}
          <InputGroup className="pvs-hdr__group pvs-hdr__view" data-testid="header-view">
            {/* 3.9.10 (proposal v13, option A): language and window are one group — how this screen is read. */}
            <Select
              className="pvs-hdr__select pvs-hdr__select--locale"
              value={locale}
              onChange={(value) => {
                if (typeof value === 'string') setLocale(value);
              }}
              aria-label={t('shell.language')}
            >
              {/* 3.9.10 (the owner, after the deploy: "no idioma não tem o globo mundial como na proposta"): a world icon
                  before the language — Strato has no globe; its world map is the closest. */}
              <Select.Trigger>
                <Select.DisplayValue>
                  <Select.Prefix>
                    <WorldmapIcon aria-hidden="true" />
                  </Select.Prefix>
                  {LOCALE_LABELS[locale]}
                </Select.DisplayValue>
              </Select.Trigger>
              {/* Options are only valid inside Select.Content. Without the
                  wrapper the Select renders its empty state instead. */}
              <Select.Content>
                {LOCALES.map((candidate) => (
                  <Select.Option key={candidate} value={candidate}>
                    {LOCALE_LABELS[candidate]}
                  </Select.Option>
                ))}
              </Select.Content>
            </Select>
            {/* Next release (Strato): named by `aria-label` too ("Windo w" no more). */}
            <Select
              className="pvs-hdr__select pvs-hdr__select--window"
              value={timeframe}
              onChange={(value) => {
                if (typeof value === 'string') setTimeframe(value);
              }}
              aria-label={t('shell.window')}
            >
              <Select.Trigger>
                <Select.DisplayValue>
                  <Select.Prefix>
                    <ClockIcon aria-hidden="true" />
                  </Select.Prefix>
                  {t(`timeframe.${timeframe}` as StringKey)}
                </Select.DisplayValue>
              </Select.Trigger>
              <Select.Content>
                {TIMEFRAME_PRESETS.map((preset) => (
                  <Select.Option key={preset.expression} value={preset.expression}>
                    {t(`timeframe.${preset.expression}` as StringKey)}
                    {hasCostWarning(preset.expression) ? ' ·' : ''}
                  </Select.Option>
                ))}
              </Select.Content>
            </Select>
          </InputGroup>

          <AppHeader.ActionButton prefixIcon={<RefreshIcon />} onClick={refresh} data-testid="header-refresh">
            {t('hdr.refreshAt', { time: formatTime(resolvedTimeframe.endIso) })}
          </AppHeader.ActionButton>
        </AppHeader.ActionItems>

        {/* Next release (Strato): the HelpMenu sits in `AppHeader.Menus`, where the AppHeader docs place it. */}
        <AppHeader.Menus>
          <HelpMenu
            entries={{
              whatsNew: { onSelect: openWhatsNew },
              // 3.9.14: "Get started" opens the Help page on its first section; the guides come first under Documentation.
              getStarted: { onSelect: () => { void navigate('/help#get-started'); } },
              documentation: [
                { label: t('help.menu.userGuide'), onSelect: () => { void navigate('/help'); } },
                ...HELP_DOCS.map((doc) => ({ label: t(doc.titleKey), onSelect: () => { void navigate(`/help?doc=${doc.id}`); } })),
                // Next release: the Pulse Assessment guide is documentation, so it lives here, not in the side menu.
                { label: t('nav.pulseGuide'), onSelect: () => { void navigate('/pulse/guide'); } },
                { label: t('help.methodology'), onSelect: () => setPanel('methodology') },
                { label: t('help.assumptions'), onSelect: () => setPanel('assumptions') },
                { label: t('help.sources'), onSelect: () => setPanel('sources') },
                {
                  label: t('help.docs.dqlBestPractices'),
                  href: OFFICIAL_REFERENCES.dqlBestPractices,
                  target: '_blank',
                },
                {
                  label: t('help.docs.logsBestPractices'),
                  href: OFFICIAL_REFERENCES.logsBestPractices,
                  target: '_blank',
                },
              ],
              feedback: { href: feedbackMailto(version) },
              about: { onSelect: () => setPanel('about') },
            }}
          >
            <HelpMenuExtras />
          </HelpMenu>
        </AppHeader.Menus>
      </AppHeader>

      {/*
        3.3.0 (backlog A9): below 640 px the strip cannot hold the Executive-mode switch — the app
        name, two selects and Strato's own Help and "more actions" buttons already fill 390 px, and
        squeezing it in pushed those two off the strip and cut the selects to "Por…" and
        "Últimas 24 h…" (measured, `.visual-qa/v330b-ptbr-mobile`). So the switch gets a row of its
        own under the header instead of a seat in it, with its label on screen. It is the control
        that puts licensing, DPS and cost away for the whole app before a screen is shared, and
        until now a presenter on a phone or a split screen had no way to turn it on — only
        `RestrictedPage` offered to leave it.

        Two instances of one control, never both visible: `display: none` takes the hidden one out
        of the accessibility tree too, so nothing is announced twice.
      */}
      <div className="pvs-hdr__mobilebar">
        <ExecutiveToggle where="bar" executiveMode={executiveMode} setExecutiveMode={setExecutiveMode} />
      </div>

      <HelpPanels panel={panel} onClose={() => setPanel(null)} />
    </>
  );
};
