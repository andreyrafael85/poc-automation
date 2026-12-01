import React from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { Strong, Text } from '@dynatrace/strato-components/typography';
import { DownloadIcon } from '@dynatrace/strato-icons';

import { HeroBanner } from '../components/HeroBanner';
import { SectionIntro } from '../components/SectionIntro';
import { useAccess } from '../config/AccessContext';
import { useStudio } from '../config/StudioContext';
import { Cluster, Panel, Stack } from '../engine';
import '../engine/page-d.css';
import { PRINT_STYLES } from '../engine/printStyles';
import type { AutonomyRung } from '../features/assessment/valueCycleModel';
import '../features/assessment/assessment.css';
import { ValueCycleGuide } from '../features/valueCycle/ValueCycleGuide';
import { useTranslation } from '../i18n/useTranslation';
import type { PocPlan } from '../models/pocPlan';
import { isSafeImageDataUrl } from '../utils/logo';

/**
 * The Value cycle page (Assessment stage, route /coverage).
 *
 * Next release (the owner: "reanalisar toda a página e ver o que faz sentido e realmente gera valor"; "vamos arrumar a
 * página"): one page around the Autonomous Value Cycle framework — where the PoC is, the next steps, the framework stage
 * by stage — and its printed form, the PoC's action plan. What it carried before left because it repeated another page or
 * no longer moved anything: the inventory band and "What is mapped" (the Overview and Infrastructure), the old value-cycle
 * ring (a second measure of the same stages), the lens (it ordered findings that live in Pulse now), the JSON export (Pulse
 * exports its own), "SRE and platform" (a maturity grading beside the framework) and the dependencies (Topology). The
 * depth map moved to Infrastructure, linked from the step it proves.
 *
 * The Tech Wrapup deck and the SE Report are untouched: they keep reading `useAssessment` and its value-cycle model, and
 * the autonomy target agreed here (the owner: the deck changes only with his authorization).
 */

/** The plan with the autonomy target the SE agreed (none removes it). */
function withTarget(plan: PocPlan, rung: AutonomyRung | null): PocPlan {
  const rest: PocPlan = { ...plan };
  delete rest.autonomyTarget;
  return rung === null ? rest : { ...rest, autonomyTarget: rung };
}

export const Assessment = () => {
  const { t, tWindow } = useTranslation();
  const { parameters, timeframeLabel, executiveMode, pocPlan, setPocPlan } = useStudio();
  const access = useAccess();
  // The guide's internal steps are SE and partner material: the customer (executive mode, or no access) sees the value.
  const technical = !executiveMode && access.canWork;
  const partnerLogo = isSafeImageDataUrl(parameters.partnerLogoDataUrl) ? parameters.partnerLogoDataUrl : null;
  const customerLogo = isSafeImageDataUrl(parameters.customerLogoDataUrl) ? parameters.customerLogoDataUrl : null;
  const target = pocPlan.autonomyTarget ?? null;

  return (
    <Stack gap="section">
      {/* The page prints as the PoC's action plan, with the SE Report's print rules. */}
      <style>{PRINT_STYLES}</style>
      <div data-print-hide>
        <SectionIntro titleKey="p.cycle.title" questionKey="p.cycle.question" takeawayKey="p.cycle.takeaway" />
      </div>
      {/* On paper: the cover, customer and partner side by side, as on the SE Report. */}
      <div className="pvs-print-only" data-print-section>
        <HeroBanner
          windowLabel={tWindow(timeframeLabel)}
          title={parameters.customerName.trim() === '' ? t('p.cycle.title') : `${t('p.cycle.title')} · ${parameters.customerName}`}
          subtitle={t('p.cycle.question')}
          headingAs="h1"
        />
        {(partnerLogo !== null || parameters.partnerName.trim() !== '') && (
          <Panel pad="roomy" data-testid="asm-cobrand">
            <Cluster justify="between" gap="section">
              {customerLogo !== null && (
                <img
                  className="pvs-hero__logo"
                  src={customerLogo}
                  alt={parameters.customerName === '' ? t('c.hero.customerLogoAlt') : t('c.hero.namedLogoAlt', { name: parameters.customerName })}
                />
              )}
              <Cluster gap="group">
                <Text className="pvs-label">{t('report.partner.label')}</Text>
                {partnerLogo !== null ? (
                  <img
                    className="pvs-hero__logo"
                    src={partnerLogo}
                    alt={parameters.partnerName === '' ? t('report.partner.logoAlt') : t('report.partner.namedLogoAlt', { name: parameters.partnerName })}
                  />
                ) : (
                  <Strong>{parameters.partnerName}</Strong>
                )}
              </Cluster>
            </Cluster>
          </Panel>
        )}
      </div>

      {/* The action plan, on paper. */}
      <Panel as="section" pad="roomy" data-testid="asm-header" data-print-hide>
        <Cluster justify="between" gap="group">
          <Text className="pvs-caption">{t('cva.plan.hint')}</Text>
          <Button variant="emphasized" onClick={() => window.print()} data-testid="asm-pdf">
            <Button.Prefix>
              <DownloadIcon />
            </Button.Prefix>
            {t('cva.plan.pdf')}
          </Button>
        </Cluster>
      </Panel>

      <ValueCycleGuide
        customerView={!technical}
        target={target}
        {...(technical ? { onTarget: (rung: AutonomyRung | null) => setPocPlan(withTarget(pocPlan, rung)) } : {})}
      />
    </Stack>
  );
};
