import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppRoot } from '@dynatrace/strato-components/core';
import { HostsIcon } from '@dynatrace/strato-icons';

import { WHATS_NEW } from '../components/HelpPanels';
import { StudioProvider } from '../config/StudioContext';
import { rankDiscoveries, type Rankable } from '../features/discoveries/ranking';
import { problemCategoryLabel } from '../features/problems/categoryLabel';
import { DEFAULT_PROBLEM_ID, withDefaultProblemId } from '../features/triage/triageInput';
import { absenceOf } from '../features/value/useValueChain';
import { ValueChain, type ChainLink } from '../features/value/ValueChain';
import { hoursCategoryName } from '../features/value/HoursBreakdown';
import { textFor } from '../i18n/strings';
import { parseCloudType } from '../models/cloudServices';
import { ownKey } from '../utils/ownKey';
import { redactText } from '../utils/sanitize';
import { localizeSentinel } from '../utils/sentinels';

/**
 * 3.9.15 — the fix of 3.9.14, from the review of the internal asset library's pull request 97 (2026-12-11): each finding of the
 * review with the case it described and the cases around it, so the fix holds and nothing that worked before moves.
 */

const root = join(__dirname, '..', '..', '..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');

describe('3.9.15 — secrets in quoted keys are redacted (review: “Redact quoted JSON keys and escaped values”)', () => {
  it('redacts the review’s own case and the forms around it, keeping the key', () => {
    expect(redactText('{"password":"example-secret"}')).toBe('{"password":[redacted]}');
    expect(redactText('{"password" : "x", "user": "ana"}')).toBe('{"password" : [redacted], "user": "ana"}');
    expect(redactText("{'api_key': 'k1'}")).toBe("{'api_key': [redacted]}");
    expect(redactText('"sessionid":12345,"x":1')).toBe('"sessionid":[redacted],"x":1');
  });

  it('redacts a value with escaped quotes, JSON written inside a string, and a value cut before its closing quote', () => {
    expect(redactText('{"password": "a\\"b"}')).toBe('{"password": [redacted]}');
    expect(redactText('{\\"password\\":\\"x\\",\\"user\\":\\"ana\\"}')).toBe('{\\"password\\":[redacted],\\"user\\":\\"ana\\"}');
    expect(redactText('"token":"abc')).toBe('"token":[redacted]');
  });

  it('still redacts a quoted value ending in a backslash, which the suggested pattern of the review left readable', () => {
    expect(redactText('password="C:\\dir\\"')).toBe('password=[redacted]');
  });

  it('stops an unclosed value at the end of its line, so the next line still reads', () => {
    expect(redactText('line1 password="unclosed\nline2 keeps')).toBe('line1 password=[redacted]\nline2 keeps');
  });

  it('leaves what it redacted before exactly as it was', () => {
    const line = 'GET /login?user=ana&password=hunter2&next=/home api_key: "abc 123" token=eyJ0 secret=\'s3\'';
    expect(redactText(line)).toBe('GET /login?user=ana&password=[redacted]&next=/home api_key: [redacted] token=[redacted] secret=[redacted]');
    expect(redactText('auth-token-service answered 200')).toBe('auth-token-service answered 200');
    expect(redactText('Workload sqs-demo restarted 681 times in cluster loan-app-dynakube')).toBe('Workload sqs-demo restarted 681 times in cluster loan-app-dynakube');
  });
});

describe('3.9.15 — lookups answer only for their own keys (review: “Restrict sentinel lookups to own properties”)', () => {
  const t = (key: string) => `T(${key})`;
  const members = ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf'];

  it('keeps a tenant value spelled like an object member as it is, in every table keyed by tenant text', () => {
    for (const value of members) {
      expect(localizeSentinel(value, t as never), value).toBe(value);
      expect(localizeSentinel(value, t as never, { booleans: true }), value).toBe(value);
      expect(problemCategoryLabel(value, t as never), value).toBe(value);
      expect(hoursCategoryName(value, t as never), value).toBe(value);
      expect(parseCloudType(value), value).toBeNull();
      expect(ownKey({ a: 1 }, value), value).toBeUndefined();
    }
  });

  it('still translates the values it knows', () => {
    expect(localizeSentinel('Not reported', t as never)).toBe('T(common.notReported)');
    expect(localizeSentinel('Yes', t as never, { booleans: true })).toBe('T(common.yes)');
    expect(localizeSentinel('Yes', t as never)).toBe('Yes');
    expect(problemCategoryLabel('ERROR', t as never)).toBe('T(p.rca.cat.error)');
  });

  it('is used wherever a service type is named', () => {
    for (const file of ['ui/app/pages/Topology.tsx', 'ui/app/features/topology/CallMap.tsx']) {
      expect(read(file)).toContain('ownKey(SERVICE_TYPE_KEY, type)');
      expect(read(file)).not.toContain('SERVICE_TYPE_KEY[type]');
    }
  });
});

describe('3.9.15 — a missing figure of the value chain says why (review: “Preserve unavailable-query reasons in telemetry labels”)', () => {
  it('weighs the reads: still reading, then not allowed, then failed; only an answer with nothing is “no telemetry”', () => {
    expect(absenceOf(['loading'])).toBe('loading');
    expect(absenceOf(['deferred'])).toBe('loading');
    expect(absenceOf(['no-permission', 'error'])).toBe('no-permission');
    expect(absenceOf(['error'])).toBe('failed');
    expect(absenceOf(['refused'])).toBe('failed');
    expect(absenceOf(['scan-limit'])).toBe('failed');
    expect(absenceOf(['ok'], true)).toBe('failed');
    expect(absenceOf(['empty'])).toBe('no-telemetry');
    expect(absenceOf(['ok'])).toBe('no-telemetry');
    expect(absenceOf(['loading', 'no-permission'])).toBe('loading');
  });

  it('draws the reason as the figure’s evidence badge, and the measured class when the figure is there', () => {
    const link = (key: string, value: string | null, absent?: ChainLink['absent']): ChainLink => ({
      key, Icon: HostsIcon, family: 'blue-turquoise', step: key, value, caption: key, provenance: 'observed', ...(absent === undefined ? {} : { absent }),
    });
    const { container } = render(
      <AppRoot>
        <StudioProvider>
          <ValueChain links={[link('a', null, 'loading'), link('b', null, 'no-permission'), link('c', null), link('d', '42', 'failed')]} label="chain" />
        </StudioProvider>
      </AppRoot>,
    );
    const badges = [...container.querySelectorAll('[data-provenance]')].map((element) => element.getAttribute('data-provenance'));
    expect(badges).toEqual(['loading', 'no-permission', 'no-telemetry', 'observed']);
  });

  it('is fed by the reads each link depends on, and the Tech Wrapup photographs the chain only once they answered', () => {
    const source = read('ui/app/features/value/useValueChain.ts');
    expect(source).toContain('absent: absenceOf([inventory.outcome], outage)');
    expect(source).toContain('absent: absenceOf([recurrent.outcome])');
    // 3.9.16: the guard became `chainStillReading` over the chain's five reads (the competitors' agents added); see v3916.
    expect(read('ui/app/features/wrapup/captures.tsx')).toContain('chainStillReading([inventory, problems, mttx, recurrent, agents])');
  });
});

describe('3.9.15 — the triage action saves the problem id it shows (review: “Initialize the saved trigger expression”)', () => {
  it('writes the trigger’s expression into an input that has none, and nothing into one that has it', () => {
    expect(withDefaultProblemId({})).toEqual({ problemId: DEFAULT_PROBLEM_ID });
    expect(withDefaultProblemId(undefined)).toEqual({ problemId: DEFAULT_PROBLEM_ID });
    expect(withDefaultProblemId({ language: 'es' })).toEqual({ language: 'es', problemId: DEFAULT_PROBLEM_ID });
    expect(withDefaultProblemId({ problemId: '{{ event()["event.id"] }}', language: 'pt-BR' })).toBeNull();
    // A field the person cleared stays cleared: the action then says the id is not valid, as before.
    expect(withDefaultProblemId({ problemId: '' })).toBeNull();
  });

  it('does it once, when the form opens', () => {
    const widget = read('actions/poc-triage.widget.tsx');
    expect(widget).toContain('const initialised = React.useRef(false);');
    expect(widget).toContain('const filled = withDefaultProblemId(value);');
  });
});

describe('3.9.15 — a limitation of the review comes after every measured finding (review summary: gaps ahead of positive findings)', () => {
  const measured = (id: string, severity: Rankable['severity']) => ({ id, severity });
  const gap = (id: string, severity: Rankable['severity'] = 'critical') => ({ id, severity, gap: 'no-permission' as const });

  it('lists a measured positive finding before a limitation', () => {
    const ranked = rankDiscoveries([gap('security-gap'), measured('good', 'positive'), measured('crash', 'critical')]);
    expect(ranked.map((item) => item.id)).toEqual(['crash', 'good', 'security-gap']);
  });

  it('still keeps the limitation when positives fill the list, in place of the weakest one', () => {
    const many = [1, 2, 3, 4, 5, 6].map((n) => measured(`p${n}`, 'positive'));
    const ranked = rankDiscoveries([...many, gap('security-gap')]);
    expect(ranked).toHaveLength(6);
    expect(ranked.at(-1)?.id).toBe('security-gap');
    expect(ranked.filter((item) => item.id.startsWith('p'))).toHaveLength(5);
  });
});

describe('3.9.15 — What’s new', () => {
  it('opens on 3.9.15 in three languages and keeps ten', () => {
    expect(WHATS_NEW[1]).toEqual({ key: 'help.whatsNew.i143', published: '2026-12-11' }); // 3.9.16 opens it now
    expect(WHATS_NEW).toHaveLength(10);
    for (const locale of ['en', 'pt-BR', 'es'] as const) expect(textFor('help.whatsNew.i143', locale)).toMatch(/^3\.9\.15 — /);
  });
});
