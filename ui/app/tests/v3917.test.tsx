import { afterEach, describe, expect, it } from 'vitest';

import { POC_BLUEPRINT, buildDashboard, tileQuery, type DashboardWords } from '../features/dashboard/pocDashboard';
import { SPECIALTY_BLUEPRINTS, SPECIALTY_IDS } from '../features/dashboard/blueprints';
import { NOTEBOOK_STEPS, stepQueryIn } from '../features/builder/pocDocuments';
import { WEEKLY_NOTEBOOK_STEPS } from '../features/weekly/weeklyNotebook';
import { DETECTOR_KINDS, buildDetector, detectorQuery, withCurrentQuery } from '../features/builder/pocSettings';
import { diskObjective } from '../features/builder/pocGuardians';
import { capacityEntity, capacityQuery } from '../features/builder/pocCapacity';
import { SRE_PROBLEM_FILTER, sreProblemFilter } from '../features/builder/pocAutomation';
import { firstDayQueries } from '../features/builder/pocFirstDay';
import { selectScript } from '../features/builder/pocImpact';
import { parseFindingsReport, findingsPrompt, type DeckFact } from '../features/wrapup/intelligence/findings';
import { getQuery } from '../queries/catalog';
import {
  CLASSIC_CONSTRUCT,
  PROBLEM_FIELDS_FROM_SMARTSCAPE,
  getEntityModel,
  getEntityModelState,
  isClassicModelMissing,
  beginEntityModelDetection,
  resetEntityModelForTests,
  setEntityModel,
  usesClassicEntityModel,
} from '../queries/entityModel';

/**
 * 3.9.17 (the fix of 3.9.16 — the owner's test on a new tenant with only the Smartscape entity model, 2026-12-15): the app
 * finds the model once a session and, there, reads every entity and every problem through Smartscape; everything it writes
 * to the tenant (dashboards, notebooks, detectors, guardians, forecasts, workflows) takes the Smartscape form too; and an
 * environment that has both models keeps the classic text, untouched.
 */

afterEach(() => resetEntityModelForTests());

const WORDS: DashboardWords = {
  title: 'Board — Acme',
  intro: 'Intro',
  objectivesTitle: 'Objectives',
  objectives: ['One'],
  footer: 'Footer',
  sectionTitle: (section, index) => `${index}. ${section}`,
  tileTitle: (key) => key,
  evidence: new Set(['experience', 'security', 'automation', 'kubernetes', 'synthetic']),
};
const BLUEPRINTS = [POC_BLUEPRINT, ...SPECIALTY_IDS.map((id) => SPECIALTY_BLUEPRINTS[id])];
const queriesOf = (doc: ReturnType<typeof buildDashboard>) =>
  Object.values(doc.tiles).flatMap((tile) => (tile.type === 'data' ? [tile.query] : []));

describe('3.9.17 — finding the entity model', () => {
  it('reads the classic model as missing from the errors the new tenant gave, and nothing else', () => {
    // The owner's screenshots of 3.9.16 on the new tenant.
    expect(isClassicModelMissing('UNKNOWN_DATA_OBJECT. exceptionType: "DQL-SYNTAX-ERROR". errorMessage: "dt.entity.host isn\'t a valid data object."')).toBe(true);
    expect(isClassicModelMissing('UNKNOWN_FUNCTION. errorMessage: "There\'s no function `entityName`."')).toBe(true);
    expect(isClassicModelMissing('Missing OAuth scope: storage:entities:read')).toBe(false);
    expect(isClassicModelMissing('UNKNOWN_DATA_OBJECT: logs_custom isn\'t a valid data object.')).toBe(false);
  });

  it('waits while the probe runs, and never goes back to classic once Smartscape was found', () => {
    expect(getEntityModelState()).toBe('classic');
    beginEntityModelDetection();
    expect(getEntityModelState()).toBe('detecting');
    expect(getEntityModel()).toBe('classic');
    setEntityModel('smartscape', 'probe');
    setEntityModel('classic', 'probe');
    expect(getEntityModel()).toBe('smartscape');
  });

  it('lets a failed classic read decide only while the probe has not answered', () => {
    // A classic environment with no Kubernetes may lack that one classic table: the probe's "classic" stands.
    setEntityModel('classic', 'probe');
    setEntityModel('smartscape', 'fallback');
    expect(getEntityModel()).toBe('classic');
    resetEntityModelForTests();
    beginEntityModelDetection();
    setEntityModel('smartscape', 'fallback');
    expect(getEntityModel()).toBe('smartscape');
  });

  it('hands out a twin only on a Smartscape-only environment, and an unavailable read as such', () => {
    expect(getQuery('svc.ranking', 'classic').dql).toContain('entityName(dt.entity.service)');
    const twin = getQuery('svc.ranking', 'smartscape');
    expect(twin.entityModel).toBe('smartscape');
    expect(usesClassicEntityModel(twin.dql)).toBe(false);
    expect(getQuery('svc.owners', 'smartscape').unavailableReason).toMatch(/no tags/);
    expect(getQuery('prob.digest', 'smartscape').dql).toMatch(/smartscape/);
  });
});

describe('3.9.17 — what the app writes to the tenant', () => {
  const words = { title: 't', description: 'd', eventName: 'e', eventDescription: 'ed' };

  it('writes the detectors on the Smartscape service, the filter compared as text (a Smartscape id never equals a string)', () => {
    for (const kind of DETECTOR_KINDS) {
      const query = detectorQuery(kind, ['SERVICE-ACCF94E623840F34'], 'smartscape');
      expect(usesClassicEntityModel(query)).toBe(false);
      expect(query).toContain('in(toString(dt.smartscape.service), array("SERVICE-ACCF94E623840F34"))');
      const detector = buildDetector(kind, [], words, '63bd3512-c43a-4b1e-b9bf-fd4eef511357', 'smartscape');
      expect(JSON.stringify(detector)).toContain('{dims:dt.smartscape.service}');
      // The classic text, as validated since 3.8.4, is unchanged.
      expect(detectorQuery(kind, [], 'classic')).toContain('by: {dt.entity.service}');
    }
  });

  it('moves a classic detector to Smartscape with "Update", keeping its services', () => {
    const value = buildDetector('failureRate', ['SERVICE-ACCF94E623840F34'], words, '63bd3512-c43a-4b1e-b9bf-fd4eef511357', 'classic')!;
    const next = JSON.stringify(withCurrentQuery('failureRate', value, 'smartscape'));
    expect(next).toContain('in(toString(dt.smartscape.service), array(\\"SERVICE-ACCF94E623840F34\\"))');
    expect(next).toContain('{dims:dt.smartscape.service}');
    expect(CLASSIC_CONSTRUCT.test(next)).toBe(false);
  });

  it('writes the guardian, the forecasts and the SRE trigger in the Smartscape form', () => {
    expect(usesClassicEntityModel(diskObjective('smartscape'))).toBe(false);
    expect(diskObjective('classic')).toContain('entityName(dt.entity.disk)');
    for (const kind of ['disk', 'memory', 'cpu', 'k8sMemory'] as const) expect(usesClassicEntityModel(capacityQuery(kind, 7, 'smartscape'))).toBe(false);
    expect(capacityEntity('disk', 'smartscape')).toBeNull();
    expect(capacityEntity('disk', 'classic')).toBe('dt.entity.disk');
    expect(sreProblemFilter('classic')).toBe(SRE_PROBLEM_FILTER);
    expect(sreProblemFilter('smartscape')).toContain('root_cause.smartscape_entity');
  });

  it("counts the first day's root causes on the Smartscape field, and reads the catalog's twins", () => {
    const queries = firstDayQueries('smartscape');
    expect(queries.problems!.dql).toContain('isNotNull(root_cause.smartscape_entity)');
    for (const [name, query] of Object.entries(queries)) expect(usesClassicEntityModel(query.dql), name).toBe(false);
    expect(firstDayQueries('classic').problems!.dql).toContain('isNotNull(root_cause_entity_id)');
  });

  it("fills the impact report's problem fields from Smartscape in its one base read", () => {
    const w = { noRoot: 'x' } as never;
    expect(selectScript(w, 'smartscape')).toContain(JSON.stringify(PROBLEM_FIELDS_FROM_SMARTSCAPE));
    expect(selectScript(w, 'classic')).not.toContain('smartscape.affected_entities');
  });

  it('builds every dashboard with no classic read on Smartscape, leaves out the tiles with no form, keeps the classic one', () => {
    for (const blueprint of BLUEPRINTS) {
      const smart = queriesOf(buildDashboard(blueprint, WORDS, 'smartscape'));
      expect(smart.filter((query) => usesClassicEntityModel(query))).toEqual([]);
      const classic = queriesOf(buildDashboard(blueprint, WORDS, 'classic'));
      expect(smart.length).toBeLessThanOrEqual(classic.length);
    }
    // The database dashboard keeps the two reads Smartscape answers faithfully, not the inflated counts.
    const db = SPECIALTY_BLUEPRINTS.database;
    const kept = db.tiles.filter((plan) => tileQuery(plan, 'smartscape') !== null).map((plan) => plan.key);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.length).toBeLessThan(db.tiles.length);
  });

  it("leaves the notebooks' steps with no Smartscape form out, and no classic text in", () => {
    for (const step of [...NOTEBOOK_STEPS, ...WEEKLY_NOTEBOOK_STEPS]) {
      const query = stepQueryIn(step, 'smartscape');
      if (query !== null) expect(usesClassicEntityModel(query), step.key).toBe(false);
    }
  });
});

describe('3.9.17 — the findings by Dynatrace Intelligence', () => {
  const f = (id: string, section: string, label: string, value: string): DeckFact => ({ id, label, value, source: id.split('.')[0]!, section });
  const facts = [
    f('problems.1', 'Problems', 'Problems detected', '2,606'), f('problems.2', 'Problems', 'Problems closed', '97%'), f('problems.3', 'Problems', 'Mean time to close', '6.4 h'),
    f('rca.1', 'Root cause', 'Problems with a named root cause', '412'), f('rca.2', 'Root cause', 'Mean time to close with a root cause', '1.9 h'),
    f('services.1', 'Services', 'Services with traffic', '43'), f('services.2', 'Services', 'Services above 1% failures', '4'), f('services.3', 'Services', 'Requests', '5.3 million'),
    f('infrastructure.1', 'Infrastructure', 'Hosts monitored', '25'), f('infrastructure.2', 'Infrastructure', 'Hosts at their CPU ceiling', '2'),
    f('kubernetes.1', 'Kubernetes', 'Clusters', '7'), f('kubernetes.2', 'Kubernetes', 'Workloads restarting', '12'),
    f('logs.1', 'Logs', 'Log records with service context', '14%'), f('security.1', 'Security', 'Open vulnerabilities', '698'), f('security.2', 'Security', 'Critical vulnerabilities', '18'),
    f('experience.1', 'Digital experience', 'Satisfied user actions', '80%'), f('experience.2', 'Digital experience', 'Largest contentful paint p75', '825 ms'),
  ];
  // The answer Dynatrace Intelligence gave on the lab on 2026-12-15 to the 3.9.17 question (one call, these facts).
  const LAB_ANSWER: string = "problems.1,rca.1 | Dynatrace detectou 2.606 problemas durante a PoC, dos quais 412 tiveram causa raiz identificada automaticamente, demonstrando a capacidade de diagn\u00f3stico inteligente que reduz o tempo m\u00e9dio de resolu\u00e7\u00e3o para 1.9h quando h\u00e1 causa raiz nomeada. | Configure alertas autom\u00e1ticos baseados em padr\u00f5es de problemas recorrentes no Dynatrace.\n\nservices.2,services.3 | Entre 43 servi\u00e7os com tr\u00e1fego, apenas 4 est\u00e3o acima de 1% de falhas processando 5.3 milh\u00f5es de requisi\u00e7\u00f5es, indicando excelente confiabilidade geral da aplica\u00e7\u00e3o. | Investigue os 4 servi\u00e7os problem\u00e1ticos usando a an\u00e1lise de depend\u00eancias de servi\u00e7os no Dynatrace para identificar gargalos.\n\ninfrastructure.2,kubernetes.2 | 2 hosts atingindo limite de CPU e 12 workloads reiniciando indicam press\u00e3o de recursos que pode estar causando instabilidade. | Use o Dynatrace para correlacionar m\u00e9tricas de CPU com eventos de restart e criar pol\u00edticas de auto-scaling no Kubernetes.\n\nsecurity.2 | 18 vulnerabilidades cr\u00edticas requerem aten\u00e7\u00e3o imediata para proteger a infraestrutura. | Acesse o m\u00f3dulo de Seguran\u00e7a do Dynatrace para priorizar remedia\u00e7\u00e3o das vulnerabilidades cr\u00edticas com base em risco e exposi\u00e7\u00e3o.\n\nexperience.1 | 80% de a\u00e7\u00f5es de usu\u00e1rio satisfeitas refletem boa experi\u00eancia digital, mas h\u00e1 margem para otimiza\u00e7\u00e3o. | Analise o Largest Contentful Paint de 825ms no Dynatrace RUM para identificar oportunidades de melhoria de performance frontend.\n\nNota: O Dynatrace Assist \u00e9 oficialmente suportado apenas em ingl\u00eas e baseado em documenta\u00e7\u00e3o em ingl\u00eas.";

  it("keeps the five findings of the lab's answer, each with its next step — the 3.9.14 rule kept two", () => {
    const report = parseFindingsReport(LAB_ANSWER, facts);
    expect(report.lines).toBe(5);
    expect(report.findings).toHaveLength(5);
    expect(report.findings.every((finding) => finding.next !== undefined)).toBe(true);
    expect(report.findings[0]).toMatchObject({ factId: 'problems.1', also: { factId: 'rca.1' } });
  });

  it('still leaves out a line with a number the app did not read, and says so', () => {
    const report = parseFindingsReport('FACT=problems.2 | 99% of problems closed on their own. | Keep it.\nproblems.3 | Close in 6.4 h. | Review the 31 runbooks.', facts);
    expect(report.findings.map((finding) => finding.factId)).toEqual([]);
    expect(report.dropped.number).toBe(2);
    expect(parseFindingsReport('nope.1 | 43 services. | x', facts).dropped.unknownFact).toBe(1);
  });

  it('asks for five, grouped by subject, with the next step', () => {
    const prompt = findingsPrompt(facts, 'en');
    expect(prompt.text).toContain('[Root cause]');
    expect(prompt.text).toContain('Which five');
    expect(prompt.instruction).toContain('<the next step, one sentence>');
  });
});
