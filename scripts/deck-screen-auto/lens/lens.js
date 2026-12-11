/**
 * PoC Automation Lens — the lens page (0.2.6, 2026-12-06): manual mode (a plan file in, a package downloaded),
 * one chosen screen, and the app diagnostic. The engine is `engine.js` (`globalThis.PvsLens`), shared with the service
 * worker that answers the app directly. Its words come from `i18n.js` in English, Português or Español (the menu on the
 * bar); a change of language redraws the plan line and the result rows, while lines already in the log stay as written.
 */
'use strict';

const I18n = globalThis.PvsLensI18n;
const $ = (id) => document.getElementById(id);
let locale = 'en';
const say = (key, vars) => I18n.t(locale, key, vars);
/** The engine's log lines in the page's language; a capture status inside a line is translated too. */
const engineSay = (key, vars = {}) => {
  const status = typeof vars.status === 'string' && I18n.has(`status.${vars.status}`) ? say(`status.${vars.status}`) : vars.status;
  return say(key, status === undefined ? vars : { ...vars, status });
};
const log = (line) => {
  $('log').textContent += `${new Date().toISOString().slice(11, 19)} ${line}\n`;
};
const download = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
};
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
/** A chip of the app's look; text only (never markup from a plan or a page). */
const chip = (text, tone = '') => {
  const el = document.createElement('span');
  el.className = `chip ${tone}`.trim();
  el.textContent = text;
  return el;
};
const STATUS_TONE = { ok: 'ok', skipped: 'warn', unresolved_link: 'warn', unexpected_page: 'err', session_lost: 'err', error: 'err' };

let plan = null;
/** What the plan line says, kept so a change of language can redraw it: none, refused, read, or not read. */
let planView = { kind: 'none' };
/** The result rows of the last capture, kept for the same reason. */
let rowsView = [];

function renderPlan() {
  const info = $('planInfo');
  info.textContent = '';
  info.classList.toggle('muted', planView.kind === 'none');
  if (planView.kind === 'none') info.append(say('plan.none'));
  else if (planView.kind === 'refused') info.append(chip(say('plan.refused'), 'err'), document.createTextNode(planView.problems.slice(0, 3).join('; ')));
  else if (planView.kind === 'unread') info.append(chip(say('plan.unread'), 'err'), document.createTextNode(planView.message));
  else {
    info.append(chip(say('plan.screens', { n: plan.shots.length }), 'ok'), chip(plan.tenantHost), chip(say('plan.id', { id: plan.planId ?? '—' })));
    // 0.3.3: when the plan was generated, and a warning when it is older than a week (its screens may have changed).
    const at = typeof plan.generatedAt === 'string' ? new Date(plan.generatedAt) : null;
    if (at !== null && Number.isFinite(at.getTime())) info.append(chip(say('plan.date', { date: at.toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) })));
    const age = PvsLens.planAgeDays(plan);
    if (age !== null && age > PvsLens.PLAN_OLD_DAYS) info.append(chip(say('plan.old', { days: age }), 'warn'));
  }
}

function renderRows() {
  const rows = $('results').querySelector('tbody');
  rows.textContent = '';
  for (const row of rowsView) {
    const tr = rows.insertRow();
    const number = tr.insertCell();
    number.className = 'num';
    number.textContent = String(row.index + 1);
    tr.insertCell().textContent = row.title;
    tr.insertCell().append(chip(I18n.has(`status.${row.status}`) ? say(`status.${row.status}`) : row.status, STATUS_TONE[row.status] ?? 'warn'));
    tr.insertCell().append(chip(say('row.labels', { found: row.found, wanted: row.wanted }), row.wanted === 0 || row.found * 3 >= row.wanted * 2 ? 'ok' : 'warn'));
    tr.insertCell().textContent = `${(row.ms / 1000).toFixed(1)} s`;
  }
}

$('version').textContent = '';
void I18n.boot({
  onChange: (next) => {
    locale = next;
    $('version').textContent = say('bar.version', { v: chrome.runtime.getManifest().version });
    renderPlan();
    renderRows();
  },
});

const setBusy = (on) => {
  for (const id of ['all', 'one', 'pick', 'diag']) $(id).disabled = on || plan === null;
};

$('plan').addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  plan = null;
  setBusy(false);
  if (file === undefined) return;
  try {
    const parsed = JSON.parse(await file.text());
    const problems = await PvsLens.checkPlan(parsed);
    if (problems.length > 0) {
      $('stepPlan').classList.remove('done');
      planView = { kind: 'refused', problems };
      renderPlan();
      return;
    }
    plan = parsed;
    $('stepPlan').classList.add('done');
    planView = { kind: 'read' };
    renderPlan();
    $('pick').textContent = '';
    for (const shot of plan.shots) {
      const option = document.createElement('option');
      option.value = shot.id;
      option.textContent = shot.title ?? shot.id;
      $('pick').append(option);
    }
    setBusy(false);
  } catch (error) {
    $('stepPlan').classList.remove('done');
    planView = { kind: 'unread', message: String(error.message).slice(0, 160) };
    renderPlan();
  }
});

const capture = (onlyPicked) => async () => {
  if (plan === null) return;
  setBusy(true);
  rowsView = [];
  renderRows();
  $('results').hidden = false;
  try {
    const result = await PvsLens.runBatch(plan, onlyPicked ? [$('pick').value] : null, {
      // 0.2.6: the discreet capture, or the window in front; 0.3.0: the box comes ticked.
      mode: $('discreet').checked ? 'discreet' : 'live',
      log,
      t: engineSay,
      row: (row) => {
        rowsView.push(row);
        renderRows();
      },
    });
    const name = `pvs-lens-${result.manifest.tenantHost.split('.')[0].replace(/[^a-z0-9-]/g, '')}-${stamp()}.zip`;
    download(result.zip, name);
    log(say('log.downloaded', { name }));
    $('stepCapture').classList.add('done');
  } catch (error) {
    log(say('log.stopped', { reason: error.message }));
    $('logBox').open = true;
  } finally {
    setBusy(false);
  }
};
$('all').addEventListener('click', capture(false));
$('one').addEventListener('click', capture(true));

$('diag').addEventListener('click', async () => {
  if (plan === null) return;
  setBusy(true);
  try {
    const report = await PvsLens.diagnoseApp(plan.tenantHost, { log, t: engineSay });
    log(JSON.stringify(report, null, 2));
    download(new Blob([`${JSON.stringify(report, null, 2)}\n`], { type: 'application/json' }), `pvs-lens-diagnostico-${stamp()}.json`);
  } catch (error) {
    log(say('log.diagStopped', { reason: error.message }));
    $('logBox').open = true;
  } finally {
    setBusy(false);
  }
});
