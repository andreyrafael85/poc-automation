import React from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { Heading, Text } from '@dynatrace/strato-components/typography';
import { ArrowRightIcon, CheckmarkIcon, HomeIcon, ListIcon, SettingIcon, StorageIcon, SyncIcon } from '@dynatrace/strato-icons';

import { useAccess } from '../../config/AccessContext';
import { BRAND_COLOR, type BrandTone } from '../../design/palette';
import type { StringKey } from '../../i18n/strings';
import { useTranslation } from '../../i18n/useTranslation';
import { Stack } from '../../engine';
import { requiredSteps } from '../setup/readiness';
import { EnvironmentProfileCard } from '../entityModel/EnvironmentProfileCard';
import { PillNav, type PillItem } from '../v9/PillNav';
import { truncPct } from '../../utils/truncPct';

/**
 * 3.8.5 — Settings v7-A (the owner approved the v7 proposal for 3.8.5): the preparation rail in place of the row of eight
 * tabs and the "ready to present" block — five steps in the order a PoC is prepared (customer, plan, automation, value and
 * commercial, partner and access), each saying whether it is ready from the same readiness the first-run wizard counts,
 * then the tools (assumptions, the consumption budget, moving or starting another PoC). And the preview of what the
 * customer sees, beside the customer and plan steps.
 */

export type RailStep = 'customer' | 'plan' | 'automation' | 'value' | 'partner' | 'assumptions' | 'budget' | 'move';

interface ReadinessLike {
  key: string;
  done: boolean;
}

/** The readiness items each step holds. */
const STEP_ITEMS: Readonly<Record<string, readonly string[]>> = {
  customer: ['customer', 'logo', 'description'],
  plan: ['dates', 'criteria'],
  automation: ['serviceUser'],
  value: ['rate'],
  partner: [],
};

/** The steps the viewer has, in order (3.8.6: shared by the menu and the step panel's header and footer). */
export function railSteps(access: { canWork: boolean; commercialVisible: boolean }): RailStep[] {
  return ['customer', 'plan', ...(access.canWork ? (['automation'] as const) : []), ...(access.commercialVisible ? (['value'] as const) : []), 'partner'];
}

/** Whether a step is ready, still missing items, or optional — from the same readiness the first-run wizard counts. */
export function stepState(id: RailStep, readiness: readonly ReadinessLike[]): { state: 'done' | 'todo' | 'optional'; open: number } {
  const keys = STEP_ITEMS[id] ?? [];
  const items = readiness.filter((item) => keys.includes(item.key));
  if (items.length === 0) return { state: 'optional', open: 0 };
  const open = items.filter((item) => !item.done).length;
  return { state: open === 0 ? 'done' : 'todo', open };
}

/** 3.8.7 (v9): the pages of Settings — the overview, the five steps, the tools' page and each tool. */
export type SettingsPage = 'overview' | 'tools' | RailStep;
export const TOOLS: readonly RailStep[] = ['assumptions', 'budget', 'move'];
const TOOL_ICON: Record<string, React.ComponentType> = { assumptions: ListIcon, budget: StorageIcon, move: SyncIcon };
const toolKey = (id: RailStep): StringKey => `v7.set.tool.${id === 'assumptions' ? 'assumptions' : id === 'budget' ? 'budget' : 'move'}` as StringKey;

/** The tools the viewer has. */
export function railTools(access: { canWork: boolean }): RailStep[] {
  return TOOLS.filter((id) => id !== 'budget' || access.canWork);
}

/** The state of a step, worded the same way in the menu, the cards and the step's header. */
export function useStateWords() {
  const { t, formatNumber } = useTranslation();
  return (state: 'done' | 'todo' | 'optional', open: number) =>
    state === 'done' ? t('v7.set.state.ready') : state === 'todo' ? t('v7.set.state.todo', { n: formatNumber(open) }) : t('v7.set.state.optional');
}

/**
 * 3.8.6 — v8.7: the menu of the PoC Builder, here for the preparation. 3.8.7 — v9 (the owner approved the v9 proposal): a
 * row of pill menus on top, as on the PoC Builder — the overview, the five steps numbered with their state, and the tools —,
 * each a whole page.
 */
export const SettingsRail = ({ step, onStep, readiness }: { step: SettingsPage; onStep: (step: SettingsPage) => void; readiness: readonly ReadinessLike[] }) => {
  const { t, formatNumber } = useTranslation();
  const access = useAccess();
  const words = useStateWords();
  const steps = railSteps(access);
  const current: SettingsPage = TOOLS.includes(step as RailStep) ? 'tools' : step;
  const items: PillItem[] = [
    { id: 'overview', label: t('v9.home'), icon: HomeIcon, testId: 'settings-step-overview' },
    ...steps.map((id, index) => {
      const { state, open } = stepState(id, readiness);
      return {
        id,
        label: `${formatNumber(index + 1)} · ${t(`v7.set.step.${id}` as StringKey)}`,
        icon: state === 'done' ? CheckmarkIcon : undefined,
        n: words(state, open),
        tone: state === 'done' ? ('ok' as const) : state === 'todo' ? ('warn' as const) : undefined,
        testId: `settings-step-${id}`,
      };
    }),
    { id: 'tools', label: t('v7.set.tools'), icon: SettingIcon, testId: 'settings-step-tools', sepBefore: true },
  ];
  return (
    <div data-testid="settings-ready">
      <PillNav items={items} current={current} onSelect={(id) => onStep(id as SettingsPage)} label={t('v7.set.title')} testId="settings-menu" />
    </div>
  );
};

/** How much of the preparation is ready: a small ring and the count, beside the page's way back. */
export const ReadinessBadge = ({ readiness }: { readiness: readonly ReadinessLike[] }) => {
  const { t, formatNumber } = useTranslation();
  const done = readiness.filter((item) => item.done).length;
  const pct = readiness.length === 0 ? 0 : truncPct((done / readiness.length) * 100);
  return (
    <div className="pvs-v9-ready">
      <svg width="36" height="36" viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="18" fill="none" stroke="var(--dt-colors-border-neutral-default)" strokeWidth="5" />
        <circle cx="22" cy="22" r="18" fill="none" stroke="var(--pvs-v6-edge)" strokeWidth="5" strokeDasharray={`${(pct / 100) * 113.1} 113.1`} transform="rotate(-90 22 22)" />
      </svg>
      <span>
        <Text>
          <strong data-testid="settings-ready-count">{t('settings.ready.ringCaption', { done: formatNumber(done), total: formatNumber(readiness.length) })}</strong>
        </Text>
        <Text className="pvs-caption">{t('v7.set.ready', { n: formatNumber(requiredSteps(readiness.length)) })}</Text>
      </span>
    </div>
  );
};

interface ReadinessItemLike extends ReadinessLike {
  label: string;
}

/** v9: the overview of Settings — the five steps as numbered cards (the next one highlighted) and the tools. */
export const SettingsOverview = ({ readiness, onStep }: { readiness: readonly ReadinessItemLike[]; onStep: (step: SettingsPage) => void }) => {
  const { t, formatNumber } = useTranslation();
  const access = useAccess();
  const words = useStateWords();
  const steps = railSteps(access);
  const next = steps.find((id) => stepState(id, readiness).state === 'todo') ?? null;
  const dashboard = readiness.find((item) => item.key === 'dashboard');
  return (
    <Stack gap="section" data-testid="settings-overview">
      <Stack gap="group">
        <div className="pvs-v9-title">
          <div>
            <Heading level={3} as="h2">
              {t('v9.set.title')}
            </Heading>
            <Text className="pvs-caption">{t('v9.set.body')}</Text>
          </div>
          {next !== null && (
            <Button variant="accent" color="primary" onClick={() => onStep(next)} data-testid="settings-continue">
              {t('v9.set.continue', { n: formatNumber(steps.indexOf(next) + 1) })}
              <Button.Suffix>
                <ArrowRightIcon />
              </Button.Suffix>
            </Button>
          )}
        </div>
        <ul className="pvs-v9-steps">
          {steps.map((id, index) => {
            const { state, open } = stepState(id, readiness);
            const keys = STEP_ITEMS[id] ?? [];
            const items = readiness.filter((item) => keys.includes(item.key));
            return (
              <li key={id}>
                <button type="button" className="pvs-v9-step" data-state={state} data-next={next === id ? 'true' : undefined} onClick={() => onStep(id)} data-testid={`settings-card-${id}`}>
                  <span className="pvs-v9-card__top">
                    <span className="pvs-v9-step__no" aria-hidden="true">
                      {state === 'done' ? '✓' : formatNumber(index + 1)}
                    </span>
                    <span className="pvs-v7-chip" data-tone={state === 'done' ? 'ok' : state === 'todo' ? 'warn' : undefined}>
                      {words(state, open)}
                    </span>
                  </span>
                  <b>{t(`v7.set.step.${id}` as StringKey)}</b>
                  <Text className="pvs-caption">{t(`v7.set.step.${id}.sub` as StringKey)}</Text>
                  {items.length > 0 && (
                    <ul>
                      {items.map((item) => (
                        <li key={item.key}>
                          {item.done ? '✓ ' : ''}
                          {item.label}
                        </li>
                      ))}
                    </ul>
                  )}
                  <span className="pvs-v9-step__go">{next === id ? t('v9.set.goNext') : t('v9.set.go')} →</span>
                </button>
              </li>
            );
          })}
        </ul>
        {dashboard !== undefined && (
          <Text className="pvs-caption">
            {/* Settings also renders outside a router (tests), so the PoC Builder is named, not linked. */}
            {dashboard.done ? '✓ ' : ''}
            {t('settings.ready.builderDashboards')}
          </Text>
        )}
      </Stack>
      <ToolCards onStep={onStep} prefix="settings-card" />
      {/* 3.9.20: what the app found in this environment by itself (the entity model, DPS usage, Traces on Grail). */}
      {access.canWork && <EnvironmentProfileCard />}
    </Stack>
  );
};

/** v9: the tools as cards — on the overview, and as the page the "Tools" menu opens. */
export const ToolCards = ({ onStep, prefix }: { onStep: (step: SettingsPage) => void; prefix: string }) => {
  const { t } = useTranslation();
  const access = useAccess();
  return (
    <Stack gap="group" data-testid={prefix === 'settings-step' ? 'settings-tools' : undefined}>
      <div className="pvs-v9-title">
        <div>
          <Heading level={4} as={prefix === 'settings-step' ? 'h2' : 'h3'}>
            {t('v7.set.tools')}
          </Heading>
          <Text className="pvs-caption">{t('v9.set.toolsBody')}</Text>
        </div>
      </div>
      <ul className="pvs-v9-kpis">
        {railTools(access).map((id) => {
          const Icon = TOOL_ICON[id] ?? ListIcon;
          return (
            <li key={id} className="pvs-v9-kpi">
              <span className="pvs-v9-kpi__label">
                <Icon />
                <strong>{t(toolKey(id))}</strong>
              </span>
              <Text className="pvs-caption">{t(`v9.set.what.${id}` as StringKey)}</Text>
              <span className="pvs-v9-kpi__foot">
                <Button variant="default" onClick={() => onStep(id)} data-testid={`${prefix}-${id}`}>
                  {t('v9.set.open', { name: t(toolKey(id)) })}
                  <Button.Suffix>
                    <ArrowRightIcon />
                  </Button.Suffix>
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
    </Stack>
  );
};

export interface CustomerPreviewProps {
  name: string;
  engagement: string;
  scope: string;
  logo: string | null;
  brandTone: BrandTone;
  startDate: string | null;
  endDate: string | null;
  criteria: number;
}

/** What the customer sees: the header the presentation uses, drawn from the draft as it is typed. */
export const CustomerPreview = ({ name, engagement, scope, logo, brandTone, startDate, endDate, criteria }: CustomerPreviewProps) => {
  const { t, formatDay, formatNumber } = useTranslation();
  return (
    <aside className="pvs-v7-preview" aria-label={t('v7.set.preview.title')} data-testid="settings-preview">
      <Text>
        <strong>{t('v7.set.preview.title')}</strong>
      </Text>
      <div className="pvs-v7-preview__card">
        <div className="pvs-v7-preview__top">
          {logo !== null && <img src={logo} alt="" />}
          <Text className="pvs-caption">{t('settings.brand.preview')}</Text>
        </div>
        <div className="pvs-v7-preview__body">
          {/* 3.9.5 (proposal v10, item 1): "No colour" shows no accent — the stored 'default' paints nothing. */}
          <span
            className="pvs-v7-preview__name"
            data-tone={brandTone}
            style={brandTone === 'default' ? undefined : { ['--pvs-brand' as string]: BRAND_COLOR[brandTone] }}
          >
            {name.trim() === '' ? t('settings.brand.placeholder') : name}
          </span>
          {engagement.trim() !== '' && <Text className="pvs-caption">{engagement}</Text>}
          <Text className="pvs-caption">
            {startDate !== null && endDate !== null ? `${formatDay(startDate)} → ${formatDay(endDate)}` : t('v7.set.preview.noDates')}
            {criteria > 0 ? ` · ${t('v7.set.preview.criteria', { n: formatNumber(criteria) })}` : ''}
          </Text>
          {scope.trim() !== '' && <Text className="pvs-caption">{scope}</Text>}
        </div>
      </div>
      <Text className="pvs-caption">{t('v7.set.preview.note')}</Text>
    </aside>
  );
};
