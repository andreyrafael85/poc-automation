import type { StringKey } from '../../i18n/strings';
import { criteriaScore, type CriterionResult, type CriterionStatus, type CriterionUnit } from '../../models/criteria';
import type { WrapupSection } from './deck';

/**
 * The deck's "Objectives × what was proven" section (3.2.5; the TIP skill's scoreboard, item A4 in 3.9.14): the success
 * criteria of the PoC plan as the Criteria panel judges them. Moved out of `useWrapupViewModel.ts` in 3.9.14 so the
 * real-prints deck (Tech Wrapup Auto and Manual) carries the same slide without loading the Tech Wrapup's model.
 */

export type Translate = (key: StringKey, params?: Record<string, string>) => string;

export const OBJECTIVE_STATUS_KEY: Record<CriterionStatus, StringKey> = {
  met: 'crit.status.met',
  'not-met': 'crit.status.notMet',
  measuring: 'crit.status.measuring',
  'not-read': 'crit.status.notRead',
  'no-target': 'crit.status.noTarget',
  'manual-met': 'crit.status.manualMet',
  'manual-not-met': 'crit.status.manualNotMet',
  'manual-pending': 'crit.status.manualPending',
};

export function objectivesSection(
  results: readonly CriterionResult[],
  words: (result: CriterionResult) => string,
  format: (value: number, unit: CriterionUnit) => string,
  t: Translate,
): WrapupSection | null {
  if (results.length === 0) return null;
  const score = criteriaScore(results);
  return {
    id: 'objectives',
    title: t('crit.panel.title'),
    subtitle: t('crit.panel.score', { met: String(score.met), total: String(score.total) }),
    narrative: [t('crit.deck.n1'), t('crit.deck.n2')],
    kpis: [
      { label: t('crit.deck.k.met'), value: `${score.met}/${score.total}`, status: score.met === score.total ? 'good' : score.met === 0 ? 'bad' : 'warn' },
    ],
    table: {
      title: t('crit.deck.table'),
      headers: [t('crit.deck.h.objective'), t('crit.deck.h.measured'), t('crit.deck.h.status')],
      rows: results.map((result) => [
        words(result),
        result.metric !== null && result.value !== null ? format(result.value, result.metric.unit) : '—',
        t(OBJECTIVE_STATUS_KEY[result.status]),
      ]),
    },
  };
}
