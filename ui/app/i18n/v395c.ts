import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.5 (proposal v10, item 4): the Smart Dashboards on the platform's new tiles.
 * Merged in `strings.ts`; every entry carries en, pt-BR and es.
 */
export const v395cStrings = {
  // The description of a figure, a chart or a table coloured by the app's review lines (never an agreed objective).
  'dash.look.line.lower': {
    en: 'Coloured by the app’s review lines, not an agreed objective: ideal below {good}, attention from {good}, critical from {bad}.',
    'pt-BR': 'Cores pelas linhas de revisão do app, não por um objetivo acordado: ideal abaixo de {good}, atenção a partir de {good}, crítico a partir de {bad}.',
    es: 'Colores según las líneas de revisión de la app, no según un objetivo acordado: ideal por debajo de {good}, atención desde {good}, crítico desde {bad}.',
  },
  'dash.look.line.lowerOne': {
    en: 'Coloured by the app’s review line, not an agreed objective: ideal below {good}, critical from {good}.',
    'pt-BR': 'Cores pela linha de revisão do app, não por um objetivo acordado: ideal abaixo de {good}, crítico a partir de {good}.',
    es: 'Colores según la línea de revisión de la app, no según un objetivo acordado: ideal por debajo de {good}, crítico desde {good}.',
  },
  'dash.look.line.higher': {
    en: 'Coloured by the app’s review lines, not an agreed objective: ideal from {good}, attention from {bad}, critical below {bad}.',
    'pt-BR': 'Cores pelas linhas de revisão do app, não por um objetivo acordado: ideal a partir de {good}, atenção a partir de {bad}, crítico abaixo de {bad}.',
    es: 'Colores según las líneas de revisión de la app, no según un objetivo acordado: ideal desde {good}, atención desde {bad}, crítico por debajo de {bad}.',
  },
  'dash.look.line.higherOne': {
    en: 'Coloured by the app’s review line, not an agreed objective: ideal from {good}, critical below {good}.',
    'pt-BR': 'Cores pela linha de revisão do app, não por um objetivo acordado: ideal a partir de {good}, crítico abaixo de {good}.',
    es: 'Colores según la línea de revisión de la app, no según un objetivo acordado: ideal desde {good}, crítico por debajo de {good}.',
  },
  // The names of the bands drawn on a chart.
  'dash.look.status.ideal': { en: 'Ideal', 'pt-BR': 'Ideal', es: 'Ideal' },
  'dash.look.status.warning': { en: 'Attention', 'pt-BR': 'Atenção', es: 'Atención' },
  'dash.look.status.critical': { en: 'Critical', 'pt-BR': 'Crítico', es: 'Crítico' },
  // The label under a donut's total.
  'dash.look.total': { en: 'Total', 'pt-BR': 'Total', es: 'Total' },
} as const satisfies Record<string, Entry>;
