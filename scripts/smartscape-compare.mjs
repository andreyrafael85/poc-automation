/**
 * 3.9.17: runs a catalog read and its Smartscape twin side by side on an environment that has both entity models, and
 * says whether they answer alike — the same fields, the same number of records, the same values in each field.
 *
 *   node scripts/smartscape-compare.mjs --context <dtctl context> [--params params.json] [--window 2h] [--json out.json] id…
 *   node scripts/smartscape-compare.mjs --all          every id that has a twin
 *   node scripts/smartscape-compare.mjs --dashboards [--window 7d] [key…]   the dashboard queries (VALIDATED_DQL, DQL)
 *
 * `--params` maps an id to its parameter values (a template) and, for a caller-window read, `"window": [startIso, endIso]`.
 * Each read runs through the owner's dtctl with the entry's own guards (scan ceiling, record limit); a read whose
 * recorded validation scanned more than 5 GB is skipped unless `--allow-scan` is given. Reads only; writes nothing.
 */
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const value = args[i + 1];
  args.splice(i, 2);
  return value;
};
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return false;
  args.splice(i, 1);
  return true;
};
const context = opt('context', process.env.SS_CONTEXT ?? '');
if (context === '') {
  console.error('Name the dtctl context of an environment that has both entity models: --context <name> (or SS_CONTEXT).');
  process.exit(2);
}
const paramsFile = opt('params', null);
const windowSpan = opt('window', '2h');
const jsonOut = opt('json', null);
const all = flag('all');
const dashboards = flag('dashboards');
const allowScan = flag('allow-scan');
// --twin-only: run only the twins (on an environment with only Smartscape the classic reads cannot run at all).
const twinOnly = flag('twin-only');

const work = await mkdtemp(join(tmpdir(), 'ss-compare-'));
const bundle = join(work, 'entry.mjs');
// The catalog, its twins, the renderer and the dashboard queries, bundled from an in-memory entry (no file to lint).
const ENTRY = [
  "export { CATALOG, getQuery } from './ui/app/queries/catalog';",
  "export { SMARTSCAPE_TWINS } from './ui/app/queries/smartscape';",
  "export { renderCatalogDql } from './ui/app/queries/params';",
  "export { usesClassicEntityModel } from './ui/app/queries/entityModel';",
  "export { VALIDATED_DQL } from './ui/app/features/dashboard/blueprints';",
  "export { DQL } from './ui/app/features/dashboard/pocDashboard';",
  "export { VALIDATED_DQL_SMARTSCAPE, DQL_SMARTSCAPE } from './ui/app/features/dashboard/smartscapeDql';",
].join('\n');
await build({ stdin: { contents: ENTRY, resolveDir: process.cwd(), loader: 'ts' }, outfile: bundle, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent' });
const { CATALOG, getQuery, SMARTSCAPE_TWINS, renderCatalogDql, usesClassicEntityModel, VALIDATED_DQL, DQL, VALIDATED_DQL_SMARTSCAPE, DQL_SMARTSCAPE } = await import(bundle);
const params = paramsFile ? JSON.parse(await readFile(paramsFile, 'utf8')) : {};
const ids = all ? Object.keys(SMARTSCAPE_TWINS) : args;

const SPAN_MS = { '30m': 30 * 60e3, '1h': 3600e3, '2h': 7200e3, '6h': 6 * 3600e3, '24h': 24 * 3600e3, '7d': 7 * 24 * 3600e3 };
const now = Date.now();
const relative = (expr) => {
  const m = /^now-(\d+)([mhd])$/.exec(expr);
  if (!m) return null;
  const n = Number(m[1]);
  return n * (m[2] === 'm' ? 60e3 : m[2] === 'h' ? 3600e3 : 86400e3);
};
function windowOf(entry, id) {
  const p = entry.timeframe;
  if (params[id]?.window) return params[id].window;
  if (p === 'global') return [new Date(now - (SPAN_MS[windowSpan] ?? 7200e3)).toISOString(), new Date(now).toISOString()];
  if ('relative' in p) return [new Date(now - (relative(p.relative) ?? 7200e3)).toISOString(), new Date(now).toISOString()];
  if ('anchor' in p) return [new Date(now - 7 * 86400e3).toISOString(), new Date(now).toISOString()];
  return null;
}

function run(dql, entry, window) {
  const argv = ['query', '-f', '-', '-o', 'json', '--context', context, '-M=all', '--compact=false', '--spill-threshold', '200MB',
    '--default-timeframe-start', window[0], '--default-timeframe-end', window[1],
    '--default-scan-limit-gbytes', String(entry.guards?.scanLimitGbytes ?? 5),
    '--max-result-records', String(entry.guards?.maxResultRecords ?? 1000)];
  try {
    // A context whose token lives in dtctl's file store (no keyring on this host) is read with DTCTL_TOKEN_STORAGE=file.
    const env = { ...process.env, ...(process.env.SS_FILE_TOKENS ? { DTCTL_TOKEN_STORAGE: 'file', DBUS_SESSION_BUS_ADDRESS: 'unix:path=/nonexistent' } : {}) };
    const out = execFileSync('dtctl', argv, { input: dql, encoding: 'utf8', env, maxBuffer: 256 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
    const d = JSON.parse(out);
    if (!d.ok) return { error: JSON.stringify(d.error ?? d).slice(0, 400) };
    const md = d.metadata ?? {};
    // dtctl moves a column that holds one value in every row into `result.constant`: merged back, so it is compared too.
    const constant = d.result?.constant ?? {};
    const records = (d.result?.records ?? []).map((r) => ({ ...constant, ...r }));
    return { records, scanned: md.scannedBytes ?? md.grail?.scannedBytes ?? 0, ms: md.executionTimeMilliseconds ?? null };
  } catch (e) {
    return { error: String(e.stdout || e.stderr || e.message).slice(0, 600) };
  }
}

const norm = (v) => (v === null || v === undefined ? '∅' : typeof v === 'object' ? JSON.stringify(v) : String(v));
function compare(a, b) {
  const colsA = new Set(a.flatMap((r) => Object.keys(r)));
  const colsB = new Set(b.flatMap((r) => Object.keys(r)));
  const onlyA = [...colsA].filter((c) => !colsB.has(c));
  const onlyB = [...colsB].filter((c) => !colsA.has(c));
  const same = [];
  const differ = [];
  for (const col of [...colsA].filter((c) => colsB.has(c))) {
    if (['timeframe', 'interval'].includes(col)) continue;
    const va = a.map((r) => norm(r[col])).sort().join('|');
    const vb = b.map((r) => norm(r[col])).sort().join('|');
    (va === vb ? same : differ).push(col);
  }
  return { onlyA, onlyB, same, differ };
}

const report = [];
if (dashboards) {
  const pairs = [
    ...Object.entries(VALIDATED_DQL).map(([key, q]) => [`V.${key}`, q.dql, VALIDATED_DQL_SMARTSCAPE[key]?.dql]),
    ...Object.entries(DQL).map(([key, q]) => [`DQL.${key}`, q, DQL_SMARTSCAPE[key]?.dql]),
  ].filter(([key, classic]) => usesClassicEntityModel(classic) && (args.length === 0 || args.includes(key)));
  const window = [new Date(now - (SPAN_MS[windowSpan] ?? 7200e3)).toISOString(), new Date(now).toISOString()];
  const guards = { guards: { scanLimitGbytes: 3, maxResultRecords: 1000 } };
  for (const [key, classic, twin] of pairs) {
    if (twin === undefined) { console.log(`${key.padEnd(30)} no-twin`); report.push({ id: key, status: 'no-twin' }); continue; }
    if (usesClassicEntityModel(twin)) { console.log(`${key.padEnd(30)} twin-uses-classic`); continue; }
    if (twinOnly) {
      const B = run(twin, guards, window);
      console.log(`${key.padEnd(30)} ${B.error ? 'ERROR' : 'ok'.padEnd(5)} rows ${B.error ? '-' : B.records.length}  scanned ${B.scanned ?? '-'}` + (B.error ? `\n   ${B.error.slice(0, 300)}` : ''));
      continue;
    }
    const A = run(classic, guards, window);
    const B = run(twin, guards, window);
    const row = { id: key, classic: A.error ? { error: A.error } : { rows: A.records.length, scanned: A.scanned }, twin: B.error ? { error: B.error } : { rows: B.records.length, scanned: B.scanned } };
    if (!A.error && !B.error) row.diff = compare(A.records, B.records);
    row.status = A.error || B.error ? 'error' : row.diff.onlyA.length || row.diff.onlyB.length ? 'fields-differ' : row.diff.differ.length ? 'values-differ' : 'same';
    report.push(row);
    const d = row.diff;
    console.log(`${key.padEnd(30)} ${row.status.padEnd(14)} rows ${A.error ? 'ERR' : A.records.length}→${B.error ? 'ERR' : B.records.length}` +
      (d ? `  differ:[${d.differ.join(',')}] onlyClassic:[${d.onlyA.join(',')}] onlyTwin:[${d.onlyB.join(',')}]` : '') +
      (A.error ? `\n   classic error: ${A.error.slice(0, 300)}` : '') + (B.error ? `\n   twin error: ${B.error.slice(0, 300)}` : ''));
  }
}
for (const id of dashboards ? [] : ids) {
  const classic = CATALOG[id];
  const twin = SMARTSCAPE_TWINS[id];
  if (!classic || !twin) { report.push({ id, status: 'no-twin' }); continue; }
  const smart = getQuery(id, 'smartscape');
  if (usesClassicEntityModel(twin.dql)) { report.push({ id, status: 'twin-uses-classic' }); continue; }
  const recorded = classic.validation.scannedBytesOnDemand ?? 0;
  if (recorded > 5e9 && !allowScan) { report.push({ id, status: 'skipped-scan', recorded }); continue; }
  const window = windowOf(classic, id);
  if (!window) { report.push({ id, status: 'needs-window' }); continue; }
  const values = params[id]?.values ?? null;
  const rc = renderCatalogDql(classic, values);
  const rt = renderCatalogDql(smart, values);
  if (!rc.ok || !rt.ok) { report.push({ id, status: 'needs-params' }); continue; }
  if (twinOnly) {
    const B = run(rt.dql, classic, window);
    const nulls = B.error ? [] : Object.keys(B.records[0] ?? {}).filter((k) => B.records.every((r) => r[k] === null || r[k] === undefined));
    report.push({ id, status: 'twin-only', twin: B.error ? { error: B.error } : { rows: B.records.length, scanned: B.scanned, nullColumns: nulls } });
    console.log(`${id.padEnd(30)} ${B.error ? 'ERROR' : 'ok'.padEnd(5)} rows ${B.error ? '-' : B.records.length}  scanned ${B.scanned ?? '-'}` + (nulls.length ? `  all-null:[${nulls.join(',')}]` : '') + (B.error ? `\n   ${B.error.slice(0, 300)}` : ''));
    continue;
  }
  const A = run(rc.dql, classic, window);
  const B = run(rt.dql, classic, window);
  const row = { id, window, classic: A.error ? { error: A.error } : { rows: A.records.length, scanned: A.scanned }, twin: B.error ? { error: B.error } : { rows: B.records.length, scanned: B.scanned } };
  if (!A.error && !B.error) row.diff = compare(A.records, B.records);
  row.status = A.error || B.error ? 'error' : row.diff.onlyA.length || row.diff.onlyB.length ? 'fields-differ' : row.diff.differ.length ? 'values-differ' : 'same';
  report.push(row);
  const d = row.diff;
  console.log(`${id.padEnd(30)} ${row.status.padEnd(14)} rows ${A.error ? 'ERR' : A.records.length}→${B.error ? 'ERR' : B.records.length}` +
    (d ? `  differ:[${d.differ.join(',')}] onlyClassic:[${d.onlyA.join(',')}] onlyTwin:[${d.onlyB.join(',')}]` : '') +
    (A.error ? `\n   classic error: ${A.error.slice(0, 300)}` : '') + (B.error ? `\n   twin error: ${B.error.slice(0, 300)}` : ''));
}
if (!dashboards) for (const r of report.filter((r) => !['same', 'values-differ', 'fields-differ', 'error', 'twin-only'].includes(r.status))) console.log(`${r.id.padEnd(30)} ${r.status}`);
if (jsonOut) await writeFile(jsonOut, JSON.stringify(report, null, 2));
await rm(work, { recursive: true, force: true });
