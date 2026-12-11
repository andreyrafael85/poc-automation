import type { StringKey } from '../i18n/strings';

/**
 * 3.9.14: the Help page's table of contents — the overview's sections and the guides — shared by the page (`pages/Help.tsx`)
 * and the header's Help menu, which lists the guides under "Documentation" without loading the page's chunk.
 */
export type HelpDoc = 'overview' | 'settings' | 'builder' | 'reports' | 'workflows' | 'lens' | 'access';

export const HELP_DOCS: readonly { id: Exclude<HelpDoc, 'overview'>; titleKey: StringKey }[] = [
  { id: 'settings', titleKey: 'help.g.settings.t' },
  { id: 'builder', titleKey: 'help.g.builder.t' },
  { id: 'reports', titleKey: 'help.g.reports.t' },
  { id: 'workflows', titleKey: 'help.g.workflows.t' },
  { id: 'lens', titleKey: 'help.g.lens.t' },
  { id: 'access', titleKey: 'help.g.access.t' },
];

export const HELP_SECTIONS: readonly { id: string; titleKey: StringKey }[] = [
  { id: 'get-started', titleKey: 'help.sec.start' },
  { id: 'concepts', titleKey: 'help.sec.concepts' },
  { id: 'path', titleKey: 'help.sec.path' },
  { id: 'daily', titleKey: 'help.sec.daily' },
  { id: 'writes', titleKey: 'help.sec.writes' },
  { id: 'shortcuts', titleKey: 'help.sec.shortcuts' },
  { id: 'troubleshooting', titleKey: 'help.sec.trouble' },
  { id: 'privacy', titleKey: 'help.sec.privacy' },
];

/** The guide named by the address, or the overview. Pure. */
export function helpDocFrom(search: string): HelpDoc {
  const doc = new URLSearchParams(search).get('doc');
  return HELP_DOCS.some((item) => item.id === doc) ? (doc as HelpDoc) : 'overview';
}
