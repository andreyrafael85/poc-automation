import React from 'react';

import { Heading } from '@dynatrace/strato-components/typography';
import { Navigate, useLocation } from 'react-router-dom';

import { PulseCoverage } from '../pulse-assessment';
import { StageCrumb } from '../components/SectionIntro';
import { sectionFor } from '../config/navigation';
import { useStudio } from '../config/StudioContext';
import { useTranslation } from '../i18n/useTranslation';

/**
 * Pulse Assessment inside the PoC (next release) — a faithful copy of the Pulse app (engine and screens), generated from the
 * Pulse repository (`scripts/export-coverage-kit.mjs`) into `ui/app/pulse-assessment/`. Do not edit that folder:
 * regenerate it. One route tree under `/pulse`, so moving between Pulse's pages keeps the assessment that already ran.
 * The PoC menu lists the pages, so Pulse's own section bar keeps only Refresh and Reports. Pulse speaks the PoC's
 * language: the header's language switch changes its screens and the default language of its reports.
 *
 * Every Pulse page opens with the PoC's stage crumb ("Stage 3 of 11 · Assessment"), like Value cycle in the same stage.
 * Capabilities has no title of its own in Pulse, so it takes the menu's label; Overall score and Evolution bring theirs.
 */
/** The pages the embedded Pulse draws (its kit's routes). */
const KNOWN_PULSE_ROUTE = /^\/pulse(\/(summary|compare|guide|capability\/[^/]+))?$/;

export const PulseAssessment = () => {
  const { t, locale } = useTranslation();
  const { pathname } = useLocation();
  // Pulse's inventory and metrics criteria read the header's window, so their counts match the PoC's pages (hosts,
  // services, monitors…); logs, spans and events keep Pulse's own short windows. Whole hours, at least 1.
  const { resolvedTimeframe } = useStudio();
  const hours = Math.max(1, Math.round((Date.parse(resolvedTimeframe.endIso) - Date.parse(resolvedTimeframe.startIso)) / 3_600_000));
  const route = pathname.replace(/\/+$/, '') || '/';
  const untitled = route === '/pulse' ? sectionFor(route) : undefined;
  // 3.9.1: an address the embedded Pulse does not know (an old link, a typo) opens the Overall score, not a blank page.
  if (!KNOWN_PULSE_ROUTE.test(route)) return <Navigate to="/pulse/summary" replace />;
  return (
    <>
      <header className="pvs-frame" data-testid="pulse-frame">
        <StageCrumb />
        {untitled !== undefined && (
          <Heading level={1} className="pvs-frame__title">
            {t(untitled.labelKey)}
          </Heading>
        )}
      </header>
      <PulseCoverage basePath="/pulse" embedded sectionNav={false} lang={locale === 'pt-BR' ? 'pt' : locale === 'es' ? 'es' : 'en'} windowHours={hours} />
    </>
  );
};
