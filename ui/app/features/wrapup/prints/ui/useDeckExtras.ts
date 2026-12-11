import { useRef } from 'react';

import { useQueryScope, useStudio } from '../../../../config/StudioContext';
import { useCatalogQuery } from '../../../../hooks/useCatalogQuery';
import { useTranslation } from '../../../../i18n/useTranslation';
import { criteriaScore } from '../../../../models/criteria';
import { useCriteriaResults, useCriterionFormat, useCriterionWords } from '../../../criteria/CriteriaPanel';
import { mttrPairFrom } from '../../mttrPair';
import { objectivesSection } from '../../objectives';
import type { PrintDeckExtras } from '../deck/buildPrintDeckSpec';

/**
 * 3.9.14 (the TIP skill absorbed, items A1, A3, A4): what the real-prints deck reads beyond its screens — the plan's
 * success criteria judged live (the same verdicts as the Criteria panel and the Tech Wrapup App) and the time to close with
 * × without a named root cause (`prob.mttx`, `prob.mttx.rca`, the reads the SE Report already does). Nothing new is read.
 */
export function useDeckExtras(): Pick<PrintDeckExtras, 'criteria' | 'objectives' | 'mttr' | 'built'> {
  const { t } = useTranslation();
  const scope = useQueryScope();
  const { pocPlan } = useStudio();
  const criteria = useCriteriaResults(pocPlan.criteria);
  const words = useCriterionWords({ short: true });
  const format = useCriterionFormat();
  const all = useCatalogQuery('prob.mttx', scope);
  const rca = useCatalogQuery('prob.mttx.rca', scope);
  // The criteria hooks hand back new functions and arrays on every render: the extras keep their identity while their
  // content stands, so the deck (`assembleDeck`, every screen's analysis) is not built again on every render of the tab.
  // What the PoC Builder's register holds: every item it created (the workflows are handed to Workflows and never registered).
  const built =
    Object.values(pocPlan.specialtyDashboards ?? {}).filter((ref) => ref !== undefined).length +
    (pocPlan.dashboard === null ? 0 : 1) +
    (pocPlan.slos?.length ?? 0) +
    (pocPlan.notebook === undefined ? 0 : 1) +
    (pocPlan.launchpad === undefined ? 0 : 1) +
    (pocPlan.monitors?.length ?? 0) +
    (pocPlan.detectors?.length ?? 0) +
    (pocPlan.guardians?.length ?? 0) +
    (pocPlan.pipeline === undefined ? 0 : 1);
  const computed = { criteria: criteria.length > 0 ? criteriaScore(criteria) : null, objectives: objectivesSection(criteria, words, format, t), mttr: mttrPairFrom(all, rca), built };
  const key = JSON.stringify(computed);
  const stable = useRef<{ key: string; value: typeof computed } | null>(null);
  if (stable.current === null || stable.current.key !== key) stable.current = { key, value: computed };
  return stable.current.value;
}
