import React from 'react';

import { AppRoot } from '@dynatrace/strato-components/core';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WHATS_NEW } from '../components/HelpPanels';
import { OpenAccess } from '../config/AccessContext';
import { StudioProvider } from '../config/StudioContext';
import { sreAgentWords, SreAgentKit } from '../features/builder/SreAgentKit';
import { buildSreAgentWorkflow, guardedRead, jinjaString, openInWorkflows } from '../features/builder/pocAutomation';
import { DETECTOR_ACTOR_POLICY } from '../features/builder/pocSettings';
import { textFor, translate, type Locale, type StringKey } from '../i18n/strings';
import { openIntentInNewTab } from '../utils/newTab';

vi.mock('../utils/newTab', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/newTab')>();
  return { ...actual, openIntentInNewTab: vi.fn() };
});

/**
 * 3.9.6, the fix of 3.9.5 (the owner's validation of the SRE Agent on 2026-12-04): `run_agent` failed for lack of
 * `ai:operator:execute` on the workflow's actor, and the e-mail then failed too ("Undefined variables: text"), ending the run
 * in error. The workflow now runs as the service user saved in Settings → Automation, and every read of another task's
 * result has a fallback.
 */

const t = (locale: Locale) => (key: StringKey, values?: Record<string, string>) => translate(key, locale, values);
const SERVICE_USER = ['00000000', '1111', '4111', '8111', '000000000396'].join('-');

afterEach(() => {
  vi.mocked(openIntentInNewTab).mockClear();
});

describe('the SRE Agent runs as the PoC’s service user (3.9.6)', () => {
  it('carries the actor when one is saved, and leaves the key out when none is', () => {
    const withActor = buildSreAgentWorkflow(sreAgentWords(t('en'), 'Acme'), [], true, 'en', SERVICE_USER);
    expect(withActor.actor).toBe(SERVICE_USER);
    const without = buildSreAgentWorkflow(sreAgentWords(t('en'), 'Acme'), [], true, 'en');
    expect('actor' in without).toBe(false);
    expect('actor' in buildSreAgentWorkflow(sreAgentWords(t('en'), 'Acme'), [], true, 'en', '')).toBe(false);
  });

  it('hands the actor to the Workflows app’s intent, which declares it', () => {
    openInWorkflows(buildSreAgentWorkflow(sreAgentWords(t('en'), 'Acme'), [], true, 'en', SERVICE_USER));
    expect(vi.mocked(openIntentInNewTab).mock.calls[0]?.[0]).toMatchObject({ actor: SERVICE_USER });
    vi.mocked(openIntentInNewTab).mockClear();
    openInWorkflows(buildSreAgentWorkflow(sreAgentWords(t('en'), 'Acme'), [], true, 'en'));
    expect('actor' in (vi.mocked(openIntentInNewTab).mock.calls[0]?.[0] ?? {})).toBe(false);
  });

  it('gives the service user the permission to run the agent', () => {
    expect(DETECTOR_ACTOR_POLICY.split('\n')).toContain('ALLOW ai:operator:execute;');
  });

  it('says in the kit who the workflow runs as — or that it runs as whoever saves it', () => {
    render(
      <AppRoot>
        <MemoryRouter>
          <OpenAccess>
            <StudioProvider>
              <SreAgentKit />
            </StudioProvider>
          </OpenAccess>
        </MemoryRouter>
      </AppRoot>,
    );
    const box = screen.getByTestId('builder-sre-actor');
    expect(box.getAttribute('data-state')).toBe('none');
    expect(box.textContent).toContain('ai:operator:execute');
    expect(screen.getByTestId('builder-sre-actor-settings').getAttribute('href')).toBe('/settings?tab=automation');
  });
});

describe('the SRE Agent’s e-mail goes out whether the agent answered or not (3.9.6)', () => {
  const flow = (locale: Locale = 'en') => buildSreAgentWorkflow(sreAgentWords(t(locale), 'Acme'), ['team@example.com'], false, locale, SERVICE_USER);

  it('waits for both annotations, whichever ran', () => {
    expect(flow().tasks.notify_team).toMatchObject({
      predecessors: ['annotate_result', 'annotate_failure'],
      conditions: { states: { annotate_result: 'ANY', annotate_failure: 'ANY' } },
    });
  });

  it('reads the agent’s text with the failure note as its fallback — the same predicate as the annotations', () => {
    const content = String(flow().tasks.notify_team?.input.content);
    expect(content).toContain(guardedRead('run_agent', 'text', jinjaString(textFor('sre.wf.failureDescription', 'en'))));
    expect(content).toContain('(result("run_agent")["text"] | default("") | trim) | length > 0');
    // The triage's body follows, under its own heading.
    expect(content).toContain('### PoC triage');
    expect(content).toContain('result("poc_triage")["body"]');
  });

  it('never reads another task’s result without a fallback', () => {
    for (const locale of ['en', 'pt-BR', 'es'] as const) {
      const tasks = flow(locale).tasks;
      // The result annotation reads the text bare on purpose: it runs only when the agent answered.
      const text = JSON.stringify(Object.fromEntries(Object.entries(tasks).filter(([name]) => name !== 'annotate_result')));
      const reads = [...text.matchAll(/result\(\\"[a-z_]+\\"\)\[\\"[a-z]+\\"\]( \| default)?/g)];
      expect(reads.length).toBeGreaterThan(4);
      expect(reads.filter((read) => read[1] === undefined)).toEqual([]);
    }
  });

  it('keeps the texts put inside a Jinja string free of quotes, backslashes and braces', () => {
    for (const key of ['sre.wf.failureDescription', 'sre.wf.triageMissing'] as const) {
      for (const locale of ['en', 'pt-BR', 'es'] as const) expect(textFor(key, locale)).not.toMatch(/["\\{}]/);
    }
    expect(jinjaString('a "b" \\ c\nd')).toBe('"a \\"b\\" \\\\ c d"');
  });
});

describe('What’s new (3.9.6)', () => {
  it('opens on 3.9.6, in three languages', () => {
    expect(WHATS_NEW.some((entry) => entry.key === 'help.whatsNew.i134')).toBe(false); // 3.9.16 opens it now: i134 left the ten
    expect(WHATS_NEW).toHaveLength(10);
    for (const locale of ['en', 'pt-BR', 'es'] as const) expect(textFor('help.whatsNew.i134', locale)).toMatch(/^3\.9\.6 — /);
  });
});
