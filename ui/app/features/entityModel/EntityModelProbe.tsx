import { useEffect, useState } from 'react';

import { useQueryScope } from '../../config/StudioContext';
import { useCatalogQuery } from '../../hooks/useCatalogQuery';
import { beginEntityModelDetection, setEntityModel } from '../../queries/entityModel';

/**
 * 3.9.17: reads, once a session, whether this environment has the classic entity tables (`env.entity.model`, 0 B). Until
 * it answers, the reads that have a Smartscape twin wait (`useCatalogQuery`); its refusal at parse time on a
 * Smartscape-only tenant switches every such read to its twin. Any other failure (a missing scope, an outage) keeps the
 * classic reads, which then show their own state — exactly what 3.9.16 did. Renders nothing.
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
    if (outcome === 'loading' || outcome === 'deferred') return;
    setEntityModel(classicMissing === true ? 'smartscape' : 'classic', 'probe');
  }, [outcome, classicMissing]);
  return null;
};
