import React from 'react';

import { ArrowLeftIcon, ArrowRightIcon } from '@dynatrace/strato-icons';
import { Link } from '@dynatrace/strato-components/typography';
import { Link as RouterLink, useLocation } from 'react-router-dom';

import { storyNeighbours } from '../config/navigation';
import { useAudience } from '../hooks/useAudience';
import { useTranslation } from '../i18n/useTranslation';

/**
 * The foot of every page: where the story was, and where it goes next.
 *
 * A presenter's most frequent question mid-meeting is "what do I show now?". The
 * pager answers it on the page itself, in story order, honouring executive mode —
 * so an executive audience steps from one value-facing page to the next without
 * ever landing on a technical one.
 *
 * Renders nothing for a route outside the story (the URL-only classic problems
 * view) and on the printable report.
 *
 * 3.8.8 — RETIRED from the pages (the owner's validation of 3.8.7: "Anterior: … / Próxima: …" at the foot of a page read
 * as the way back from a kit, which it is not). `App.tsx` no longer renders it; the component and its tests stay for one
 * release and leave later.
 */

const HIDDEN_PREFIXES = ['/report', '/wrapup'];

export const StoryPager = () => {
  const { t } = useTranslation();
  const audience = useAudience();
  const { pathname } = useLocation();

  if (HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;
  const { previous, next } = storyNeighbours(pathname, audience);
  if (previous === undefined && next === undefined) return null;

  // Next release (Strato): the router links are Strato `Link`s (`as={RouterLink}`) for the platform's link focus and colour.
  return (
    <nav className="pvs-pager" aria-label={t('shell.pager.label')} data-print-hide>
      {previous !== undefined && (
        <Link as={RouterLink} className="pvs-pager__link" data-dir="previous" to={previous.route}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('shell.pager.previous', { title: t(previous.labelKey) })}
        </Link>
      )}
      {next !== undefined && (
        <Link as={RouterLink} className="pvs-pager__link" data-dir="next" to={next.route}>
          {t('shell.pager.next', { title: t(next.labelKey) })}
          <ArrowRightIcon aria-hidden="true" />
        </Link>
      )}
    </nav>
  );
};
