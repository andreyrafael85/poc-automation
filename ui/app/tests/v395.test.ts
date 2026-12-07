import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { MASTER_PASSWORD_ITERATIONS, MASTER_VERIFIER, derive, verifyPassword } from '../config/access';

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), 'utf8');
/** Every file under a repository folder, as repository paths. */
const listFiles = (dir: string): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? listFiles(join(dir, entry.name)) : [join(dir, entry.name)]));

describe('3.9.5 — the partners\u2019 master password, encapsulated in the app (the owner, 2026-12-04)', () => {
  it('commits a real verifier — never the placeholder — so a standard deploy from GitHub carries the master password', async () => {
    expect(MASTER_VERIFIER.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(MASTER_VERIFIER.salt).not.toBe('0'.repeat(32));
    expect(MASTER_VERIFIER.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(MASTER_VERIFIER.hash).not.toBe('0'.repeat(64));
    expect(await verifyPassword('not the master password', MASTER_VERIFIER)).toBe(false);
  }, 30_000);

  it('rotates with a tool whose derivation is the app\'s own', async () => {
    const script = (await import('../../../scripts/master-verifier.mjs' as string)) as { derive?: (password: string, salt: string) => string };
    const salt = '0123456789abcdef0123456789abcdef';
    expect(MASTER_PASSWORD_ITERATIONS).toBe(600_000);
    const fromApp = await derive('a long test passphrase', salt, MASTER_PASSWORD_ITERATIONS);
    expect(script.derive?.('a long test passphrase', salt)).toBe(fromApp);
  }, 30_000);

  it('keeps the standard deploy and guards the source and the build against the placeholder', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts['deploy']).toBe('dt-app deploy');
    expect(read('scripts/deploy.sh')).not.toContain('master-verifier');
    const gates = read('scripts/release-gates.sh');
    expect(gates).toContain('master-verifier.mjs check-src');
    expect(gates).toContain('master-verifier.mjs check-dist');
  });
});

describe('3.9.5 — money for SEs only (the owner, 2026-12-04)', () => {
  it('computes pricesVisible for an SE alone and narrows it with CommercialScope', () => {
    const access = read('ui/app/config/AccessContext.tsx');
    expect(access).toContain("pricesVisible: canWork && level === 'se',");
    expect(access).toContain('pricesVisible: parent.pricesVisible && allow');
    expect(access).toContain('pricesVisible: false,');
  });

  it('shows the public rate card in Settings to an SE only', () => {
    expect(read('ui/app/pages/Settings.tsx')).toMatch(/rate card \(3\.9\.5: SEs only, @dynatrace\.com\) \*\/\}\n\s+\{access\.pricesVisible && \(/);
  });

  it('keeps the cost projection and the app consumption tabs of Licensing for SEs, mapping the tabs by id', () => {
    const licensing = read('ui/app/pages/Licensing.tsx');
    expect(licensing).toContain("pricesVisible ? ['dps', 'classic', 'projection', 'appConsumption'] : ['dps', 'classic']");
    expect(licensing).toMatch(/\{pricesVisible && \(\s*<Tab title=\{t\('p\.lic\.tab\.projection'\)\}>/);
    expect(licensing).toMatch(/\{pricesVisible && \(\s*<Tab title=\{t\('settings\.tab\.consumption'\)\}>/);
    expect(licensing).not.toContain('PROJECTION_TAB');
  });

  it('offers the SE export profile (consumption, rates and values) to an SE only', () => {
    const report = read('ui/app/pages/SeReport.tsx');
    // The report's profile — the one that opens commercial data below it — still resolves only for an SE.
    expect(report).toContain('const profile = effectiveProfile(choice, pricesVisible)');
    expect(report).toContain('<CommercialScope allow={profile === \'se\'}>');
    // 3.9.8: a partner may choose SE only for the two screen decks, whose SE profile carries no price.
    expect(report).toContain('const screenProfile = effectiveProfile(choice, commercialVisible)');
    expect(report.match(/<ExportProfileProvider value=\{screenProfile\}>/g)).toHaveLength(2);
  });

  it('keeps every price out of the screen decks, whose SE profile partners may choose (3.9.8)', () => {
    for (const dir of ['ui/app/features/wrapup/prints', 'ui/app/features/wrapup/screenauto']) {
      for (const file of listFiles(dir)) {
        if (!/\.(ts|tsx)$/.test(file) || file.includes('.generated.')) continue;
        expect(read(file), file).not.toMatch(/formatMoney|localValue|PUBLIC_QUERY_USD|rateCard/);
      }
    }
  });
});
