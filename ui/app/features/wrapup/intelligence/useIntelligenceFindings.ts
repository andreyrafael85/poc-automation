import { useCallback, useMemo, useRef, useState } from 'react';

import { copilotClient } from '@dynatrace-sdk/client-davis-copilot';

import type { Locale } from '../../../i18n/locales';
import { factsKey, findingsPrompt, parseFindingsReport, type DeckFact, type FindingsReport, type IntelligenceFinding } from './findings';

/**
 * 3.9.14 (item A6): the findings asked of Dynatrace Intelligence for a deck — on the SE's click only, never on a render
 * (the call consumes the platform's AI capacity), once per set of facts (a refresh of the page that changes no fact asks
 * nothing again), through the platform's own SDK (`davis-copilot:conversations:execute`, declared since 3.9.0 for Pulse),
 * with the person's own permissions. Each finding is listed with a box: ticked, it enters the deck; the customer deck takes
 * only what the SE ticked (the boxes start unticked in the customer profile, ticked in the SE's).
 */

export type FindingsPhase = 'idle' | 'busy' | 'done' | 'failed';

export interface IntelligenceState {
  phase: FindingsPhase;
  /** The facts key and the profile the findings were asked for: with other facts or another profile they are not shown. */
  askedKey: string | null;
  askedProfile: 'customer' | 'se' | null;
  findings: IntelligenceFinding[];
  /** The ids of the findings ticked for the deck. */
  included: ReadonlySet<string>;
  /** The platform's words when the call failed, already a plain string. */
  error: string | null;
  /** True when the answer parsed to no usable line. */
  empty: boolean;
  /** 3.9.17: how many lines the answer gave in the agreed form, and why some were left out. */
  report?: Omit<FindingsReport, 'findings'>;
}

export interface IntelligenceControls extends IntelligenceState {
  /** Ask (again) for the current facts. */
  ask: () => void;
  toggle: (factId: string) => void;
  /** The findings that enter the deck, in the answer's order. */
  kept: IntelligenceFinding[];
  /** How many facts the question would carry. */
  factCount: number;
}

/** The app's id in the manifest (`app.config.json`), the origin the platform records for the question. */
const ORIGIN_APP = 'my.poc.automation';

const answered = new Map<string, FindingsReport>();

/** Visible for tests: the cache of answers by facts key. */
export function resetIntelligenceCache(): void {
  answered.clear();
}

export function useIntelligenceFindings(args: { facts: readonly DeckFact[]; locale: Locale; profile: 'customer' | 'se' }): IntelligenceControls {
  const { facts, locale, profile } = args;
  const key = useMemo(() => factsKey(facts), [facts]);
  const [state, setState] = useState<IntelligenceState>({ phase: 'idle', askedKey: null, askedProfile: null, findings: [], included: new Set(), error: null, empty: false });
  const inFlight = useRef<string | null>(null);

  const settle = useCallback(
    ({ findings, lines, dropped }: FindingsReport) => {
      setState({ phase: 'done', askedKey: key, askedProfile: profile, findings, included: new Set(profile === 'se' ? findings.map((finding) => finding.factId) : []), error: null, empty: findings.length === 0, report: { lines, dropped } });
    },
    [profile, key],
  );

  const ask = useCallback(() => {
    if (facts.length === 0 || inFlight.current === key) return;
    const cached = answered.get(key);
    if (cached !== undefined) {
      settle(cached);
      return;
    }
    inFlight.current = key;
    setState({ phase: 'busy', askedKey: key, askedProfile: profile, findings: [], included: new Set(), error: null, empty: false });
    const prompt = findingsPrompt(facts, locale);
    void (async () => {
      try {
        const response = await copilotClient.recommenderConversation({
          body: {
            text: prompt.text,
            context: [{ type: 'instruction', value: prompt.instruction }],
            annotations: { origin_app: ORIGIN_APP, prompt_version: 'deck-findings-v2' },
          },
        });
        if (inFlight.current !== key) return;
        inFlight.current = null;
        const text = Array.isArray(response) ? '' : typeof response?.text === 'string' ? response.text : '';
        const report = parseFindingsReport(text, facts);
        answered.set(key, report);
        settle(report);
      } catch (error) {
        if (inFlight.current !== key) return;
        inFlight.current = null;
        const message = error instanceof Error ? error.message : String(error);
        setState({ phase: 'failed', askedKey: key, askedProfile: profile, findings: [], included: new Set(), error: message.slice(0, 200), empty: false });
      }
    })();
  }, [facts, key, locale, profile, settle]);

  const toggle = useCallback((factId: string) => {
    setState((prev) => {
      const included = new Set(prev.included);
      if (included.has(factId)) included.delete(factId);
      else included.add(factId);
      return { ...prev, included };
    });
  }, []);

  // Findings asked for other facts (a refresh changed a figure) or in the other profile are never shown nor kept: the deck
  // of a profile carries only what was asked in it, over the figures it shows now.
  const current = state.askedKey === key && state.askedProfile === profile;
  const shown: IntelligenceState = current ? state : { phase: 'idle', askedKey: null, askedProfile: null, findings: [], included: new Set(), error: null, empty: false };
  const kept = useMemo(() => shown.findings.filter((finding) => shown.included.has(finding.factId)), [shown.findings, shown.included]);
  return { ...shown, ask, toggle, kept, factCount: facts.length };
}
