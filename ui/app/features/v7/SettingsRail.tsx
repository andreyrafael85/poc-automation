import React from 'react';

import { Text } from '@dynatrace/strato-components/typography';

import { useAccess } from '../../config/AccessContext';
import { BRAND_COLOR, type BrandTone } from '../../design/palette';
import type { StringKey } from '../../i18n/strings';
import { useTranslation } from '../../i18n/useTranslation';
import { requiredSteps } from '../setup/readiness';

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

/**
 * 3.8.6 — v8.7 (the owner approved it): the menu of the PoC Builder, here for the preparation — the five steps numbered with
 * their state, then the tools. The step opens beside it, in a panel of a fixed size.
 */
export const SettingsRail = ({ step, onStep, readiness }: { step: RailStep; onStep: (step: RailStep) => void; readiness: readonly ReadinessLike[] }) => {
  const { t, formatNumber } = useTranslation();
  const access = useAccess();
  const done = readiness.filter((item) => item.done).length;
  const pct = readiness.length === 0 ? 0 : Math.round((done / readiness.length) * 100);
  const steps = railSteps(access);
  const tools: RailStep[] = ['assumptions', ...(access.canWork ? (['budget'] as const) : []), 'move'];
  const dashboard = readiness.find((item) => item.key === 'dashboard');

  return (
    <nav className="pvs-v8-nav" aria-label={t('v7.set.title')} data-testid="settings-ready">
      <div className="pvs-v8-nav__head">
        <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
          <circle cx="22" cy="22" r="18" fill="none" stroke="var(--dt-colors-border-neutral-default)" strokeWidth="5" />
          <circle
            cx="22"
            cy="22"
            r="18"
            fill="none"
            stroke="var(--pvs-v6-edge)"
            strokeWidth="5"
            strokeDasharray={`${(pct / 100) * 113.1} 113.1`}
            transform="rotate(-90 22 22)"
          />
        </svg>
        <span>
          <Text>
            <strong data-testid="settings-ready-count">{t('settings.ready.ringCaption', { done: formatNumber(done), total: formatNumber(readiness.length) })}</strong>
          </Text>
          <Text className="pvs-caption">{t('v7.set.ready', { n: formatNumber(requiredSteps(readiness.length)) })}</Text>
        </span>
      </div>
      {steps.map((id, index) => {
        const { state, open } = stepState(id, readiness);
        return (
          <button
            key={id}
            type="button"
            className="pvs-v8-nav__item"
            aria-current={step === id ? 'step' : undefined}
            data-state={state}
            onClick={() => onStep(id)}
            data-testid={`settings-step-${id}`}
          >
            <span className="pvs-v8-step" data-state={state === 'done' ? 'done' : state === 'todo' ? 'todo' : undefined} aria-hidden="true">
              {state === 'done' ? '✓' : String(index + 1)}
            </span>
            <span className="pvs-v8-nav__label">{t(`v7.set.step.${id}` as StringKey)}</span>
            <span className="pvs-v8-nav__n" data-tone={state === 'done' ? 'ok' : state === 'todo' ? 'warn' : undefined}>
              {state === 'done' ? t('v7.set.state.ready') : state === 'todo' ? t('v7.set.state.todo', { n: formatNumber(open) }) : t('v7.set.state.optional')}
            </span>
          </button>
        );
      })}
      {dashboard !== undefined && (
        <Text className="pvs-caption" style={{ padding: '4px 10px' }}>
          {/* Settings also renders outside a router (tests), so the PoC Builder is named, not linked. */}
          {dashboard.done ? '✓ ' : ''}
          {t('settings.ready.builderDashboards')}
        </Text>
      )}
      <span className="pvs-v8-nav__group">{t('v7.set.tools')}</span>
      {tools.map((id) => (
        <button key={id} type="button" className="pvs-v8-nav__item" aria-current={step === id ? 'step' : undefined} onClick={() => onStep(id)} data-testid={`settings-step-${id}`}>
          <span className="pvs-v8-step" data-state="tool" aria-hidden="true">
            {id === 'assumptions' ? '≡' : id === 'budget' ? '◔' : '⇄'}
          </span>
          <span className="pvs-v8-nav__label">{t(`v7.set.tool.${id === 'assumptions' ? 'assumptions' : id === 'budget' ? 'budget' : 'move'}` as StringKey)}</span>
          <span />
        </button>
      ))}
    </nav>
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
          <span className="pvs-v7-preview__name" style={{ ['--pvs-brand' as string]: BRAND_COLOR[brandTone] }}>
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
