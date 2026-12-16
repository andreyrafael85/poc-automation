import React, { useState } from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { MessageContainer } from '@dynatrace/strato-components/content';

import { useEntityModelState } from '../../hooks/useEntityModel';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * 3.9.17: tells the SE and the partner, once a session, that this environment has only the Smartscape entity model and the
 * app reads every entity through it — so a count that differs from a classic tenant's (services without the database ones,
 * every configured frontend) is read for what it is. Never shown in executive mode nor to a customer (the shell decides).
 */
let dismissed = false;

export const EntityModelNote = () => {
  const { t } = useTranslation();
  const model = useEntityModelState();
  const [hidden, setHidden] = useState(dismissed);
  if (model !== 'smartscape' || hidden) return null;
  return (
    <div className="pvs-budget-banner" data-testid="entity-model-note" role="status">
      <MessageContainer variant="neutral">
        <MessageContainer.Title>{t('entity.smartscape.title')}</MessageContainer.Title>
        <MessageContainer.Description>{t('entity.smartscape.body')}</MessageContainer.Description>
        <MessageContainer.Actions>
          <Button
            variant="default"
            onClick={() => {
              dismissed = true;
              setHidden(true);
            }}
            data-testid="entity-model-note-close"
          >
            {t('entity.smartscape.close')}
          </Button>
        </MessageContainer.Actions>
      </MessageContainer>
    </div>
  );
};
