import React from 'react';

import { Heading, Text } from '@dynatrace/strato-components/typography';

import { Stack } from '../../engine';
import type { StringKey } from '../../i18n/strings';
import { useTranslation } from '../../i18n/useTranslation';
import { deckQa, type QaCode } from './deckQa';
import type { DeckSpec } from './spec';

const CODE_KEY: Record<QaCode, StringKey> = {
  TITLE_CUT: 'deck.qa.titleCut',
  TITLE_TOO_LONG: 'deck.qa.titleLong',
  DENSE_SLIDE: 'deck.qa.dense',
  NO_NOTES: 'deck.qa.noNotes',
  NO_WHY: 'deck.qa.noWhy',
  NUMBER_WITHOUT_SOURCE: 'deck.qa.noSource',
};

/** 3.9.14 (the TIP skill absorbed, item A9): the deck's QA, one line per observation; a clean deck says so in one line. */
export const DeckQaNote = ({ spec, testId = 'deck-qa' }: { spec: DeckSpec; testId?: string }) => {
  const { t } = useTranslation();
  const findings = deckQa(spec);
  return (
    <Stack gap="tight" data-testid={testId} data-count={findings.length}>
      <Heading level={6} as="h4">
        {t('deck.qa.title')}
      </Heading>
      {findings.length === 0 ? (
        <Text className="pvs-caption">{t('deck.qa.clean')}</Text>
      ) : (
        <>
          <Text className="pvs-caption">{t('deck.qa.count', { n: String(findings.length) })}</Text>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {findings.map((finding, index) => (
              <li key={`${finding.slide}-${finding.code}-${index}`} data-code={finding.code}>
                <Text className="pvs-caption">
                  {t('deck.qa.line', { slide: String(finding.slide), title: finding.title, what: t(CODE_KEY[finding.code], { n: String(finding.measure) }) })}
                </Text>
              </li>
            ))}
          </ul>
        </>
      )}
    </Stack>
  );
};
