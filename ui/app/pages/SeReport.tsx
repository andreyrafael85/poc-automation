import React, { Suspense, lazy, useState } from 'react';

import { Tab, Tabs } from '@dynatrace/strato-components/navigation';
import { Text } from '@dynatrace/strato-components/typography';

import { ValueReport } from './ValueReport';
import { TechWrapup } from './TechWrapup';
import { FirstDayContent } from '../components/FirstDayContent';
import { SectionIntro } from '../components/SectionIntro';
import { CommercialScope, useAccess } from '../config/AccessContext';
import { Stack } from '../engine';
import '../engine/page-a.css';
import { ExportProfileBar, ExportProfileProvider, SeProfileBanner, effectiveProfile } from '../features/wrapup/exportProfile';
import type { DeckProfile } from '../features/wrapup/spec';
import { useTranslation } from '../i18n/useTranslation';

/**
 * SE Report — the customer-facing deliverables under one roof.
 *
 * The tabs share a header and one **export profile** (3.2.4): the printable **General report**,
 * the copyable **First-day** message, the **Tech Wrapup** deck (preview = file, PowerPoint and
 * PDF) and, since 3.2.7, the **real-prints deck** ("Teste Deck Wrapup Print": real Dynatrace
 * screens, each with its DQL reading), loaded lazily so the other tabs do not carry its code. The profile starts on Customer — nothing commercial in any tab or file — and can move to
 * SE (internal, watermarked) while the session may see commercial data (SE or partner, outside
 * executive mode); it narrows commercial data for everything below through `CommercialScope`.
 *
 * 3.2.6: the "Executive (one page)" tab is gone — the executive page is the deck's slide after the
 * agenda, and the deck prints it with the rest.
 *
 * Only the active tab's content mounts (no `keepMounted`), so each keeps its own data loading,
 * print styles and download actions. The tabs are Strato's own `Tabs`. The header, the profile and
 * the tab bar are screen-only (`data-print-hide` / `data-wrap-hide`, and a print rule in
 * `page-a.css` for the tablist). This page owns the `h1`.
 */

// The real-prints tab is its own chunk: the planner, the evidence engine and the capture code load only when it opens.
const PrintDeckTab = lazy(async () => ({ default: (await import('../features/wrapup/prints/ui/PrintDeckTab')).PrintDeckTab }));
// 2026-12-05, a test tab ("Deck Screen Auto"): its own chunk, isolated from Real proof (its prints live in memory only).
const ScreenAutoTab = lazy(async () => ({ default: (await import('../features/wrapup/screenauto/ScreenAutoTab')).ScreenAutoTab }));

/**
 * The tabs, in order (3.9.9, the owner's names): General report · First day · Tech Wrapup Auto (the lens, first of the three
 * wrap-ups) · Tech Wrapup App (the deck the app writes) · Tech Wrapup Manual (screens added by hand, optional).
 * "Tech Wrapup Auto" is shown only to who may work (SEs and partners), so a tab's index depends on the viewer:
 * `seReportTabIndex` gives it. `/wrapup` opens the App deck, `/wrapup/prints` the Manual tab, `/wrapup/screen-auto` the Auto tab.
 */
export const SE_REPORT_TAB_ORDER = ['general', 'firstDay', 'screenAuto', 'deck', 'prints'] as const;
export type SeReportTab = (typeof SE_REPORT_TAB_ORDER)[number];

/** The index of a tab for this viewer; someone sent to the Auto tab without access to it opens the Manual one. */
export function seReportTabIndex(tab: SeReportTab, canWork: boolean): number {
  const visible = SE_REPORT_TAB_ORDER.filter((id) => id !== 'screenAuto' || canWork);
  const wanted = tab === 'screenAuto' && !canWork ? 'prints' : tab;
  return Math.max(0, visible.indexOf(wanted));
}

export const SeReport = ({ initialTab = 'general' }: { initialTab?: SeReportTab }) => {
  const { t } = useTranslation();
  // 3.9.5: the report's SE profile carries consumption, rates and values — Dynatrace SEs only, never a partner.
  // 3.9.8 (the owner: the SE profile "deve ser aberto aos parceiros também"): the screen decks' SE profile carries no price
  // (host names unmasked, screens not approved yet, the tenant in the method), so there a partner may choose it too —
  // outside executive mode (`commercialVisible`); the report and the Tech Wrapup keep theirs for SEs.
  const { pricesVisible, commercialVisible, canWork } = useAccess();
  const [choice, setChoice] = useState<DeckProfile>('customer');
  const profile = effectiveProfile(choice, pricesVisible);
  const screenProfile = effectiveProfile(choice, commercialVisible);
  const partnerScreensOnly = commercialVisible && !pricesVisible;

  return (
    <>
      <div data-print-hide data-wrap-hide>
        <Stack gap="group">
          <SectionIntro titleKey="sereport.eyebrow" questionKey="sereport.subtitle" />
          <ExportProfileBar profile={screenProfile} onChange={setChoice} seAvailable={commercialVisible} screensOnly={partnerScreensOnly} />
        </Stack>
      </div>

      <CommercialScope allow={profile === 'se'}>
        <ExportProfileProvider value={profile}>
          {screenProfile === 'se' && <SeProfileBanner screensOnly={partnerScreensOnly} />}
          <div className="pvs-sereport" data-profile={profile}>
            <Tabs key={initialTab} defaultIndex={seReportTabIndex(initialTab, canWork)}>
              <Tab title={t('sereport.tab.general')}>
                <ValueReport />
              </Tab>
              <Tab title={t('sereport.tab.firstday')}>
                <FirstDayContent />
              </Tab>
              {/* The first of the three wrap-ups. SEs and partners (signed in, or with the master password): it opens tenant
                  screens through a capture engine. Its SE profile carries no price, so a partner may choose it (3.9.8). */}
              {canWork && (
                <Tab title={t('sereport.tab.screenAuto')}>
                  <ExportProfileProvider value={screenProfile}>
                    <Suspense fallback={<Text>{t('prt.loading')}</Text>}>
                      <ScreenAutoTab />
                    </Suspense>
                  </ExportProfileProvider>
                </Tab>
              )}
              <Tab title={t('sereport.tab.deck')}>
                <TechWrapup embedded />
              </Tab>
              <Tab title={t('sereport.tab.prints')}>
                <ExportProfileProvider value={screenProfile}>
                  <Suspense fallback={<Text>{t('prt.loading')}</Text>}>
                    <PrintDeckTab autoAvailable={canWork} />
                  </Suspense>
                </ExportProfileProvider>
              </Tab>
            </Tabs>
          </div>
        </ExportProfileProvider>
      </CommercialScope>
    </>
  );
};
