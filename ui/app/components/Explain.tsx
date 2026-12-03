import React from 'react';

import { Tooltip } from '@dynatrace/strato-components/overlays';
import { InformationIcon } from '@dynatrace/strato-icons';

import { useTranslation } from '../i18n/useTranslation';

/**
 * 3.9.3 (the owner's rule: labels and numbers on screen, explanations in tooltips). A long explanatory note shows its first
 * sentence and keeps the rest one hover away, behind an information mark; a short one reads as it always did. On paper
 * (print, PDF) there is no hover, so the whole text prints.
 */

/** Notes up to this many characters stay whole on screen. */
export const EXPLAIN_LIMIT = 160;

/** The note's first sentence and the rest, or null when the note is short or has no clean sentence break. */
export function leadOf(text: string): { lead: string; rest: string } | null {
  const clean = text.trim();
  if (clean.length <= EXPLAIN_LIMIT) return null;
  const match = /^(.{20,220}?[.!?:;])\s+(?=["“(¿¡]?[\p{L}\d])/u.exec(clean);
  if (match === null) return null;
  const lead = (match[1] ?? '').trim();
  const rest = clean.slice(match[0].length).trim();
  return rest === '' ? null : { lead, rest };
}

export const Explain = ({ text }: { text: string }) => {
  const { t } = useTranslation();
  const cut = leadOf(text);
  if (cut === null) return <>{text}</>;
  return (
    <>
      {cut.lead}
      <span className="pvs-explain__rest"> {cut.rest}</span>{' '}
      <Tooltip text={cut.rest}>
        <button type="button" className="pvs-explain__more" aria-label={`${t('explain.more')}: ${cut.rest}`} data-testid="explain-more">
          <InformationIcon size="small" aria-hidden="true" />
        </button>
      </Tooltip>
    </>
  );
};
