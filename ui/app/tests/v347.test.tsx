import React from 'react';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { assumed } from '../config/assumptions';
import type { AssessmentSignals } from '../features/assessment/findings';
import { allOf, maturity, PILLARS } from '../features/assessment/maturity';
import { MaturityJourney } from '../features/assessment/MaturityJourney';
import { EN_TEXT } from '../features/insights/deriveInsights';
import { entryFor } from '../i18n/strings';

/**
 * 3.4.7 — the owner's review of 3.4.6: the maturity journey in positive words, on four pillars that advance
 * together (Visionary is not two tags away), with rings and a spectrum. (Platform adoption over time left with its page: Pulse scores adoption.)
 */

const BASE: AssessmentSignals = {
  hostModes: { fullStack: 28, infra: 6, other: 0, unknown: 0 },
  servicesInModel: 70,
  servicesWithTraffic: 70,
  servicesAboveOnePct: 2,
  clusters: 3,
  clustersWithMetrics: 3,
  webApps: 4,
  frontendsWithRealUsers: 3,
  syntheticMonitors: 6,
  publicDomainServices: 0,
  bizEvents: 100,
  saturatedHosts: 4,
  resolved: { problems: 6842, meanHours: 6.9 },
  logRecords: 1_000_000,
  logRecordsWithContext: 7_000,
  topology: null,
  vulnerabilities: { total: 120, actNow: 2, critical: 6 },
  ownedServices: 10,
  thirdPartyTools: ['Datadog'],
  vitals: null,
  workflows: { workflows: 11, executions: 1000, succeeded: 981 },
  cloudProviders: [{ provider: 'AWS', hosts: 10 }],
};

/** Everything a Visionary environment shows. */
const VISIONARY: AssessmentSignals = {
  ...BASE,
  hostModes: { fullStack: 95, infra: 5, other: 0, unknown: 0 },
  webApps: 10,
  frontendsWithRealUsers: 10,
  resolved: { problems: 40, meanHours: 2 },
  logRecordsWithContext: 900_000,
  ownedServices: 63,
  thirdPartyTools: [],
  vulnerabilities: { total: 12, actNow: 0, critical: 0 },
};

describe('the maturity model on four pillars', () => {
  it('asks every pillar at every step, so each step has four criteria', () => {
    const reading = maturity(BASE, 80);
    for (const level of [2, 3, 4, 5]) {
      const pillars = reading.criteria.filter((criterion) => criterion.level === level).map((criterion) => criterion.pillar);
      expect(pillars).toEqual([...PILLARS]);
    }
  });

  it('reaches Visionary only when the whole environment is there — not with two tags and a workflow', () => {
    expect(maturity(VISIONARY, 85).level).toBe(5);
    // The 3.4.6 shortcut the owner pointed at: business events, owner tags and fast resolution alone.
    const shortcut = { ...BASE, ownedServices: 70, resolved: { problems: 40, meanHours: 2 } };
    expect(maturity(shortcut, 85).level).toBeLessThan(5);
    // Visionary falls back as soon as one pillar slips: an index under the excellent line.
    expect(maturity(VISIONARY, 70).level).toBe(4);
    // …or one vulnerability in the act-now queue.
    expect(maturity({ ...VISIONARY, vulnerabilities: { total: 12, actNow: 1, critical: 1 } }, 85).level).toBe(4);
  });

  it('raises the lines step by step, from the assumptions register', () => {
    expect(assumed('maturity.fullStack.proficient')).toBeLessThan(assumed('maturity.fullStack.strategic'));
    expect(assumed('maturity.fullStack.strategic')).toBeLessThan(assumed('maturity.fullStack.visionary'));
    expect(assumed('maturity.logContext.strategic')).toBeLessThan(assumed('maturity.logContext.visionary'));
    expect(assumed('maturity.rum.strategic')).toBeLessThan(assumed('maturity.rum.visionary'));
  });

  it('never counts a check not read against a criterion', () => {
    expect(allOf(true, null)).toBe('unread');
    expect(allOf(false, null)).toBe('open');
    expect(allOf(true, true)).toBe('met');
    expect(maturity(BASE).criteria.find((criterion) => criterion.id === 'visibility3')?.state).toBe('unread');
  });

  it('reads each pillar on its own, for the rings', () => {
    const reading = maturity(BASE, 80);
    expect(reading.pillars.map((entry) => entry.pillar)).toEqual([...PILLARS]);
    expect(reading.pillars.find((entry) => entry.pillar === 'context')?.level).toBe(2);
  });
});

describe('the journey on the page speaks positively', () => {
  it('says where the environment is, what is in place and the next steps with Dynatrace', () => {
    render(<MaturityJourney reading={maturity(BASE, 80)} t={EN_TEXT.t} formatNumber={EN_TEXT.formatNumber} />);
    const journey = screen.getByTestId('asm-maturity');
    expect(journey.textContent).toContain('The environment is already at step 2, Foundational');
    expect(journey.textContent).toContain('Already in place with Dynatrace');
    expect(journey.textContent).toContain('Next steps with Dynatrace to reach Proficient');
    expect(journey.querySelectorAll('.pvs-mat-rings__ring')).toHaveLength(4);
    expect(journey.querySelector('.pvs-mat-spectrum__step[data-position="current"]')?.textContent).toContain('You are here');
  });

  it('drops the wording that read as a limitation of the platform', () => {
    for (const key of ['asm.mat.l1.tag', 'asm.mat.l2.tag', 'asm.mat.l1.text', 'asm.mat.l2.text'] as const) {
      const text = entryFor(key);
      expect(text.en).not.toMatch(/without|silos|late|war room/i);
      expect(text['pt-BR']).not.toMatch(/sem entendimento|sem consistência|silos|sala de guerra/i);
    }
  });
});
