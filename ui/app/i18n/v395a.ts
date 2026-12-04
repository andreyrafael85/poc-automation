import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.5 (proposal v10, items 1 and 2): "No colour" as the default brand tone, and the header — the customer chip with its logo, Present and the partner's sign-out in the Help menu.
 * Merged in `strings.ts`; every entry carries en, pt-BR and es.
 */
export const v395aStrings = {
  // Item 1 — the first swatch is the absence of a colour (the stored tone stays 'default').
  'v395a.brand.none': {
    en: 'No colour (Dynatrace default)',
    'pt-BR': 'Sem cor (padrão Dynatrace)',
    es: 'Sin color (predeterminado de Dynatrace)',
  },
  'v395a.brand.noneNote': {
    en: 'The dashboards use the Dynatrace palette, one colour per theme.',
    'pt-BR': 'Os dashboards usam a paleta da Dynatrace, uma cor por tema.',
    es: 'Los dashboards usan la paleta de Dynatrace, un color por tema.',
  },
  // Item 2 — the presentation mode moves from the header strip to the Help menu.
  'v395a.help.presentation': {
    en: 'Presentation mode',
    'pt-BR': 'Modo apresentação',
    es: 'Modo presentación',
  },
} as const satisfies Record<string, Entry>;
