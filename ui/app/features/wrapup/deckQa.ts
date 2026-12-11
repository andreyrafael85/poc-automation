import { BUDGET, type DeckSlide, type DeckSpec } from './spec';

/**
 * 3.9.14 (the TIP skill absorbed, item A9): the automatic QA of a deck, run over the specification both writers draw —
 * the same checks the skill's build runs on its PPTX (`TITLE_TOO_LONG`, `DENSE_SLIDE`, `NO_NOTES`, `NUMBER_WITHOUT_SOURCE`),
 * calibrated to this deck's own budgets: a title the budget cut (it ends in an ellipsis) or past its room, a slide with more
 * words than a listener reads while the SE speaks, a Tech Wrapup slide with no speaker notes, a screen with no "Why it
 * matters" (the business sentence), and an analysis figure with no source line. Only verification: nothing here changes a
 * slide. A Tech Wrapup number tile carries no query id (its model keeps rule 8), so the source check runs on the analysis
 * slides of the real-prints deck only.
 */

export type QaCode = 'TITLE_CUT' | 'TITLE_TOO_LONG' | 'DENSE_SLIDE' | 'NO_NOTES' | 'NO_WHY' | 'NUMBER_WITHOUT_SOURCE';

export interface QaFinding {
  /** 1-based slide number. */
  slide: number;
  title: string;
  code: QaCode;
  /** A figure the finding measured (characters, words, tiles), for the line the tab shows. */
  measure: number;
}

export const QA_LIMITS = {
  /** A Tech Wrapup slide title: the deck's own budget. A print-deck title has two lines (`PRINT_BUDGET.slideTitle`). */
  titleChars: BUDGET.title,
  printTitleChars: 120,
  /**
   * The words a section or capture slide may carry in its lists (findings, Assist, "why it matters"; the tiles, the table and
   * the bars left out). The deck's own budgets allow about 240 at the extreme; a usual slide of this deck carries 110–160.
   */
  words: 180,
} as const;

const words = (lines: readonly string[]): number => lines.reduce((sum, line) => sum + line.split(/\s+/).filter((word) => word !== '').length, 0);

const titleOf = (slide: DeckSlide): string | null => {
  switch (slide.kind) {
    case 'cover':
    case 'agenda':
    case 'executive':
    case 'divider':
    case 'section':
    case 'capture':
    case 'print':
    case 'analysis':
    case 'story':
    case 'methodology':
      return slide.title;
    default:
      return null;
  }
};

/** The findings of one deck, in slide order; an empty list is a deck with nothing to flag. */
export function deckQa(spec: DeckSpec): QaFinding[] {
  const out: QaFinding[] = [];
  spec.slides.forEach((slide, index) => {
    const number = index + 1;
    const title = titleOf(slide);
    const add = (code: QaCode, measure: number) => out.push({ slide: number, title: title ?? slide.kind, code, measure });
    if (title !== null) {
      const print = slide.kind === 'print' || slide.kind === 'analysis' || slide.kind === 'story' || slide.kind === 'methodology';
      const limit = print ? QA_LIMITS.printTitleChars : QA_LIMITS.titleChars;
      if (title.endsWith('…')) add('TITLE_CUT', title.length);
      else if (title.length > limit) add('TITLE_TOO_LONG', title.length);
    }
    if (slide.kind === 'section') {
      const count = words([...slide.findings, ...slide.assist]);
      if (count > QA_LIMITS.words) add('DENSE_SLIDE', count);
    }
    if (slide.kind === 'capture') {
      const count = words([...slide.stripFindings, ...slide.findings, ...(slide.under?.kind === 'findings' ? slide.under.lines : []), ...slide.assist, ...slide.value]);
      if (count > QA_LIMITS.words) add('DENSE_SLIDE', count);
    }
    if (slide.kind === 'print' && (slide.matters === undefined || slide.matters.text.trim() === '')) add('NO_WHY', 0);
    if (slide.kind === 'analysis') {
      if (slide.matters.trim() === '') add('NO_WHY', 0);
      const unsourced = slide.kpis.filter((kpi) => kpi.footer.trim() === '').length;
      if (unsourced > 0) add('NUMBER_WITHOUT_SOURCE', unsourced);
    }
    if (spec.notes !== undefined && slide.kind !== 'end') {
      const notes = spec.notes[index];
      if (notes === undefined || notes.blocks.every((block) => block.lines.length === 0)) add('NO_NOTES', 0);
    }
  });
  return out;
}
