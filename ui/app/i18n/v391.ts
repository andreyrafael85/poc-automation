import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.1 (the owner: "segue nosso framework de implementação?" … "seguir com a proposta"): the menu is
 * the Autonomous Value Cycle — Preparation and Follow-up around the six stages of the framework (00 Foundation → 05
 * Prevention), the AI and security tracks across them, then the result and the next steps. Merged in `strings.ts`.
 */
export const v391Strings = {
  'stage.follow': { en: 'Follow-up', 'pt-BR': 'Acompanhar', es: 'Seguimiento' },
  'stage.follow.blurb': {
    en: 'Where the PoC is: the overview, the road since Day 0 and its place in the value cycle.',
    'pt-BR': 'Onde a PoC está: a visão geral, a estrada desde o Dia 0 e o seu ponto no ciclo de valor.',
    es: 'Dónde está la PoC: la visión general, el camino desde el Día 0 y su punto en el ciclo de valor.',
  },
  'stage.cva.foundation': { en: 'Foundation', 'pt-BR': 'Fundação', es: 'Fundación' },
  'stage.cva.context': { en: 'Context', 'pt-BR': 'Contexto', es: 'Contexto' },
  'stage.cva.cause': { en: 'Cause', 'pt-BR': 'Causa', es: 'Causa' },
  'stage.cva.impact': { en: 'Impact', 'pt-BR': 'Impacto', es: 'Impacto' },
  'stage.cva.action': { en: 'Action', 'pt-BR': 'Ação', es: 'Acción' },
  'stage.cva.prevention': { en: 'Prevention', 'pt-BR': 'Prevenção', es: 'Prevención' },
  'stage.tracks': { en: 'Tracks', 'pt-BR': 'Trilhas', es: 'Ejes' },
  'stage.tracks.blurb': {
    en: 'AI observability and runtime security, which run through every stage of the cycle.',
    'pt-BR': 'Observabilidade de IA e segurança em runtime, que correm por todas as etapas do ciclo.',
    es: 'Observabilidad de IA y seguridad en runtime, que recorren todas las etapas del ciclo.',
  },
  'nav.cycleHead': { en: 'Autonomous Value Cycle', 'pt-BR': 'Ciclo de Valor Autônomo', es: 'Ciclo de Valor Autónomo' },
  'builder.cva.label': { en: 'Value cycle stage', 'pt-BR': 'Etapa do ciclo de valor', es: 'Etapa del ciclo de valor' },
} as const satisfies Record<string, Entry>;
