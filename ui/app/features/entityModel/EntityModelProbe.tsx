import { useEffect, useState } from 'react';

import { useQueryScope } from '../../config/StudioContext';
import { useCatalogQuery } from '../../hooks/useCatalogQuery';
import { applyProbeVerdict, beginEntityModelDetection, probeVerdict } from '../../queries/entityModel';

/**
 * 3.9.17: reads, once a session, whether this environment has the classic entity tables (`env.entity.model`, 0 B). Until
 * it answers, the reads that have a Smartscape twin wait (`useCatalogQuery`); its refusal at parse time on a
 * Smartscape-only tenant switches every such read to its twin. Any other failure (a missing scope, an outage) keeps the
 * classic reads, which then show their own state — exactly what 3.9.16 did; since 3.9.19 such a failure decides nothing,
 * so a read that then fails the classic way still switches the session (it was locked on classic). Renders nothing.
 */
export const EntityModelProbe = () => {
  // Before any sibling renders, so the first reads already wait for the answer (no notification: nobody listens yet).
  useState(() => {
    beginEntityModelDetection();
    return null;
  });
  const probe = useCatalogQuery('env.entity.model', useQueryScope());
  const { outcome, classicMissing } = probe;
  useEffect(() => {
    const verdict = probeVerdict(outcome, classicMissing);
    if (verdict !== null) applyProbeVerdict(verdict);
  }, [outcome, classicMissing]);
  return null;
};
