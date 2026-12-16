import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { WHATS_NEW } from '../components/HelpPanels';
import { chainStillReading } from '../features/wrapup/captures';
import type { QueryOutcome } from '../hooks/useCatalogQuery';
import { textFor } from '../i18n/strings';
import { redactText } from '../utils/sanitize';

/**
 * 3.9.16 — the fix of 3.9.15, from the follow-up review of the internal asset library's pull request 99 (2026-12-11): the
 * review's two cases, the cases around them, a seeded sweep over thousands of quoted secrets, and the capture's wait.
 */

const root = join(__dirname, '..', '..', '..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');
const twice = (value: unknown) => JSON.stringify(JSON.stringify(value));
const thrice = (value: unknown) => JSON.stringify(twice(value));

describe('3.9.16 — escaped quotes and dangling escapes (review: “Redact escaped quotes and dangling escapes”)', () => {
  it('redacts the review’s own case whole, and keeps the next key readable', () => {
    const text = twice({ password: 'prefix' + '"' + 'SECRET_SUFFIX', user: 'ana' }); // the review's value, split for the secret scanner
    const out = redactText(text);
    expect(out).not.toContain('SECRET_SUFFIX');
    expect(out).not.toContain('prefix');
    expect(out).toContain('\\"user\\":\\"ana\\"');
  });

  it('closes a once-escaped value exactly: an escaped backslash, a quote after it, a single quote inside', () => {
    for (const value of ['abc\\', 'a\\"SECRET', "pre'SECRET", 'x\\\\y']) {
      const out = redactText(twice({ password: value, user: 'ana' }));
      expect(out, value).toBe('"{\\"password\\":[redacted],\\"user\\":\\"ana\\"}"');
    }
  });

  it('redacts values written as a string three times over (never leaving the secret, at worst taking a delimiter more)', () => {
    for (const value of ['p"SECRET3', 'SECRET3\\', "x'SECRET3"]) {
      const out = redactText(thrice({ password: value, user: 'ana' }));
      expect(out, value).not.toContain('SECRET3');
      expect(out).toContain('ana');
    }
  });

  it('redacts a quoted value cut right after a backslash, double- or single-quoted, to the end of its line only', () => {
    expect(redactText('password="abc\\')).toBe('password=[redacted]');
    expect(redactText("password='abc\\")).toBe('password=[redacted]');
    expect(redactText('password="abc\\\nnext line')).toBe('password=[redacted]\nnext line');
    expect(redactText(twice({ password: 'abcSECRET' }).slice(0, 26))).not.toContain('SECRET');
  });

  it('keeps every case 3.9.15 settled', () => {
    expect(redactText('{"password":"example-secret"}')).toBe('{"password":[redacted]}');
    expect(redactText('{"password": "a\\"b"}')).toBe('{"password": [redacted]}');
    expect(redactText('password="C:\\dir\\"')).toBe('password=[redacted]');
    expect(redactText('{\\"password\\":\\"x\\",\\"user\\":\\"ana\\"}')).toBe('{\\"password\\":[redacted],\\"user\\":\\"ana\\"}');
    expect(redactText('GET /login?user=ana&password=hunter2&next=/home api_key: "abc 123" token=eyJ0 secret=\'s3\'')).toBe(
      'GET /login?user=ana&password=[redacted]&next=/home api_key: [redacted] token=[redacted] secret=[redacted]',
    );
    expect(redactText('auth-token-service answered 200')).toBe('auth-token-service answered 200');
  });

  it('never leaves a secret readable over a seeded sweep of quoted values, escaped 0–2 times over, closed or cut', () => {
    let seed = 2026_12_11;
    const random = () => (seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff) / 0x7fffffff;
    const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;
    const leaks: string[] = [];
    for (let i = 0; i < 3000; i++) {
      let core = '';
      for (let j = 1 + Math.floor(random() * 8); j > 0; j--) core += pick([...'abc "\'\\:,}{=xy']);
      const marker = `MRK${i}x`;
      const value = (random() < 0.5 ? core + marker : marker + core) + (random() < 0.3 ? core : '');
      let text = JSON.stringify({ [pick(['password', 'token', 'api_key', 'secret'])]: value, user: 'ana' });
      for (let level = Math.floor(random() * 3); level > 0; level--) text = JSON.stringify(text);
      if (random() < 0.3) text = text.slice(0, text.indexOf(marker) + marker.length + Math.floor(random() * 6));
      if (redactText(text).includes(marker)) leaks.push(text);
    }
    expect(leaks).toEqual([]);
  });
});

describe('3.9.16 — the capture waits for the competitors’ agents (review: “Wait for comp.agents before capturing the deck”)', () => {
  const read5 = (agents: QueryOutcome, others: QueryOutcome = 'ok') => [others, others, others, others, agents].map((outcome) => ({ outcome }));

  it('waits while only the agents are still reading, and photographs once every read answered', () => {
    expect(chainStillReading(read5('loading'))).toBe(true);
    expect(chainStillReading(read5('ok'))).toBe(false);
    expect(chainStillReading(read5('empty'))).toBe(false);
    expect(chainStillReading(read5('no-permission'))).toBe(false);
    expect(chainStillReading(read5('ok', 'loading'))).toBe(true);
  });

  it('reads the agents and the chain’s other reads in the capture’s guard', () => {
    const captures = read('ui/app/features/wrapup/captures.tsx');
    expect(captures).toContain("const agents = useCatalogQuery('comp.agents', scope);");
    expect(captures).toContain('chainStillReading([inventory, problems, mttx, recurrent, agents])');
  });
});

describe('3.9.16 — What’s new', () => {
  it('opens on 3.9.16 in three languages and keeps ten', () => {
    expect(WHATS_NEW[3]).toEqual({ key: 'help.whatsNew.i144', published: '2026-12-11' }); // 3.9.19: fourth
    expect(WHATS_NEW).toHaveLength(10);
    for (const locale of ['en', 'pt-BR', 'es'] as const) expect(textFor('help.whatsNew.i144', locale)).toMatch(/^3\.9\.16 — /);
  });
});
