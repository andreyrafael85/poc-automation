import React, { useState } from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { Text } from '@dynatrace/strato-components/typography';

import { useAccess } from '../../config/AccessContext';
import type { StringKey } from '../../i18n/strings';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * 3.8.5 (v7-B): a four-step guide on the first visit to Settings and to the PoC Builder — for the partner above all, who
 * may not know the platform's products by name. Dismissed per viewer (browser storage, a convenience: without storage it
 * simply shows again); "Show the guide" brings it back. Never in a customer's view.
 */
export const TOUR_STEPS = 4;

const storageKey = (page: string) => `pvs.v7.tour.${page}`;

function readDismissed(page: string): boolean {
  try {
    return window.localStorage.getItem(storageKey(page)) === 'done';
  } catch {
    return false;
  }
}

export const PartnerTour = ({ page }: { page: 'builder' | 'settings' }) => {
  const { t } = useTranslation();
  const access = useAccess();
  const [hidden, setHidden] = useState(() => readDismissed(page));
  if (!access.canWork) return null;
  const close = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(storageKey(page), 'done');
    } catch {
      // Private window or blocked storage: the guide shows again next time; nothing breaks.
    }
  };
  if (hidden)
    return (
      <div className="pvs-v7-tour-again">
        <Button size="condensed" variant="default" onClick={() => setHidden(false)} data-testid={`tour-show-${page}`}>
          {t('v7.tour.show')}
        </Button>
      </div>
    );
  return (
    <section className="pvs-v7-tour" aria-label={t(`v7.tour.${page}.title` as StringKey)} data-testid={`tour-${page}`}>
      <div className="pvs-v7-row">
        <Text>
          <strong>{t(`v7.tour.${page}.title` as StringKey)}</strong>
        </Text>
        <Button size="condensed" variant="default" onClick={close} data-testid={`tour-close-${page}`}>
          {t('v7.tour.close')}
        </Button>
      </div>
      <ol className="pvs-v7-tour__steps">
        {Array.from({ length: TOUR_STEPS }, (_, index) => (
          <li key={index}>
            <span className="pvs-v7-tour__n" aria-hidden="true">
              {String(index + 1)}
            </span>
            <span>
              <b>{t(`v7.tour.${page}.${index + 1}.t` as StringKey)}</b>
              <span className="pvs-caption">{t(`v7.tour.${page}.${index + 1}.d` as StringKey)}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
};
