import React from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { Heading, Paragraph } from '@dynatrace/strato-components/typography';
import { ExternalLinkIcon } from '@dynatrace/strato-icons';

import { SectionIntro } from '../components/SectionIntro';
import { Cluster, Panel, Stack } from '../engine';
import { PrerequisitesGuide } from '../features/prerequisites/PrerequisitesGuide';
import { useTranslation } from '../i18n/useTranslation';
import { openAppInNewTab } from '../utils/newTab';

/** The platform's own onboarding: Hub's "Bring your data" page, on the tenant the app runs on (never a fixed tenant). */
export const HUB_APP_ID = 'dynatrace.hub';
export const HUB_ONBOARDING_PAGE = '/browse/onboarding';

/**
 * Bring your data (route /data) — next release. The owner: after Settings, a section "Traga seus dados", as the
 * platform's own onboarding, for a tenant that has just been created and receives nothing yet. Step 1 (approved: "sim"):
 * the Prerequisites guide leaves Settings for a section of its own, its content unchanged. The owner ("pq não utilizar
 * isso no bring your data?"): the sources are connected in Hub's onboarding itself — one platform page opens it (an app
 * cannot be embedded in another), so the app never copies the catalog of sources and never goes stale.
 * The SE's and the partner's page: hidden in executive mode and from the customer, as Settings.
 */
export const BringYourData = () => {
  const { t } = useTranslation();
  return (
    <Stack gap="section">
      <SectionIntro titleKey="p.data.title" questionKey="p.data.question" />
      <Panel as="section" pad="roomy" data-testid="data-hub">
        <Cluster justify="between" gap="group">
          <Stack gap="group">
            <Heading level={4} as="h2">
              {t('data.hub.title')}
            </Heading>
            <Paragraph>{t('data.hub.lead')}</Paragraph>
          </Stack>
          <Button variant="emphasized" onClick={() => openAppInNewTab(HUB_APP_ID, HUB_ONBOARDING_PAGE)} data-testid="data-hub-open">
            <Button.Suffix>
              <ExternalLinkIcon />
            </Button.Suffix>
            {t('data.hub.open')}
          </Button>
        </Cluster>
      </Panel>
      <PrerequisitesGuide />
    </Stack>
  );
};
