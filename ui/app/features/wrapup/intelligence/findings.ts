import { redactText, stripControlChars } from '../../../utils/sanitize';
import type { WrapupModel, WrapupSection } from '../deck';
import { COMMERCIAL_SECTION_IDS } from '../model';
import type { DeckSpec } from '../spec';

/**
 * 3.9.14 (the TIP skill absorbed, item A6): "what the customer did not know", asked of Dynatrace Intelligence over the facts
 * the deck already read — and only those. The app hands the CoPilot a numbered list of facts (label = value, each with its
 * source) and asks which three matter most to the customer's operations team and why; an answer line enters the deck only
 * when it cites one of those facts by id and every number in it is a number of that fact (rule 8: the AI is never the source
 * of a number — the figure on the slide is the fact the app read; the sentence is shown as it was written and marked as
 * Dynatrace Intelligence's). Money and the commercial sections never reach the AI (rule 6); tenant text is redacted first.
 */

export interface DeckFact {
  /** "problems.2", "analysis-03.1": the id the answer must cite. */
  id: string;
  label: string;
  value: string;
  /** The query id (an analysis slide's footer) or the section id (a Tech Wrapup number tile). */
  source: string;
}

export interface IntelligenceFinding {
  factId: string;
  label: string;
  value: string;
  /** The CoPilot's sentence, as written (redacted, cut), never rewritten by the app. */
  text: string;
}

/** The most findings a deck takes, and the longest sentence one keeps. */
export const FINDINGS_MAX = 3;
export const FINDING_MAX_CHARS = 220;
/** The most facts sent in one question (the first of each section first, so every subject is represented). */
export const FACTS_MAX = 40;

/** The sections whose numbers never go to the AI: the commercial ones and the ones that carry money (rule 6). */
const NEVER_SENT: ReadonlySet<string> = new Set([...COMMERCIAL_SECTION_IDS, 'roi', 'executive', 'findings']);

/** A value or label that reads as money (a currency sign or code, the words cost and saving) never goes to the AI either. */
const MONEY = /\p{Sc}|\b(USD|BRL|EUR|GBP|CHF|JPY|R\$)\b|\b(cost|custo|saving|savings|economia|ahorro|exposure|exposição|exposición)\b/iu;
export const isMoneyFact = (label: string, value: string): boolean => MONEY.test(label) || MONEY.test(value);

const clean = (text: string): string => redactText(stripControlChars(text)).replace(/\s+/g, ' ').trim();

/** The facts of a Tech Wrapup model: every number tile of its sections, except the commercial ones. */
export function factsOfModel(model: Pick<WrapupModel, 'opening' | 'technical' | 'business'>): DeckFact[] {
  const sections = [...(model.opening ?? []), ...model.technical, ...model.business].filter((section) => !NEVER_SENT.has(section.id));
  const rounds: DeckFact[][] = [];
  sections.forEach((section) => {
    (section.kpis ?? []).forEach((kpi, index) => {
      const label = clean(kpi.label.replace(/^\p{Extended_Pictographic}\s*/u, ''));
      const value = clean(kpi.value);
      if (isMoneyFact(label, value)) return;
      const round = (rounds[index] ??= []);
      round.push({ id: `${section.id}.${index + 1}`, label, value, source: section.id });
    });
  });
  return rounds.flat().slice(0, FACTS_MAX);
}

/** The facts of a real-prints deck: the analysis slides' figures, each with the query that read it. */
export function factsOfSpec(spec: Pick<DeckSpec, 'slides'>): DeckFact[] {
  const out: DeckFact[] = [];
  for (const slide of spec.slides) {
    if (slide.kind !== 'analysis') continue;
    slide.kpis.forEach((kpi, index) => {
      const label = clean(kpi.label);
      const value = clean(kpi.value);
      if (isMoneyFact(label, value)) return;
      out.push({ id: `${slide.id}.${index + 1}`, label, value, source: clean(kpi.footer) });
    });
  }
  return out.slice(0, FACTS_MAX);
}

/** A stable key of a set of facts: the same facts ask the same question once. */
export function factsKey(facts: readonly DeckFact[]): string {
  return facts.map((fact) => `${fact.id}=${fact.value}`).join('\n');
}

export interface FindingsPrompt {
  text: string;
  instruction: string;
}

const QUESTION: Record<'en' | 'pt-BR' | 'es', { lead: string; ask: string; instruction: string }> = {
  en: {
    lead: 'Facts Dynatrace measured during a proof of concept (id: label = value):',
    ask: 'Which three of these facts matter most to the customer’s operations team, and why? Write for a technical reader, positively, one sentence each.',
    instruction: `Answer with at most ${FINDINGS_MAX} lines and nothing else. Each line has the form "FACT=<id> | <one sentence>". Use only the facts listed; never write a number that is not the cited fact's value; no headings, no markdown, no greeting.`,
  },
  'pt-BR': {
    lead: 'Fatos que o Dynatrace mediu durante uma prova de conceito (id: rótulo = valor):',
    ask: 'Quais três destes fatos mais importam para o time de operações do cliente, e por quê? Escreva para um leitor técnico, de forma positiva, uma frase para cada um.',
    instruction: `Responda com no máximo ${FINDINGS_MAX} linhas e nada mais. Cada linha tem a forma "FACT=<id> | <uma frase>". Use só os fatos listados; nunca escreva um número que não seja o valor do fato citado; sem títulos, sem markdown, sem saudação.`,
  },
  es: {
    lead: 'Hechos que Dynatrace midió durante una prueba de concepto (id: etiqueta = valor):',
    ask: '¿Cuáles tres de estos hechos importan más al equipo de operaciones del cliente, y por qué? Escriba para un lector técnico, en positivo, una frase para cada uno.',
    instruction: `Responda con como máximo ${FINDINGS_MAX} líneas y nada más. Cada línea tiene la forma "FACT=<id> | <una frase>". Use solo los hechos listados; nunca escriba un número que no sea el valor del hecho citado; sin títulos, sin markdown, sin saludo.`,
  },
};

/** The question and its instruction, in the deck's language. */
export function findingsPrompt(facts: readonly DeckFact[], locale: 'en' | 'pt-BR' | 'es'): FindingsPrompt {
  const q = QUESTION[locale];
  const lines = facts.map((fact) => `${fact.id}: ${fact.label} = ${fact.value}`);
  return { text: `${q.lead}\n${lines.join('\n')}\n\n${q.ask}`, instruction: q.instruction };
}

/** The numeric tokens of a text, normalised (separators dropped): "2,606" → "2606", "97.5%" → "975". */
export function numberTokens(text: string): string[] {
  return (text.match(/\d[\d.,]*/g) ?? []).map((token) => token.replace(/[.,]/g, '').replace(/^0+(?=\d)/, ''));
}

const LINE = /^\s*(?:[-*•]\s*)?(?:\d+[.)]\s*)?FACT\s*=\s*["'`]?([\w.-]+)["'`]?\s*\|\s*(.+?)\s*$/i;

/**
 * The findings an answer yields: one per line of the agreed form, citing a fact of the list, with every number in the
 * sentence among the fact's own numbers (its value or its label); at most three, one per fact, each cut and redacted.
 * Anything else in the answer is dropped without a word — the AI is never a source.
 */
export function parseFindings(answer: string, facts: readonly DeckFact[]): IntelligenceFinding[] {
  const byId = new Map(facts.map((fact) => [fact.id.toLowerCase(), fact]));
  const out: IntelligenceFinding[] = [];
  const seen = new Set<string>();
  for (const raw of stripControlChars(answer).split(/\r?\n/)) {
    const match = LINE.exec(raw);
    if (match === null) continue;
    const fact = byId.get((match[1] ?? '').toLowerCase());
    if (fact === undefined || seen.has(fact.id)) continue;
    const text = clean((match[2] ?? '').replace(/[*_`#]/g, ''));
    if (text === '') continue;
    const allowed = new Set([...numberTokens(fact.value), ...numberTokens(fact.label)]);
    if (!numberTokens(text).every((token) => allowed.has(token))) continue;
    seen.add(fact.id);
    out.push({ factId: fact.id, label: fact.label, value: fact.value, text: text.length > FINDING_MAX_CHARS ? `${text.slice(0, FINDING_MAX_CHARS - 1).trimEnd()}…` : text });
    if (out.length >= FINDINGS_MAX) break;
  }
  return out;
}

export interface FindingsWords {
  title: string;
  subtitle: string;
  /** "{text} — {label}: {value}" */
  line: (finding: IntelligenceFinding) => string;
  mark: string;
}

/** The deck section of the findings the SE kept: one line each, the figure beside it, the mark that says who wrote it. */
export function findingsSection(findings: readonly IntelligenceFinding[], words: FindingsWords): WrapupSection | null {
  if (findings.length === 0) return null;
  return {
    id: 'findings',
    title: words.title,
    subtitle: words.subtitle,
    narrative: findings.map((finding) => words.line(finding)),
    kpis: findings.map((finding) => ({ label: finding.label, value: finding.value })),
    assist: [words.mark],
  };
}
