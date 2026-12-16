import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import JSZip from 'jszip';
import { createContext, runInContext, runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

import { autoApprove, decide, fallbackCandidates, labelsInZone, withAutoMasks, withoutFreeTextApproval } from '../features/wrapup/screenauto/autoApprove';
import { AUTO_FALLBACK, AUTO_LAYOUT, autoOverrides, autoSlots, contentComplete, evidenceNumbers, fallbackFromCapture, isLogsQueryUrl, LOGS_INTENT_QUERY, LOGS_PATTERNS_FILTER, sealOf, shotListJson, toShotList, withAutoScreens } from '../features/wrapup/screenauto/autoPlan';
import { identityFound, LAYOUTS, resolveAnchors } from '../features/wrapup/prints/plan/pinTemplates';
import { isApproved } from '../features/wrapup/prints/capture/approval';
import { LAB_PLAN, labPrint } from './fixtures/prints.lab';
import { captureWithLens, findLens, LENS_EXTENSION_IDS, LENS_KEEPALIVE_MS, LensRefusal, type LensEvent } from '../features/wrapup/screenauto/lensClient';
import { validateCustomUrl } from '../features/wrapup/prints/plan/planner';
import { DIAGNOSTICS_MAX_BYTES, withoutLensExtras } from '../features/wrapup/screenauto/lensPackage';
import { blobBytes } from '../features/wrapup/prints/capture/imageBytes';
import { BLOCKED_TENANT_SHA256 } from '../features/wrapup/prints/capture/tenantGuard';
import type { EvidencePack, PrintAsset, ShotList, ShotPlan, ShotSlot } from '../features/wrapup/prints/types';
import { seReportTabIndex } from '../pages/SeReport';
import { CATALOG } from '../queries/catalog';
import { LOCALE_LABELS, LOCALES } from '../i18n/locales';
import { TEMPLATE_ENTRIES } from '../queries/catalogTemplates';

/**
 * Report SE → "Deck Screen Auto" (a test tab, 2026-12-05): the plan the capture engine reads, the seal of a screen against
 * its DQL, the tab's place and its isolation from Real proof, and the live run's guards.
 */

const root = join(__dirname, '..', '..', '..');

const slot = (id: string, order: number, extra: Partial<ShotSlot> = {}): ShotSlot =>
  ({
    id,
    kind: 'problem',
    layout: 'problems.detail',
    order,
    titleText: { key: 'prt.title.problem', params: { name: 'P-1' } },
    chosen: { entityId: 'P-1', entityName: 'P-1', url: `https://abc12345.apps.dynatrace.com/ui/apps/dynatrace.davis.problems/problem/${id}`, evidence: 'verified', why: { key: 'prt.why.none.noData', params: {} } },
    alternates: [],
    omittedReason: null,
    included: true,
    probeOnly: false,
    forced: false,
    anchors: [{ key: 'identity', match: ['P-1'] }],
    settleMs: 3500,
    urlTemplateKey: 'problem:x',
    ...extra,
  }) as unknown as ShotSlot;

const plan = (slots: ShotSlot[]): ShotPlan =>
  ({ tenantHost: 'abc12345.apps.dynatrace.com', generatedAtIso: '2026-12-05T10:00:00.000Z', planId: 'abcdef012345', incident: null, slots }) as ShotPlan;

describe('the plan the capture engine reads', () => {
  it('forces every probe-only screen, so the engine checks its address by capturing it', () => {
    const overrides = autoOverrides(plan([slot('problem--a', 1), slot('smartscape--b', 2, { probeOnly: true, included: false }), slot('host--c', 3, { chosen: null })]));
    expect(overrides.forced).toEqual(['smartscape--b']);
    expect(overrides.excluded).toEqual([]);
  });

  it('lists the included screens in deck order, with their labels, in the pvs.shotlist.v1 format', () => {
    const list = toShotList(plan([slot('logs--b', 7), slot('problem--a', 1), slot('smartscape--c', 8, { included: false })]), 'en');
    expect(list.schema).toBe('pvs.shotlist.v1');
    expect(list.tenantHost).toBe('abc12345.apps.dynatrace.com');
    expect(list.purpose).toBe('capture');
    expect(list.shots.map((shot) => shot.id)).toEqual(['problem--a', 'logs--b']);
    expect(list.shots[0]?.anchors).toEqual([{ key: 'identity', match: ['P-1'], zone: LAYOUTS['problems.detail'].identity?.zone }]);
    expect(shotListJson(list).endsWith('}\n')).toBe(true);
    expect(autoSlots(plan([slot('x--1', 2), slot('y--2', 1)])).map((item) => item.id)).toEqual(['y--2', 'x--1']);
  });
});

describe('the seal: the screen’s numbers against the DQL of the same slot', () => {
  const pack = { shotId: 's', kind: 'problem', outcome: 'ok', windows: {}, problem: { davisUsers: 1431, eventCount: 19, impact: ['x'], status: 'OPEN', severity: null, startIso: 'a', endIso: null, events: [] } } as unknown as EvidencePack;

  it('agrees within 1 %, and ignores numbers too small to prove anything', () => {
    expect(sealOf({ screenNumbers: [{ anchorKey: 'users', hit: 0, values: [1430] }] }, pack)).toEqual({ state: 'match', matched: [1430], agreeing: 1, read: 1 });
    expect(sealOf({ screenNumbers: [{ anchorKey: 'users', hit: 0, values: [1200] }] }, pack).state).toBe('differ');
    expect(sealOf({ screenNumbers: [{ anchorKey: 'events', hit: 0, values: [3] }] }, pack).state).toBe('none');
    expect(sealOf({ screenNumbers: [] }, null).state).toBe('none');
  });

  it('reads only numbers from the evidence, never ids or dates', () => {
    expect(evidenceNumbers(pack).sort((a, b) => a - b)).toEqual([19, 1431]);
    expect(evidenceNumbers(null)).toEqual([]);
  });

  it('never matches a minute series, where a screen number would agree by chance', () => {
    const series = { startIso: 'x', stepMs: 60_000, values: Array.from({ length: 600 }, (_, i) => i) };
    const withSeries = { ...pack, services: [{ id: 's', name: 'svc', requests: series, failures: series, p90Us: series, totals: { requests: 5000, failures: 42 } }] } as unknown as EvidencePack;
    expect(evidenceNumbers(withSeries)).not.toContain(250);
    expect(evidenceNumbers(withSeries)).toEqual(expect.arrayContaining([5000, 42]));
    expect(sealOf({ screenNumbers: [{ anchorKey: 'x', hit: 0, values: [250] }] }, withSeries).state).toBe('differ');
  });

  it('calls a screen incomplete below two labels out of three', () => {
    expect(contentComplete(3, 6)).toBe(false);
    expect(contentComplete(4, 6)).toBe(true);
    expect(contentComplete(0, 0)).toBe(true);
  });
});

describe('the tab', () => {
  it('is the first of the three wrap-ups (3.9.9: Tech Wrapup Auto), behind its own address; without it the manual tab opens', () => {
    expect(seReportTabIndex('screenAuto', true)).toBe(2);
    expect(seReportTabIndex('screenAuto', false)).toBe(seReportTabIndex('prints', false));
    const app = readFileSync(join(__dirname, '..', 'App.tsx'), 'utf8');
    expect(app).toContain('path="/wrapup/screen-auto" element={<SeReport initialTab="screenAuto" />}');
    const report = readFileSync(join(__dirname, '..', 'pages', 'SeReport.tsx'), 'utf8');
    // 3.9.8 (the owner): SEs and partners — anyone who works in the app; a customer sent to its address opens Real proof.
    expect(report).toMatch(/\{canWork && \(\s*<Tab title=\{t\('sereport\.tab\.screenAuto'\)\}>/);
    expect(report).toContain('defaultIndex={seReportTabIndex(initialTab, canWork)}');
    // A partner's deck stays the customer's: the SE profile (money, rule 6) still follows pricesVisible.
    expect(report).toContain('const profile = effectiveProfile(choice, pricesVisible);');
  });

  it('puts the capture first and the screens second, prints only the slides, and names its deck "Screens" (3.9.8)', async () => {
    const tab = readFileSync(join(__dirname, '..', 'features', 'wrapup', 'screenauto', 'ScreenAutoTab.tsx'), 'utf8');
    expect(tab.indexOf('data-testid="sa-capture"')).toBeLessThan(tab.indexOf('data-testid="sa-plan"'));
    expect(tab).toContain('<style>{DECK_PRINT_CSS}</style>');
    expect(tab).toContain('fileKind="Screens"');
    expect(tab).toContain('data-testid="sa-package"');
    const { printDeckFileName } = await import('../features/wrapup/prints/deck/useDeckDownload');
    const day = new Date(Date.UTC(2026, 11, 6, 12));
    expect(printDeckFileName('Acme', 'customer', day, 'pt-BR', 'Screens')).toBe('TIP-Tech-Wrapup-Screens-Acme-Dezembro-2026.pptx');
    // Real proof keeps its name.
    expect(printDeckFileName('Acme', 'customer', day, 'pt-BR')).toBe('TIP-Tech-Wrapup-Prints-Acme-Dezembro-2026.pptx');
  });

  it('never touches Real proof’s store or the Document Service, and approves only in memory, through approve() as it is', () => {
    const source = readFileSync(join(__dirname, '..', 'features', 'wrapup', 'screenauto', 'ScreenAutoTab.tsx'), 'utf8');
    const imports = source.split('\n').filter((line) => line.startsWith('import ')).join('\n');
    expect(imports).not.toMatch(/usePrintStore|printStore|client-document|client-state|store\//);
    expect(source).not.toMatch(/documentsClient|addManual|setApproval/);
    // The approval goes through autoApprove(), which ends in Real proof's own approve() and blockers; the seal is never a criterion.
    const auto = readFileSync(join(__dirname, '..', 'features', 'wrapup', 'screenauto', 'autoApprove.ts'), 'utf8');
    expect(source).toContain('await autoApprove(');
    expect(auto).toContain('if (approvalBlockers(masked, true).length > 0) {');
    expect(auto).toContain('record: await approve(masked, nowIso)');
    expect(`${source}\n${auto}`).not.toMatch(/seal[^\n]*approve|approve[^\n]*seal/i);
  });
});

describe('the live run and its engine (scripts/deck-screen-auto)', () => {
  const engine = readFileSync(join(root, 'scripts', 'deck-screen-auto', 'capture-engine.mjs'), 'utf8');
  const live = readFileSync(join(root, 'scripts', 'deck-screen-auto', 'run-live.mjs'), 'utf8');

  it('refuses the customer tenants by the same SHA-256 list as the app', () => {
    const listed = /BLOCKED_TENANT_SHA256 = Object\.freeze\(\[([^\]]+)\]\)/.exec(engine)?.[1] ?? '';
    expect([...listed.matchAll(/'([0-9a-f]{64})'/g)].map((match) => match[1])).toEqual([...BLOCKED_TENANT_SHA256]);
    expect(engine).toContain("if (isBlockedTenantHost(value)) return refuse('denied'");
  });

  it('never reads cookies or a storage state, and opens a tab of its own', () => {
    expect(engine).not.toMatch(/\.cookies\(|storageState\(|Network\.getCookies|Storage\.getCookies/);
    expect(engine).toContain('page = await signedInContext.newPage();');
    expect(engine).toContain('if (ownPage !== null) await ownPage.close()');
  });

  it('lets only the tab’s own catalog reads reach the tenant', () => {
    const allow = [...(/export const ALLOW = Object\.freeze\(\[([\s\S]*?)\]\)/.exec(live)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((match) => match[1] ?? '');
    expect(allow.length).toBeGreaterThan(5);
    const known = new Set([...Object.keys(CATALOG), ...Object.keys(TEMPLATE_ENTRIES), 'incident.logs']);
    for (const id of allow) {
      if (id.endsWith('*')) expect([...known].some((key) => key.startsWith(id.slice(0, -1)))).toBe(true);
      else expect(known.has(id), id).toBe(true);
    }
    // Passed to the tenant as they are: the window and the entry's own guards.
    expect(live).toContain("'--default-scan-limit-gbytes'");
    expect(live).toContain("'--max-result-records'");
  });
});

describe('the lens (scripts/deck-screen-auto/lens), the capture in the SE’s own browser', () => {
  const lens = join(root, 'scripts', 'deck-screen-auto', 'lens');
  const engine = readFileSync(join(lens, 'engine.js'), 'utf8');
  const worker = readFileSync(join(lens, 'background.js'), 'utf8');
  const sources = ['engine.js', 'lens.js', 'background.js', 'consent.js', 'zip.js', 'i18n.js'].map((name) => readFileSync(join(lens, name), 'utf8')).join('\n');
  const manifest = JSON.parse(readFileSync(join(lens, 'manifest.json'), 'utf8')) as {
    manifest_version: number;
    permissions?: string[];
    host_permissions?: string[];
    externally_connectable?: { matches?: string[] };
    key?: string;
    pvs_test_fixture?: boolean;
    content_scripts?: unknown;
  };

  it('asks for the debugger and its own storage only — no cookies, no hosts, no network, no content script', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['debugger', 'storage']);
    expect(manifest.host_permissions).toBeUndefined();
    expect(manifest.content_scripts).toBeUndefined();
    expect(sources).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|chrome\.cookies/);
  });

  it('lets only Dynatrace app pages reach it, never a loopback page in the shipped build, under a fixed id', () => {
    expect(manifest.externally_connectable?.matches).toEqual(['https://*.apps.dynatrace.com/*']);
    expect(manifest.pvs_test_fixture).toBeUndefined();
    // The public key fixes the id the app looks for; the private key never enters the repository.
    expect(manifest.key).toMatch(/^MII[A-Za-z0-9+/=]{300,}$/);
    expect(readFileSync(join(root, 'ui', 'app', 'features', 'wrapup', 'screenauto', 'lensClient.ts'), 'utf8')).toContain("'pfidcejiodhpeifbonamklocakehgeob'");
  });

  it('sends only the allowed DevTools commands, none that reads cookies, storage or traffic, nor any input', () => {
    const allowed = [...(/const ALLOWED = new Set\(\[([\s\S]*?)\]\)/.exec(engine)?.[1] ?? '').matchAll(/'([A-Za-z]+\.[A-Za-z]+)'/g)].map((match) => match[1] ?? '');
    expect(allowed.length).toBeGreaterThan(5);
    expect(allowed.filter((command) => /^(Network|Storage|Input|Fetch|Security)\./.test(command) || /Cookie/.test(command))).toEqual([]);
    expect(engine).toContain("if (!ALLOWED.has(method)) return Promise.reject(");
  });

  it('refuses the customer tenants by the same SHA-256 list as the app, and a loopback tenant outside its test copy', () => {
    const listed = /const BLOCKED_TENANT_SHA256 = \[([^\]]+)\]/.exec(engine)?.[1] ?? '';
    expect([...listed.matchAll(/'([0-9a-f]{64})'/g)].map((match) => match[1])).toEqual([...BLOCKED_TENANT_SHA256]);
    expect(engine).toContain("const fixture = fixtureMode && FIXTURE_HOST.test(host);");
    expect(engine).toContain("chrome.runtime.getManifest().pvs_test_fixture === true");
  });

  it('answers an app only for its own environment, after the person’s consent, one capture at a time', () => {
    expect(engine).toContain("if (sender.tenantPattern !== undefined ? !sender.tenantPattern.test(host) : host !== sender.tenantHost) return 'the plan is for another tenant than the app that asked';");
    expect(worker).toContain("const problem = (await PvsLens.senderProblem(origin, plan))");
    expect(worker).toContain("if (busy) return send({ type: 'pvs-lens:error', reason: 'busy' });");
    expect(worker).toContain("const consent = await askConsent(origin, plan, requestLocale(message.locale));");
    expect(worker).toContain("if (consent === 'refuse') return send({ type: 'pvs-lens:error', reason: 'refused' });");
    // A window left by a stopped worker is closed when it starts again.
    expect(worker).toMatch(/captureWindow[\s\S]*chrome\.windows\.remove\(captureWindow\)/);
  });

  // The engine itself, run as the worker runs it (a shipped build: no test flag), on the real shape of an app frame's origin.
  const loadEngine = (blocked?: string[]) => {
    const source = blocked === undefined ? engine : engine.replace(/const BLOCKED_TENANT_SHA256 = \[[^\]]+\];/, `const BLOCKED_TENANT_SHA256 = ${JSON.stringify(blocked)};`);
    const sandbox: Record<string, unknown> = { chrome: { runtime: { getManifest: () => ({ version: '0.2.0' }), id: 'lens' } }, crypto: globalThis.crypto, TextEncoder, URL, setTimeout, clearTimeout, performance, console };
    sandbox.globalThis = sandbox;
    runInNewContext(source, sandbox);
    return sandbox.PvsLens as {
      envOfOrigin: (origin: string) => { env: string; tenantHost?: string } | null;
      senderProblem: (origin: string, plan: { tenantHost: string }) => Promise<string | null>;
      senderVerdict: (origin: string, url: string) => Promise<{ env: string | null; tenantHost: string | null; accepted: boolean; reason: string | null; frame: string }>;
      classifyLanding: (requested: string, landed: string, tenantHost: string) => { status: string; offTenant: boolean };
      pickHits: <T extends { x: number; y: number; width: number; height: number }>(hits: T[], zone: { x0: number; y0: number; x1: number; y1: number } | null, clip: { width: number; height: number }, keep: number) => T[];
      zoneOf: (anchor: unknown) => { x0: number; y0: number; x1: number; y1: number } | null;
      MASK_PATTERNS: { reason: string; source: string }[];
    };
  };
  const appFrame = 'https://3f9a1c0b7e--abc12345.prod10.apps.dynatrace.com';

  it('reads the environment from a real app frame’s origin and accepts a plan for that environment only', async () => {
    const lensEngine = loadEngine();
    expect(lensEngine.envOfOrigin(appFrame)).toEqual({ env: 'abc12345', tenantHost: 'abc12345.apps.dynatrace.com' });
    expect(lensEngine.envOfOrigin('https://abc12345.apps.dynatrace.com')).toEqual({ env: 'abc12345', tenantHost: 'abc12345.apps.dynatrace.com' });
    for (const other of ['http://127.0.0.1:5195', 'https://localhost', 'https://example.com', 'http://3f9a1c0b7e--abc12345.prod10.apps.dynatrace.com', 'https://x--abc12345.prod10.apps.dynatrace.com.example.com']) {
      expect(lensEngine.envOfOrigin(other)).toBeNull();
    }
    expect(await lensEngine.senderProblem(appFrame, { tenantHost: 'abc12345.apps.dynatrace.com' })).toBeNull();
    expect(await lensEngine.senderProblem(appFrame, { tenantHost: 'xyz98765.apps.dynatrace.com' })).toMatch(/another tenant/);
    expect(await lensEngine.senderVerdict(appFrame, `${appFrame}/ui/settings?x=1#y`)).toMatchObject({ env: 'abc12345', tenantHost: 'abc12345.apps.dynatrace.com', accepted: true, reason: null, frame: '/ui/settings' });
  });

  it('refuses a customer tenant by the hash of the environment read from the frame, not of the whole host', async () => {
    const madeUp = 'zzz99999';
    const digest = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(madeUp))).toString('hex');
    const lensEngine = loadEngine([digest]);
    const frame = `https://3f9a1c0b7e--${madeUp}.prod10.apps.dynatrace.com`;
    expect(await lensEngine.senderProblem(frame, { tenantHost: `${madeUp}.apps.dynatrace.com` })).toMatch(/customer tenant/);
    expect(await lensEngine.senderVerdict(frame, frame)).toMatchObject({ env: madeUp, accepted: false });
    expect(await loadEngine().senderProblem(frame, { tenantHost: `${madeUp}.apps.dynatrace.com` })).toBeNull();
  });

  it('takes an intent that opens its own app as the right landing, and another app as the wrong one', () => {
    const lensEngine = loadEngine();
    const host = 'abc12345.apps.dynatrace.com';
    const intent = `https://${host}/ui/intent/dynatrace.logs/view_query#%7B%7D`;
    expect(lensEngine.classifyLanding(intent, `https://${host}/ui/apps/dynatrace.logs/?q=1#%7B%7D`, host).status).toBe('ok');
    expect(lensEngine.classifyLanding(intent, intent, host).status).toBe('ok');
    expect(lensEngine.classifyLanding(intent, `https://${host}/ui/apps/dynatrace.notebooks/`, host).status).toBe('unexpected_page');
    expect(lensEngine.classifyLanding(intent, `https://${host}/ui/apps/dynatrace.launcher/`, host).status).toBe('unresolved_link');
  });

  it('keeps a label’s hits in its zone first (0.2.2): the real Transactions screen, where 3 hits above the table starved the rows', () => {
    const lensEngine = loadEngine();
    const clip = { width: 1720, height: 1080 };
    const at = (x: number, y: number, tag: string) => ({ x, y, width: 50, height: 17, tag });
    // Page order on the lab tenant (2026-12-05 16:02Z, lens 0.2.1): the "Failure" facet, the filter's "Failure", its echo, then the rows.
    const hits = [at(64, 705, 'facet'), at(553, 74, 'filter'), at(384, 108, 'echo'), at(1122, 674, 'row 1'), at(1122, 699, 'row 2')];
    const zone = LAYOUTS['tracing.transactions'].identity?.zone ?? null;
    expect(lensEngine.pickHits(hits, null, clip, 3).map((hit) => hit.tag)).toEqual(['facet', 'filter', 'echo']);
    expect(lensEngine.pickHits(hits, zone, clip, 3).map((hit) => hit.tag)).toEqual(['row 1', 'row 2', 'facet']);
    expect(lensEngine.zoneOf({ zone: { x0: 0.55, y0: 0.62, x1: 0.8, y1: 1 } })).toEqual({ x0: 0.55, y0: 0.62, x1: 0.8, y1: 1 });
    expect(lensEngine.zoneOf({ zone: { x0: 0.8, y0: 0, x1: 0.5, y1: 1 } })).toBeNull();
    expect(lensEngine.zoneOf({})).toBeNull();
  });

  it('masks words in log messages — IPs, hosts with their port, ids, tokens — and leaves times, source lines and counts', () => {
    // As the page reader compiles them ('gi'), on lines of the real Logs and Patterns captures (the lab tenant, 2026-12-05).
    const patterns = loadEngine().MASK_PATTERNS.map((pattern) => ({ reason: pattern.reason, re: new RegExp(pattern.source, 'gi') }));
    const masked = (line: string) => patterns.flatMap(({ reason, re }) => [...line.matchAll(re)].map((match) => `${reason}:${match[0]}`));
    // Every reason is one the app's import knows (an unknown one would be dropped, leaving the word unmasked).
    expect(new Set(patterns.map((pattern) => pattern.reason))).toEqual(new Set(['email', 'ipv4', 'tenant-url', 'url', 'cloud-host', 'uuid', 'money', 'secret-pair']));
    expect(masked('read tcp [2600:1f18:4b2c:7d00:9c2e:1aa2:3b6f:91d2]:443->[2600:1f18::1]:6443')).toEqual(['ipv4:2600:1f18:4b2c:7d00:9c2e:1aa2:3b6f:91d2', 'ipv4:2600:1f18::1']);
    expect(masked('<*> Going to EasyTrade frontend <*> [http://easytrade-frontendreverseproxy:8080/] redis-cache:6379')).toEqual(
      expect.arrayContaining(['url:easytrade-frontendreverseproxy:8080', 'url:redis-cache:6379']),
    );
    expect(masked('LibErr= <*> http://localhost:9090/api/v1/query')).toEqual(expect.arrayContaining(['url:http://localhost:9090/api/v1/query', 'url:localhost:9090']));
    expect(masked('[[072cdb753a6d93de9f846ed9a823b0d5]] Http error: 429')).toEqual(['uuid:072cdb753a6d93de9f846ed9a823b0d5']);
    expect(masked('server 127.0.0.1#10053: queries sent 101528')).toEqual(['ipv4:127.0.0.1']);
    expect(masked('Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2ln key AKIAIOSFODNN7EXAMPLE')).toEqual(
      expect.arrayContaining(['secret-pair:AKIAIOSFODNN7EXAMPLE', 'secret-pair:Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2ln']),
    );
    // Over-masking was the owner's complaint: these stay as they are.
    for (const line of [
      'E1205 19:58:26.362016 1 leaderelection.go:441] Failed to update lock optimistically',
      'W1205 19:57:27.762500 1 configmap.go:106] Key file "cni_network_config" not found in ConfigMap',
      'I1205 19:57:53.007819 1 nanny.go:148] dnsmasq[12]: retried 0, failed 0',
      '[4168756][err][2026-12-05 19:58:10.796Z] [ds:prometheus] [severe] [DEVICE_CONNECTION_ERROR]',
      'time="2026-12-05T19:58:08Z" level=error msg="Failed to do run once" status:500 code:404',
      'EC2RoleProvider Failed to connect with SSM role credentials. error calling RequestManagedInstanceRoleToken',
      'ec2_role_provider.go.153 Authentication failed for std::vector at 1733428700123 ms',
      // The other screens' own words: entity ids (a 16-digit tail), a span id, the time zone, header pairs, screen titles.
      'SERVICE-4ADEB64396A4CC49 K8S_CLUSTER-87E7E0B19F2B0431 FRONTEND-1C56BD052D1AD8FF span 00f067aa0ba902b7',
      'captured 05/12 17:16 GMT-3:00 · UTC-03:00 · UTC+05:30',
      'content-length:1234 retry-after:30 x-request-id:12345',
      'Authorization: required · Credentials: exposed · Cookie: consent · Session ID: abc',
      'P-26121017 CVE-2024-12345 loan-app-dynakube Last 2 hours 1,141 ms 28.1%',
    ]) {
      expect(masked(line), line).toEqual([]);
    }
  });

  it('answers the diagnostic’s ping with its own verdict, even for an origin it does not read as an app frame', async () => {
    const listeners: Record<string, (message: unknown, sender: unknown, reply: (answer: unknown) => void) => boolean> = {};
    const on = (name: string) => ({ addListener: (fn: (message: unknown, sender: unknown, reply: (answer: unknown) => void) => boolean) => (listeners[name] = fn) });
    const sandbox: Record<string, unknown> = {
      chrome: {
        runtime: { getManifest: () => ({ version: '0.2.1' }), id: 'lens', getURL: (p: string) => p, onMessageExternal: on('external'), onMessage: on('internal'), onConnectExternal: on('connect') },
        action: { onClicked: on('click') },
        storage: { session: { get: () => Promise.resolve({}), set: () => Promise.resolve(), remove: () => Promise.resolve() } },
        windows: { remove: () => Promise.resolve() },
      },
      crypto: globalThis.crypto,
      TextEncoder,
      URL,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      performance,
      console,
    };
    sandbox.globalThis = sandbox;
    sandbox.importScripts = (...names: string[]) => {
      for (const name of names) runInContext(readFileSync(join(lens, name), 'utf8'), sandbox);
    };
    createContext(sandbox);
    runInContext(worker, sandbox);
    const ask = (origin: string, diag: boolean) =>
      new Promise<unknown>((resolve) => {
        const async = listeners.external?.({ type: 'pvs-lens:ping', ...(diag ? { diag: true } : {}) }, { origin, url: `${origin}/ui/x?secret=1` }, resolve);
        if (async !== true) setTimeout(() => resolve('no answer'), 20);
      });
    expect(await ask(appFrame, true)).toMatchObject({ type: 'pvs-lens:pong', version: '0.2.1', verdict: { accepted: true, env: 'abc12345', frame: '/ui/x' } });
    expect(await ask('https://odd-shape.apps.dynatrace.com', true)).toMatchObject({ verdict: { accepted: false, env: null } });
    expect(await ask('https://odd-shape.apps.dynatrace.com', false)).toBe('no answer');
    expect(await ask(appFrame, false)).toMatchObject({ type: 'pvs-lens:pong', busy: false });
  });

  it('works in a window of its own and closes it on every way out', () => {
    // 0.1.1: focused and in front (a covered window is not painted on Windows), and a blank frame is never kept.
    expect(engine).toContain("chrome.windows.create({ url: 'about:blank', focused: true");
    expect(engine).toContain("entry.warnings.push('blank_frame:");
    expect(engine).toMatch(/finally \{\s*await session\.detach\(\);\s*await chrome\.windows\.remove\(win\.id\)/);
  });
});

describe('the lens speaks the app’s three languages (0.2.3)', () => {
  const lens = join(root, 'scripts', 'deck-screen-auto', 'lens');
  const read = (name: string) => readFileSync(join(lens, name), 'utf8');
  interface LensI18n {
    LOCALES: string[];
    LABELS: Record<string, string>;
    STRINGS: Record<string, Record<string, string>>;
    pick(value: unknown): string | null;
    fromBrowser(tag: string): string;
    has(key: string): boolean;
    t(locale: string, key: string, vars?: Record<string, unknown>): string;
    apply(locale: string): string;
    boot(options?: { preferred?: string | null; onChange?: (locale: string) => void }): Promise<{ locale(): string }>;
  }
  const loadI18n = (language = 'en-US', saved: unknown = undefined, written: unknown[] = []) => {
    const local = { get: () => Promise.resolve(saved === undefined ? {} : { lensLocale: saved }), set: (value: unknown) => Promise.resolve(void written.push(value)) };
    const sandbox: Record<string, unknown> = { document, navigator: { language }, setTimeout, clearTimeout, chrome: { storage: { local } } };
    sandbox.globalThis = sandbox;
    runInNewContext(read('i18n.js'), sandbox);
    return sandbox.PvsLensI18n as LensI18n;
  };
  const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  /** A lens page in this test's document: its body and the title key on <html>. */
  const mount = (page: string) => {
    const parsed = new DOMParser().parseFromString(read(page), 'text/html');
    document.documentElement.setAttribute('data-i18n-title', parsed.documentElement.getAttribute('data-i18n-title') ?? '');
    document.body.replaceChildren(...[...parsed.body.childNodes].filter((node) => node.nodeName !== 'SCRIPT').map((node) => document.importNode(node, true)));
  };

  it('has every word in English, Português and Español with the same placeholders, under the app’s own language names', () => {
    const i18n = loadI18n();
    expect(i18n.LOCALES).toEqual([...LOCALES]);
    expect(i18n.LABELS).toEqual({ ...LOCALE_LABELS });
    for (const [key, entry] of Object.entries(i18n.STRINGS)) {
      expect(Object.keys(entry).sort(), key).toEqual([...LOCALES].sort());
      for (const locale of LOCALES) expect((entry[locale] ?? '').trim().length, `${key} ${locale}`).toBeGreaterThan(0);
      expect(placeholders(entry['pt-BR'] ?? ''), key).toEqual(placeholders(entry.en ?? ''));
      expect(placeholders(entry.es ?? ''), key).toEqual(placeholders(entry.en ?? ''));
    }
  });

  it('knows every key its pages, its page script and the engine’s log use — the engine keeps English words of its own', () => {
    const i18n = loadI18n();
    const used = new Set<string>();
    for (const page of ['lens.html', 'consent.html']) for (const match of read(page).matchAll(/data-i18n(?:-aria|-title)?="([^"]+)"/g)) used.add(match[1] ?? '');
    for (const match of read('lens.js').matchAll(/say\('([\w.]+)'/g)) used.add(match[1] ?? '');
    const statuses = [...(/const STATUS_TONE = \{([^}]+)\}/.exec(read('lens.js'))?.[1] ?? '').matchAll(/(\w+):/g)].map((match) => match[1] ?? '');
    expect(statuses.length).toBe(6);
    for (const status of statuses) used.add(`status.${status}`);
    const engine = read('engine.js');
    const logWords = Object.fromEntries([...(/const LOG_WORDS = \{([\s\S]*?)\n\};/.exec(engine)?.[1] ?? '').matchAll(/'(log\.\w+)': '([^']*)'/g)].map((match) => [match[1] ?? '', match[2] ?? '']));
    expect(Object.keys(logWords)).toHaveLength(17); // 0.2.6: log.discreet; 0.2.7: log.placement, log.placementNone, log.gaveUp; 0.2.8: log.loading; 0.3.3: log.window, log.noData, log.notFound, log.plan, log.planOld
    for (const [key, english] of Object.entries(logWords)) {
      used.add(key);
      expect(i18n.STRINGS[key]?.en, key).toBe(english);
    }
    expect(used.size).toBeGreaterThan(40);
    for (const key of used) expect(i18n.has(key), key).toBe(true);
    // No Portuguese left in the engine's log, and text only: no markup is ever written by the lens's pages.
    expect(engine).not.toMatch(/rótulos|máscaras|sessão caiu|diagnóstico pronto|abrindo o app/);
    expect(['lens.js', 'consent.js', 'i18n.js'].map(read).join('\n')).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  });

  it('folds the browser’s language onto the three, trusts no other value and fills its placeholders', () => {
    const i18n = loadI18n();
    expect(['pt-BR', 'pt-PT', 'es-419', 'es', 'en-GB', 'de-DE', ''].map((tag) => i18n.fromBrowser(tag))).toEqual(['pt-BR', 'pt-BR', 'es', 'es', 'en', 'en', 'en']);
    expect(['en', 'pt-BR', 'es', 'ES', 'pt', 'fr', '<b>x</b>', 42, null].map((value) => i18n.pick(value))).toEqual(['en', 'pt-BR', 'es', null, null, null, null, null, null]);
    expect(i18n.t('es', 'bar.version', { v: '0.2.3' })).toBe('versión 0.2.3');
    expect(i18n.t('fr', 'bar.version', { v: '0.2.3' })).toBe('version 0.2.3');
    expect(i18n.t('pt-BR', 'bar.version')).toBe('versão {v}');
  });

  it('opens the lens page in the saved language, else the browser’s, and the menu on the bar saves a new choice', async () => {
    mount('lens.html');
    const written: unknown[] = [];
    let i18n = loadI18n('pt-BR', 'es', written);
    expect(document.documentElement.classList.contains('i18n-pending')).toBe(true);
    const seen: string[] = [];
    await i18n.boot({ onChange: (locale) => seen.push(locale) });
    expect(document.documentElement.classList.contains('i18n-pending')).toBe(false);
    expect(document.documentElement.lang).toBe('es');
    expect(document.title).toBe('PoC Automation · Lente');
    expect(document.querySelector('h1')?.textContent).toBe('Pantallas reales de la PoC, sin capturas a mano');
    expect(document.querySelector('[data-i18n="hero.path"]')?.textContent).toBe('Informe del SE → Tech Wrapup Auto → Capturar las pantallas con la Lente');
    expect(document.getElementById('all')?.textContent).toBe('Capturar todas');
    const menu = document.getElementById('lang') as HTMLSelectElement;
    expect([...menu.options].map((option) => [option.value, option.textContent])).toEqual([
      ['en', 'English'],
      ['pt-BR', 'Português'],
      ['es', 'Español'],
    ]);
    expect(menu.value).toBe('es');
    expect(menu.getAttribute('aria-label')).toBe('Idioma');
    menu.value = 'en';
    menu.dispatchEvent(new Event('change'));
    expect(document.querySelector('h1')?.textContent).toBe('Real PoC screens, no hand-made screenshots');
    expect(document.documentElement.lang).toBe('en');
    expect(written).toEqual([{ lensLocale: 'en' }]);
    expect(seen.at(-1)).toBe('en');
    // Nothing saved (or a value that is not one of the three): the browser's language.
    mount('lens.html');
    i18n = loadI18n('pt-BR', 'xx');
    await i18n.boot();
    expect(document.getElementById('all')?.textContent).toBe('Capturar todas');
    expect(document.querySelector('[data-i18n="plan.h"]')?.textContent).toBe('Roteiro');
    mount('lens.html');
    await loadI18n('de-DE').boot();
    expect(document.documentElement.lang).toBe('en');
  });

  it('opens the consent window in the app’s language when the request names one of the three', async () => {
    mount('consent.html');
    const i18n = loadI18n('en-US', 'es');
    await i18n.boot({ preferred: i18n.pick('pt-BR') });
    expect(document.querySelector('h1')?.textContent).toBe('Permitir a captura?');
    expect(document.getElementById('once')?.textContent).toBe('Permitir desta vez');
    mount('consent.html');
    const other = loadI18n('en-US', 'es');
    await other.boot({ preferred: other.pick('<script>') });
    expect(document.querySelector('h1')?.textContent).toBe('¿Permitir la captura?');
  });

  it('passes the app’s language to the consent window — one of the three only — and still refuses when the person refuses', async () => {
    const listeners: Record<string, (...args: never[]) => unknown> = {};
    const on = (name: string) => ({ addListener: (fn: (...args: never[]) => unknown) => (listeners[name] = fn), removeListener: () => undefined });
    const opened: string[] = [];
    const sandbox: Record<string, unknown> = {
      chrome: {
        runtime: { getManifest: () => ({ version: '0.2.3' }), id: 'lens', getURL: (p: string) => p, onMessageExternal: on('external'), onMessage: on('internal'), onConnectExternal: on('connect'), getPlatformInfo: () => Promise.resolve({}) },
        action: { onClicked: on('click') },
        storage: { session: { get: () => Promise.resolve({}), set: () => Promise.resolve(), remove: () => Promise.resolve() }, local: { get: () => Promise.resolve({}), set: () => Promise.resolve() } },
        windows: { create: (options: { url: string }) => Promise.resolve({ id: opened.push(options.url) }), remove: () => Promise.resolve(), onRemoved: on('removed') },
      },
      crypto: globalThis.crypto,
      TextEncoder,
      URL,
      URLSearchParams,
      // The 2-minute consent timeout is never reached here; it is not left running after the test.
      setTimeout: (fn: () => void, ms: number) => (ms >= 60_000 ? 0 : setTimeout(fn, ms)),
      clearTimeout,
      setInterval,
      clearInterval,
      performance,
      console,
    };
    sandbox.globalThis = sandbox;
    sandbox.importScripts = (...names: string[]) => {
      for (const name of names) runInContext(read(name), sandbox);
    };
    createContext(sandbox);
    runInContext(read('background.js'), sandbox);
    const plan = { schema: 'pvs.shotlist.v1', tenantHost: 'abc12345.apps.dynatrace.com', shots: [{ id: 'problem--a', url: 'https://abc12345.apps.dynatrace.com/ui/apps/dynatrace.davis.problems/problem/1' }] };
    const askWith = async (locale: unknown) => {
      const sent: { type: string; reason?: string }[] = [];
      let onMessage: (message: unknown) => Promise<void> = () => Promise.resolve();
      const before = opened.length;
      (listeners.connect as unknown as (port: unknown) => void)({
        name: 'pvs-lens',
        sender: { origin: 'https://3f9a1c0b7e--abc12345.prod10.apps.dynatrace.com' },
        postMessage: (message: { type: string; reason?: string }) => sent.push(message),
        disconnect: () => undefined,
        onDisconnect: { addListener: () => undefined },
        onMessage: { addListener: (fn: (message: unknown) => Promise<void>) => (onMessage = fn) },
      });
      const running = onMessage({ type: 'pvs-lens:capture', shotList: plan, locale });
      for (let i = 0; i < 100 && opened.length === before; i += 1) await new Promise((resolve) => setTimeout(resolve, 5));
      const url = new URL(opened.at(-1) ?? '', 'chrome-extension://lens/');
      (listeners.internal as unknown as (message: unknown) => void)({ type: 'pvs-lens:consent', request: url.searchParams.get('request'), answer: 'refuse' });
      await running;
      return { url, sent };
    };
    const spanish = await askWith('es');
    expect(spanish.url.pathname).toBe('/consent.html');
    expect(spanish.url.searchParams.get('locale')).toBe('es');
    expect(spanish.sent.at(-1)).toEqual({ type: 'pvs-lens:error', reason: 'refused' });
    for (const junk of ['"><script>x</script>', 'fr', 42, undefined]) {
      const { url, sent } = await askWith(junk);
      expect(url.searchParams.has('locale'), String(junk)).toBe(false);
      expect(sent.at(-1)).toEqual({ type: 'pvs-lens:error', reason: 'refused' });
    }
  });
});

describe('What’s new (3.9.7)', () => {
  it('opens on 3.9.7, dated the deploy day, in three languages, and keeps ten', async () => {
    const { WHATS_NEW } = await import('../components/HelpPanels');
    const { textFor } = await import('../i18n/strings');
    // 3.9.17 opens it now: 3.9.7's entry left the ten; its text stays in the dictionary.
    expect(WHATS_NEW.some((entry) => entry.key === 'help.whatsNew.i135')).toBe(false);
    expect(WHATS_NEW).toHaveLength(10);
    for (const locale of ['en', 'pt-BR', 'es'] as const) expect(textFor('help.whatsNew.i135', locale)).toMatch(/^3\.9\.7 — /);
  });
});

describe('the app carries the lens (option 0)', () => {
  it('holds exactly the lens folder as it is (run pack-lens.mjs after a change), with the shipped manifest', async () => {
    const { LENS_BUNDLE_BINARY, LENS_BUNDLE_FILES, LENS_BUNDLE_VERSION } = await import('../features/wrapup/screenauto/lensBundle.generated');
    const lens = join(root, 'scripts', 'deck-screen-auto', 'lens');
    const walk = (dir: string, prefix = ''): string[] =>
      readdirSync(join(lens, dir), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`]));
    const names = walk('');
    const isImage = (name: string) => /\.(png|jpe?g|gif|ico|webp)$/i.test(name);
    expect(LENS_BUNDLE_FILES).toEqual(Object.fromEntries(names.filter((name) => !isImage(name)).map((name) => [name, readFileSync(join(lens, name), 'utf8')])));
    expect(LENS_BUNDLE_BINARY).toEqual(Object.fromEntries(names.filter(isImage).map((name) => [name, readFileSync(join(lens, name)).toString('base64')])));
    // The app's look, from local files only: no web font, no remote image or script in the lens's pages.
    for (const page of ['lens.html', 'consent.html', 'lens.css']) expect(LENS_BUNDLE_FILES[page] ?? '').not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
    expect(Object.keys(LENS_BUNDLE_BINARY)).toEqual(['icons/icon-128.png', 'icons/icon-16.png', 'icons/icon-32.png', 'icons/icon-48.png']);
    const manifest = JSON.parse(LENS_BUNDLE_FILES['manifest.json'] ?? '{}') as { version: string; pvs_test_fixture?: boolean; permissions: string[] };
    expect(manifest.version).toBe(LENS_BUNDLE_VERSION);
    expect(manifest.pvs_test_fixture).toBeUndefined();
    expect(manifest.permissions).toEqual(['debugger', 'storage']);
  });
});

describe('the tab and the lens talk with no file in between (lensClient)', () => {
  const fakeRuntime = (answer: (message: Record<string, unknown>) => Record<string, unknown>[]) => {
    const posted: unknown[] = [];
    let listener: ((message: unknown) => void) | null = null;
    let onGone: (() => void) | null = null;
    const runtime = {
      sendMessage: (_id: string, _message: unknown, callback: (answer: unknown) => void) => callback({ type: 'pvs-lens:pong', version: '0.2.0' }),
      connect: () => ({
        postMessage: (message: unknown) => {
          posted.push(message);
          setTimeout(() => {
            for (const reply of answer(message as Record<string, unknown>)) listener?.(reply);
          }, 0);
        },
        disconnect: () => undefined,
        onMessage: { addListener: (fn: (message: unknown) => void) => (listener = fn) },
        onDisconnect: { addListener: (fn: () => void) => (onGone = fn) },
      }),
    };
    return { runtime, posted, gone: () => onGone?.() };
  };
  const list = { schema: 'pvs.shotlist.v1', tenantHost: 'abc12345.apps.dynatrace.com', generatedAt: 'x', planId: 'p', purpose: 'capture', shots: [] } as unknown as ShotList;

  it('finds the lens by its id and version, and says there is none outside an extension-enabled browser', async () => {
    const { runtime } = fakeRuntime(() => []);
    expect(await findLens(runtime)).toEqual({ id: LENS_EXTENSION_IDS[0], version: '0.2.0' });
    expect(await findLens(null)).toBeNull();
  });

  it('sends the plan, relays the progress and resolves with the package', async () => {
    const events: LensEvent[] = [];
    const { runtime, posted } = fakeRuntime(() => [
      { type: 'pvs-lens:consent-wait' },
      { type: 'pvs-lens:started', total: 1 },
      { type: 'pvs-lens:progress', index: 0, total: 1, id: 'problem--a', status: 'ok', found: 3, wanted: 4, ms: 900 },
      { type: 'pvs-lens:package', zip: btoa('PK'), ok: 1, total: 1 },
    ]);
    const blob = await captureWithLens({ id: 'x', version: '0.2.0' }, list, { only: ['problem--a'], locale: 'es', onEvent: (event) => events.push(event), runtime });
    // The screen's language rides along, for the lens's consent window (0.2.3).
    expect(posted).toEqual([{ type: 'pvs-lens:capture', shotList: list, locale: 'es', only: ['problem--a'] }]);
    expect(events.map((event) => event.type)).toEqual(['consent-wait', 'started', 'progress']);
    expect((await blobBytes(blob)).length).toBe(2);
  });

  it('keeps the lens’s worker awake while it waits (a keepalive every 15 s), and stops when the capture ends', async () => {
    vi.useFakeTimers();
    try {
      let reply: ((message: unknown) => void) | null = null;
      const posted: unknown[] = [];
      const runtime = {
        sendMessage: () => undefined,
        connect: () => ({
          postMessage: (message: unknown) => posted.push(message),
          disconnect: () => undefined,
          onMessage: { addListener: (fn: (message: unknown) => void) => (reply = fn) },
          onDisconnect: { addListener: () => undefined },
        }),
      };
      const pending = captureWithLens({ id: 'x', version: '0' }, list, { runtime });
      vi.advanceTimersByTime(LENS_KEEPALIVE_MS * 6 + 10);
      expect(posted.filter((message) => (message as { type: string }).type === 'pvs-lens:keepalive')).toHaveLength(6);
      (reply as unknown as (message: unknown) => void)({ type: 'pvs-lens:package', zip: btoa('PK') });
      await pending;
      vi.advanceTimersByTime(LENS_KEEPALIVE_MS * 4);
      expect(posted.filter((message) => (message as { type: string }).type === 'pvs-lens:keepalive')).toHaveLength(6);
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects with the lens’s own reason, or when the connection closes first', async () => {
    const refused = fakeRuntime(() => [{ type: 'pvs-lens:error', reason: 'refused' }]);
    await expect(captureWithLens({ id: 'x', version: '0' }, list, { runtime: refused.runtime })).rejects.toBeInstanceOf(LensRefusal);
    const closing = fakeRuntime(() => []);
    const pending = captureWithLens({ id: 'x', version: '0' }, list, { runtime: closing.runtime });
    closing.gone();
    await expect(pending).rejects.toMatchObject({ reason: 'disconnected' });
  });
});

describe('the screens the platform changed, on layouts of their own (this tab only)', () => {
  it('opens Logs in its Patterns view through its intent, reads failed requests as Transactions, and leaves the rest', () => {
    const logs = slot('logs-errors--status-error-2h', 7, { kind: 'logs-errors', layout: 'logs.filter' } as Partial<ShotSlot>);
    const failed = slot('failed-requests--list', 6, { kind: 'failed-requests', layout: 'tracing.failedList' } as Partial<ShotSlot>);
    const changed = withAutoScreens(plan([slot('problem--a', 1), logs, failed]));
    expect(changed.slots.map((item) => item.layout)).toEqual(['problems.detail', 'logs.patterns', 'tracing.transactions']);
    expect(changed.slots[1]?.anchors.find((anchor) => anchor.key === 'identity')?.match).toEqual(['ERROR']);
    expect(changed.slots[2]?.anchors.find((anchor) => anchor.key === 'identity')?.match).toEqual(['Failure']);
    // No label the migration banners hold ("Requests are now Transactions… Endpoint requests"): the lens keeps 3 hits a label.
    const banner = 'Requests are now Transactions. This app now uses the unified Transaction model. Transactions now cover Endpoint requests, Message processing and FaaS invocations.'.toLowerCase();
    for (const anchor of changed.slots[2]?.anchors ?? []) for (const text of anchor.match) expect(banner.includes(text.toLowerCase()), text).toBe(false);
    expect(changed.slots[2]?.chosen?.url).toBe(failed.chosen?.url);
    expect(AUTO_LAYOUT).toEqual({ 'logs-errors': 'logs.patterns', 'failed-requests': 'tracing.transactions', 'built-dashboard': 'built.dashboard', 'built-slos': 'built.slos', 'built-workflows': 'built.workflows' });
    // The Logs app's intent `view_log_patterns` (its manifest, Logs 1.31.1): the filter field's own syntax, the two hours.
    const url = changed.slots[1]?.chosen?.url ?? '';
    expect(url.startsWith('https://abc12345.apps.dynatrace.com/ui/intent/dynatrace.logs/view_log_patterns#')).toBe(true);
    expect(JSON.parse(decodeURIComponent(url.split('#')[1] ?? '{}'))).toEqual({ filterFieldQuery: 'status = ERROR', 'dt.timeframe': { from: 'now()-2h', to: 'now()' } });
    expect(LOGS_PATTERNS_FILTER).toBe('status = ERROR');
    expect(validateCustomUrl(url, 'abc12345.apps.dynatrace.com')).toEqual({ ok: true });
    expect(isLogsQueryUrl(url)).toBe(false);
    expect(changed.slots[0]?.chosen?.url).toBe(plan([slot('problem--a', 1)]).slots[0]?.chosen?.url);
    // The screen used instead (a tenant without Patterns): the query screen of 0.2.2, through `view_query`.
    const instead = withAutoScreens(plan([slot('problem--a', 1), logs, failed]), new Set([logs.id, failed.id]));
    expect(instead.slots.map((item) => item.layout)).toEqual(['problems.detail', 'logs.query', 'tracing.transactions']);
    const queryUrl = instead.slots[1]?.chosen?.url ?? '';
    expect(isLogsQueryUrl(queryUrl)).toBe(true);
    expect(JSON.parse(decodeURIComponent(queryUrl.split('#')[1] ?? '{}'))).toEqual({ 'dt.query': LOGS_INTENT_QUERY, 'dt.timeframe': { from: 'now()-2h', to: 'now()' } });
    expect(LOGS_INTENT_QUERY).toMatch(/^\s*fetch\s+logs/);
    expect(validateCustomUrl(queryUrl, 'abc12345.apps.dynatrace.com')).toEqual({ ok: true });
    expect(Object.keys(AUTO_FALLBACK)).toEqual(['logs-errors']);
  });

  it('reads a screen on the layout of the address the lens really opened, and keeps what it had for a screen not in the package', () => {
    const logs = slot('logs-errors--status-error-2h', 7, { kind: 'logs-errors', layout: 'logs.filter' } as Partial<ShotSlot>);
    const raw = plan([slot('problem--a', 1), logs]);
    const patternsUrl = withAutoScreens(raw).slots[1]?.chosen?.url ?? '';
    const queryUrl = withAutoScreens(raw, new Set([logs.id])).slots[1]?.chosen?.url ?? '';
    expect([...fallbackFromCapture(raw, new Set(), { [logs.id]: queryUrl })]).toEqual([logs.id]);
    expect([...fallbackFromCapture(raw, new Set([logs.id]), { [logs.id]: patternsUrl })]).toEqual([]);
    expect([...fallbackFromCapture(raw, new Set([logs.id]), { 'problem--a': 'https://abc12345.apps.dynatrace.com/ui/x' })]).toEqual([logs.id]);
    // A 0.2.2 package (the query screen by intent) replays on the query layout, as it was measured.
    expect([...fallbackFromCapture(raw, new Set(), { [logs.id]: 'https://abc12345.apps.dynatrace.com/ui/intent/dynatrace.logs/view_query#%7B%7D' })]).toEqual([logs.id]);
  });

  // The rects below are the real ones (print space, 1720 × 1080): the owner's Logs capture by intent (lens 0.2.1, the lab tenant,
  // 2026-12-05 14:20Z), the 0.1.2 Logs capture that stopped at "Run query", and the 0.1.2 Transactions capture.
  const hit = (x: number, y: number, w: number, h: number) => ({ key: 'identity', rect: { x, y, w, h } });
  const editorError = hit(243, 140, 58, 16);
  const firstRowChip = hit(183, 375, 45, 16);
  const secondRowChip = hit(183, 400, 45, 16);
  const oldFilterChip = hit(330, 60, 110, 16);

  it('sends each label with the zone its layout expects it in', () => {
    const logs = slot('logs-errors--status-error-2h', 7, { kind: 'logs-errors', layout: 'logs.filter' } as Partial<ShotSlot>);
    const list = toShotList(withAutoScreens(plan([logs])), 'en');
    const zones = Object.fromEntries((list.shots[0]?.anchors ?? []).map((anchor) => [anchor.key, anchor.zone]));
    expect(zones.identity).toEqual(LAYOUTS['logs.patterns'].identity?.zone);
    expect(zones.filter).toEqual({ x0: 0.04, y0: 0.03, x1: 0.75, y1: 0.11 });
    const query = toShotList(withAutoScreens(plan([logs]), new Set([logs.id])), 'en');
    const queryZones = Object.fromEntries((query.shots[0]?.anchors ?? []).map((anchor) => [anchor.key, anchor.zone]));
    expect(queryZones.identity).toEqual(LAYOUTS['logs.query'].identity?.zone);
    expect(queryZones.query).toEqual({ x0: 0, y0: 0.1, x1: 0.6, y1: 0.27 });
  });

  // The owner's Patterns screenshot (the lab tenant, 2026-12-05, 1677 × 1048 — the facets open and the chart shown), in print space.
  const at = (fx: number, fy: number, w = 45) => ({ key: 'identity', rect: { x: Math.round(fx * 1720), y: Math.round(fy * 1080), w, h: 16 } });

  it('confirms the Patterns screen by ERROR in its rows’ status column, never by the facet, the chart legend or the filter', () => {
    expect(identityFound('logs.patterns', [at(0.195, 0.443), at(0.195, 0.479)])).toBe(true);
    // The facets' "ERROR", the chart legend's, the filter field's "status = ERROR": never the identity.
    expect(identityFound('logs.patterns', [at(0.04, 0.234), at(0.94, 0.21), at(0.33, 0.071)])).toBe(false);
    // Facets closed and the chart hidden: the status column moves left and up — still inside.
    expect(identityFound('logs.patterns', [at(0.02, 0.33)])).toBe(true);
  });

  it('holds its labels in the Patterns view only: a records view (no Patterns on that tenant) reads as incomplete', () => {
    const patterns = withAutoScreens(plan([slot('logs-errors--status-error-2h', 7, { kind: 'logs-errors', layout: 'logs.filter' } as Partial<ShotSlot>)])).slots[0] as ShotSlot;
    const label = (key: string, fx: number, fy: number) => ({ key, hit: 0, rect: { x: Math.round(fx * 1720), y: Math.round(fy * 1080), w: 60, h: 15 } });
    const view = { layout: 'logs.patterns' as const, anchors: [label('filter', 0.3, 0.071), label('patterns', 0.42, 0.383), label('occurrences', 0.28, 0.413), label('content', 0.4, 0.413), label('identity', 0.195, 0.443)] };
    expect(labelsInZone(patterns, view)).toBe(5);
    expect(contentComplete(labelsInZone(patterns, view), 5)).toBe(true);
    // The records view: its ERROR chips (0.2.2 capture) and the toolbar's "Patterns" button only — 2 of 5.
    const records = { layout: 'logs.patterns' as const, anchors: [label('identity', 0.106, 0.347), label('patterns', 0.81, 0.07)] };
    expect(labelsInZone(patterns, records)).toBe(1);
    expect(contentComplete(labelsInZone(patterns, records), 5)).toBe(false);
  });

  it('confirms the Logs screen by the ERROR rows of its result, never by the query text alone', () => {
    expect(identityFound('logs.query', [editorError, firstRowChip, secondRowChip])).toBe(true);
    // The query did not run, or came back empty: "ERROR" only in the editor.
    expect(identityFound('logs.query', [editorError])).toBe(false);
    // The 0.1.2 screen (the filter link, "Run query"): its "status = ERROR" chip sits on top.
    expect(identityFound('logs.query', [oldFilterChip])).toBe(false);
  });

  it('confirms the Transactions screen by "Failure" in its rows, never by the filter that shows on an empty list too', () => {
    // The first row's status chip in the 0.1.2 capture (x 1122–1170, y 674–690).
    expect(identityFound('tracing.transactions', [hit(1122, 674, 48, 16)])).toBe(true);
    // The filter chip "transaction.status = Failure", the "Failure" facet on the left, the banner: never the identity.
    expect(identityFound('tracing.transactions', [hit(538, 72, 52, 17), hit(64, 703, 50, 17), hit(361, 175, 200, 17)])).toBe(false);
    expect(LAYOUTS['tracing.failedList'].identity?.literal).toBe('Request status');
  });

  it('counts a label only where its layout expects it: a banner word does not make a screen complete', () => {
    const tx = withAutoScreens(plan([slot('failed-requests--list', 6, { kind: 'failed-requests', layout: 'tracing.failedList' } as Partial<ShotSlot>)])).slots[0] as ShotSlot;
    const inZone = { layout: 'tracing.transactions' as const, anchors: [
      { key: 'filter', hit: 0, rect: { x: 425, y: 72, w: 113, h: 17 } },
      { key: 'series', hit: 0, rect: { x: 1513, y: 372, w: 105, h: 15 } },
      { key: 'endpoint', hit: 0, rect: { x: 481, y: 649, w: 115, h: 15 } },
      { key: 'identity', hit: 0, rect: { x: 1122, y: 674, w: 48, h: 16 } },
      // 3.9.8: the duration and HTTP headers (the owner's 3.9.7 deck, slide 12).
      { key: 'duration', hit: 0, rect: { x: 905, y: 649, w: 52, h: 15 } },
      { key: 'http', hit: 0, rect: { x: 1190, y: 649, w: 30, h: 15 } },
    ] };
    expect(labelsInZone(tx, inZone)).toBe(6);
    // The 0.1.2 capture's hits, all on the banner (y 176–198): nothing in its zone.
    const onBanner = { layout: 'tracing.transactions' as const, anchors: [
      { key: 'series', hit: 0, rect: { x: 361, y: 176, w: 70, h: 17 } },
      { key: 'endpoint', hit: 0, rect: { x: 1068, y: 198, w: 60, h: 17 } },
    ] };
    expect(labelsInZone(tx, onBanner)).toBe(0);
  });
});

describe('approval with no one: only what every check already answers (this tab only)', () => {
  const slotOf = (kind: ShotSlot['kind']) => {
    const found = LAB_PLAN.slots.find((item) => item.kind === kind);
    if (found === undefined) throw new Error(kind);
    return found;
  };
  const problemBase = slotOf('problem');
  const problem = { ...problemBase, anchors: resolveAnchors(problemBase.layout, { displayId: 'P-1', frontendName: 'f', firstRootEventName: 'e' }) };
  const firstRowChip = { rect: { x: 183, y: 375, w: 45, h: 16 } };
  const editorError = { rect: { x: 243, y: 140, w: 58, h: 16 } };
  const logsBase = slotOf('logs-errors');
  const logs = withAutoScreens({ ...LAB_PLAN, slots: [logsBase] }).slots[0] as ShotSlot;
  const asset = (record: ReturnType<typeof labPrint>) => ({ record }) as unknown as PrintAsset;

  it('approves a screen that landed, shows its identity and is complete, after applying the suggested masks', async () => {
    const suggestion = { x: 10, y: 10, w: 100, h: 20, reason: 'uuid' as const };
    const record = labPrint(problem, { maskSuggestions: [suggestion] });
    expect(decide(problem, record, { maskFreeText: false })).toEqual({ state: 'approved', masksApplied: 1 });
    const result = await autoApprove([problem], new Map([[record.id, asset(record)]]), { maskFreeText: false }, '2026-12-05T15:00:00.000Z');
    const approved = result.assets.get(record.id)?.record;
    expect(result.approved).toBe(1);
    expect(approved?.maskSuggestions).toEqual([]);
    expect(approved?.masks).toEqual([suggestion]);
    expect(approved !== undefined && (await isApproved(approved))).toBe(true);
  });

  it('leaves for the SE an unconfirmed, a misplaced, an incomplete or a missing screen — each with its reason', () => {
    const options = { maskFreeText: false };
    expect(decide(problem, labPrint(problem, { identity: 'none' }), options)).toEqual({ state: 'waiting', reasons: ['identity'] });
    expect(decide(problem, labPrint(problem, { landing: 'unexpected_page' }), options)).toEqual({ state: 'waiting', reasons: ['landing'] });
    // The 0.1.2 Logs screen: identity once counted, 3 of 6 labels — an empty screen must wait.
    expect(decide(problem, labPrint(problem, { anchors: labPrint(problem).anchors.slice(0, 1) }), options)).toMatchObject({ state: 'waiting', reasons: ['incomplete'] });
    expect(decide(problem, undefined, options)).toEqual({ state: 'waiting', reasons: ['not-captured'] });
  });

  // The real 0.2.2 Logs capture's word masks: an IP, a URL (the GCP project in it), an id — small boxes, never the column.
  const words = [
    { x: 760, y: 787, w: 64, h: 14, reason: 'ipv4' as const },
    { x: 990, y: 1050, w: 650, h: 14, reason: 'url' as const },
    { x: 276, y: 483, w: 300, h: 14, reason: 'uuid' as const },
  ];

  it('keeps the Patterns screen for the SE (free text) until the option, and then masks only the words, never the column', async () => {
    const at = (key: string, fx: number, fy: number) => ({ key, hit: 0, rect: { x: Math.round(fx * 1720), y: Math.round(fy * 1080), w: 60, h: 15 } });
    const record = labPrint(logs, {
      layout: 'logs.patterns',
      anchors: [at('filter', 0.3, 0.071), at('patterns', 0.42, 0.383), at('occurrences', 0.28, 0.413), at('content', 0.4, 0.413), at('identity', 0.195, 0.443), at('chart', 0.937, 0.164)],
      maskSuggestions: words,
    });
    expect(logs.layout).toBe('logs.patterns');
    expect(decide(logs, record, { maskFreeText: false })).toEqual({ state: 'waiting', reasons: ['free-text'] });
    expect(decide(logs, record, { maskFreeText: true })).toEqual({ state: 'approved', masksApplied: 3 });
    // Only the lens's word masks: no box from a column header to the edge of the screen.
    expect(withAutoMasks(record).masks).toEqual(words);
    expect(withAutoMasks(record).masks.every((mask) => mask.w * mask.h < 0.05 * 1720 * 1080)).toBe(true);
    const result = await autoApprove([logs], new Map([[record.id, asset(record)]]), { maskFreeText: true });
    expect(result.approved).toBe(1);
    // Turned off again: the approval leaves and Logs waits for the SE; the word masks stay (masking more is the safe side).
    const approvedLogs = result.assets.get(record.id)?.record;
    expect(approvedLogs?.approval).not.toBeNull();
    const back = approvedLogs === undefined ? undefined : withoutFreeTextApproval(approvedLogs);
    expect(back?.approval).toBeNull();
    expect(back?.masks).toEqual(words);
    expect(back === undefined ? null : decide(logs, back, { maskFreeText: false })).toEqual({ state: 'waiting', reasons: ['free-text'] });
    // Any other screen is left as it is.
    const other = labPrint(problem);
    expect(withoutFreeTextApproval(other)).toBe(other);
  });

  it('reads the query screen used instead with the same rule: word masks on the option', async () => {
    const queryLogs = withAutoScreens({ ...LAB_PLAN, slots: [logsBase] }, new Set([logsBase.id])).slots[0] as ShotSlot;
    expect(queryLogs.layout).toBe('logs.query');
    const record = labPrint(queryLogs, { layout: 'logs.query', anchors: [{ key: 'identity', hit: 1, rect: firstRowChip.rect }, { key: 'query', hit: 0, rect: editorError.rect }, { key: 'records', hit: 0, rect: { x: 403, y: 319, w: 48, h: 13 } }, { key: 'message', hit: 0, rect: { x: 268, y: 351, w: 83, h: 13 } }], maskSuggestions: words });
    expect(decide(queryLogs, record, { maskFreeText: false })).toEqual({ state: 'waiting', reasons: ['free-text'] });
    expect(decide(queryLogs, record, { maskFreeText: true })).toEqual({ state: 'approved', masksApplied: 3 });
    expect(withAutoMasks(record).masks).toEqual(words);
  });

  it('never approves Logs in Patterns before its chart is drawn, and does not fall back for it (3.9.8)', () => {
    const at = (key: string, fx: number, fy: number) => ({ key, hit: 0, rect: { x: Math.round(fx * 1720), y: Math.round(fy * 1080), w: 60, h: 15 } });
    // The owner's 3.9.7 capture: the table was there, the chart still empty — no legend.
    const noChart = labPrint(logs, { layout: 'logs.patterns', anchors: [at('filter', 0.3, 0.071), at('patterns', 0.42, 0.383), at('occurrences', 0.28, 0.413), at('content', 0.4, 0.413), at('identity', 0.195, 0.443)] });
    expect(decide(logs, noChart, { maskFreeText: true })).toEqual({ state: 'waiting', reasons: ['incomplete'] });
    expect(fallbackCandidates([logs], new Map([[logs.id, noChart]]), new Set())).toEqual([]);
    // The facets' or the filter's "ERROR" is never the chart's legend.
    const notTheLegend = labPrint(logs, { layout: 'logs.patterns', anchors: [...noChart.anchors, at('chart', 0.04, 0.234), at('chart', 0.3, 0.071)] });
    expect(decide(logs, notTheLegend, { maskFreeText: true })).toEqual({ state: 'waiting', reasons: ['incomplete'] });
    const drawn = labPrint(logs, { layout: 'logs.patterns', anchors: [...noChart.anchors, at('chart', 0.937, 0.164)] });
    expect(decide(logs, drawn, { maskFreeText: true })).toEqual({ state: 'approved', masksApplied: 0 });
    expect(logs.settleMs).toBeGreaterThanOrEqual(9000);
  });

  it('confirms what the PoC Builder created by its own words, on layouts of this tab only (Real proof keeps them free)', () => {
    for (const [kind, layout] of [['built-dashboard', 'built.dashboard'], ['built-slos', 'built.slos'], ['built-workflows', 'built.workflows']] as const) {
      expect(AUTO_LAYOUT[kind]).toBe(layout);
      expect(LAYOUTS[layout].identity).not.toBeNull();
    }
    const base = slot('built-dashboard--d1', 11, { kind: 'built-dashboard', layout: 'free' } as Partial<ShotSlot>);
    const dashboard = withAutoScreens(plan([{ ...base, chosen: base.chosen === null ? null : { ...base.chosen, entityName: 'Visão geral do ambiente e SLOs — Acme' } }])).slots[0] as ShotSlot;
    expect(dashboard.layout).toBe('built.dashboard');
    expect(dashboard.anchors.find((anchor) => anchor.key === 'identity')?.match).toEqual(['Visão geral do ambiente e SLOs — Acme']);
  });

  it('captures Logs again on the query screen once, only when Patterns landed and yet is not there — never after a lost session', () => {
    const recordsView = labPrint(logs, { layout: 'logs.patterns', identity: 'anchor', anchors: [{ key: 'identity', hit: 0, rect: firstRowChip.rect }] });
    const byId = (record: ReturnType<typeof labPrint>) => new Map([[logs.id, record]]);
    expect(fallbackCandidates([logs], byId(recordsView), new Set())).toEqual([logs.id]);
    expect(fallbackCandidates([logs], byId({ ...recordsView, identity: 'none' }), new Set())).toEqual([logs.id]);
    // Once per slot; never after a lost session or another page; never for a complete Patterns screen.
    expect(fallbackCandidates([logs], byId(recordsView), new Set([logs.id]))).toEqual([]);
    expect(fallbackCandidates([logs], byId({ ...recordsView, landing: 'session_lost' }), new Set())).toEqual([]);
    expect(fallbackCandidates([logs], byId({ ...recordsView, landing: 'unexpected_page' }), new Set())).toEqual([]);
    expect(fallbackCandidates([logs], new Map(), new Set())).toEqual([]);
    const at = (key: string, fx: number, fy: number) => ({ key, hit: 0, rect: { x: Math.round(fx * 1720), y: Math.round(fy * 1080), w: 60, h: 15 } });
    const whole = labPrint(logs, { layout: 'logs.patterns', anchors: [at('filter', 0.3, 0.071), at('patterns', 0.42, 0.383), at('occurrences', 0.28, 0.413), at('identity', 0.195, 0.443)] });
    expect(fallbackCandidates([logs], byId(whole), new Set())).toEqual([]);
    // A slot already on the query screen has nothing to fall back to; no other screen ever does.
    const queryLogs = withAutoScreens({ ...LAB_PLAN, slots: [logsBase] }, new Set([logsBase.id])).slots[0] as ShotSlot;
    expect(fallbackCandidates([queryLogs], byId(labPrint(queryLogs, { anchors: [] })), new Set())).toEqual([]);
    expect(fallbackCandidates([problem], new Map([[problem.id, labPrint(problem, { anchors: [] })]]), new Set())).toEqual([]);
  });
});

describe('the lens package: its diagnostics leave before the Real proof import (whose name rule stays as it is)', () => {
  const zipOf = async (entries: Record<string, string | Uint8Array>) => {
    const zip = new JSZip();
    // No folder entries, as the lens writes them (a `shots/` entry is not an allowed name).
    for (const [name, data] of Object.entries(entries)) zip.file(name, data, { createFolders: false });
    return zip.generateAsync({ type: 'blob', compression: 'STORE' });
  };
  const names = async (blob: Blob) => Object.keys((await JSZip.loadAsync(await blobBytes(blob))).files).sort();

  it('takes the diagnostics out and keeps the manifest and the pictures', async () => {
    const result = await withoutLensExtras(await zipOf({ 'manifest.json': '{}', 'shots/01_problem--a.jpg': new Uint8Array([255, 216, 255]), 'diagnostics.json': '{"lens":"1.2.2"}' }));
    expect(await names(result.zip)).toEqual(['manifest.json', 'shots/01_problem--a.jpg']);
    expect(result.diagnostics).toEqual({ lens: '1.2.2' });
  });

  it('reads the address each screen was captured from, as data, from the manifest', async () => {
    const manifest = { shots: [{ id: 'logs-errors--a', requestedUrl: 'https://abc12345.apps.dynatrace.com/ui/intent/dynatrace.logs/view_query#%7B%7D' }, { id: '__proto__', requestedUrl: 'x' }, { id: 'n', requestedUrl: 42 }] };
    const result = await withoutLensExtras(await zipOf({ 'manifest.json': JSON.stringify(manifest), 'diagnostics.json': '{}' }));
    expect(result.requested['logs-errors--a']).toBe('https://abc12345.apps.dynatrace.com/ui/intent/dynatrace.logs/view_query#%7B%7D');
    expect(Object.prototype.hasOwnProperty.call(result.requested, 'n')).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    const noDiagnostics = await withoutLensExtras(await zipOf({ 'manifest.json': JSON.stringify(manifest) }));
    expect(noDiagnostics.requested['logs-errors--a']).toBeDefined();
  });

  it('hands a package without diagnostics on untouched', async () => {
    const original = await zipOf({ 'manifest.json': '{}', 'shots/01_problem--a.jpg': new Uint8Array([255, 216, 255]) });
    const result = await withoutLensExtras(original);
    expect(result.zip).toBe(original);
    expect(result.diagnostics).toBeNull();
  });

  it('leaves any other unexpected file, or oversized diagnostics, for the import to refuse', async () => {
    const odd = await zipOf({ 'manifest.json': '{}', 'diagnostics.json': '{}', 'notes.txt': 'x' });
    expect((await withoutLensExtras(odd)).zip).toBe(odd);
    const big = await zipOf({ 'manifest.json': '{}', 'diagnostics.json': 'x'.repeat(DIAGNOSTICS_MAX_BYTES + 10) });
    expect((await withoutLensExtras(big)).zip).toBe(big);
  });
});
