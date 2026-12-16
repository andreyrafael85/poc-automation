import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppRoot } from '@dynatrace/strato-components/core';

import { EntityModelProbe } from '../features/entityModel/EntityModelProbe';
import { EnvironmentProfileCard } from '../features/entityModel/EnvironmentProfileCard';
import { StudioProvider } from '../config/StudioContext';
import type { CatalogQueryResult } from '../hooks/useCatalogQuery';
import { CATALOG } from '../queries/catalog';
import {
  PROBE_PATIENCE_MS,
  PROFILE_PROBE_IDS,
  decideEntityModel,
  detectEntityModelWith,
  dimsAnswerOf,
  errorCode,
  getEntityModelReason,
  getEntityModelState,
  isEntitlementMissing,
  namesAnswerOf,
  patientDecision,
  resetEntityModelForTests,
  setEntityModel,
  smartscapeAnswerOf,
  tableAnswerOf,
} from '../queries/entityModel';
import { dpsUsageOf, getDpsUsage, noteTracesOnGrail, resetEnvironmentProfileForTests, setDpsUsage } from '../queries/environmentProfile';
import { SMARTSCAPE_TWINS } from '../queries/smartscape';
import { v3920Strings } from '../i18n/v3920';
import { WHATS_NEW } from '../components/HelpPanels';

/**
 * 3.9.20 — the environment's profile (the owner's orders of 2026-12-16, after a platform notice that the classic entity
 * functions are deprecated: "precisamos garantir essa inteligência no App"; "ainda existirá clientes com a licença
 * classic, então o app precisa ter a inteligência de decidir e descobrir"). The app decides by what the environment
 * answers, never by its licence; Smartscape only on positive evidence; classic kept wherever it answers.
 *
 * The answers pinned here are the shapes two real environments gave on 2026-12-16 at 0 B: the lab (both models) and a
 * Smartscape-only tenant (shapes only — its values stay out of the repository). The transition states are simulated.
 */

const fake = vi.hoisted((): { answers: Record<string, Partial<CatalogQueryResult>>; calls: { id: string; enabled: boolean | undefined }[] } => ({
  answers: {},
  calls: [],
}));

vi.mock('../hooks/useCatalogQuery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../hooks/useCatalogQuery')>();
  return {
    ...actual,
    useCatalogQuery: (id: string, options: { enabled?: boolean }) => {
      fake.calls.push({ id, enabled: options.enabled });
      // A disabled read reads "empty" with nothing behind it, as the real hook does: the probe must not take it as an answer.
      if (options.enabled === false) return { records: [], raw: undefined, errorMessage: null, outcome: 'empty' };
      return { records: [], raw: undefined, errorMessage: null, outcome: 'loading', ...(fake.answers[id] ?? {}) };
    },
  };
});
vi.mock('../config/StudioContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../config/StudioContext')>()),
  useQueryScope: () => ({ refreshToken: 0 }),
}));

const answered = (records: Record<string, unknown>[]): Partial<CatalogQueryResult> => ({
  outcome: records.length > 0 ? 'ok' : 'empty',
  records,
  raw: { records, types: [], metadata: {} } as unknown as CatalogQueryResult['raw'],
  errorMessage: null,
});
const refused = (code: number, message: string, classicMissing = false): Partial<CatalogQueryResult> => ({
  outcome: 'error',
  records: [],
  raw: undefined,
  errorMessage: message,
  errorCode: code,
  classicMissing,
});

/** The lab, 2026-12-16 (both models), its shapes (ids made up): every probe answers; the dimension counts differ (25 and 24). */
const LAB: Record<string, Partial<CatalogQueryResult>> = {
  'env.entity.model': answered([{ id: 'HOST-0000000000000001' }]),
  'env.entity.names': answered([{ series: 25, named: 25 }]),
  'env.entity.dims': answered([{ series: 25, classic: 25, smartscape: 24 }]),
  'env.smartscape': answered([{ id: 'HOST-0000000000000002' }]),
  'env.billing.dps': answered([{ timestamp: '2026-12-16T00:00:00.000Z' }]),
};
/** A Smartscape-only tenant, 2026-12-16 — shapes only: the table and the function refused at parse time, no classic host. */
const SMARTSCAPE_ONLY: Record<string, Partial<CatalogQueryResult>> = {
  'env.entity.model': refused(400, "UNKNOWN_DATA_OBJECT: dt.entity.host isn't a valid data object.", true),
  'env.entity.names': refused(400, "UNKNOWN_FUNCTION: There's no function `entityName`.", true),
  'env.entity.dims': answered([{ series: 12, classic: 0, smartscape: 12 }]),
  'env.smartscape': answered([{ id: 'HOST-1' }]),
  'env.billing.dps': answered([{ timestamp: '2026-12-16T00:00:00.000Z' }]),
};

beforeEach(() => {
  fake.answers = {};
  fake.calls = [];
});
afterEach(() => {
  resetEntityModelForTests();
  resetEnvironmentProfileForTests();
});

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');
const smartscapeReads = () => fake.calls.filter((call) => call.id === 'env.smartscape' && call.enabled !== false);

describe('3.9.20 — the entity model from more than one answer', () => {
  it('keeps classic on the lab, and never reads Smartscape there', () => {
    fake.answers = LAB;
    render(<EntityModelProbe />);
    expect(getEntityModelState()).toBe('classic');
    expect(getEntityModelReason()).toBe('table-answers');
    expect(smartscapeReads()).toEqual([]);
    expect(getDpsUsage()).toBe('recorded');
  });

  it('moves a Smartscape-only tenant to Smartscape on the table’s refusal, as 3.9.17 did', () => {
    fake.answers = SMARTSCAPE_ONLY;
    render(<EntityModelProbe />);
    expect(getEntityModelState()).toBe('smartscape');
    expect(getEntityModelReason()).toBe('table-refused');
    expect(smartscapeReads()).toEqual([]);
  });

  it('moves where the metrics lost the classic dimension — that answer is its own proof of Smartscape', () => {
    fake.answers = { ...LAB, 'env.entity.dims': answered([{ series: 62, classic: 0, smartscape: 62 }]) };
    render(<EntityModelProbe />);
    expect(getEntityModelState()).toBe('smartscape');
    expect(getEntityModelReason()).toBe('dimension-gone');
    expect(smartscapeReads()).toEqual([]);
  });

  it('moves where entityName() is refused next to a table that answers, once Smartscape answers — whatever the words', () => {
    fake.answers = { ...LAB, 'env.entity.names': refused(400, 'FUNCTION_NOT_SUPPORTED: entityName is no longer supported.') };
    render(<EntityModelProbe />);
    expect(smartscapeReads().length).toBeGreaterThan(0);
    expect(getEntityModelState()).toBe('smartscape');
    expect(getEntityModelReason()).toBe('function-gone');
  });

  it('stays classic when the function is refused and Smartscape does not answer either', () => {
    fake.answers = {
      ...LAB,
      'env.entity.names': refused(400, 'FUNCTION_NOT_SUPPORTED: entityName is no longer supported.'),
      'env.smartscape': refused(400, "UNKNOWN_COMMAND: smartscapeNodes isn't a valid command."),
    };
    render(<EntityModelProbe />);
    expect(getEntityModelState()).toBe('classic');
    expect(getEntityModelReason()).toBe('function-gone-kept');
  });

  it('decides nothing from a refusal of the function the same read without it shares', () => {
    // The lab's own refusal of a first form (entityName(id) without `type:`, HTTP 400) — no removal; here the dimension
    // read is refused too, so there is no contrast to read: the session stays classic and Smartscape is never read.
    fake.answers = {
      ...LAB,
      'env.entity.names': refused(400, "INVALID_ENTITY_TYPE: The provided entity type `id` doesn't match an entity definition."),
      'env.entity.dims': refused(400, 'QUERY_LIMIT_EXCEEDED: too many concurrent queries.'),
    };
    render(<EntityModelProbe />);
    expect(getEntityModelState()).toBe('classic');
    expect(getEntityModelReason()).toBe('table-answers');
    expect(smartscapeReads()).toEqual([]);
  });

  it('decides nothing new from a permission, an outage or a read with no series', () => {
    fake.answers = {
      ...LAB,
      'env.entity.names': refused(403, 'Missing OAuth scope: storage:entities:read'),
      'env.entity.dims': answered([{ series: 0, classic: 0, smartscape: 0 }]),
    };
    render(<EntityModelProbe />);
    expect(getEntityModelState()).toBe('classic');
    expect(getEntityModelReason()).toBe('table-answers');
    expect(smartscapeReads()).toEqual([]);
  });

  it('waits for the names and the dimensions before it settles on classic', () => {
    fake.answers = { 'env.entity.model': LAB['env.entity.model']! };
    render(<EntityModelProbe />);
    expect(getEntityModelState()).toBe('detecting');
    expect(getEntityModelReason()).toBeNull();
  });

  it('never lets a probe held up hold up the pages — and a later proof still moves the session', () => {
    vi.useFakeTimers();
    try {
      // The table answered; the dimensions and the names are held up: classic past the patience (3.9.19's verdict).
      fake.answers = { 'env.entity.model': LAB['env.entity.model']! };
      const view = render(<EntityModelProbe />);
      expect(getEntityModelState()).toBe('detecting');
      act(() => {
        vi.advanceTimersByTime(PROBE_PATIENCE_MS);
      });
      expect(getEntityModelState()).toBe('classic');
      expect(getEntityModelReason()).toBe('table-answers');
      // The dimensions answer later, with the classic one gone: that proof still moves the session.
      fake.answers = { ...fake.answers, 'env.entity.names': LAB['env.entity.names']!, 'env.entity.dims': answered([{ series: 62, classic: 0, smartscape: 62 }]) };
      view.rerender(<EntityModelProbe />);
      expect(getEntityModelState()).toBe('smartscape');
      expect(getEntityModelReason()).toBe('dimension-gone');
    } finally {
      vi.useRealTimers();
    }
  });

  it('goes on classic when not even the table answers in time, and decides nothing', () => {
    vi.useFakeTimers();
    try {
      fake.answers = {};
      render(<EntityModelProbe />);
      act(() => {
        vi.advanceTimersByTime(PROBE_PATIENCE_MS);
      });
      expect(getEntityModelState()).toBe('classic');
      expect(getEntityModelReason()).toBe('inconclusive');
    } finally {
      vi.useRealTimers();
    }
    // Past the patience a wait never becomes Smartscape.
    expect(patientDecision({ kind: 'wait', needsSmartscape: true }, 'present')).toEqual({ kind: 'decided', model: 'classic', reason: 'function-gone-kept' });
    expect(patientDecision({ kind: 'wait', needsSmartscape: false }, null)).toEqual({ kind: 'inconclusive' });
    expect(patientDecision({ kind: 'decided', model: 'smartscape', reason: 'table-refused' }, 'refused')).toEqual({ kind: 'decided', model: 'smartscape', reason: 'table-refused' });
  });

  it('reads the answers as the rule needs them, and never compares the two dimension counts', () => {
    expect(dimsAnswerOf('ok', { series: 25, classic: 25, smartscape: 24 })).toBe('present');
    expect(dimsAnswerOf('ok', { series: '12', classic: '0', smartscape: '12' })).toBe('gone');
    expect(dimsAnswerOf('ok', { series: 5, classic: 0, smartscape: 0 })).toBe('none');
    expect(dimsAnswerOf('ok', { series: 0, classic: 0, smartscape: 0 })).toBe('none');
    expect(dimsAnswerOf('empty', undefined)).toBe('none');
    expect(dimsAnswerOf('error', undefined)).toBe('unknown');
    expect(dimsAnswerOf('loading', undefined)).toBeNull();
    expect(namesAnswerOf('error', 400)).toBe('refused');
    expect(namesAnswerOf('error', undefined, true)).toBe('refused');
    expect(namesAnswerOf('error', 500)).toBe('unknown');
    expect(namesAnswerOf('no-permission', 403)).toBe('unknown');
    expect(namesAnswerOf('empty', undefined)).toBe('works');
    expect(tableAnswerOf('error', true)).toBe('refused');
    expect(tableAnswerOf('error', false)).toBe('unknown');
    expect(smartscapeAnswerOf('empty')).toBe('answers');
    expect(smartscapeAnswerOf('no-permission')).toBe('fails');
    expect(decideEntityModel('unknown', 'unknown', 'present', null)).toEqual({ kind: 'decided', model: 'classic', reason: 'dimension-present' });
    expect(decideEntityModel('unknown', 'unknown', 'unknown', null)).toEqual({ kind: 'inconclusive' });
    expect(decideEntityModel('present', 'refused', 'present', null)).toEqual({ kind: 'wait', needsSmartscape: true });
    // A host-less environment: the dimension read answered with no series — still the contrast the rule needs.
    expect(decideEntityModel('present', 'refused', 'none', null)).toEqual({ kind: 'wait', needsSmartscape: true });
    // No contrast: the dimension read did not answer either.
    expect(decideEntityModel('present', 'refused', 'unknown', 'answers')).toEqual({ kind: 'decided', model: 'classic', reason: 'table-answers' });
  });

  it('reads the HTTP status and an entitlement from the platform’s errors', () => {
    expect(errorCode({ body: { error: { code: 400 } } })).toBe(400);
    expect(errorCode({ response: { status: 403 } })).toBe(403);
    expect(errorCode({ status: '500' })).toBe(500);
    expect(errorCode(new Error('no result in time'))).toBeUndefined();
    expect(isEntitlementMissing('TRACE_QUERY_ENTITLEMENT_MISSING: Querying spans requires the Trace query entitlement.')).toBe(true);
    expect(isEntitlementMissing('Missing OAuth scope: storage:spans:read')).toBe(false);
  });
});

describe('3.9.20 — the workflow actions, under the same rule and inside one probe budget', () => {
  const pause = () => Promise.resolve();
  const reject = (error: Error) => () => Promise.reject(error);
  const lab = () => ({
    table: vi.fn(() => Promise.resolve([{ id: 'HOST-1' }])),
    names: vi.fn(() => Promise.resolve([{ series: 25, named: 25 }])),
    dims: vi.fn(() => Promise.resolve([{ series: 25, classic: 25, smartscape: 24 }])),
    smartscape: vi.fn(() => Promise.resolve([{ id: 'HOST-1' }])),
  });

  it('keeps classic on the lab’s answers, without reading Smartscape', async () => {
    const probes = lab();
    await expect(detectEntityModelWith(probes, pause)).resolves.toBe('classic');
    expect(probes.smartscape).not.toHaveBeenCalled();
    expect(getEntityModelReason()).toBe('table-answers');
  });

  it('moves on the table’s refusal and on the lost dimension', async () => {
    const tenant = { ...lab(), table: reject(new Error("UNKNOWN_DATA_OBJECT: dt.entity.host isn't a valid data object.")) };
    await expect(detectEntityModelWith(tenant, pause)).resolves.toBe('smartscape');
    expect(getEntityModelReason()).toBe('table-refused');
    resetEntityModelForTests();
    const dims = { ...lab(), dims: vi.fn(() => Promise.resolve([{ series: 62, classic: 0, smartscape: 62 }])) };
    await expect(detectEntityModelWith(dims, pause)).resolves.toBe('smartscape');
    expect(getEntityModelReason()).toBe('dimension-gone');
    expect(dims.smartscape).not.toHaveBeenCalled();
  });

  it('reads Smartscape once when entityName() is refused, and keeps classic when Smartscape does not answer', async () => {
    const refusedFunction = Object.assign(new Error('entityName is no longer supported.'), { body: { error: { code: 400, errorType: 'FUNCTION_NOT_SUPPORTED' } } });
    const transition = { ...lab(), names: vi.fn(reject(refusedFunction)) };
    await expect(detectEntityModelWith(transition, pause)).resolves.toBe('smartscape');
    expect(transition.smartscape).toHaveBeenCalledTimes(1);
    expect(getEntityModelReason()).toBe('function-gone');
    resetEntityModelForTests();
    const nowhere = { ...lab(), names: vi.fn(reject(refusedFunction)), smartscape: vi.fn(reject(new Error('UNKNOWN_COMMAND'))) };
    await expect(detectEntityModelWith(nowhere, pause)).resolves.toBe('classic');
    expect(getEntityModelReason()).toBe('function-gone-kept');
    resetEntityModelForTests();
    // No contrast: the dimension read was refused too — classic, and Smartscape never read.
    const both = { ...lab(), names: vi.fn(reject(refusedFunction)), dims: vi.fn(reject(Object.assign(new Error('refused'), { body: { error: { code: 400 } } }))) };
    await expect(detectEntityModelWith(both, pause)).resolves.toBe('classic');
    expect(getEntityModelReason()).toBe('table-answers');
    expect(both.smartscape).not.toHaveBeenCalled();
  });

  it('tries twice at most, Smartscape read with the second try, one pause between', async () => {
    const pauses = vi.fn(pause);
    let tries = 0;
    const slow = { ...lab(), table: vi.fn(() => (++tries === 1 ? Promise.reject(new Error('no result in time')) : Promise.resolve([{ id: 'HOST-1' }]))), dims: vi.fn(reject(new Error('no result in time'))) };
    await expect(detectEntityModelWith(slow, pauses)).resolves.toBe('classic');
    expect(pauses).toHaveBeenCalledTimes(1);
    expect(slow.table).toHaveBeenCalledTimes(2);
    expect(slow.smartscape).toHaveBeenCalledTimes(1);
    resetEntityModelForTests();
    const silent = { table: vi.fn(reject(new Error('no result in time'))), names: vi.fn(reject(new Error('x'))), dims: vi.fn(reject(new Error('x'))), smartscape: vi.fn(reject(new Error('x'))) };
    await expect(detectEntityModelWith(silent, pause)).resolves.toBe('inconclusive');
    expect(silent.table).toHaveBeenCalledTimes(2);
    expect(silent.smartscape).toHaveBeenCalledTimes(1);
  });

  it('is what both actions run', () => {
    for (const action of ['actions/poc-triage.action.ts', 'actions/poc-weekly.action.ts']) {
      const text = readFileSync(join(__dirname, '..', '..', '..', action), 'utf8');
      expect(text, action).toContain("names: probe('env.entity.names'),");
      expect(text, action).toContain("dims: probe('env.entity.dims'),");
      expect(text, action).toContain("smartscape: probe('env.smartscape'),");
    }
  });
});

describe('3.9.20 — DPS usage, Traces on Grail and what the SE sees', () => {
  it('reads DPS usage as what was recorded, never as a licence', () => {
    expect(dpsUsageOf('ok', 1)).toBe('recorded');
    expect(dpsUsageOf('empty', 0)).toBe('none');
    expect(dpsUsageOf('no-permission', 0)).toBe('unknown');
    expect(dpsUsageOf('loading', 0)).toBeNull();
    fake.answers = { ...LAB, 'env.billing.dps': answered([]) };
    render(<EntityModelProbe />);
    expect(getDpsUsage()).toBe('none');
  });

  it('shows the profile in Settings, the licence only as a condition', () => {
    setEntityModel('smartscape', 'probe', 'dimension-gone');
    setDpsUsage('none');
    noteTracesOnGrail('not-entitled');
    render(
      <AppRoot>
        <StudioProvider>
          <EnvironmentProfileCard />
        </StudioProvider>
      </AppRoot>,
    );
    expect(screen.getByTestId('settings-environment-model')).toHaveAttribute('data-state', 'dimension-gone');
    expect(screen.getByText(v3920Strings['env.profile.why.dimension-gone'].en)).toBeInTheDocument();
    expect(screen.getByText(v3920Strings['env.profile.dps.none'].en)).toBeInTheDocument();
    expect(screen.getByTestId('settings-environment-traces')).toHaveAttribute('data-state', 'not-entitled');
  });

  it('opens Licensing on the Classic sizing when no DPS usage was recorded, and says so there', () => {
    const licensing = read('pages/Licensing.tsx');
    expect(licensing).toContain("const tabIndex = chosenTab ?? (dpsUsage === 'none' ? Math.max(0, tabIds.indexOf('classic')) : 0);");
    expect(licensing).toContain('data-testid="lic-dps-none"');
    // Settings shows the card to the SE and the partner only.
    expect(read('features/v7/SettingsRail.tsx')).toContain('{access.canWork && <EnvironmentProfileCard />}');
  });

  it('names no licence where a customer may read it', () => {
    for (const key of ['env.entitlement.title', 'env.entitlement.body'] as const) {
      for (const text of Object.values(v3920Strings[key])) expect(text, key).not.toMatch(/DPS|licen|Classic/i);
    }
  });
});

describe('3.9.20 — the catalog’s new reads', () => {
  it('are the profile’s probes: 0 B, no twin, never a failing read that switches the model', () => {
    for (const id of ['env.entity.names', 'env.entity.dims', 'env.smartscape', 'env.billing.dps'] as const) {
      const entry = CATALOG[id];
      expect(entry, id).toBeDefined();
      expect(entry?.validation.scannedBytesOnDemand, id).toBe(0);
      expect(SMARTSCAPE_TWINS[id], id).toBeUndefined();
      expect(PROFILE_PROBE_IDS.has(id), id).toBe(true);
    }
    expect(PROFILE_PROBE_IDS.has('env.entity.model')).toBe(true);
  });

  it('keeps the classic probe’s text as it was', () => {
    expect(CATALOG['env.entity.model']?.dql).toBe('fetch dt.entity.host\n| fields id\n| limit 1');
  });

  it('opens What’s new on 3.9.20', () => {
    expect(WHATS_NEW[0]).toEqual({ key: 'help.whatsNew.i148', published: '2026-12-16' });
    expect(WHATS_NEW.some((item) => item.key === 'help.whatsNew.i138')).toBe(false);
  });
});
