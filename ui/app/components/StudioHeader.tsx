import React, { useState } from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { Menu } from '@dynatrace/strato-components/navigation';

import { Chip, InformationOverlay } from '@dynatrace/strato-components/content';
import { Select, Switch } from '@dynatrace/strato-components/forms';
import { AppHeader, Flex, HelpMenu } from '@dynatrace/strato-components/layouts';
import { Paragraph, Text } from '@dynatrace/strato-components/typography';
import {
  AccountIcon,
  LockIcon,
  PlayIcon,
  RefreshIcon,
  WarningIcon,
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
import { LOCALES, LOCALE_LABELS, type StringKey } from '../i18n/strings';
import { useTranslation } from '../i18n/useTranslation';
import { TIMEFRAME_PRESETS, hasCostWarning } from '../utils/time';
import '../engine/shell.css';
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

export const StudioHeader = () => {
  const navigate = useNavigate();
  const presentation = usePresentation();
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
  } = useStudio();
  const { t, formatTime } = useTranslation();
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
          {parameters.customerName !== '' && (
            <Chip
              className="pvs-hdr__customer"
              color="neutral"
              variant="accent"
              size="condensed"
              aria-label={`${t('shell.customer')}: ${parameters.customerName}`}
            >
              <Chip.Prefix>
                {/* A decorative mark in the customer's own colour; it never carries meaning. */}
                <span
                  aria-hidden="true"
                  className="pvs-brand-dot"
                  style={{ background: BRAND_COLOR[parameters.brandTone] }}
                />
              </Chip.Prefix>
              {parameters.customerName}
            </Chip>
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

          {/* Who is looking: a viewer in the read-only view can ask to sign in; a partner can leave.
              3.8.5 (G-D2): the state is a chip with its menu — the header keeps two actions (Present, Refresh). */}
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
          {access.level === 'partner' && (
            <Menu>
              <Menu.Trigger>
                <Button size="condensed" variant="default" className="pvs-hdr__customer pvs-hdr__state" data-testid="access-state">
                  <Button.Prefix>
                    <AccountIcon aria-hidden="true" />
                  </Button.Prefix>
                  {t('access.chip.partner')}
                </Button>
              </Menu.Trigger>
              <Menu.Content>
                <Menu.Item onSelect={() => void access.lock()} data-testid="access-sign-out">
                  {t('access.signOut')}
                </Menu.Item>
              </Menu.Content>
            </Menu>
          )}

          {/* 3.2.6: commercial data is part of the SE's and partner's working view; the chip says so,
              and executive mode — the presentation mode — puts it away before a screen is shared. */}
          {access.canWork && !executiveMode && (
            // Next release (Strato): a Strato Chip again. Strato 3.18 renders a chip's content once (the
            // 3.2.6 double render is gone), but it gives every value child the same id, so the label and
            // its spoken explanation travel as one child and nothing inside carries an id.
            <Chip
              className="pvs-hdr__commercial"
              color="neutral"
              variant="accent"
              size="condensed"
              title={t('access.internal.help')}
            >
              <Chip.Prefix>
                <LockIcon aria-hidden="true" />
              </Chip.Prefix>
              <span>
                {t('access.internal.chip')}
                <span className="pvs-sr-only">{t('access.internal.help')}</span>
              </span>
            </Chip>
          )}

          <ExecutiveToggle where="strip" executiveMode={executiveMode} setExecutiveMode={setExecutiveMode} />

          <InformationOverlay>
            <InformationOverlay.Trigger className="pvs-hdr__asof">
              <Text>{t('shell.asOf', { time: formatTime(resolvedTimeframe.endIso) })}</Text>
            </InformationOverlay.Trigger>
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
          <Flex className="pvs-hdr__group pvs-hdr__group--locale" alignItems="center">
            <Select
              value={locale}
              onChange={(value) => {
                if (typeof value === 'string') setLocale(value);
              }}
              aria-label={t('shell.language')}
            >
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
          </Flex>

          {/* Next release (Strato): named by `aria-label` too ("Windo w" no more). */}
          <Flex className="pvs-hdr__group pvs-hdr__group--window" alignItems="center">
            <Select
              value={timeframe}
              onChange={(value) => {
                if (typeof value === 'string') setTimeframe(value);
              }}
              aria-label={t('shell.window')}
            >
              <Select.Content>
                {TIMEFRAME_PRESETS.map((preset) => (
                  <Select.Option key={preset.expression} value={preset.expression}>
                    {t(`timeframe.${preset.expression}` as StringKey)}
                    {hasCostWarning(preset.expression) ? ' ·' : ''}
                  </Select.Option>
                ))}
              </Select.Content>
            </Select>
          </Flex>

          {/* 3.6.4: the discreet presentation mode — the page stays the page, the panel under discussion stands out. */}
          {!presentation.presenting && (
            <AppHeader.ActionButton prefixIcon={<PlayIcon />} onClick={presentation.start} data-testid="present-start">
              {t('present.start')}
            </AppHeader.ActionButton>
          )}

          <AppHeader.ActionButton prefixIcon={<RefreshIcon />} onClick={refresh}>
            {t('shell.refresh')}
          </AppHeader.ActionButton>
        </AppHeader.ActionItems>

        {/* Next release (Strato): the HelpMenu sits in `AppHeader.Menus`, where the AppHeader docs place it. */}
        <AppHeader.Menus>
          <HelpMenu
            entries={{
              whatsNew: { onSelect: openWhatsNew },
              getStarted: { onSelect: () => setPanel('guide') },
              documentation: [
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
          />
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
