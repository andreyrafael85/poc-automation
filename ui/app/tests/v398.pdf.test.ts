import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { impactWords } from '../features/builder/ImpactKit';
import { IMPACT_PDF_SOURCE, pdfWidthsSource } from '../features/builder/impactPdf';
import { PDF_LOGO_SHAPES, PDF_LOGO_SIZE } from '../features/builder/impactPdfLogo';
import { HELVETICA_BOLD_WIDTHS, HELVETICA_WIDTHS } from '../features/builder/impactPdfMetrics';
import { IMPACT_RANK_SOURCE, IMPACT_REPORT_SOURCE, reportWordsOf } from '../features/builder/pocImpact';
import { translate, type Locale, type StringKey } from '../i18n/strings';

/**
 * 3.9.8 — the problem-impact report's PDF, written by the workflow's own script (the owner's order of 2026-12-06, "o pdf
 * precisa ser gerado igual o anexo"): a valid PDF whatever the agent wrote, laid out as the owner's sample (the band, who acts,
 * the four figures against the 24 hours before, the two hourly charts, what to fix and by whom, the hypotheses tested), in the
 * screen's language, and the same bytes for the same report. Set PVS_IMPACT_PDF_DIR to keep the PDFs for a look; set
 * PVS_IMPACT_FIXTURE to a JSON file holding { sel, items } (a run's select result and the agent's answers) to render that too.
 */

const t = (locale: Locale) => (key: StringKey, values?: Record<string, string>) => translate(key, locale, values);
type Lib = Record<string, (...args: never[]) => unknown>;
const lib = (locale: Locale = 'en', thousands: ',' | '.' = ',', noLogo = false) => {
  const words = impactWords(t(locale), 'Acme Corp');
  const cfg = { words: reportWordsOf(words), customer: words.customer, thousands, scanLimitGb: 25, dashboardVersion: 22 };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const make = new Function(
    'CFG',
    `${IMPACT_RANK_SOURCE}\n${IMPACT_REPORT_SOURCE}\n${pdfWidthsSource()}\n${noLogo ? 'PDF_LOGO = { width: 800, height: 142, shapes: [] };\n' : ''}${IMPACT_PDF_SOURCE}\nreturn { impactPdf, pdfCodes, pdfWrap, pdfWidth, matchAnalyses, CFG };`,
  );
  return (make as (config: typeof cfg) => unknown)(cfg) as Lib & { CFG: typeof cfg };
};
const call = <R>(fn: unknown, ...args: unknown[]) => (fn as (...a: unknown[]) => R)(...args);

/** A made-up day: three groups, the hours, the day before, and the agent's answers. */
const hours = (peakAt: number, base: number, peak: number) => Array.from({ length: 24 }, (_, i) => (i === peakAt ? peak : base + (i % 4)));
const sel = () => ({
  from: '2026-12-05T11:00:00.000Z',
  to: '2026-12-06T11:00:00.000Z',
  hours: 24,
  base: 'fetch dt.davis.problems',
  count: 3,
  top: [
    { rank: 1, name: 'Failure rate increase', category: 'ERROR', where: 'checkout-api', occurrences: 24, users: 7147, peak: 1207, entities: 1, open: 0, display_id: 'P-2612683', event_id: 'e1', start: '2026-12-05T13:00:00Z', end: '', affected: 'checkout-api', root_cause: 'checkout-api', owners: [], team_tags: [] },
    { rank: 2, name: 'Response time degradation', category: 'SLOWDOWN', where: 'payments (rollback)', occurrences: 130, users: 0, peak: 0, entities: 2, open: 1, display_id: 'P-2612802', event_id: 'e2', start: '2026-12-05T15:00:00Z', end: '', affected: 'payments', root_cause: 'payments', owners: ['payments-team'], team_tags: [] },
    { rank: 3, name: 'Unexpected low load', category: 'ERROR', where: 'frontend', occurrences: 1, users: 0, peak: 0, entities: 1, open: 1, display_id: 'P-2612736', event_id: 'e3', start: '2026-12-06T02:00:00Z', end: '', affected: 'frontend', root_cause: 'frontend', owners: [], team_tags: ['web-squad'] },
  ],
  totals: { problems: 157, open: 2, impacts: 7147, groups: 5, entities: 4 },
  previous: { problems: 153, impacts: 54, entities: 7 },
  hourly: hours(2, 4, 8).map((problems, i) => ({ problems, impacts: i === 5 ? 1207 : i % 3 === 0 ? 600 + i * 10 : 0 })),
});
const answer = (problem: string, extra: Record<string, unknown> = {}) =>
  '```json\n' +
  JSON.stringify({
    problem,
    summary: 'Recurring transient failure in the checkout handler.',
    root_cause: `A downstream dependency timeout behind ${problem}, not a traffic surge (connection refused on port 8080).`,
    confidence: 'medium',
    hypotheses: [
      { hypothesis: 'Downstream dependency became slow', verdict: 'confirmed', evidence: 'Response time spiked to 335 ms at 16:19 (E-001).' },
      { hypothesis: 'Traffic surge', verdict: 'ruled out', evidence: 'Request count stable at ~250 req/min (E-002).' },
      { hypothesis: 'Pod restart loop', verdict: 'inconclusive', evidence: 'K8s events unavailable for the window.' },
    ],
    team: { name: 'Checkout development team', component: 'checkout-api deployment, namespace shop', why: 'owns the service' },
    fixes: [
      { kind: 'immediate', action: 'Add a 2 s timeout and a circuit breaker on the GET /api/data handler.', check: 'Failure rate under 5% after the deployment.' },
      { kind: 'permanent', action: 'Trace GET /api/data to find the exact downstream call that fails.', check: 'No ERROR span on /api/data for 24 hours.' },
    ],
    ...extra,
  }) +
  '\n```';

/** Every Tj string of the PDF, decoded from WinAnsi (escapes undone). */
const textOf = (bytes: Uint8Array) => {
  const raw = Buffer.from(bytes).toString('latin1');
  const strings = [...raw.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => {
    const codes: number[] = [];
    const s = m[1] ?? '';
    for (let i = 0; i < s.length; i++) {
      if (s[i] !== '\\') { codes.push(s.charCodeAt(i)); continue; }
      const oct = /^[0-7]{3}/.exec(s.slice(i + 1));
      if (oct) { codes.push(parseInt(oct[0], 8)); i += 3; } else { codes.push(s.charCodeAt(i + 1)); i += 1; }
    }
    return new TextDecoder('windows-1252').decode(new Uint8Array(codes));
  });
  return strings.join(' ').replace(/\s+/g, ' ');
};

const render = (locale: Locale = 'en', over: { sel?: ReturnType<typeof sel>; answers?: string[]; noLogo?: boolean } = {}) => {
  const L = lib(locale, locale === 'en' ? ',' : '.', over.noLogo === true);
  const s = over.sel ?? sel();
  const items = (over.answers ?? s.top.map((p) => answer(p.display_id))).map((text) => ({ text }));
  const { analyses } = call<{ analyses: unknown[] }>(L.matchAnalyses, s.top, items);
  return call<{ bytes: Uint8Array; pages: number }>(L.impactPdf, s, analyses, L.CFG);
};

/** The first content stream (page 1), as text. */
const firstPage = (bytes: Uint8Array) => {
  const raw = Buffer.from(bytes).toString('latin1');
  const m = /<< \/Length (\d+) >>\nstream\n/.exec(raw);
  const start = (m?.index ?? 0) + (m?.[0].length ?? 0);
  return raw.slice(start, start + Number(m?.[1] ?? 0));
};

describe('the Dynatrace logo on the PDF (3.9.8, the owner: "no título superior … incluir a logo da Dynatrace")', () => {
  it('is the brand kit’s reversed horizontal logo, as PDF paths in plain ASCII, with no hex colour', () => {
    expect(PDF_LOGO_SIZE).toEqual({ width: 800, height: 142 });
    for (const shape of PDF_LOGO_SHAPES) {
      expect(shape.rgb).toMatch(/^\d\.\d{3} \d\.\d{3} \d\.\d{3}$/);
      expect(/[^\x20-\x7e]/.test(shape.ops)).toBe(false);
      expect(shape.ops).toMatch(/^[\d.-]+ [\d.-]+ m /);
      expect(shape.ops.trim().endsWith('h')).toBe(true);
    }
  });

  it('sits on the band beside the title, over the chip, scaled to 15 points high — or, without the brand, the band stays plain', () => {
    const page = firstPage(render('pt-BR').bytes);
    if (PDF_LOGO_SHAPES.length > 0) {
      // 15 / 142 of the artwork, flipped (the artwork's y goes down), at the band's right.
      expect(page).toMatch(/q 0\.10563 0 0 -0\.10563 [\d.]+ [\d.]+ cm/);
      for (const shape of PDF_LOGO_SHAPES) expect(page).toContain(`${shape.rgb} rg ${shape.ops} f`);
    }
    const plain = firstPage(render('pt-BR', { noLogo: true }).bytes);
    expect(plain).not.toMatch(/ cm\n/);
    // The title and the chip on both.
    for (const bytes of [render('pt-BR').bytes, render('pt-BR', { noLogo: true }).bytes]) {
      const text = textOf(bytes);
      expect(text).toContain('Relatório de impacto dos problemas');
      expect(text).toContain('DIÁRIO · ÚLTIMAS 24 H');
    }
  });

  it('is written by the brand pack, and a copy without the brand gets the same exports with no shape', async () => {
    const gen = await import('../../../scripts/gen-pdf-logo.mjs');
    const stub = gen.logoStub('// no brand');
    expect(stub).toContain('export const PDF_LOGO_SIZE = { width: 800, height: 142 };');
    expect(stub).toContain('export const PDF_LOGO_SHAPES: readonly { rgb: string; ops: string }[] = [];');
    // Relative and absolute commands, a smooth curve and a quadratic, as PDF operators.
    expect(gen.pathOps('M10,10h5v5l-5,0zM1 1 C1 2 2 2 2 1 S3 0 3 1 Q4 2 5 1')).toBe('10 10 m 15 10 l 15 15 l 10 15 l h 1 1 m 1 2 2 2 2 1 c 2 0 3 0 3 1 c 3.67 1.67 4.33 1.67 5 1 c');
    expect(gen.rgbOf('#1496FF')).toBe('0.078 0.588 1.000');
    const brandPack = readFileSync(join(__dirname, '..', '..', '..', 'scripts', 'brand-pack.mjs'), 'utf8');
    expect(brandPack).toContain('fs.writeFileSync(PDF_LOGO_OUT, logoSource(need(files, LOGOS.reversed)));');
    expect(brandPack).toContain("fs.writeFileSync(PDF_LOGO_OUT, logoStub(note(");
  });

  it('keeps the title on one line beside the logo in the three languages', () => {
    for (const locale of ['en', 'pt-BR', 'es'] as const) {
      const L = lib(locale);
      const title = L.CFG.words.pdfTitle;
      const chip = call<number[]>(L.pdfCodes, L.CFG.words.pdfChip);
      const room = 595.28 - 72 - 48 - Math.max(call<number>(L.pdfWidth, chip, 'B', 7.5) + 18, (PDF_LOGO_SIZE.width * 15) / PDF_LOGO_SIZE.height);
      expect(call<unknown[]>(L.pdfWrap, [{ t: title, f: 'B' }], 19, room)).toHaveLength(1);
    }
  });
});

describe('the PDF the workflow writes', () => {
  it('is a valid PDF: every object where the cross-reference table says, the pages counted, the end marked', () => {
    const { bytes, pages } = render();
    const raw = Buffer.from(bytes).toString('latin1');
    expect(raw.startsWith('%PDF-1.4\n')).toBe(true);
    expect(raw.endsWith('%%EOF\n')).toBe(true);
    const startxref = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(raw)?.[1]);
    expect(raw.slice(startxref, startxref + 4)).toBe('xref');
    const offsets = [...raw.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    offsets.forEach((offset, i) => expect(raw.slice(offset, offset + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
    expect(raw).toContain(`/Count ${pages}`);
    expect(pages).toBeGreaterThanOrEqual(2);
    // Every content stream is plain ASCII (WinAnsi bytes go as escapes) and its /Length is exact.
    for (const m of raw.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
      const start = (m.index ?? 0) + m[0].length;
      expect(raw.slice(start + Number(m[1]), start + Number(m[1]) + 10)).toBe('\nendstream');
      expect(/[^\x20-\x7e\n]/.test(raw.slice(start, start + Number(m[1])))).toBe(false);
    }
  });

  it('lays out the owner’s sample: the band, who acts, the figures, the hours, what to fix and by whom, and why', () => {
    const text = textOf(render().bytes);
    for (const part of [
      'Problem impact report',
      'DAILY · LAST 24 H',
      '2026-12-05 11:00 – 2026-12-06 11:00 UTC · Acme Corp',
      'groups of problems need a fix.',
      'Teams that must act:',
      'Checkout development team',
      'payments-team',
      'web-squad',
      'Problems',
      '157',
      '7,147',
      'New problems per hour',
      'User impacts per hour',
      'Hours in UTC. Each bar is one hour of the last 24 hours.',
      'What must be fixed, and by whom',
      'Failure rate increase',
      'P-2612683 · 7,147 user impacts · 1 entity · 24 times',
      'P-2612736 · 0 user impacts · 1 entity · once',
      'still open',
      'Team that must act',
      'owner in Dynatrace',
      'team tag',
      'suggested by the SRE Agent',
      'What is wrong:',
      'FIX NOW',
      'PREVENT',
      'Check:',
      'Why: the hypotheses the SRE Agent tested',
      'Root cause confidence: medium · 1 of 3 hypotheses confirmed',
      'CONFIRMED',
      'RULED OUT',
      'INCONCLUSIVE',
      'Counts come from Dynatrace Intelligence problems',
    ])
      expect(text, part).toContain(part);
    expect(text).toMatch(/Page 1 of \d/);
  });

  it('gives a percentage only over a base of ten or more, and says when nothing changed', () => {
    const s = sel();
    s.previous = { problems: 157, impacts: 3, entities: 9 };
    const text = textOf(render('en', { sel: s }).bytes);
    expect(text).toContain('the same as the 24 hours before');
    expect(text).toContain('7,144 vs the 24 h before');
    expect(text).not.toMatch(/7,144 \(\d+%\)/);
    expect(textOf(render().bytes)).toContain('4 (2%) vs the 24 h before');
  });

  it('writes the screen’s language, WinAnsi accents included', () => {
    const pt = textOf(render('pt-BR').bytes);
    for (const part of ['Relatório de impacto dos problemas', 'O que precisa ser corrigido, e por quem', 'CORRIGIR JÁ', 'PREVENIR', 'Equipe que deve agir', '7.147', 'Página 1 de'])
      expect(pt, part).toContain(part);
    const es = textOf(render('es').bytes);
    for (const part of ['Informe de impacto de los problemas', 'Qué hay que corregir, y quién', 'CORREGIR YA', 'Equipo que debe actuar']) expect(es, part).toContain(part);
  });

  it('keeps any text the agent writes printable: symbols as ASCII, emoji left out, parentheses and backslashes escaped', () => {
    const hostile = answer('P-2612683', {
      root_cause: 'Latency ≥ 4.3 s → GetAds 🚨 (flagd) \\ C:\\temp ) unbalanced ( 漢字 Ωmega naïve',
      hypotheses: [{ hypothesis: '((( nested )))', verdict: 'maybe?', evidence: '\u0007bell\u0000' }],
    });
    const { bytes } = render('en', { answers: [hostile, answer('P-2612802'), answer('P-2612736')] });
    const text = textOf(bytes);
    expect(text).toContain('Latency >= 4.3 s -> GetAds (flagd) \\ C:\\temp ) unbalanced ( ?? ?mega naïve');
    expect(text).toContain('((( nested )))');
    expect(text).toContain('MAYBE?');
    expect(text).not.toContain('🚨');
    const raw = Buffer.from(bytes).toString('latin1');
    expect(raw.endsWith('%%EOF\n')).toBe(true);
  });

  it('breaks lines within their width, cutting a word wider than the line', () => {
    const L = lib();
    const lines = call<{ c: number[]; f: string }[][]>(L.pdfWrap, [{ t: 'word '.repeat(60) + 'x'.repeat(400), f: 'R' }, { t: ' and bold', f: 'B' }], 9, 200);
    expect(lines.length).toBeGreaterThan(5);
    for (const line of lines) {
      const width = line.reduce((sum, seg) => sum + call<number>(L.pdfWidth, seg.c, seg.f, 9), 0);
      const trailing = line.at(-1)?.c.at(-1) === 32 ? call<number>(L.pdfWidth, [32], line.at(-1)?.f ?? 'R', 9) : 0;
      expect(width - trailing).toBeLessThanOrEqual(200.01);
    }
  });

  it('says so per group when the agent gave nothing, and leaves out the hypotheses then', () => {
    const text = textOf(render('en', { answers: [] }).bytes);
    expect(text).toContain('This time the SRE Agent’s analysis did not finish for this group.');
    expect(text).not.toContain('Why: the hypotheses the SRE Agent tested');
  });

  it('gives the same bytes for the same report, and reads the published Helvetica widths', () => {
    expect(Buffer.from(render().bytes).equals(Buffer.from(render().bytes))).toBe(true);
    expect(HELVETICA_WIDTHS).toHaveLength(224);
    expect(HELVETICA_BOLD_WIDTHS).toHaveLength(224);
    // A, a and the space in Helvetica and Helvetica-Bold (Adobe's Core 14 metrics).
    expect([HELVETICA_WIDTHS[33], HELVETICA_WIDTHS[65], HELVETICA_WIDTHS[0]]).toEqual([667, 556, 278]);
    expect([HELVETICA_BOLD_WIDTHS[33], HELVETICA_BOLD_WIDTHS[65], HELVETICA_BOLD_WIDTHS[0]]).toEqual([722, 556, 278]);
  });

  it('keeps the PDFs for a look when asked', () => {
    const dir = process.env.PVS_IMPACT_PDF_DIR;
    if (!dir) return;
    mkdirSync(dir, { recursive: true });
    for (const locale of ['en', 'pt-BR', 'es'] as const) writeFileSync(join(dir, `impact-${locale}.pdf`), render(locale).bytes);
    const fixture = process.env.PVS_IMPACT_FIXTURE;
    if (fixture) {
      const { sel: s, items, locale = 'pt-BR' } = JSON.parse(readFileSync(fixture, 'utf8')) as { sel: ReturnType<typeof sel>; items: { text: string }[]; locale?: Locale };
      writeFileSync(join(dir, `impact-fixture-${locale}.pdf`), render(locale, { sel: s, answers: items.map((x) => x.text) }).bytes);
    }
  });
});
