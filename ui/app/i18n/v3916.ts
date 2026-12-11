import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.16 (the fix of 3.9.15, from the follow-up review of the internal asset library's pull request 99,
 * 2026-12-11): secrets in JSON written inside a string that carries its own quotes, values cut right after a backslash, and the
 * value chain photographed only once the competitors' agents were read. Merged in `strings.ts`; en, pt-BR and es.
 */
export const v3916Strings = {
  'help.whatsNew.i144': {
    en: '3.9.16 — The fix of 3.9.15, from a second code review: a secret inside JSON written as a string that itself carries a quote, or written as a string two or three times over, is now redacted whole, and so is a quoted value cut right after a backslash; and the Tech Wrapup photographs the value chain only once the competitors’ agents were read too, so the “Consolidate” step is never left out by a late answer.',
    'pt-BR': '3.9.16 — A correção da 3.9.15, a partir de uma segunda revisão de código: um segredo dentro de um JSON escrito como texto que traz as próprias aspas, ou escrito como texto duas ou três vezes, agora é ocultado inteiro, assim como um valor entre aspas cortado logo depois de uma barra invertida; e o Tech Wrapup fotografa a cadeia de valor só depois que os agentes dos concorrentes também foram lidos, então o passo “Consolidar” não fica de fora por uma resposta atrasada.',
    es: '3.9.16 — La corrección de 3.9.15, a partir de una segunda revisión de código: un secreto dentro de un JSON escrito como texto que trae sus propias comillas, o escrito como texto dos o tres veces, ahora se oculta entero, igual que un valor entre comillas cortado justo después de una barra invertida; y el Tech Wrapup fotografía la cadena de valor solo cuando los agentes de los competidores también se leyeron, así el paso “Consolidar” no queda fuera por una respuesta tardía.',
  },
} satisfies Record<string, Entry>;
