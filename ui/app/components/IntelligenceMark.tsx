import React from 'react';

import { Chip } from '@dynatrace/strato-components/content';
import { Tooltip } from '@dynatrace/strato-components/overlays';
import { AiIcon } from '@dynatrace/strato-icons';

import { useTranslation } from '../i18n/useTranslation';

/**
 * The AI-presence mark on content the platform's AI produced (3.4.16, design proposal D-21): the problem explanation it
 * wrote, the root cause it named, the categories it assigned. Only there — the app's own advice, built by fixed rules over
 * measured figures, is labelled "Recommendation" instead, so a customer can always tell what the AI said from what the app
 * derived. 3.8.5 (G-D3, the owner's approval): the Strato pattern "AI presence" — an interactive chip with `AiIcon` and the
 * short label "Intelligence", and a Strato tooltip "AI-powered feature" (the pattern keeps "Dynatrace Intelligence" off the
 * chip; the pages keep saying "Dynatrace Intelligence").
 */
export const IntelligenceMark = () => {
  const { t } = useTranslation();
  return (
    <Tooltip text={t('ai.mark.tooltip')}>
      <span tabIndex={0} aria-label={`${t('ai.mark.short')} — ${t('ai.mark.tooltip')}`} data-testid="intelligence-mark" className="pvs-ai-mark">
        <Chip color="primary" variant="emphasized" size="condensed">
          <Chip.Prefix>
            <AiIcon />
          </Chip.Prefix>
          {t('ai.mark.short')}
        </Chip>
      </span>
    </Tooltip>
  );
};
