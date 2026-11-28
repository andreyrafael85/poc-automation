import React, { useEffect, useState } from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { MessageContainer } from '@dynatrace/strato-components/content';
import { NumberInputV2, Switch } from '@dynatrace/strato-components/forms';
import { Heading, Paragraph, Text } from '@dynatrace/strato-components/typography';

import { useQueryScope, useStudio } from '../../config/StudioContext';
import { useAccess } from '../../config/AccessContext';
import { Grid, Panel, Stack } from '../../engine';
import { useCatalogQuery, type CatalogQueryResult } from '../../hooks/useCatalogQuery';
import { useTranslation } from '../../i18n/useTranslation';
import { decimal } from '../../utils/activeLocale';
import { ALL_QUERIES } from '../../queries/catalog';
import { MAX_BUDGET_GIB, type PocConsumption } from '../../models/pocPlan';
import { BUDGET_WARN_SHARE, budgetState, readSince, resetReleased, setBudgetState, useBudgetState } from './economy';
import { dayReads, readProjection, topReads } from './appReads';
import { assumed } from '../../config/assumptions';
import { PUBLIC_QUERY_USD_PER_GIB } from '../../models/licensing';

const gib = (value: number) => decimal(value, value >= 10 ? 1 : 2);
const DEFAULT_CONSUMPTION: PocConsumption = { budgetGiB: null, economy: false };

/** 3.8.5: the PoC's consumption settings, saved at once (outside Settings' Apply). */
function useConsumptionSettings(): [PocConsumption, (patch: Partial<PocConsumption>) => void] {
  const { pocPlan, setPocPlan } = useStudio();
  const current = pocPlan.consumption ?? DEFAULT_CONSUMPTION;
  const save = (patch: Partial<PocConsumption>) => {
    const next = { ...current, ...patch };
    setPocPlan({ ...pocPlan, consumption: next.budgetGiB === null && !next.economy ? undefined : next });
  };
  return [current, save];
}

/**
 * Layer 4's watcher (mounted once in the app for the SE and the partner): when the PoC has a budget, it reads what the
 * tenant recorded of the app's own queries since the PoC began (`app.query.daily`, 0 B) and sets the budget's state —
 * at 80 % a warning, at 100 % the economy mode is forced (`useQueryScope`).
 */
export const BudgetWatcher = () => {
  const { pocPlan } = useStudio();
  const scope = useQueryScope();
  const budgetGiB = pocPlan.consumption?.budgetGiB ?? null;
  const daily = useCatalogQuery('app.query.daily', { ...scope, enabled: budgetGiB !== null });
  const since = pocPlan.startDate === null ? null : Date.parse(`${pocPlan.startDate}T00:00:00.000Z`);
  const used = daily.outcome === 'ok' || daily.outcome === 'empty' ? readSince(dayReads(daily.records), Number.isFinite(since) ? since : null) : null;
  useEffect(() => {
    setBudgetState(budgetState(budgetGiB, used));
  }, [budgetGiB, used]);
  return null;
};

/** The slim line under the header at 80 % and 100 % of the budget (SE and partner, never in executive mode). */
export const BudgetBanner = () => {
  const { t, formatNumber } = useTranslation();
  const state = useBudgetState();
  if (state.level !== 'warn' && state.level !== 'spent') return null;
  return (
    <div className="pvs-budget-banner" data-level={state.level} data-testid="budget-banner" role="status">
      <MessageContainer variant={state.level === 'spent' ? 'critical' : 'warning'}>
        <MessageContainer.Title>{t(state.level === 'spent' ? 'econ.banner.spent' : 'econ.banner.warn', { pct: formatNumber(Math.round(state.pct ?? 0)) })}</MessageContainer.Title>
        <MessageContainer.Description>
          {t(state.level === 'spent' ? 'econ.banner.spentBody' : 'econ.banner.warnBody', { used: gib(state.usedGiB ?? 0), budget: gib(state.budgetGiB ?? 0) })}
        </MessageContainer.Description>
      </MessageContainer>
    </div>
  );
};

/** Layer 4 in Settings → PoC plan: the optional budget (SE and partner). */
export const BudgetSettings = () => {
  const { t } = useTranslation();
  const access = useAccess();
  const [settings, save] = useConsumptionSettings();
  const state = useBudgetState();
  const [draft, setDraft] = useState<number | null>(settings.budgetGiB);
  useEffect(() => setDraft(settings.budgetGiB), [settings.budgetGiB]);
  if (!access.canWork) return null;
  const valid = draft === null || (draft > 0 && draft <= MAX_BUDGET_GIB);
  return (
    <Panel as="section" pad="roomy" data-testid="settings-budget">
      <Stack gap="group">
        <Heading level={4} as="h2">
          {t('econ.budget.title')}
        </Heading>
        <Paragraph className="pvs-prose">{t('econ.budget.body')}</Paragraph>
        <div style={{ maxWidth: 260 }}>
          <NumberInputV2
            value={draft}
            onChange={(value) => setDraft(typeof value === 'number' && Number.isFinite(value) ? value : null)}
            min={0}
            aria-label={t('econ.budget.field')}
            placeholder={t('econ.budget.placeholder')}
            data-testid="settings-budget-input"
          />
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="emphasized" disabled={!valid || draft === settings.budgetGiB} onClick={() => save({ budgetGiB: draft })} data-testid="settings-budget-save">
            {t('econ.budget.save')}
          </Button>
          <Button disabled={settings.budgetGiB === null} onClick={() => save({ budgetGiB: null })} data-testid="settings-budget-clear">
            {t('econ.budget.clear')}
          </Button>
        </div>
        <Text className="pvs-caption" data-testid="settings-budget-state">
          {settings.budgetGiB === null
            ? t('econ.budget.none')
            : state.usedGiB === null
              ? t('econ.budget.reading', { budget: gib(settings.budgetGiB) })
              : t('econ.budget.used', { used: gib(state.usedGiB), budget: gib(settings.budgetGiB), warn: String(Math.round(BUDGET_WARN_SHARE * 100)) })}
        </Text>
      </Stack>
    </Panel>
  );
};

/** Layer 2: the economy mode, and the reads that wait for a click in it. */
export const EconomyPanel = () => {
  const { t } = useTranslation();
  const access = useAccess();
  const [settings, save] = useConsumptionSettings();
  const state = useBudgetState();
  const onDemand = ALL_QUERIES.filter((entry) => entry.economy === 'on-demand');
  const forced = state.level === 'spent';
  return (
    <Panel as="section" pad="roomy" data-testid="consumption-economy">
      <Stack gap="group">
        <Heading level={4} as="h2">
          {t('econ.mode.title')}
        </Heading>
        <Paragraph className="pvs-prose">{t('econ.mode.body')}</Paragraph>
        <Switch
          value={settings.economy || forced}
          disabled={!access.canWork || forced}
          onChange={(value) => {
            save({ economy: value });
            if (!value) resetReleased();
          }}
          data-testid="consumption-economy-switch"
        >
          {t(forced ? 'econ.mode.forced' : 'econ.mode.switch')}
        </Switch>
        <div className="pvs-asm-table-wrap">
          <table className="pvs-asm-table">
            <thead>
              <tr>
                <th scope="col">{t('econ.mode.col.read')}</th>
                <th scope="col" data-num>
                  {t('econ.mode.col.gib')}
                </th>
              </tr>
            </thead>
            <tbody>
              {onDemand.map((entry) => (
                <tr key={entry.id}>
                  <td data-code>{entry.id}</td>
                  <td data-num>{entry.validation.scannedBytesOnDemand === null ? '—' : gib(entry.validation.scannedBytesOnDemand / 1024 ** 3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Text className="pvs-caption">{t('econ.mode.method')}</Text>
      </Stack>
    </Panel>
  );
};

/** Layer 3: what the tenant recorded of this app's own queries over 30 days. */
export const AppReadsPanel = () => {
  const { t, formatNumber } = useTranslation();
  const scope = useQueryScope();
  const daily = useCatalogQuery('app.query.daily', scope);
  const top = useCatalogQuery('app.query.top', scope);
  const days = dayReads(daily.records);
  const totalBytes = days.reduce((sum, day) => sum + day.readBytes, 0);
  const queries = days.reduce((sum, day) => sum + day.queries, 0);
  const peak = days.reduce<number>((max, day) => Math.max(max, day.readBytes), 0);
  const read = daily.outcome === 'ok' || daily.outcome === 'empty';
  return (
    <Panel as="section" pad="roomy" data-testid="consumption-real">
      <Stack gap="group">
        <Heading level={4} as="h2">
          {t('econ.real.title')}
        </Heading>
        <Paragraph className="pvs-prose">{t('econ.real.body')}</Paragraph>
        {!read ? (
          <Text>{daily.isLoading ? t('p.asm.gap.loading') : t('econ.real.unread')}</Text>
        ) : (
          <>
            <Grid min={200}>
              <div className="pvs-cons-figure">
                <span className="pvs-label">{t('econ.real.total')}</span>
                <strong data-testid="consumption-real-total">{t('cons.app.gib', { value: gib(totalBytes / 1024 ** 3) })}</strong>
                <span className="pvs-caption">{t('econ.real.queries', { n: formatNumber(queries) })}</span>
              </div>
              <div className="pvs-cons-figure">
                <span className="pvs-label">{t('econ.real.days')}</span>
                <strong>{formatNumber(days.filter((day) => day.queries > 0).length)}</strong>
                <span className="pvs-caption">{t('econ.real.peak', { gib: gib(peak / 1024 ** 3) })}</span>
              </div>
            </Grid>
            {days.length > 0 && (
              <ol className="pvs-dayreads" aria-label={t('econ.real.byDay')}>
                {days.map((day) => (
                  <li key={day.dayMs} title={`${new Date(day.dayMs).toISOString().slice(0, 10)} · ${gib(day.readBytes / 1024 ** 3)} GiB`}>
                    <span style={{ blockSize: `${peak > 0 ? Math.max(2, (day.readBytes / peak) * 100) : 2}%` }} />
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
        <TopReadsTable top={top} />
        <Text className="pvs-caption">{t('econ.real.method')}</Text>
      </Stack>
    </Panel>
  );
};

const TopReadsTable = ({ top }: { top: CatalogQueryResult }) => {
  const { t, formatNumber } = useTranslation();
  if (top.outcome !== 'ok') return null;
  const rows = topReads(top.records);
  return (
    <div className="pvs-asm-table-wrap">
      <table className="pvs-asm-table" data-testid="consumption-real-top">
        <caption className="pvs-caption">{t('econ.real.topCaption', { n: formatNumber(rows.length) })}</caption>
        <thead>
          <tr>
            <th scope="col">{t('econ.real.col.query')}</th>
            <th scope="col">{t('econ.real.col.table')}</th>
            <th scope="col" data-num>
              {t('econ.real.col.runs')}
            </th>
            <th scope="col" data-num>
              {t('econ.real.col.gib')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.table}-${index}`}>
              <td data-code title={row.text.slice(0, 400)}>
                {row.id ?? t('econ.real.other')}
              </td>
              <td>{row.table}</td>
              <td data-num>{formatNumber(row.runs)}</td>
              <td data-num>{gib(row.readBytes / 1024 ** 3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/** A compact "read now" line for panels that do not draw a `QueryStateBoundary`. */
export const DeferredNote = ({ result }: { result: CatalogQueryResult }) => {
  const { t } = useTranslation();
  if (result.outcome !== 'deferred') return null;
  return (
    <div className="pvs-deferred" data-testid={`deferred-${result.entry.id}`}>
      <Text>{t('econ.deferred.short')}</Text>
      <Button size="condensed" onClick={() => result.release?.()} data-testid={`deferred-read-${result.entry.id}`}>
        {t('econ.deferred.read')}
      </Button>
    </div>
  );
};

/**
 * Layer 5 in Licensing → Cost projection (inside `lic-appcost`): the app's own reads (layer 3) carried forward — the
 * recent pace, the rest of the PoC at that pace and the same pace on a tenant N times larger — each priced at the public
 * query price as a ceiling (part of what the app reads is included, e.g. Dynatrace Intelligence problems with Full-Stack).
 * Money only here, through the rate card (rule 6).
 */
export const AppCostProjection = ({ money }: { money: (usd: number) => string }) => {
  const { t, formatNumber } = useTranslation();
  const scope = useQueryScope();
  const { pocPlan } = useStudio();
  const daily = useCatalogQuery('app.query.daily', scope);
  if (daily.outcome !== 'ok') return null;
  const projection = readProjection(dayReads(daily.records), pocPlan.endDate, assumed('consumption.scale.factor'));
  const usd = (value: number) => value * PUBLIC_QUERY_USD_PER_GIB;
  return (
    <div data-testid="lic-appcost-measured">
      <Grid min={240}>
        <div className="pvs-cons-figure">
          <span className="pvs-label">{t('econ.proj.read30')}</span>
          <strong>{money(usd(projection.totalGiB))}</strong>
          <span className="pvs-caption">{t('econ.proj.read30Calc', { gib: gib(projection.totalGiB) })}</span>
        </div>
        <div className="pvs-cons-figure">
          <span className="pvs-label">{t('econ.proj.daily')}</span>
          <strong>{projection.dailyGiB === null ? '—' : money(usd(projection.dailyGiB))}</strong>
          <span className="pvs-caption">{projection.dailyGiB === null ? t('econ.proj.noPace') : t('econ.proj.dailyCalc', { gib: gib(projection.dailyGiB) })}</span>
        </div>
        <div className="pvs-cons-figure">
          <span className="pvs-label">{t('econ.proj.rest')}</span>
          <strong>{projection.restGiB === null ? '—' : money(usd(projection.restGiB))}</strong>
          <span className="pvs-caption">
            {projection.daysLeft === null ? t('econ.proj.noEnd') : t('econ.proj.restCalc', { days: formatNumber(projection.daysLeft), gib: projection.restGiB === null ? '—' : gib(projection.restGiB) })}
          </span>
        </div>
        <div className="pvs-cons-figure">
          <span className="pvs-label">{t('econ.proj.scaled', { factor: formatNumber(projection.factor) })}</span>
          <strong>{projection.scaledDailyGiB === null ? '—' : money(usd(projection.scaledDailyGiB))}</strong>
          <span className="pvs-caption">{projection.scaledDailyGiB === null ? t('econ.proj.noPace') : t('econ.proj.scaledCalc', { gib: gib(projection.scaledDailyGiB) })}</span>
        </div>
      </Grid>
      <Text className="pvs-caption">{t('econ.proj.method')}</Text>
    </div>
  );
};
