import { describe, expect, it } from 'vitest';

import { WHATS_NEW } from '../components/HelpPanels';

import { analysisFor } from '../features/wrapup/prints/analysis/narrative';
import { buildCrossLinks } from '../features/wrapup/prints/analysis/crossLinks';
import { detectAnomalies } from '../features/wrapup/prints/analysis/anomalies';
import { SHEET_ROWS, techSheetFor } from '../features/wrapup/prints/analysis/techSheet';
import { assembleBundle } from '../features/wrapup/prints/evidence/assemble';
import { analysisLayout, analysisTextRooms, paragraphsHeight, SHEET_MIN_ROWS, sheetLayout, sheetRoom } from '../features/wrapup/prints/deck/printGeometry';
import type { AnalysisCtx, EvidencePack } from '../features/wrapup/prints/types';
import { pluralKey, textFor, translate, type Locale } from '../i18n/strings';
import { LAB_PLAN, labResults } from './fixtures/prints.lab';

/**
 * 3.9.8, the technical sheet of the analysis slides (the owner, on the 3.9.7 deck: richer analytical slides). Each line is
 * read from the slide's evidence pack — no new query, nothing estimated (rule 8) —, a missing value leaves its line out, a
 * count of one reads in the singular, and the deck draws the sheet only in the room the findings leave.
 */

const ctxOf = (locale: Locale = 'pt-BR', profile: 'se' | 'customer' = 'se'): AnalysisCtx => ({
  locale,
  profile,
  t: (key, params) => translate(key, locale, params),
  tCount: (key, count, params) => translate(pluralKey(key, count), locale, params),
  timeZone: 'UTC',
  numbers: new Map(),
});

const bundle = () => assembleBundle(LAB_PLAN, labResults()).bundle;

describe('techSheetFor reads only the evidence pack', () => {
  it('gives every lab slide at most five whole lines, with no empty, zero-filled or undefined value', () => {
    const packs = bundle();
    let withSheet = 0;
    for (const locale of ['en', 'pt-BR', 'es'] as const) {
      const ctx = ctxOf(locale);
      for (const slot of LAB_PLAN.slots) {
        const pack = packs[slot.id];
        if (pack === undefined) continue;
        const rows = techSheetFor(slot, pack, ctx);
        expect(rows.length).toBeLessThanOrEqual(SHEET_ROWS);
        if (rows.length > 0 && locale === 'pt-BR') withSheet += 1;
        for (const row of rows) {
          expect(row.label.trim()).not.toBe('');
          expect(row.value.trim()).not.toBe('');
          expect(`${row.label} ${row.value}`).not.toMatch(/undefined|null|NaN|\{[a-zA-Z]+\}/);
        }
      }
    }
    // The lab's problem, services, frontend, failed requests, logs, topology and vulnerabilities all carry a sheet.
    expect(withSheet).toBeGreaterThanOrEqual(6);
  });

  it('is the sheet analysisFor returns', () => {
    const packs = bundle();
    const ctx = ctxOf();
    const links = buildCrossLinks(packs, LAB_PLAN.slots.filter((slot) => slot.included).map((slot) => slot.id), LAB_PLAN, ctx);
    const slot = LAB_PLAN.slots.find((item) => item.kind === 'problem');
    const pack = slot === undefined ? undefined : packs[slot.id];
    if (slot === undefined || pack === undefined) throw new Error('lab problem missing');
    const content = analysisFor(slot, pack, detectAnomalies(pack, ctx, slot), links, ctx);
    expect(content?.sheet).toEqual(techSheetFor(slot, pack, ctxOf()));
  });

  it('leaves a line out when its value was not read, never a zero', () => {
    const packs = bundle();
    const slot = LAB_PLAN.slots.find((item) => item.kind === 'problem');
    const pack = slot === undefined ? undefined : packs[slot.id];
    if (slot === undefined || pack === undefined) throw new Error('lab problem missing');
    const bare: EvidencePack = { ...pack, problem: undefined, recurrence: undefined };
    const labels = techSheetFor({ ...slot, incident: null }, bare, ctxOf('en')).map((row) => row.label);
    expect(labels).not.toContain('Status');
    expect(labels).not.toContain('Window');
    expect(labels).not.toContain('Problems in 15 days');
  });

  it('reads a single one in the singular ("1 falha", "uma origem")', () => {
    const packs = bundle();
    const slot = LAB_PLAN.slots.find((item) => item.kind === 'logs-errors');
    const pack = slot === undefined ? undefined : packs[slot.id];
    if (slot === undefined || pack?.logs === undefined) throw new Error('lab logs missing');
    const [first, ...rest] = pack.logs.signatures;
    if (first === undefined) throw new Error('lab logs without a signature');
    const one: EvidencePack = { ...pack, logs: { ...pack.logs, signatures: [{ ...first, origins: 1 }, ...rest] } };
    const value = techSheetFor(slot, one, ctxOf()).find((row) => row.label === 'Assinatura mais frequente')?.value ?? '';
    expect(value).toMatch(/de uma origem$/);
    expect(value).not.toMatch(/1 origens/);
  });

  it('names the impact level as the platform writes it, not as a count of entities', () => {
    const packs = bundle();
    const slot = LAB_PLAN.slots.find((item) => item.kind === 'problem');
    const pack = slot === undefined ? undefined : packs[slot.id];
    if (slot === undefined || pack?.problem === undefined) throw new Error('lab problem missing');
    const withLevel: EvidencePack = { ...pack, problem: { ...pack.problem, impact: ['Services'] } };
    const row = techSheetFor(slot, withLevel, ctxOf('en')).find((item) => item.label === 'Impact level');
    expect(row?.value).toBe('Services');
  });

  it('puts the incident first and names the capture window, "after the incident" when the screen came later', () => {
    const packs = bundle();
    const slot = LAB_PLAN.slots.find((item) => item.kind === 'root-cause');
    const pack = slot === undefined ? undefined : packs[slot.id];
    if (slot === undefined || pack?.serviceScreen === undefined) throw new Error('lab root cause without its screen read');
    const end = pack.windows.problem?.endIso ?? pack.windows.incident?.endIso;
    if (end === undefined) throw new Error('lab root cause without an incident window');
    const later = new Date(Date.parse(end) + 48 * 3_600_000).toISOString();
    const screen = { kind: 'screen' as const, startIso: later, endIso: new Date(Date.parse(later) + 30 * 60_000).toISOString(), source: 'screen-label' as const, minutes: 30 };
    const during = { ...screen, startIso: new Date(Date.parse(end) - 10 * 60_000).toISOString(), endIso: new Date(Date.parse(end) + 20 * 60_000).toISOString() };
    const labelsWith = (window: typeof screen) => techSheetFor(slot, { ...pack, windows: { ...pack.windows, screen: window } }, ctxOf('en')).map((row) => row.label);
    expect(labelsWith(screen)).toContain('Requests after the incident (30 min)');
    expect(labelsWith(during)).toContain('Requests at capture (30 min)');
    const labels = labelsWith(screen);
    const caller = labels.indexOf('Top caller');
    if (caller >= 0) expect(caller).toBeLessThan(labels.indexOf('Requests after the incident (30 min)'));
  });
});

describe('the deck draws the sheet only in the room the findings leave', () => {
  const layout = analysisLayout({ kpis: 4, hasDql: true });
  const rooms = analysisTextRooms(layout);

  it('gives none when the findings fill their block, and some when they are short', () => {
    const long = Array.from({ length: 3 }, () => 'Uma descoberta longa o bastante para ocupar três linhas inteiras do bloco de descobertas do slide de análise, com números e nomes de serviços.');
    expect(sheetRoom(layout.findings, paragraphsHeight(long, rooms.findings))).toBe(0);
    const short = ['Uma descoberta curta.'];
    expect(sheetRoom(layout.findings, paragraphsHeight(short, rooms.findings))).toBeGreaterThanOrEqual(SHEET_MIN_ROWS);
  });

  it('keeps every line inside the findings block, under the findings it shares the block with', () => {
    const short = ['Uma descoberta curta.'];
    const used = paragraphsHeight(short, rooms.findings);
    const rows = Math.min(SHEET_ROWS, sheetRoom(layout.findings, used));
    const boxes = sheetLayout(layout.findings, rows);
    const textTop = layout.findings.y + 360000;
    expect(boxes.rule.y).toBeGreaterThan(textTop + used);
    for (const row of boxes.rows) {
      for (const cell of [row.label, row.value]) {
        expect(cell.x).toBeGreaterThanOrEqual(layout.findings.x);
        expect(cell.x + cell.w).toBeLessThanOrEqual(layout.findings.x + layout.findings.w);
        expect(cell.y + cell.h).toBeLessThanOrEqual(layout.findings.y + layout.findings.h);
      }
      expect(row.label.x + row.label.w).toBeLessThanOrEqual(row.value.x);
    }
    expect(layout.findings.y + layout.findings.h).toBeLessThanOrEqual(layout.matters.y);
  });
});

describe('What’s new', () => {
  it('opens on 3.9.8, dated the day it was built (to change if the deploy is another day), and keeps ten', () => {
    // 3.9.18: the ten shown no longer include 3.9.8's entry (the text stays in the dictionary).
    expect(WHATS_NEW.some((entry) => entry.key === 'help.whatsNew.i136')).toBe(false);
    expect(WHATS_NEW).toHaveLength(10);
    for (const locale of ['en', 'pt-BR', 'es'] as const) expect(textFor('help.whatsNew.i136', locale)).toMatch(/^3\.9\.8 — /);
  });
});
