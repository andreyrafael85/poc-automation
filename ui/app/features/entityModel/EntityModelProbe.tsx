import { useEffect, useState } from 'react';

import { useQueryScope } from '../../config/StudioContext';
import { useCatalogQuery, type CatalogQueryResult } from '../../hooks/useCatalogQuery';
import {
  PROBE_PATIENCE_MS,
  applyModelDecision,
  beginEntityModelDetection,
  decideEntityModel,
  dimsAnswerOf,
  namesAnswerOf,
  patientDecision,
  smartscapeAnswerOf,
  tableAnswerOf,
} from '../../queries/entityModel';
import { dpsUsageOf, setDpsUsage } from '../../queries/environmentProfile';

/** A read that came back — with data or an error — and not one still running or never sent (a disabled read reads "empty"). */
const settled = (result: CatalogQueryResult): boolean => result.raw !== undefined || result.errorMessage !== null;

/**
 * 3.9.17: reads, once a session, whether this environment has the classic entity tables (`env.entity.model`, 0 B). Until
 * it answers, the reads that have a Smartscape twin wait (`useCatalogQuery`); its refusal at parse time on a
 * Smartscape-only tenant switches every such read to its twin. Any other failure (a missing scope, an outage) keeps the
 * classic reads, which then show their own state — exactly what 3.9.16 did; since 3.9.19 such a failure decides nothing,
 * so a read that then fails the classic way still switches the session (it was locked on classic). Renders nothing.
 *
 * 3.9.20: the environment's profile. Beside the table, the same read with `entityName()` (`env.entity.names`) and the host
 * series by both dimensions (`env.entity.dims`) are read together, and a Smartscape read (`env.smartscape`) only when a
 * switch is on the table — the rule is `decideEntityModel`'s: Smartscape only on positive evidence, classic wherever it
 * answers. And whether DPS usage was recorded in the last 30 days (`env.billing.dps`), for Licensing and Settings. All 0 B.
 */
export const EntityModelProbe = () => {
  // Before any sibling renders, so the first reads already wait for the answer (no notification: nobody listens yet).
  useState(() => {
    beginEntityModelDetection();
    return null;
  });
  const scope = useQueryScope();
  const table = useCatalogQuery('env.entity.model', scope);
  const names = useCatalogQuery('env.entity.names', scope);
  const dims = useCatalogQuery('env.entity.dims', scope);
  const tableAnswer = settled(table) ? tableAnswerOf(table.outcome, table.classicMissing) : null;
  const namesAnswer = settled(names) ? namesAnswerOf(names.outcome, names.errorCode, names.classicMissing) : null;
  const dimsAnswer = settled(dims) ? dimsAnswerOf(dims.outcome, dims.records[0]) : null;
  const first = decideEntityModel(tableAnswer, namesAnswer, dimsAnswer, null);
  const needsSmartscape = first.kind === 'wait' && first.needsSmartscape;
  const smartscape = useCatalogQuery('env.smartscape', { ...scope, enabled: needsSmartscape });
  const smartscapeAnswer = needsSmartscape && settled(smartscape) ? smartscapeAnswerOf(smartscape.outcome) : null;
  // A probe held up never holds up the pages: past the patience, the session reads classic (never Smartscape without proof).
  const [patient, setPatient] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setPatient(false), PROBE_PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    const decision = decideEntityModel(tableAnswer, namesAnswer, dimsAnswer, smartscapeAnswer);
    applyModelDecision(patient ? decision : patientDecision(decision, tableAnswer));
  }, [tableAnswer, namesAnswer, dimsAnswer, smartscapeAnswer, patient]);

  const dps = useCatalogQuery('env.billing.dps', scope);
  const dpsUsage = settled(dps) ? dpsUsageOf(dps.outcome, dps.records.length) : null;
  useEffect(() => {
    if (dpsUsage !== null) setDpsUsage(dpsUsage);
  }, [dpsUsage]);
  return null;
};
