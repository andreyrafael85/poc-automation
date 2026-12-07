import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';

import { AppRoot } from '@dynatrace/strato-components/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OpenAccess } from '../config/AccessContext';
import { StudioProvider } from '../config/StudioContext';
import { sreAgentWords } from '../features/builder/SreAgentKit';
import { ANNOTATE_ACTION, buildSreAgentWorkflow, RUN_AGENT_ACTION, SRE_PROBLEM_FILTER, TRIAGE_ACTION } from '../features/builder/pocAutomation';
import { textFor, translate, type Locale, type StringKey } from '../i18n/strings';
import { kitFromSearch, PocBuilder, searchFor } from '../pages/PocBuilder';
import { openIntentInNewTab } from '../utils/newTab';

vi.mock('../utils/newTab', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/newTab')>();
  return { ...actual, openIntentInNewTab: vi.fn() };
});

/**
 * 3.9.5 (proposal v10, items 3 and 5): the PoC Builder's kits open in a window over their feature's page, and the SRE Agent
 * kit on Workflows.
 */

const root = (() => {
  let dir = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    try {
      readFileSync(join(dir, 'app.config.json'));
      return dir;
    } catch {
      dir = join(dir, '..');
    }
  }
  return process.cwd();
})();
const source = (file: string) => readFileSync(join(root, file), 'utf8');

/** The address the router holds, shown so a test can read it. */
const Address = () => {
  const location = useLocation();
  return <output data-testid="address">{location.search}</output>;
};

const mount = (entry = '/builder') =>
  render(
    <AppRoot>
      <MemoryRouter initialEntries={[entry]}>
        <OpenAccess>
          <StudioProvider>
            <PocBuilder />
            <Address />
          </StudioProvider>
        </OpenAccess>
      </MemoryRouter>
    </AppRoot>,
  );

const t = (locale: Locale) => (key: StringKey, values?: Record<string, string>) => translate(key, locale, values);

afterEach(() => {
  vi.mocked(openIntentInNewTab).mockClear();
});

describe('a kit in a window over its feature’s page (3.9.5)', () => {
  it('opens over the page, keeps the page beneath, and moves to the previous and next kit', async () => {
    mount();
    fireEvent.click(screen.getByTestId('builder-feature-workflows'));
    fireEvent.click(screen.getByTestId('builder-open-triage'));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByTestId('builder-kit-page').getAttribute('data-kit')).toBe('triage');
    // The feature's page stays drawn under the window.
    expect(screen.getByTestId('builder-page-workflows')).toBeTruthy();
    // The header: the way it was reached, the name and the state; the form on the left, what it is on the right.
    expect(dialog.textContent).toContain('PoC Builder / Workflows');
    expect(within(dialog).getByTestId('builder-kit-state')).toBeTruthy();
    expect(within(dialog).getByTestId('builder-wf-kit')).toBeTruthy();
    expect(within(dialog).getByTestId('builder-kit-about').textContent).toContain('What has to be ready');
    // The first kit has no previous one; the next is the SRE Agent.
    expect(within(dialog).queryByTestId('builder-kit-prev')).toBeNull();
    expect(within(dialog).getByTestId('builder-kit-next').textContent).toBe('Next kit: SRE Agent');
    fireEvent.click(within(dialog).getByTestId('builder-kit-next'));
    expect(screen.getByTestId('builder-kit-page').getAttribute('data-kit')).toBe('sre');
    expect(screen.getByTestId('builder-kit-prev').getAttribute('aria-label')).toBe('Previous kit: Triage by e-mail');
    fireEvent.click(screen.getByTestId('builder-kit-prev'));
    expect(screen.getByTestId('builder-kit-page').getAttribute('data-kit')).toBe('triage');
    fireEvent.click(screen.getByTestId('builder-sheet-close'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByTestId('builder-page-workflows')).toBeTruthy();
  });

  it('closes on Esc', async () => {
    mount();
    fireEvent.click(screen.getByTestId('builder-feature-synthetic'));
    const trigger = screen.getByTestId('builder-open-http');
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog');
    // The focus moves into the window…
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByTestId('builder-page-synthetic')).toBeTruthy();
    // …and comes back to the card that opened it.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('builder-open-http')));
  });

  it('keeps the kit’s own confirmation working inside the window, and nothing is created by opening it', async () => {
    mount();
    fireEvent.click(screen.getByTestId('builder-feature-dashboards'));
    expect(screen.queryByTestId('dash3-create-sre')).toBeNull();
    fireEvent.click(screen.getByTestId('builder-details-sre'));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByTestId('dash3-create-sre'));
    // The confirmation shows inside the window, above the rest of the form.
    expect(within(dialog).getByTestId('dash3-confirm-sre')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('builder-sheet-close'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Nothing was created: the card still offers to create.
    expect(screen.getByTestId('builder-details-sre').textContent).toBe('See and create');
  });

  it('writes the open kit in the address and opens it from the address', async () => {
    mount();
    fireEvent.click(screen.getByTestId('builder-feature-workflows'));
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe('?kit=workflows'));
    fireEvent.click(screen.getByTestId('builder-open-sre'));
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe('?kit=workflows&item=sre'));
    fireEvent.click(screen.getByTestId('builder-sheet-close'));
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe('?kit=workflows'));
  });

  it('reopens a dashboard’s window from its link, and keeps the older links working', () => {
    const { unmount } = mount('/builder?kit=dashboards&item=overview&locale=en');
    expect(screen.getByTestId('builder-kit-page').getAttribute('data-kit')).toBe('dash-overview');
    expect(screen.getByTestId('builder-page-dashboards')).toBeTruthy();
    unmount();
    mount('/builder?kit=dashboards');
    expect(screen.getByTestId('builder-page-dashboards')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reads and writes the address purely, other parameters kept', () => {
    expect(kitFromSearch('?kit=dashboards&item=overview')).toEqual({ page: 'dashboards', open: 'dash-overview' });
    expect(kitFromSearch('?kit=workflows&item=sre')).toEqual({ page: 'workflows', open: 'sre' });
    expect(kitFromSearch('?kit=workflows')).toEqual({ page: 'workflows', open: null });
    expect(kitFromSearch('?kit=inventory&item=x')).toEqual({ page: 'inventory', open: null });
    expect(kitFromSearch('?item=sre')).toEqual({ page: 'home', open: null });
    expect(kitFromSearch('?kit=nope')).toEqual({ page: 'home', open: null });
    expect(kitFromSearch('?kit=slos&item=<script>')).toEqual({ page: 'slos', open: null });
    expect(searchFor('?locale=es', 'dashboards', 'dash-cloud')).toBe('?locale=es&kit=dashboards&item=cloud');
    expect(searchFor('?locale=es&kit=dashboards&item=cloud', 'home', null)).toBe('?locale=es');
    expect(searchFor('', 'home', null)).toBe('');
  });

  it('is a large Strato Modal that takes the whole screen on a phone, and the overview and inventory stay pages', () => {
    const page = source('ui/app/pages/PocBuilder.tsx');
    expect(page).toContain('size="large"');
    expect(page).toContain('className="pvs-v9-kitmodal"');
    expect(page).not.toContain('<Sheet');
    expect(source('ui/app/features/v9/v9.css')).toMatch(/\.pvs-v9-kitmodal\.pvs-v9-kitmodal \{\s*width: 100vw;/);
    expect(page).toMatch(/if \(page === 'home' \|\| page === 'inventory' \|\|/);
  });
});

describe('the SRE Agent kit (3.9.5)', () => {
  it('sits on Workflows, beside the triage, and is counted there', () => {
    mount();
    // 3.9.8: six kits on Workflows (the daily problem-impact report joined them); 3.9.9: seven, with the first day.
    expect(screen.getByTestId('builder-feature-workflows').textContent).toContain('7');
    fireEvent.click(screen.getByTestId('builder-feature-workflows'));
    const kits = [...screen.getByTestId('builder-page-workflows').querySelectorAll('[data-testid^="builder-kit-"]')].map((kit) => kit.getAttribute('data-testid'));
    expect(kits).toEqual(['builder-kit-triage', 'builder-kit-sre', 'builder-kit-impact', 'builder-kit-firstday', 'builder-kit-weekly', 'builder-kit-capacity', 'builder-kit-tokens']);
    expect(screen.getByTestId('builder-kit-sre').textContent).toContain('SRE Agent');
  });

  it('builds the workflow: the trigger, the annotations, the triage, the agent and the conditions', () => {
    const flow = buildSreAgentWorkflow(sreAgentWords(t('en'), 'Acme'), [], true, 'en');
    expect(flow.title).toBe('PoC SRE Agent — Acme');
    expect(flow.isPrivate).toBe(false);
    expect(flow.trigger.eventTrigger.isActive).toBe(true);
    expect(flow.trigger.eventTrigger.triggerConfiguration).toMatchObject({
      type: 'davis-problem',
      value: { analysisReady: true, categories: { availability: true, error: true, slowdown: true, resource: true, custom: true }, customFilter: SRE_PROBLEM_FILTER },
    });
    expect(SRE_PROBLEM_FILTER).toBe('dt.davis.is_duplicate == false and not isNull(root_cause_entity_id)');
    expect(Object.keys(flow.tasks)).toEqual(['annotate_start', 'poc_triage', 'run_agent', 'annotate_result', 'annotate_failure']);
    const { annotate_start: start, poc_triage: triage, run_agent: agent, annotate_result: result, annotate_failure: failure } = flow.tasks;
    expect(start?.action).toBe(ANNOTATE_ACTION);
    expect(ANNOTATE_ACTION).toBe('dynatrace.davis.problems:annotate-and-link');
    expect(start?.input).toEqual({
      annotationId: '{{ event()["event.id"] }}',
      annotationSource: 'PoC Automation · SRE Agent',
      eventName: 'SRE Agent — investigation started',
      eventDescription: textFor('sre.wf.startDescription', 'en'),
      problemId: '{{ event()["event.id"] }}',
    });
    expect(triage).toMatchObject({ action: TRIAGE_ACTION, input: { problemId: '{{ event()["event.id"] }}', language: 'en' }, predecessors: ['annotate_start'] });
    expect(TRIAGE_ACTION).toBe('my.poc.automation:poc-triage');
    expect(agent?.action).toBe(RUN_AGENT_ACTION);
    expect(RUN_AGENT_ACTION).toBe('dynatrace.davis.workflow.actions:run-agent');
    expect(agent?.predecessors).toEqual(['poc_triage']);
    expect(agent?.conditions).toEqual({ states: { poc_triage: 'ANY' } });
    const { prompt, ...agentInput } = agent?.input ?? {};
    expect(agentInput).toEqual({ agent: 'dt-system-incident-agent', agentTemplate: 'dt-system-incident-agent', agentType: 'incident-agent', builtIn: true });
    expect(prompt).toContain('problem {{ event()["display_id"] }}');
    expect(prompt).toContain('Answer in English');
    // 3.9.6: the triage's summary read with a fallback (tests/v396.test.tsx).
    expect(String(prompt)).toContain('result("poc_triage")["summary"]');
    expect(result?.predecessors).toEqual(['run_agent']);
    expect(result?.conditions?.custom).toBe('{{ (result("run_agent")["text"] | default("") | trim | length) > 0 }}');
    expect(result?.input).toMatchObject({ annotationId: '{{ event()["event.id"] }}-sre-agent', eventName: 'SRE Agent — root cause analysis', eventDescription: '{{ result("run_agent")["text"] }}' });
    expect(failure?.predecessors).toEqual(['run_agent']);
    expect(failure?.conditions).toMatchObject({ states: { run_agent: 'ANY' }, custom: '{{ (result("run_agent")["text"] | default("") | trim | length) == 0 }}' });
    expect(failure?.action).toBe(ANNOTATE_ACTION);
    // No script anywhere: every task is a platform or app action.
    expect(Object.values(flow.tasks).some((task) => /javascript/i.test(task.action))).toBe(false);
  });

  it('adds the e-mail only when the SE gives addresses', () => {
    const flow = buildSreAgentWorkflow(sreAgentWords(t('en'), 'Acme'), ['team@example.com'], false, 'en');
    expect(flow.isPrivate).toBe(true);
    // 3.9.6: after both annotations, the agent's text read with a fallback (tests/v396.test.tsx).
    expect(flow.tasks.notify_team).toMatchObject({ action: 'dynatrace.email:send-email', predecessors: ['annotate_result', 'annotate_failure'], input: { to: ['team@example.com'] } });
    expect(String(flow.tasks.notify_team?.input.content)).toContain('result("run_agent")["text"]');
  });

  it('writes the generated text in the screen’s language', () => {
    for (const [locale, answer, started] of [
      ['pt-BR', 'Responda em português do Brasil', 'Agente SRE — investigação iniciada'],
      ['es', 'Responda en español', 'Agente SRE — investigación iniciada'],
    ] as const) {
      const flow = buildSreAgentWorkflow(sreAgentWords(t(locale), 'Acme'), [], true, locale);
      expect(String(flow.tasks.run_agent?.input.prompt)).toContain(answer);
      expect(flow.tasks.annotate_start?.input.eventName).toBe(started);
      expect(flow.tasks.poc_triage?.input.language).toBe(locale);
    }
    // The English side of every key the kit uses is English (as the other Builder kits, v374).
    const keys = [...source('ui/app/features/builder/SreAgentKit.tsx').matchAll(/\bt\('([a-zA-Z0-9_.]+)'/g)].map((match) => match[1] ?? '');
    expect(keys.length).toBeGreaterThan(15);
    expect(keys.filter((key) => /[ãõçáéíóúâêô]|\b(não|para|dos|das|sem|está|você)\b/i.test(textFor(key as StringKey, 'en')))).toEqual([]);
  });

  it('is handed to the Workflows app by its intent or as .json — never written by the app', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    mount('/builder?kit=workflows&item=sre');
    const dialog = screen.getByRole('dialog');
    const open = within(dialog).getByTestId('builder-sre-open');
    expect(open.hasAttribute('disabled')).toBe(false);
    expect(within(dialog).getByTestId('builder-sre-download').hasAttribute('disabled')).toBe(false);
    fireEvent.click(open);
    await waitFor(() => expect(openIntentInNewTab).toHaveBeenCalledTimes(1));
    const payload = vi.mocked(openIntentInNewTab).mock.calls[0]?.[0] as { tasks: Record<string, { action: string }> };
    expect(Object.values(payload.tasks).map((task) => task.action)).toContain(RUN_AGENT_ACTION);
    const urls = fetchSpy.mock.calls.map((call) => (call[0] instanceof Request ? call[0].url : String(call[0])));
    expect(urls.filter((url) => url.includes('/platform/automation'))).toEqual([]);
    fetchSpy.mockRestore();
    expect(source('ui/app/features/builder/SreAgentKit.tsx')).not.toContain('/platform/automation');
    expect(source('ui/app/features/builder/pocAutomation.ts')).not.toContain('/platform/automation/');
    // Not in the register nor the clean-up (the workflow lives in the Workflows app).
    expect(source('ui/app/features/builder/PocAutomationKits.tsx')).not.toContain('sre');
  });
});
