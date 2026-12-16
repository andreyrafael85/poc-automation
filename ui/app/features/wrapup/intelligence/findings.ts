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
  /** 3.9.17: the section or slide the figure belongs to, so the question reads in context. */
  section?: string;
}

export interface IntelligenceFinding {
  factId: string;
  label: string;
  value: string;
  /** The CoPilot's sentence, as written (redacted, cut), never rewritten by the app. */
  text: string;
  /** 3.9.17: the step it proposes next, as written (no number but the cited facts'); absent when it gave none. */
  next?: string;
  /** 3.9.17: a second fact the sentence relates the first to (its figure shown beside the first). */
  also?: { factId: string; label: string; value: string };
}

/**
 * The most findings a deck takes, and the longest sentence one keeps. 3.9.17 (the owner's test of 3.9.16: "veio pouca
 * informação, somente 2 linhas"): five, each with what the figure shows and why it matters, then the next step.
 */
export const FINDINGS_MAX = 5;
export const FINDING_MAX_CHARS = 280;
export const NEXT_STEP_MAX_CHARS = 200;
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
      round.push({ id: `${section.id}.${index + 1}`, label, value, source: section.id, section: clean(section.title) });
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
      out.push({ id: `${slide.id}.${index + 1}`, label, value, source: clean(kpi.footer), section: clean(slide.title) });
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
    lead: 'Facts Dynatrace measured during a proof of concept, grouped by subject (id: label = value):',
    ask: 'Which five of these facts matter most to the customer’s operations team? For each: what it shows and why it matters — relate it to a second fact when they explain each other — then the one next step on the Dynatrace platform. Write for a technical reader, positively.',
    instruction: `Answer with at most ${FINDINGS_MAX} lines and nothing else. Each line has the form "FACT=<id>[,<id>] | <what it shows and why it matters, one or two sentences> | <the next step, one sentence>". Cite one fact, or two when the sentence relates them. Use only the facts listed; never write a number that is not the value of a listed fact; the next step has no number of its own; no headings, no markdown, no greeting.`,
  },
  'pt-BR': {
    lead: 'Fatos que o Dynatrace mediu durante uma prova de conceito, agrupados por assunto (id: rótulo = valor):',
    ask: 'Quais cinco destes fatos mais importam para o time de operações do cliente? Para cada um: o que ele mostra e por que importa — relacione-o a um segundo fato quando um explica o outro — e depois o próximo passo na plataforma Dynatrace. Escreva para um leitor técnico, de forma positiva.',
    instruction: `Responda com no máximo ${FINDINGS_MAX} linhas e nada mais. Cada linha tem a forma "FACT=<id>[,<id>] | <o que mostra e por que importa, uma ou duas frases> | <o próximo passo, uma frase>". Cite um fato, ou dois quando a frase os relaciona. Use só os fatos listados; nunca escreva um número que não seja o valor de um fato listado; o próximo passo não tem número próprio; sem títulos, sem markdown, sem saudação.`,
  },
  es: {
    lead: 'Hechos que Dynatrace midió durante una prueba de concepto, agrupados por tema (id: etiqueta = valor):',
    ask: '¿Cuáles cinco de estos hechos importan más al equipo de operaciones del cliente? Para cada uno: qué muestra y por qué importa — relaciónelo con un segundo hecho cuando uno explica el otro — y luego el próximo paso en la plataforma Dynatrace. Escriba para un lector técnico, en positivo.',
    instruction: `Responda con como máximo ${FINDINGS_MAX} líneas y nada más. Cada línea tiene la forma "FACT=<id>[,<id>] | <qué muestra y por qué importa, una o dos frases> | <el próximo paso, una frase>". Cite un hecho, o dos cuando la frase los relaciona. Use solo los hechos listados; nunca escriba un número que no sea el valor de un hecho listado; el próximo paso no tiene número propio; sin títulos, sin markdown, sin saludo.`,
  },
};

/** The question and its instruction, in the deck's language: the facts grouped under their section (3.9.17). */
export function findingsPrompt(facts: readonly DeckFact[], locale: 'en' | 'pt-BR' | 'es'): FindingsPrompt {
  const q = QUESTION[locale];
  const groups = new Map<string, DeckFact[]>();
  for (const fact of facts) {
    const key = fact.section ?? '';
    groups.set(key, [...(groups.get(key) ?? []), fact]);
  }
  const lines = [...groups.entries()].flatMap(([section, items]) => [
    ...(section === '' ? [] : [`[${section}]`]),
    ...items.map((fact) => `${fact.id}: ${fact.label} = ${fact.value}`),
  ]);
  return { text: `${q.lead}\n${lines.join('\n')}\n\n${q.ask}`, instruction: q.instruction };
}

/** The numeric tokens of a text, normalised (separators dropped): "2,606" → "2606", "97.5%" → "975". */
export function numberTokens(text: string): string[] {
  return (text.match(/\d[\d.,]*/g) ?? []).map((token) => token.replace(/[.,]/g, '').replace(/^0+(?=\d)/, ''));
}

// 3.9.17: "FACT=" is optional — measured on the lab on 2026-12-15, the answer wrote "problems.1,rca.1 | …" without it.
const LINE = /^\s*(?:[-*•]\s*)?(?:\d+[.)]\s*)?(?:FACT\s*=\s*)?["'`]?([\w.-]+(?:\s*,\s*[\w.-]+)?)["'`]?\s*\|\s*([^|]+?)\s*(?:\|\s*(.+?)\s*)?$/i;

const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** 3.9.17: what the answer gave and why lines were left out, so the panel can say it (the owner saw two and could not tell why). */
export interface FindingsReport {
  findings: IntelligenceFinding[];
  /** Lines in the agreed form. */
  lines: number;
  /** Left out: citing a fact not listed, a number the app did not read, or a fact already used. */
  dropped: { unknownFact: number; number: number; repeated: number };
}

/**
 * The findings an answer yields: one per line of the agreed form, citing one or two facts of the list, with every number
 * of the sentence and of its next step among the numbers the app read (any fact's value or label); at most five, one per
 * first fact, each cut and redacted. Anything else in the answer is dropped — the AI is never a source — and counted.
 */
export function parseFindingsReport(answer: string, facts: readonly DeckFact[]): FindingsReport {
  const byId = new Map(facts.map((fact) => [fact.id.toLowerCase(), fact]));
  // 3.9.17: every number of the answer must be a number the app read — a value or label of any fact of the deck, the cited
  // one or another. Measured on the lab on 2026-12-15: of five lines, three related the cited fact to another fact's
  // figure ("412 with a root cause … 1.9 h with one"), and the stricter 3.9.14 rule (the cited fact's numbers only) left
  // them out — the owner's "only two lines". A number the app did not read still leaves its line out.
  const readNumbers = new Set(facts.flatMap((fact) => [...numberTokens(fact.value), ...numberTokens(fact.label)]));
  const out: IntelligenceFinding[] = [];
  const seen = new Set<string>();
  const dropped = { unknownFact: 0, number: 0, repeated: 0 };
  let lines = 0;
  for (const raw of stripControlChars(answer).split(/\r?\n/)) {
    const match = LINE.exec(raw);
    if (match === null) continue;
    lines += 1;
    const cited = (match[1] ?? '').split(',').map((id) => byId.get(id.trim().toLowerCase()));
    const [fact, second] = cited;
    if (fact === undefined || cited.some((entry) => entry === undefined)) {
      dropped.unknownFact += 1;
      continue;
    }
    if (seen.has(fact.id)) {
      dropped.repeated += 1;
      continue;
    }
    const text = clean((match[2] ?? '').replace(/[*_`#]/g, ''));
    const next = clean((match[3] ?? '').replace(/[*_`#]/g, ''));
    if (text === '') continue;
    if (![...numberTokens(text), ...numberTokens(next)].every((token) => readNumbers.has(token))) {
      dropped.number += 1;
      continue;
    }
    seen.add(fact.id);
    out.push({
      factId: fact.id,
      label: fact.label,
      value: fact.value,
      text: cut(text, FINDING_MAX_CHARS),
      ...(next === '' ? {} : { next: cut(next, NEXT_STEP_MAX_CHARS) }),
      ...(second === undefined || second.id === fact.id ? {} : { also: { factId: second.id, label: second.label, value: second.value } }),
    });
    if (out.length >= FINDINGS_MAX) break;
  }
  return { findings: out, lines, dropped };
}

/** The findings alone (see `parseFindingsReport`). */
export function parseFindings(answer: string, facts: readonly DeckFact[]): IntelligenceFinding[] {
  return parseFindingsReport(answer, facts).findings;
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
