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
  'help.whatsNew.i132': {
    en: '3.9.3 — No internal names on screen: footers read the window and the rows, the query sits in their tooltip, and captions no longer cite query ids. Long explanations show their first sentence, the rest behind an information mark (printed in full on paper). Pulse Assessment, re-exported: the tier filter is a select that fits any panel, the "Why it matters" texts and the Intelligence answers follow the app language, and the panels carry proper heading levels for screen readers.',
    'pt-BR': '3.9.3 — Nenhum nome interno na tela: os rodapés mostram a janela e as linhas, a consulta fica no tooltip, e as legendas não citam mais ids de consulta. Explicações longas mostram a primeira frase e o resto num ícone de informação (impressas por inteiro no papel). Pulse Assessment reexportado: o filtro de nível é um seletor que cabe em qualquer painel, os textos "Por que importa" e as respostas do Intelligence seguem o idioma do app, e os painéis têm níveis de título corretos para leitores de tela.',
    es: '3.9.3 — Ningún nombre interno en pantalla: los pies muestran el período y las filas, la consulta queda en su tooltip, y las leyendas ya no citan ids de consulta. Las explicaciones largas muestran la primera frase y el resto tras un ícono de información (impresas completas en papel). Pulse Assessment reexportado: el filtro de nivel es un selector que cabe en cualquier panel, los textos "Por qué importa" y las respuestas de Intelligence siguen el idioma de la app, y los paneles tienen niveles de título correctos para lectores de pantalla.',
  },
  'explain.more': { en: 'More about this', 'pt-BR': 'Mais sobre isto', es: 'Más sobre esto' },
  'builder.cva.label': { en: 'Value cycle stage', 'pt-BR': 'Etapa do ciclo de valor', es: 'Etapa del ciclo de valor' },
} as const satisfies Record<string, Entry>;
