import type { Translation } from '../../../../i18n/useTranslation';
import { stripControlChars } from '../../../../utils/sanitize';
import { TYPE } from '../../geometry';
import { decimal } from '../../../../utils/activeLocale';
import type { WrapupSection } from '../../deck';
import { mttrComparison, nsToHours, ratioText, type MttrDirection, type MttrPair } from '../../mttrPair';
import { agendaSlideFor, confidentialLine, coverSlideFor, endSlideFor, fit, sectionSlideFromSection, type CapturePin, type CoverInput, type DeckProfile, type DeckSlide, type DeckSpec } from '../../spec';
import { printText } from '../text';
import type { AnalysisContent, MethodologyContent, ShotSlot, StoryContent } from '../types';
import { PRINT_BUDGET } from './budget';
import { PrintDeckSlideView } from './PrintSlideViews';
import { renderPrintDeckSlide } from './pptxPrintSlides';
import {
  PRINT_IMAGE_BOX,
  PRINT_TYPE,
  TITLE_ROOM,
  analysisLayout,
  analysisTextRooms,
  chartHeadingWidth,
  clampFocus,
  dqlCardLayout,
  dqlPageLayout,
  fitParagraphs,
  fitSegments,
  fitToLines,
  gridLayout,
  keepTailInCell,
  METHOD_WEIGHTS,
  methodologyLayout,
  placePins,
  printLayout,
  printTextRooms,
  paragraphsHeight,
  scopeTileWidth,
  SHEET_MIN_ROWS,
  SHEET_TYPE,
  sheetLabelShare,
  sheetLayout,
  sheetRoom,
  storyLayout,
  textWidth,
  thumbFocus,
} from './printGeometry';
import { registerPrintSlideRenderers } from './renderers';
import type { AnalysisSlide, AnalysisVisual, FocusFraction, MethodologySlide, PrintImage, PrintSlide, StorySlide } from './slides';

// Every spec with a print slide comes from this module, so its renderers are registered before any
// such slide can be drawn — and they load with this (lazy) chunk, not with the shared deck writers (RT-3).
registerPrintSlideRenderers({ View: PrintDeckSlideView, pptx: renderPrintDeckSlide });

/**
 * The one specification of the real-prints deck (3.2.7, "Teste Deck Wrapup Print"), pure.
 *
 * `buildDeckSpec` does this for the Tech Wrapup; this does it for the deck of real Dynatrace
 * screens: which shots enter the deck in each profile, in which order and with which number,
 * which text each slide carries, cut to `PRINT_BUDGET` and redacted once (`printText`). The PPTX
 * writer and the preview only draw what it returns.
 *
 * Profiles (spec D12, §5.7, §7.3):
 * - SE: every shot with a print is kept, approved or not (the footer says "SE interno"); since
 *   3.3.2 an unapproved print's caption starts with "Not approved for the customer" (§17-g).
 * - Customer: a print is kept only when approved (hash-bound) and its screen identity is verified
 *   or confirmed by the SE. A shot whose print is not kept keeps its reading as one "Prova por DQL"
 *   slide (`dql-only`): the customer-safe analysis, with every screen-sourced value filtered out
 *   again here, and no pixels anywhere — no print, no lupa, no story thumbnail.
 *
 * Decided here (the spec leaves it open): a shot with no print at all enters neither profile, so the
 * SE deck is never smaller than the customer's. Numbers `01..N` run over the shots that enter, after
 * the cut to `PRINT_BUDGET.pairs`; `planPrintDeck` is exported so cross-link refs can follow them.
 */

export interface PrintDeckLabels {
  agendaTitle: string;
  whatLabel: string;
  whyLabel: string;
  pinsLabel: string;
  zoomLabel: string;
  findingsLabel: string;
  /** 3.9.8: "Technical sheet"; without it the sheet is left out (labels built before 3.9.8). */
  sheetLabel?: string;
  mattersLabel: string;
  recoLabel: string;
  dqlLabel: string;
  chainLabel: string;
  printTitle: (n: string, title: string) => string;
  analysisTitle: (n: string, title: string) => string;
  dqlOnlyTitle: (n: string, title: string) => string;
  storyAgenda: string;
  methodologyAgenda: string;
  dqlPageTitle: (page: number, pages: number) => string;
  /** "Full text: appendix Q03" (`prt.deck.dqlMore`); without it an analysis slide names no appendix card. */
  dqlMore?: (ref: string) => string;
  /** "Abridged text: appendix Q03" (`prt.deck.dqlMoreCut`), for a query longer than the appendix pages left could print. */
  dqlMoreCut?: (ref: string) => string;
  /** "→ 02" on a story card (`prt.deck.storyRef`); without it the arrow and the number alone. */
  storyRef?: (n: string) => string;
  /** "Prova por DQL" in the thumbnail box of a story card with no print in this deck (`prt.deck.storyNoPrint`); without it the box stays empty. */
  storyNoPrint?: string;
  /** "past the goal ▶" (`prt.an.viz.overGoal`), added to a ruler reading past "poor" (its verdict is bad, or it is off the scale). */
  overGoal?: string;
  /**
   * "Not approved for the customer" (`prt.deck.notApproved`, 3.3.2, §17-g): leads the caption of a
   * print the SE deck keeps without the SE's approval. The SE deck never blocks on approval — it says
   * so on the slide itself, so an internal deck shown by mistake still tells the truth.
   */
  notApproved?: string;
  /** 3.9.14 (the TIP skill, items A1, A3, A4, A6): the words of the summary, scoreboard and findings slides. Without them those slides are left out. */
  story?: PrintStoryLabels;
}

/** The words of the deck's story slides (3.9.14), from the dictionary (`prt.brief.*`, `prt.deck.agenda.*`). */
export interface PrintStoryLabels {
  briefAgenda: string;
  objectivesAgenda: string;
  findingsAgenda: string;
  /** The action title of the summary: with the criteria and the incident, with one of them, or neither. */
  briefTitle: (parts: { met?: string; total?: string; id?: string }) => string;
  briefSubtitle: string;
  briefMessages: string;
  briefAsk: string;
  briefAskLabel: string;
  kCriteria: string;
  kIncident: string;
  kRoot: string;
  kScreens: string;
  kBuilt: string;
  kMttrWith: string;
  kMttrWithout: string;
  mttrBars: string;
  mttrWith: string;
  mttrWithout: string;
  /** "Problems with a named root cause closed {x}× faster" / "… {x}× slower" / the counts alone. */
  mttrLine: (comparison: { faster: MttrDirection; x: string } | null, counts: { named: string; every: string }) => string;
  assistLabel: string;
  findingsLabel: string;
}

/** 3.9.14: what the summary and the scoreboard read beyond the screens — the plan's criteria, the time to close, the incident. */
export interface PrintDeckExtras {
  criteria?: { met: number; total: number } | null;
  /** The scoreboard: the Tech Wrapup's objectives section, built by the tab from the same criteria (`objectivesSection`). */
  objectives?: WrapupSection | null;
  mttr?: MttrPair | null;
  /** The plan's incident: its minutes only once it closed (an open incident has no end to count to). */
  incident?: { displayId: string; rootName: string | null; minutes: number | null } | null;
  /** How many items the PoC Builder's register holds (the register, never the screens; `useDeckExtras`). */
  built?: number | null;
  /** The findings Dynatrace Intelligence wrote over the deck's facts, the ones the SE ticked (`findingsSection`). */
  findings?: WrapupSection | null;
}

export interface PrintDeckShot {
  slot: Pick<ShotSlot, 'id' | 'kind' | 'order'>;
  /** Translated; tenant text not yet redacted. */
  title: string;
  headline: string;
  /**
   * 3.9.14 (the TIP skill, item A2): the action title built from the facts this screen's evidence read (`actionTitleFor`);
   * the slide takes it as its title and the screen's name moves to the green line. Null keeps the title of before.
   */
  actionTitle?: string | null;
  what: string;
  why: string;
  /** 3.9.5: why the screen matters to the business, one sentence (`prt.biz.<kind>`), translated. */
  matters?: string;
  print: {
    /** Baked: masks burned in, never the master. */
    image: PrintImage;
    /** Fractions of the image, legend order. */
    pins: CapturePin[];
    /** Same order as `pins`: "Name: what it shows — value (source)". */
    legend: string[];
    /** 3.5.5: what a pin not found on the screen would have said: unnumbered lines under the legend. */
    notes?: string[];
    focus: FocusFraction | null;
    lupaOn: boolean;
    /** 3.9.8: the SE placed or edited the pins (the slide never drops one of those to make room). */
    edited?: boolean;
    caption: string;
    /** "Real Dynatrace screen: {title}" (`prt.deck.alt`). */
    alt: string;
    /** Approved for the customer, the approval still bound to the image, masks and focus. */
    approved: boolean;
    /** The screen identity is `anchor` or `se-confirmed`. */
    identityOk: boolean;
  } | null;
  analysis: AnalysisContent | null;
  /** The same analysis minus screen-sourced values and zoom/thumb (D12). */
  analysisCustomerSafe: AnalysisContent | null;
}

export interface PrintDeckBuildInput {
  profile: DeckProfile;
  identity: CoverInput;
  /**
   * The cover's provenance line without the tenant (`tw.generatedAt`), for the Customer profile:
   * its methodology names the environment only as the customer's Dynatrace environment, and a
   * tenant id is the first label of the tenant's address (3.2.7 review PS-7). The SE keeps
   * `identity.generatedAtLabel`, tenant included.
   */
  customerGeneratedAtLabel: string;
  coverTitle: string;
  seLabel: string;
  watermark: string;
  shots: readonly PrintDeckShot[];
  story: StoryContent | null;
  methodology: MethodologyContent | null;
  labels: PrintDeckLabels;
  /**
   * 3.5.5 (owner's review: "slides 18 a 20 não vejo necessidade de manter"): the methodology page and the DQL appendix
   * are an option, off by default — "Incluir apêndice técnico". Without them an analysis slide names no appendix card
   * (its DQL lines and the print's caption still say where every number came from).
   */
  includeAppendix?: boolean;
  /** 3.9.14: the summary, the scoreboard and the findings; each slide enters only when its facts were read and `labels.story` is given. */
  extras?: PrintDeckExtras;
}

/** Every label of the deck from the dictionary, for the tab (`prt.deck.*`, `prt.meth.dqlPage`, `prt.an.viz.overGoal`). */
export function printDeckLabels(t: Translation['t']): PrintDeckLabels {
  return {
    agendaTitle: t('prt.deck.agenda'),
    whatLabel: t('prt.deck.what'),
    whyLabel: t('prt.deck.why'),
    pinsLabel: t('prt.deck.pins'),
    zoomLabel: t('prt.deck.zoom'),
    findingsLabel: t('prt.deck.findings'),
    sheetLabel: t('prt.deck.sheet'),
    mattersLabel: t('prt.deck.matters'),
    recoLabel: t('prt.deck.reco'),
    dqlLabel: t('prt.deck.dql'),
    chainLabel: t('prt.deck.chain'),
    printTitle: (n, title) => t('prt.deck.printTitle', { n, title }),
    analysisTitle: (n, title) => t('prt.deck.analysisTitle', { n, title }),
    dqlOnlyTitle: (n, title) => t('prt.deck.dqlOnlyTitle', { n, title }),
    storyAgenda: t('prt.deck.agenda.story'),
    methodologyAgenda: t('prt.deck.agenda.method'),
    dqlPageTitle: (page, pages) => t('prt.meth.dqlPage', { page: String(page), pages: String(pages) }),
    dqlMore: (ref) => t('prt.deck.dqlMore', { ref }),
    dqlMoreCut: (ref) => t('prt.deck.dqlMoreCut', { ref }),
    storyRef: (n) => t('prt.deck.storyRef', { n }),
    storyNoPrint: t('prt.deck.storyNoPrint'),
    notApproved: t('prt.deck.notApproved'),
    overGoal: t('prt.an.viz.overGoal'),
    story: {
      briefAgenda: t('prt.deck.agenda.brief'),
      objectivesAgenda: t('prt.deck.agenda.objectives'),
      findingsAgenda: t('prt.deck.agenda.findings'),
      briefTitle: (parts) =>
        parts.met !== undefined && parts.id !== undefined
          ? t('prt.brief.act.both', { met: parts.met, total: parts.total ?? '', id: parts.id })
          : parts.met !== undefined
            ? t('prt.brief.act.criteria', { met: parts.met, total: parts.total ?? '' })
            : parts.id !== undefined
              ? t('prt.brief.act.incident', { id: parts.id })
              : t('prt.brief.act.none'),
      briefSubtitle: t('prt.brief.subtitle'),
      briefMessages: t('prt.brief.messages'),
      briefAsk: t('prt.brief.ask'),
      briefAskLabel: t('prt.brief.askLabel'),
      kCriteria: t('prt.brief.k.criteria'),
      kIncident: t('prt.brief.k.incident'),
      kRoot: t('prt.brief.k.root'),
      kScreens: t('prt.brief.k.screens'),
      kBuilt: t('prt.brief.k.built'),
      kMttrWith: t('prt.brief.k.mttrWith'),
      kMttrWithout: t('prt.brief.k.mttrWithout'),
      mttrBars: t('prt.brief.mttrBars'),
      mttrWith: t('prt.brief.mttrWith'),
      mttrWithout: t('prt.brief.mttrWithout'),
      mttrLine: (comparison, counts) =>
        comparison === null
          ? t('prt.brief.mttr.counts', counts)
          : t(comparison.faster === 'rca' ? 'prt.brief.mttr.faster' : comparison.faster === 'same' ? 'prt.brief.mttr.same' : 'prt.brief.mttr.slower', { x: comparison.x, ...counts }),
      assistLabel: t('prt.brief.askLabel'),
      findingsLabel: t('prt.brief.messages'),
    },
  };
}

/** The deck's cover title: "TIP - {customer} - Tech Wrapup · Real screens", or the generic one without a customer. */
export function printDeckCoverTitle(t: Translation['t'], customer: string): string {
  const name = customer.trim();
  return name === '' ? t('prt.deck.coverTitleNoCustomer') : t('prt.deck.coverTitle', { customer: name });
}

// ------------------------------------------------------------------ which shots, in which order

type ShotPrint = NonNullable<PrintDeckShot['print']>;

/** Whether a print's pixels may enter the deck of this profile (D12). */
export function isPrintKept(print: ShotPrint, profile: DeckProfile): boolean {
  return profile === 'se' || (print.approved && print.identityOk);
}

export interface PlannedShot {
  shot: PrintDeckShot;
  /** '01'..'NN' over the shots that enter. */
  number: string;
  /** with-print: a print slide (then its analysis, if any); dql-only: the customer's "Prova por DQL" slide. */
  mode: 'with-print' | 'dql-only';
}

/** The shots that enter the deck of a profile, in slot order, cut to `PRINT_BUDGET.pairs` and numbered. */
export function planPrintDeck(shots: readonly PrintDeckShot[], profile: DeckProfile): PlannedShot[] {
  const entering = [...shots]
    .sort((a, b) => a.slot.order - b.slot.order)
    .flatMap((shot): Omit<PlannedShot, 'number'>[] => {
      if (shot.print === null) return [];
      if (isPrintKept(shot.print, profile)) return [{ shot, mode: 'with-print' }];
      if (profile === 'customer' && (shot.analysisCustomerSafe ?? shot.analysis) !== null) return [{ shot, mode: 'dql-only' }];
      return [];
    })
    .slice(0, PRINT_BUDGET.pairs);
  return entering.map((entry, index) => ({ ...entry, number: String(index + 1).padStart(2, '0') }));
}

/** The deck number of every shot that enters, by slot id (the cross-link refs and the story's "→ 02"). */
export function printDeckNumbers(shots: readonly PrintDeckShot[], profile: DeckProfile): ReadonlyMap<string, string> {
  return new Map(planPrintDeck(shots, profile).map((entry) => [entry.shot.slot.id, entry.number]));
}

/**
 * The customer-safe cut of an analysis (D12), applied mechanically: no KPI and no finding that
 * rests on a value read from the screen.
 */
export function customerSafeAnalysis(content: AnalysisContent): AnalysisContent {
  // The technical sheet (3.9.8) passes whole: its lines read only the evidence pack (DQL, Dynatrace Intelligence, RUM),
  // never a value read off the screen, and a service's capture-time lines name their window, not the picture.
  return {
    ...content,
    kpis: content.kpis.filter((kpi) => kpi.value.source !== 'screen'),
    findings: content.findings.filter((finding) => finding.facts.every((fact) => fact.source !== 'screen')),
  };
}

/** The reading an entry's analysis slide prints: for a "Prova por DQL" slide, the customer-safe cut. */
function slideContentOf(entry: PlannedShot): AnalysisContent | null {
  const { shot } = entry;
  const source = entry.mode === 'dql-only' ? (shot.analysisCustomerSafe ?? shot.analysis) : shot.analysis;
  if (source === null) return null;
  return entry.mode === 'dql-only' ? customerSafeAnalysis(source) : source;
}

/**
 * The queries the deck of a profile cites, in the order its reader meets them: each analysis
 * slide's own query (its DQL appendix card, Q01…), then the queries behind the numbers its tiles
 * and findings print. The methodology lists these first (3.2.7 final review D3), so a query the
 * appendix prints is never one its table leaves out.
 */
export function citedQueryIds(shots: readonly PrintDeckShot[], profile: DeckProfile): string[] {
  const contents = planPrintDeck(shots, profile)
    .map(slideContentOf)
    .filter((content): content is AnalysisContent => content !== null);
  const ids: string[] = [];
  const add = (id: string) => {
    if (id !== 'screen' && !ids.includes(id)) ids.push(id);
  };
  for (const content of contents) if (content.dqlSource !== null && content.dql !== null && content.dql.trim() !== '') add(content.dqlSource.id);
  for (const content of contents) {
    for (const kpi of content.kpis.slice(0, PRINT_BUDGET.kpis)) add(kpi.value.queryId);
    for (const finding of content.findings.slice(0, PRINT_BUDGET.findings)) for (const fact of finding.facts) add(fact.queryId);
  }
  return ids;
}

// ------------------------------------------------------------------ text

/**
 * A query, hard-wrapped at `width` characters: continuation lines are indented by two spaces and no
 * character is dropped, so the printed lines put back together are the executed text. Control
 * characters go; a tab becomes two spaces; blank lines at either end are trimmed.
 */
export function wrapDql(text: string, width: number): string[] {
  const out: string[] = [];
  const step = Math.max(1, width - 2);
  for (const raw of stripControlChars(text).replace(/\r\n?/g, '\n').replace(/\t/g, '  ').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (line.length <= width) {
      out.push(line);
      continue;
    }
    out.push(line.slice(0, width));
    for (let at = width; at < line.length; at += step) out.push(`  ${line.slice(at, at + step)}`);
  }
  while (out.length > 0 && (out[0] ?? '').trim() === '') out.shift();
  while (out.length > 0 && (out[out.length - 1] ?? '').trim() === '') out.pop();
  return out;
}

/** At most `max` lines; a cut ends its last line in an ellipsis. */
function capLines(lines: readonly string[], max: number, width: number): string[] {
  if (lines.length <= max) return [...lines];
  const kept = lines.slice(0, max);
  const last = kept[max - 1] ?? '';
  kept[max - 1] = `${last.slice(0, width - 1)}…`;
  return kept;
}

/** App-authored text (a label, a time, a window line): control characters dropped, cut. */
const plain = (text: string, max: number) => fit(stripControlChars(text), max);

// The boxes the measured texts are fitted to (3.2.7 review UX-M1): a character budget cut titles,
// findings and recommendations short while their boxes still had lines free.
const ANALYSIS_LAYOUT = analysisLayout({ kpis: 4, hasDql: true });
const ANALYSIS_ROOMS = analysisTextRooms(ANALYSIS_LAYOUT);
const PRINT_ROOMS = printTextRooms(printLayout({ pins: 0, zoom: false }));
const CARD_HEADING = dqlCardLayout(dqlPageLayout().cards[0] ?? { x: 0, y: 0, w: 0, h: 0 }).heading;
const SCREEN_CELL_W = gridLayout(methodologyLayout().prints, METHOD_WEIGHTS.prints, 1).cells[0]?.[0]?.w ?? 0;

/** A slide title on the two lines of the title placeholder: "05 · Leitura analítica — {title}" keeps its entity. */
const slideTitle = (text: string) => fitToLines(fit(text, PRINT_BUDGET.slideTitle), TITLE_ROOM.width, TITLE_ROOM.size, TITLE_ROOM.lines);

/** One text in its box: whole when it fits, else cut to the lines the box holds. */
const inBox = (text: string, room: Parameters<typeof fitParagraphs>[1]) => (text === '' ? '' : (fitParagraphs([text], room)[0] ?? ''));

/** The chart of an analysis slide, cut to its budget, every tenant label redacted. */
function visualFor(visual: AnalysisVisual | null, profile: DeckProfile, overGoal: string | undefined): AnalysisVisual | null {
  if (visual === null) return null;
  // One line of 12 pt: a heading too long for it drops its window ("· 120 min observados na tela até 11:50 UTC") before it is cut.
  const title = fitSegments(printText(visual.title, PRINT_BUDGET.slideTitle, profile), chartHeadingWidth(ANALYSIS_LAYOUT), TYPE.blockHead);
  switch (visual.kind) {
    case 'columns': {
      const points = visual.points.slice(0, PRINT_BUDGET.columns);
      const last = Math.max(0, points.length - 1);
      const band =
        visual.band === null || Math.min(visual.band.from, visual.band.to) > last
          ? null
          : { from: Math.max(0, visual.band.from), to: Math.min(last, visual.band.to), label: printText(visual.band.label, 40, profile) };
      return {
        kind: 'columns',
        title,
        unit: plain(visual.unit, 20),
        points: points.map((point) => ({ label: plain(point.label, 12), value: point.value, highlight: point.highlight })),
        band,
        markers: visual.markers.filter((marker) => marker.at >= 0 && marker.at <= last).map((marker) => ({ at: marker.at, label: printText(marker.label, 40, profile) })),
        maxLabel: plain(visual.maxLabel, 20),
      };
    }
    case 'bars':
      return {
        kind: 'bars',
        title,
        items: visual.items.slice(0, PRINT_BUDGET.bars).map((item) => ({
          label: printText(item.label, PRINT_BUDGET.barLabel, profile),
          value: item.value,
          display: plain(item.display, 16),
          highlight: item.highlight,
        })),
      };
    case 'table': {
      const cols = Math.min(visual.headers.length, PRINT_BUDGET.tableCols);
      return {
        kind: 'table',
        title,
        headers: visual.headers.slice(0, cols).map((cell) => plain(cell, PRINT_BUDGET.tableCell)),
        rows: visual.rows.slice(0, PRINT_BUDGET.tableRows).map((row) => row.slice(0, cols).map((cell) => printText(cell, PRINT_BUDGET.tableCell, profile))),
      };
    }
    case 'ruler':
      return {
        kind: 'ruler',
        title,
        items: visual.items.slice(0, 4).map((item) => {
          // Past "poor" (spec §5.5): the reading is in the poor zone, or off the scale at its right end.
          const past = item.verdict === 'bad' || item.position >= 1;
          const over = past && overGoal !== undefined && overGoal !== '' && !item.display.includes(overGoal);
          return {
            label: printText(item.label, PRINT_BUDGET.barLabel, profile),
            display: plain(over ? `${item.display} · ${overGoal}` : item.display, 40),
            position: Math.max(0, Math.min(1, item.position)),
            verdict: item.verdict,
          };
        }),
      };
    case 'capacity':
      return {
        kind: 'capacity',
        title,
        rows: visual.rows.slice(0, 4).map((row) => ({ ...row, label: printText(row.label, PRINT_BUDGET.barLabel, profile), display: printText(row.display, 60, profile) })),
      };
  }
}

// ------------------------------------------------------------------ slides

function printSlideFor(entry: PlannedShot, print: ShotPrint, profile: DeckProfile, labels: PrintDeckLabels): PrintSlide {
  const { shot, number } = entry;
  const focus = print.focus === null ? null : clampFocus(print.focus);
  const zoomOn = print.lupaOn && focus !== null;
  const lines = print.pins.map((pin, index) => printText(print.legend[index] ?? pin.label, PRINT_BUDGET.pinLabel, profile));
  const sentence = shot.matters === undefined ? '' : printText(shot.matters, PRINT_BUDGET.matters, profile);
  const mattersFits = (rows: number) => {
    const room = printLayout({ pins: rows, zoom: zoomOn }).matters;
    return room !== null && sentence !== '' && !sentence.endsWith('…') && fitToLines(sentence, room.text.w, PRINT_TYPE.matters, room.lines) === sentence;
  };
  let max: number = zoomOn ? PRINT_BUDGET.pinsWithZoom : PRINT_BUDGET.pins;
  // 3.9.8 (the owner: the "Why it matters" text on every screen slide): computed pins give way to it — the most telling
  // ones stay (they come in the layout's draw order); the SE's own pins are never dropped behind their back.
  if (print.edited !== true && sentence !== '') {
    const wanted = Math.min(max, print.pins.length);
    let rows = wanted;
    while (rows > 1 && !mattersFits(rows + Math.min((print.notes ?? []).length, Math.max(0, max - rows)))) rows -= 1;
    if (mattersFits(rows)) max = rows;
  }
  // The overlap guard runs here, once, so both writers draw the same pins; a dropped pin takes its legend line with it.
  const placed = placePins(print.pins.slice(0, max), PRINT_IMAGE_BOX);
  const legend = placed.kept.map((index) => lines[index] ?? '');
  // The legend has six rows (four with the lupa): the unnumbered notes take the rows the pins left.
  const notes = (print.notes ?? []).slice(0, Math.max(0, max - legend.length)).map((line) => printText(line, PRINT_BUDGET.pinLabel, profile));
  const title = printText(shot.title, PRINT_BUDGET.title, profile);
  // 3.9.5: the business sentence, whole, where the legend leaves room for it; never cut.
  const matters = mattersFits(legend.length + notes.length) ? { label: labels.mattersLabel, text: sentence } : null;
  // 3.9.14 (item A2): an action title built from facts takes the title; the screen's name goes to the green line. A title
  // the two lines of the placeholder cannot hold whole keeps the neutral one (a cut sentence states nothing).
  const action = shot.actionTitle == null || shot.actionTitle.trim() === '' ? null : printText(shot.actionTitle, PRINT_BUDGET.slideTitle, profile);
  const actionLine = action === null ? null : labels.printTitle(number, action);
  const actionFits = actionLine !== null && !actionLine.endsWith('…') && slideTitle(actionLine) === actionLine;
  return {
    kind: 'print',
    id: shot.slot.id,
    shotKind: shot.slot.kind,
    number,
    title: actionFits ? actionLine : slideTitle(labels.printTitle(number, title)),
    headline: printText(actionFits ? title : shot.headline, PRINT_BUDGET.headline, profile),
    whatLabel: labels.whatLabel,
    what: inBox(printText(shot.what, PRINT_BUDGET.what, profile), PRINT_ROOMS.what),
    whyLabel: labels.whyLabel,
    why: inBox(printText(shot.why, PRINT_BUDGET.why, profile), PRINT_ROOMS.why),
    pinsLabel: labels.pinsLabel,
    pins: placed.pins.map((pin, index) => ({ n: pin.n, x: pin.x, y: pin.y, label: legend[index] ?? '' })),
    legend,
    notes,
    image: print.image,
    alt: printText(print.alt, PRINT_BUDGET.alt, profile),
    zoom: zoomOn && focus !== null ? { label: labels.zoomLabel, focus } : null,
    caption: unapprovedCaption(wholeFacts(printText(print.caption, 4 * PRINT_BUDGET.caption, profile), PRINT_BUDGET.caption), profile === 'se' && !print.approved ? labels.notApproved : undefined),
    ...(matters === null ? {} : { matters }),
  };
}

/**
 * The technical sheet in the room the findings leave (3.9.8): as many of its lines as fit (`sheetRoom`), each one line —
 * the label in its column, the value cut at a word boundary to its own. Redacted like every other text (`printText`).
 */
function sheetFor(content: AnalysisContent, findings: readonly string[], profile: DeckProfile, labels: PrintDeckLabels): Pick<AnalysisSlide, 'sheet' | 'sheetLabel' | 'sheetLabelShare'> {
  const rows = content.sheet ?? [];
  if (labels.sheetLabel === undefined || rows.length < SHEET_MIN_ROWS) return {};
  const room = sheetRoom(ANALYSIS_LAYOUT.findings, paragraphsHeight(findings, ANALYSIS_ROOMS.findings));
  const shown = rows.slice(0, room);
  if (shown.length < SHEET_MIN_ROWS) return {};
  const texts = shown.map((row) => ({ label: printText(row.label, 120, profile), value: printText(row.value, 120, profile) }));
  const share = sheetLabelShare(ANALYSIS_LAYOUT.findings, texts.map((row) => row.label));
  const cells = sheetLayout(ANALYSIS_LAYOUT.findings, shown.length, share).rows[0];
  if (cells === undefined) return {};
  const line = (text: string, width: number) => fitToLines(text, width, SHEET_TYPE.row, 1);
  return {
    sheetLabel: labels.sheetLabel,
    sheetLabelShare: share,
    sheet: texts.map((row) => ({ label: line(row.label, cells.label.w), value: line(row.value, cells.value.w) })),
  };
}

function analysisSlideFor(entry: PlannedShot, content: AnalysisContent, profile: DeckProfile, labels: PrintDeckLabels): AnalysisSlide {
  const { shot, number, mode } = entry;
  const title = printText(shot.title, PRINT_BUDGET.title, profile);
  const findings = fitParagraphs(
    content.findings.slice(0, PRINT_BUDGET.findings).map((finding) => printText(finding.text, PRINT_BUDGET.findingMax, profile)),
    ANALYSIS_ROOMS.findings,
  );
  return {
    kind: 'analysis',
    id: shot.slot.id,
    number,
    title: slideTitle(mode === 'dql-only' ? labels.dqlOnlyTitle(number, title) : labels.analysisTitle(number, title)),
    variant: mode,
    kpis: content.kpis.slice(0, PRINT_BUDGET.kpis).map((kpi) => ({
      label: printText(kpi.label, PRINT_BUDGET.kpiLabel, profile),
      value: printText(kpi.value.display, PRINT_BUDGET.kpiValue, profile),
      ...(kpi.status === undefined ? {} : { status: kpi.status }),
      source: kpi.value.source,
      footer: printText(kpi.footer, PRINT_BUDGET.kpiFooter, profile),
    })),
    visual: visualFor(content.visual, profile, labels.overGoal),
    dqlLabel: labels.dqlLabel,
    dql: content.dql === null ? [] : wrapDql(content.dql, PRINT_BUDGET.dqlLineChars).slice(0, PRINT_BUDGET.dqlLines),
    dqlMore: null,
    findingsLabel: labels.findingsLabel,
    findings,
    ...sheetFor(content, findings, profile, labels),
    mattersLabel: labels.mattersLabel,
    matters: inBox(printText(content.matters, PRINT_BUDGET.matters, profile), ANALYSIS_ROOMS.matters),
    recoLabel: labels.recoLabel,
    reco: fitParagraphs(
      content.reco.slice(0, PRINT_BUDGET.reco).map((line) => printText(line, PRINT_BUDGET.recoLine, profile)),
      ANALYSIS_ROOMS.reco,
    ),
  };
}

/** The story, when it has ≥ 3 steps and ≥ 2 thumbnails from prints this profile keeps. */
function storySlideFor(story: StoryContent | null, planned: readonly PlannedShot[], profile: DeckProfile, labels: PrintDeckLabels): StorySlide | null {
  if (story === null) return null;
  const byShot = new Map(planned.map((entry) => [entry.shot.slot.id, entry]));
  const shown = story.steps.slice(0, PRINT_BUDGET.storySteps);
  // The thumbnail box of a card at this step count: a thumbnail shows its print's focus grown to it.
  const box = storyLayout(shown.length).cards[0]?.thumb;
  const aspect = box === undefined || box.h <= 0 ? 0 : box.w / box.h;
  const steps = shown.map((step) => {
    const entry = step.shotId === null ? undefined : byShot.get(step.shotId);
    // A thumbnail only from a print whose pixels are in this deck: never from a dql-only shot.
    const print = entry?.mode === 'with-print' ? entry.shot.print : null;
    return {
      label: plain(step.label, 32),
      time: step.time === null ? null : plain(step.time, 32),
      text: printText(step.text, PRINT_BUDGET.storyText, profile),
      ref: entry === undefined ? null : (labels.storyRef?.(entry.number) ?? `→ ${entry.number}`),
      thumb: print === null ? null : { image: print.image, focus: thumbFocus(print.focus, print.image, aspect) },
      noPrint: print === null ? (labels.storyNoPrint ?? null) : null,
    };
  });
  if (steps.length < 3 || steps.filter((step) => step.thumb !== null).length < 2) return null;
  return {
    kind: 'story',
    title: printText(story.title, PRINT_BUDGET.title, profile),
    subtitle: printText(story.subtitle, 160, profile),
    steps,
    chainLabel: labels.chainLabel,
    chain: printText(story.chain, PRINT_BUDGET.chain, profile),
    caveat: printText(story.caveat, PRINT_BUDGET.caveat, profile),
  };
}

function methodologySummary(content: MethodologyContent, profile: DeckProfile): MethodologySlide {
  const cell = (text: string) => printText(text, PRINT_BUDGET.methodCell, profile);
  return {
    kind: 'methodology',
    part: 'summary',
    title: printText(content.title, PRINT_BUDGET.title, profile),
    // A scope tile holds two lines of its value ("17 executadas entre 11:58 UTC e 12:00 UTC") and one of its label.
    scope: content.scope.slice(0, 4).map((item) => ({
      label: fitToLines(cell(item.label), scopeTileWidth(), PRINT_TYPE.scopeLabel, 1),
      value: fitToLines(cell(item.value), scopeTileWidth(), PRINT_TYPE.scopeValue, 2),
    })),
    printsTitle: plain(content.printsTitle, PRINT_BUDGET.title),
    printHeaders: content.printHeaders.slice(0, 5).map((header) => plain(header, PRINT_BUDGET.methodCell)),
    // The screen column keeps the entity a row is about when its title is too long for it.
    prints: content.prints.slice(0, PRINT_BUDGET.methodRows).map((row) => row.slice(0, 5).map((text, column) => (column === 0 ? keepTailInCell(cell(text), SCREEN_CELL_W) : cell(text)))),
    queriesTitle: plain(content.queriesTitle, PRINT_BUDGET.title),
    queryHeaders: content.queryHeaders.slice(0, 4).map((header) => plain(header, PRINT_BUDGET.methodCell)),
    queries: content.queries.slice(0, PRINT_BUDGET.methodRows).map((row) => row.slice(0, 4).map(cell)),
    gapsTitle: plain(content.gapsTitle, PRINT_BUDGET.title),
    gaps: content.gaps.slice(0, PRINT_BUDGET.gaps).map((line) => printText(line, PRINT_BUDGET.gapLine, profile)),
    note: printText(content.note, 260, profile),
  };
}

const CARDS_PER_PAGE = 4;

interface AppendixSource {
  slide: AnalysisSlide;
  dql: string;
  heading: string;
  windowLine: string;
}

/**
 * The DQL appendix: one card per distinct query printed on an analysis slide, refs `Q01..` in slide
 * order, four per page, at most three pages (the budget's). A query over 18 lines takes as many card
 * slots as its length needs, while the pages have them; one cut short there says so on its slide
 * ("Texto resumido", never "Texto completo" — 3.2.7 review UX-M1), and one that does not fit in the
 * pages left gets no card, and its slide names none.
 */
function appendixFor(sources: readonly AppendixSource[], labels: PrintDeckLabels): MethodologySlide[] {
  const slots = PRINT_BUDGET.dqlPages * CARDS_PER_PAGE;
  const cards: Extract<MethodologySlide, { part: 'dql' }>['cards'] = [];
  const refs = new Map<string, { ref: string; whole: boolean }>();
  const more = (ref: string, whole: boolean) => (whole ? labels.dqlMore?.(ref) : (labels.dqlMoreCut ?? labels.dqlMore)?.(ref)) ?? null;
  for (const source of sources) {
    const known = refs.get(source.dql);
    if (known !== undefined) {
      source.slide.dqlMore = more(known.ref, known.whole) ?? source.slide.dqlMore;
      continue;
    }
    if (cards.length >= slots) continue;
    const ref = `Q${String(refs.size + 1).padStart(2, '0')}`;
    const lines = wrapDql(source.dql, PRINT_BUDGET.dqlCardChars);
    const per = PRINT_BUDGET.dqlCardLines;
    const needed = Math.max(1, Math.ceil(lines.length / per));
    const taken = Math.min(needed, slots - cards.length);
    for (let part = 0; part < taken; part += 1) {
      // The last card a query gets holds the rest of it, capped (with an ellipsis) when the pages ran out.
      const chunk = part === taken - 1 ? lines.slice(part * per) : lines.slice(part * per, (part + 1) * per);
      cards.push({ ref, heading: source.heading, windowLine: source.windowLine, lines: capLines(chunk, per, PRINT_BUDGET.dqlCardChars) });
    }
    const whole = taken === needed;
    refs.set(source.dql, { ref, whole });
    source.slide.dqlMore = more(ref, whole) ?? source.slide.dqlMore;
  }
  const pages = Math.ceil(cards.length / CARDS_PER_PAGE);
  return Array.from({ length: pages }, (_, page) => ({
    kind: 'methodology',
    part: 'dql',
    title: fit(labels.dqlPageTitle(page + 1, pages), PRINT_BUDGET.title),
    cards: cards.slice(page * CARDS_PER_PAGE, (page + 1) * CARDS_PER_PAGE),
  }));
}

/**
 * 3.9.8 (the review before the release): a caption is a row of facts joined by " · " (the app, when it was captured, who
 * confirmed it, the link's check, the time zone). Over its budget it loses whole facts from its end — it used to be cut in
 * the middle of one ("… faça a verificação de…"). A single fact longer than the budget is still cut.
 */
export function wholeFacts(caption: string, max: number): string {
  if (caption.length <= max) return caption;
  const facts = caption.split(' · ');
  while (facts.length > 1 && facts.join(' · ').length > max) facts.pop();
  return fit(facts.join(' · '), max);
}

/** A caption led by the SE deck's "not approved" mark, kept to the caption budget. */
export function unapprovedCaption(caption: string, mark: string | undefined): string {
  if (mark === undefined || mark.trim() === '') return caption;
  return wholeFacts(caption === '' ? mark : `${mark} · ${caption}`, PRINT_BUDGET.caption);
}

// ------------------------------------------------------------------ 3.9.14: the story slides (the TIP skill absorbed)

/**
 * "In short" — the answer first (item A1): the criteria met, the incident with its cause and time, the screens and what the
 * PoC built as number tiles; the three messages (the action titles of the first screens) as the findings; the time to
 * close with × without a root cause as the bars (item A3); the ask as the Assist line. Every number is one the deck already
 * read; a fact not read leaves its tile out. Null when nothing beyond the screens was read.
 */
function briefSlideFor(planned: readonly PlannedShot[], extras: PrintDeckExtras, words: PrintStoryLabels, profile: DeckProfile): DeckSlide | null {
  const criteria = extras.criteria ?? null;
  const incident = extras.incident ?? null;
  const mttr = extras.mttr ?? null;
  if (criteria === null && incident === null && mttr === null) return null;
  const kpis: NonNullable<WrapupSection['kpis']> = [];
  if (criteria !== null) kpis.push({ label: words.kCriteria, value: `${criteria.met}/${criteria.total}`, status: criteria.met === criteria.total ? 'good' : criteria.met === 0 ? 'bad' : 'warn' });
  if (incident !== null && incident.minutes !== null) kpis.push({ label: words.kIncident, value: `${decimal(incident.minutes, 0)} min` });
  if (incident?.rootName != null) kpis.push({ label: words.kRoot, value: printText(incident.rootName, PRINT_BUDGET.kpiValue, profile) });
  kpis.push({ label: words.kScreens, value: String(planned.length) });
  if (extras.built != null && extras.built > 0) kpis.push({ label: words.kBuilt, value: String(extras.built) });
  if (mttr?.rca.mttrNs != null) {
    kpis.push({ label: words.kMttrWith, value: `${decimal(Math.round(nsToHours(mttr.rca.mttrNs) * 10) / 10, 1)} h` });
    if (mttr.without?.mttrNs != null) kpis.push({ label: words.kMttrWithout, value: `${decimal(Math.round(nsToHours(mttr.without.mttrNs) * 10) / 10, 1)} h` });
  }
  const messages = planned
    .map((entry) => entry.shot.actionTitle)
    .filter((line): line is string => typeof line === 'string' && line.trim() !== '')
    .slice(0, 3)
    .map((line) => printText(line, PRINT_BUDGET.finding, profile));
  const narrative = [...messages];
  if (mttr !== null && mttr.rca.mttrNs !== null) {
    const comparison = mttrComparison(mttr);
    narrative.push(words.mttrLine(comparison === null ? null : { faster: comparison.faster, x: ratioText(comparison.ratio) }, { named: decimal(mttr.rca.problems, 0), every: decimal(mttr.all.problems, 0) }));
  }
  const bars: WrapupSection['bars'] =
    mttr?.rca.mttrNs == null
      ? undefined
      : {
          title: words.mttrBars,
          items: [
            { label: words.mttrWith, value: Math.round(nsToHours(mttr.rca.mttrNs) * 100) / 100 },
            ...(mttr.without?.mttrNs != null ? [{ label: words.mttrWithout, value: Math.round(nsToHours(mttr.without.mttrNs) * 100) / 100 }] : []),
          ],
        };
  const firstReco = planned.map((entry) => slideContentOf(entry)?.reco[0]).find((line): line is string => typeof line === 'string' && line.trim() !== '');
  const section: WrapupSection = {
    id: 'brief',
    title: words.briefAgenda,
    headline: words.briefTitle({
      ...(criteria === null ? {} : { met: String(criteria.met), total: String(criteria.total) }),
      ...(incident === null ? {} : { id: incident.displayId }),
    }),
    subtitle: words.briefSubtitle,
    narrative,
    kpis,
    bars,
    assist: [words.briefAsk, ...(firstReco === undefined ? [] : [printText(firstReco, PRINT_BUDGET.recoLine, profile)])],
  };
  return sectionSlideFromSection(section, { assistLabel: words.briefAskLabel, findingsLabel: words.briefMessages });
}

/** The real-prints deck, slide by slide: cover, agenda, [in short, scoreboard,] story?, (print → analysis?) × N, [findings,] methodology, DQL appendix, end. */
export function buildPrintDeckSpec(input: PrintDeckBuildInput): DeckSpec {
  const { profile, labels } = input;
  const planned = planPrintDeck(input.shots, profile);
  const identity = profile === 'customer' ? { ...input.identity, generatedAtLabel: input.customerGeneratedAtLabel } : input.identity;
  const confidential = confidentialLine(profile, identity.strings.confidential, input.watermark);
  const cover = coverSlideFor(identity, { coverTitle: input.coverTitle, seLabel: input.seLabel });

  // No print kept and no "Prova por DQL": cover, agenda and end only (the tab says why instead of offering a download).
  if (planned.length === 0) {
    // No print yet: cover and end only — an agenda with no items read as a blank "What we will show".
    return { profile, slides: [cover, endSlideFor(identity)], confidential, title: input.coverTitle };
  }

  const pairs: DeckSlide[] = [];
  const appendix: AppendixSource[] = [];
  for (const entry of planned) {
    const { shot } = entry;
    if (entry.mode === 'with-print' && shot.print !== null) pairs.push(printSlideFor(entry, shot.print, profile, labels));
    const content = slideContentOf(entry);
    if (content === null) continue;
    const slide = analysisSlideFor(entry, content, profile, labels);
    pairs.push(slide);
    if (content.dql !== null && content.dql.trim() !== '') {
      appendix.push({
        slide,
        dql: content.dql,
        // One line of 10 pt after "Q04  ": measured, so "· svc-catalog-01 · ev.service.screen" is not cut at 70 characters.
        heading: fitToLines(
          printText(content.dqlSource === null ? shot.title : `${shot.title} · ${content.dqlSource.id}`, PRINT_BUDGET.slideTitle, profile),
          CARD_HEADING.w - textWidth('Q00  ', PRINT_TYPE.cardHeading),
          PRINT_TYPE.cardHeading,
          1,
        ),
        windowLine: plain(content.dqlSource?.windowLine ?? '', 120),
      });
    }
  }

  const story = storySlideFor(input.story, planned, profile, labels);
  const withAppendix = input.includeAppendix === true;
  const summary = !withAppendix || input.methodology === null ? null : methodologySummary(input.methodology, profile);
  const dqlPages = withAppendix ? appendixFor(appendix, labels) : [];
  const hasMethod = summary !== null || dqlPages.length > 0;
  // 3.9.14 (the TIP skill absorbed): the answer first, the scoreboard, and the findings after the proof.
  const words = labels.story;
  const extras = input.extras ?? {};
  const brief = words === undefined ? null : briefSlideFor(planned, extras, words, profile);
  const objectives = words === undefined || extras.objectives == null ? null : sectionSlideFromSection(extras.objectives, { assistLabel: words.assistLabel, findingsLabel: labels.findingsLabel });
  const findings = words === undefined || extras.findings == null ? null : sectionSlideFromSection(extras.findings, { assistLabel: words.assistLabel, findingsLabel: labels.findingsLabel });
  const agenda = agendaSlideFor(labels.agendaTitle, [
    ...(brief === null || words === undefined ? [] : [words.briefAgenda]),
    ...(objectives === null || words === undefined ? [] : [words.objectivesAgenda]),
    ...(story === null ? [] : [labels.storyAgenda]),
    ...planned.map((entry) => printText(entry.shot.title, PRINT_BUDGET.title, profile)),
    ...(findings === null || words === undefined ? [] : [words.findingsAgenda]),
    ...(hasMethod ? [labels.methodologyAgenda] : []),
  ]);

  const slides: DeckSlide[] = [
    cover,
    agenda,
    ...(brief === null ? [] : [brief]),
    ...(objectives === null ? [] : [objectives]),
    ...(story === null ? [] : [story]),
    ...pairs,
    ...(findings === null ? [] : [findings]),
    ...(summary === null ? [] : [summary]),
    ...dqlPages,
    endSlideFor(identity),
  ];
  return { profile, slides, confidential, title: input.coverTitle };
}
