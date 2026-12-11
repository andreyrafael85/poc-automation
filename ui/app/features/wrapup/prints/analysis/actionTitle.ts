import type { AnalysisCtx, EvidencePack, ShotSlot } from '../types';
import { anchorFor, frontendSignals, serviceSignals } from './anomalies';
import { tenantName } from './crossLinks';
import { formatCount } from './sourced';

/**
 * 3.9.14 (the TIP skill absorbed, item A2): the action title of a screen — subject, verb, result — built only from facts
 * the evidence pack read ("AccountControllerV2: 12 min with every request failing, where Dynatrace Intelligence named the
 * cause"). Read in sequence, the titles tell the story. A screen whose facts were not read keeps the neutral title of
 * before ("Root cause · AccountControllerV2"); a screen of what the PoC built says what Dynatrace does there, with no
 * number of its own. Framed on what Dynatrace did, never on the customer's failure (rule 13).
 */
export function actionTitleFor(slot: ShotSlot, pack: EvidencePack | null, ctx: AnalysisCtx): string | null {
  const { t, locale } = ctx;
  const count = (value: number) => formatCount(value, locale);
  const name = (text: string | null | undefined) => tenantName(text, ctx, 40);
  const incident = slot.incident;
  switch (slot.kind) {
    case 'problem': {
      if (incident === null || incident.rootCauseName === null) return null;
      const root = name(incident.rootCauseName);
      if (incident.durationNs !== null && incident.endIso !== null) {
        return t('prt.act.problem', { id: incident.displayId, root, minutes: count(Math.max(1, Math.round(incident.durationNs / 60_000_000_000))) });
      }
      return t('prt.act.problemOpen', { id: incident.displayId, root });
    }
    case 'root-cause': {
      const rootId = incident?.rootCauseId ?? null;
      const service = pack?.services?.find((row) => row.id === rootId) ?? null;
      if (pack === null || service === null) return null;
      const signals = serviceSignals(service, anchorFor(pack, service.requests));
      if (signals.outage === null) return null;
      return t('prt.act.rootCause', { service: name(service.name), minutes: count(signals.outage.minutes) });
    }
    case 'frontend': {
      const minutes = pack?.frontend?.minutes;
      if (pack === null || minutes === undefined) return null;
      const signals = frontendSignals(minutes, anchorFor(pack, minutes.errors));
      if (!signals.spike || signals.peak === null) return null;
      return t('prt.act.frontend', { frontend: name(slot.chosen?.entityName ?? slot.subject.kind), peak: count(signals.peak) });
    }
    case 'failing-service': {
      const service = pack?.services?.find((row) => row.id === slot.chosen?.entityId) ?? pack?.services?.[0] ?? null;
      if (service === null || service === undefined || service.totals.requests <= 0) return null;
      const rate = (100 * service.totals.failures) / service.totals.requests;
      return t('prt.act.failing', { service: name(service.name), rate: `${count(Math.round(rate * 10) / 10)}%` });
    }
    case 'logs-errors': {
      const logs = pack?.logs;
      if (logs === undefined || logs.totalErrors === null) return null;
      return t('prt.act.logs', { count: count(logs.totalErrors), signatures: count(logs.signatures.length) });
    }
    case 'vulnerabilities': {
      const security = pack?.security;
      if (security === undefined) return null;
      return t('prt.act.vulns', { critical: count(security.critical), open: count(security.open) });
    }
    case 'failed-requests':
      return t('prt.act.failed');
    case 'smartscape':
      return t('prt.act.smartscape');
    case 'k8s-cluster':
      return t('prt.act.k8s');
    case 'host':
      return t('prt.act.host');
    case 'built-dashboard':
      return slot.chosen?.entityName ? t('prt.act.builtDashboardNamed', { name: name(slot.chosen.entityName) }) : t('prt.act.builtDashboard');
    case 'built-slos':
      return t('prt.act.builtSlos');
    case 'built-workflows':
      return t('prt.act.builtWorkflows');
    default:
      return null;
  }
}
