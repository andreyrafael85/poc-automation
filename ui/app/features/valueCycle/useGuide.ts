import { useMemo } from 'react';

import { useStudio } from '../../config/StudioContext';
import { usePulseLatest } from '../../pulse-assessment/summary';
import { pocFactsOf, readGuide, type GuideReading } from './guide';

/** The guide as both the Value cycle page and the PoC Builder read it: the latest Pulse Assessment reading and the
 *  PoC's own plan, nothing re-run. */
export function useGuide(): { guide: GuideReading; pulse: ReturnType<typeof usePulseLatest> } {
  const { pocPlan } = useStudio();
  const pulse = usePulseLatest();
  const poc = pocFactsOf(pocPlan);
  const criteria = pulse.state === 'ok' ? pulse.latest.criteria : null;
  const key = Object.values(poc).join();
  const guide = useMemo(() => readGuide(criteria, poc), [criteria, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { guide, pulse };
}
