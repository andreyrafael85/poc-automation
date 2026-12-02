/**
 * Locale primitives, split out so the dictionary can live in more than one file
 * without an import cycle.
 *
 * `strings.ts` re-exports everything here, so callers keep importing from
 * `i18n/strings`.
 */

export const LOCALES = ['en', 'pt-BR', 'es'] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English',
  'pt-BR': 'Português',
  es: 'Español',
};

/** Maps the app locale onto a BCP-47 tag for number and date formatting. */
export const LOCALE_TAG: Record<Locale, string> = {
  en: 'en-GB',
  'pt-BR': 'pt-BR',
  // 3.8.5: neutral Latin-American Spanish, as the dictionary is written.
  es: 'es-419',
};

/**
 * One dictionary entry.
 *
 * `Record<Locale, string>` is the whole enforcement mechanism: adding a key
 * without a Portuguese translation is a compile error, not a string that
 * silently falls back to English in front of a customer.
 */
export type Entry = { en: string; 'pt-BR': string; es?: string };

/**
 * 3.8.5: Spanish. The fragments written before 3.8.5 keep their two languages and take their Spanish from
 * `i18n/es/` (one file per fragment, merged in `ES_STRINGS`); a fragment written since carries `es` on each entry.
 * `tests/v385.test.tsx` fails on a key with no Spanish anywhere, so nothing falls back to English silently.
 */
