import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { Heading, Paragraph, Text } from '@dynatrace/strato-components/typography';
import { CheckmarkIcon } from '@dynatrace/strato-icons';

import { HELP_DOCS, HELP_SECTIONS, helpDocFrom, type HelpDoc } from '../config/helpDocs';
import { NAVIGATION, STORY_STAGES } from '../config/navigation';
import { Panel, Stack } from '../engine';
import { STEP_LABEL, STEP_WHY, useReadiness } from '../features/setup/readiness';
import type { StringKey } from '../i18n/strings';
import { useTranslation } from '../i18n/useTranslation';
import './help.css';

/**
 * 3.9.14 — the Help page (`/help`), at the owner's order of 2026-12-11: the (?) menu's "Get started" and the guides under
 * "Documentation", complete and step by step, modelled on the help page of another app installed on the lab (read in the
 * owner's Chrome as the base only). One page: a table of contents on the left (the overview's sections and the guides), the
 * content on the right. The overview opens at `/help` (a hash scrolls to a section); a guide at `/help?doc=<id>`.
 *
 * "Get started" is honest by construction: its ticks are the preparation's own readiness steps, read from what is saved on
 * this environment (`useReadiness`), each linking where it is done; the two steps after them are never ticked (the app
 * does not know whether a report was printed). Every sentence is a dictionary key (`i18n/help.ts`); nothing is counted or
 * estimated here.
 */

export { HELP_DOCS, HELP_SECTIONS, helpDocFrom };

const CONCEPTS = ['poc', 'window', 'evidence', 'criteria', 'kits', 'register', 'access', 'executive', 'lens'] as const;
const DAILY: readonly StringKey[] = ['help.d.window', 'help.d.language', 'help.d.evidence', 'help.d.present', 'help.d.customer', 'help.d.whatsNew'];
const WRITES: readonly StringKey[] = ['help.w.state', 'help.w.kits', 'help.w.workflows', 'help.w.never'];
const TROUBLE = ['unreadable', 'wizard', 'partner', 'hub', 'pdf', 'detector', 'lens', 'url'] as const;
const PRIVACY: readonly StringKey[] = ['help.p.state', 'help.p.passwords', 'help.p.captures', 'help.p.money'];
const SHORTCUTS: readonly { keys: string; labelKey: StringKey }[] = [
  { keys: '→ · PageDown', labelKey: 'help.k.next' },
  { keys: '← · PageUp', labelKey: 'help.k.prev' },
  { keys: 'Esc', labelKey: 'help.k.exit' },
];

type Table = { lead: StringKey; cols: readonly StringKey[]; rows: readonly (readonly StringKey[])[] };
type Steps = { lead: StringKey; steps: readonly StringKey[] };

const GUIDES: Record<Exclude<HelpDoc, 'overview'>, Table | Steps> = {
  settings: {
    lead: 'help.g.settings.lead',
    cols: ['help.col.step', 'help.col.what', 'help.col.why'],
    rows: (['customer', 'plan', 'automation', 'value', 'partner', 'tools'] as const).map((row) => [`help.gs.${row}.s`, `help.gs.${row}.w`, `help.gs.${row}.y`] as StringKey[]),
  },
  builder: {
    lead: 'help.g.builder.lead',
    cols: ['help.col.item', 'help.col.creates', 'help.col.needs'],
    rows: (['dash', 'docs', 'slos', 'wf', 'syn', 'ad', 'grd', 'op', 'reg'] as const).map((row) => [`help.gb.${row}.s`, `help.gb.${row}.w`, `help.gb.${row}.n`] as StringKey[]),
  },
  reports: {
    lead: 'help.g.reports.lead',
    cols: ['help.col.item', 'help.col.contains', 'help.col.for'],
    rows: (['se', 'cov', 'app', 'auto', 'manual', 'first', 'impact'] as const).map((row) => [`help.gr.${row}.s`, `help.gr.${row}.w`, `help.gr.${row}.f`] as StringKey[]),
  },
  workflows: {
    lead: 'help.g.workflows.lead',
    cols: ['help.col.item', 'help.col.does', 'help.col.actor'],
    rows: (['triage', 'weekly', 'sre', 'impact', 'first', 'cap', 'token'] as const).map((row) => [`help.gw.${row}.s`, `help.gw.${row}.w`, `help.gw.${row}.a`] as StringKey[]),
  },
  lens: { lead: 'help.g.lens.lead', steps: ['help.gl.1', 'help.gl.2', 'help.gl.3', 'help.gl.4', 'help.gl.5'] },
  access: {
    lead: 'help.g.access.lead',
    cols: ['help.col.item', 'help.col.can'],
    rows: (['se', 'partner', 'customer'] as const).map((row) => [`help.ga.${row}.s`, `help.ga.${row}.c`] as StringKey[]),
  },
};

const GetStarted = () => {
  const { t } = useTranslation();
  const readiness = useReadiness();
  const after: readonly { key: string; labelKey: StringKey; whyKey: StringKey; path: string }[] = [
    { key: 'overview', labelKey: 'help.start.s.overview', whyKey: 'help.start.s.overview.why', path: '/' },
    { key: 'report', labelKey: 'help.start.s.report', whyKey: 'help.start.s.report.why', path: '/report' },
  ];
  return (
    <Stack gap="group">
      <Paragraph>{t('help.start.lead', { n: String(readiness.total) })}</Paragraph>
      <Text className="pvs-caption" data-testid="help-start-progress">
        {t('help.start.progress', { done: String(readiness.done), total: String(readiness.total) })}
      </Text>
      <ol className="pvs-help__steps" data-testid="help-start-steps">
        {readiness.steps.map((step, index) => (
          <li key={step.key} className="pvs-help__step" data-done={step.done ? 'true' : 'false'} data-testid={`help-start-${step.key}`}>
            <span className="pvs-help__tick" aria-hidden="true">
              {step.done ? <CheckmarkIcon /> : <span>{index + 1}</span>}
            </span>
            <span className="pvs-help__step-body">
              <Link to={step.path} className="pvs-help__step-link">
                {t(STEP_LABEL[step.key])}
              </Link>
              <Text className="pvs-caption">{t(STEP_WHY[step.key])}</Text>
              <span className="pvs-sr-only">{step.done ? t('help.start.done') : t('help.start.todo')}</span>
            </span>
          </li>
        ))}
      </ol>
      <Heading level={5} as="h3">{t('help.start.next')}</Heading>
      <ol className="pvs-help__steps" data-testid="help-start-next">
        {after.map((step, index) => (
          <li key={step.key} className="pvs-help__step" data-done="false" data-testid={`help-start-${step.key}`}>
            <span className="pvs-help__tick" aria-hidden="true">
              <span>{readiness.steps.length + index + 1}</span>
            </span>
            <span className="pvs-help__step-body">
              <Link to={step.path} className="pvs-help__step-link">
                {t(step.labelKey)}
              </Link>
              <Text className="pvs-caption">{t(step.whyKey)}</Text>
            </span>
          </li>
        ))}
      </ol>
    </Stack>
  );
};

const Overview = () => {
  const { t } = useTranslation();
  const routeLabel = (route: string): string => {
    const section = NAVIGATION.find((item) => item.route === route);
    return section === undefined ? route : t(section.labelKey);
  };
  return (
    <Stack gap="section">
      <section id="get-started" className="pvs-help__section">
        <Heading level={3} as="h2">{t('help.sec.start')}</Heading>
        <GetStarted />
      </section>
      <section id="concepts" className="pvs-help__section">
        <Heading level={3} as="h2">{t('help.sec.concepts')}</Heading>
        <dl className="pvs-help__dl">
          {CONCEPTS.map((key) => (
            <React.Fragment key={key}>
              <dt>{t(`help.c.${key}.t` as StringKey)}</dt>
              <dd>{t(`help.c.${key}.d` as StringKey)}</dd>
            </React.Fragment>
          ))}
        </dl>
      </section>
      <section id="path" className="pvs-help__section">
        <Heading level={3} as="h2">{t('help.sec.path')}</Heading>
        <Paragraph>{t('help.path.lead', { n: String(STORY_STAGES.length) })}</Paragraph>
        <ol className="pvs-help__stages">
          {STORY_STAGES.map((stage, index) => (
            <li key={stage.id}>
              <Text className="pvs-help__stage-name">
                <strong>{index + 1} · {t(stage.labelKey)}</strong> — {t(stage.blurbKey)}
              </Text>
              <Text className="pvs-caption">{stage.routes.map(routeLabel).join(' · ')}</Text>
            </li>
          ))}
        </ol>
      </section>
      <section id="daily" className="pvs-help__section">
        <Heading level={3} as="h2">{t('help.sec.daily')}</Heading>
        <ul className="pvs-help__list">
          {DAILY.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ul>
      </section>
      <section id="writes" className="pvs-help__section">
        <Heading level={3} as="h2">{t('help.sec.writes')}</Heading>
        <ul className="pvs-help__list">
          {WRITES.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ul>
      </section>
      <section id="shortcuts" className="pvs-help__section">
        <Heading level={3} as="h2">{t('help.sec.shortcuts')}</Heading>
        <Paragraph>{t('help.k.lead')}</Paragraph>
        <table className="pvs-help__keys">
          <tbody>
            {SHORTCUTS.map((item) => (
              <tr key={item.labelKey}>
                <td>
                  <kbd>{item.keys}</kbd>
                </td>
                <td>{t(item.labelKey)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section id="troubleshooting" className="pvs-help__section">
        <Heading level={3} as="h2">{t('help.sec.trouble')}</Heading>
        <dl className="pvs-help__dl">
          {TROUBLE.map((key) => (
            <React.Fragment key={key}>
              <dt>{t(`help.t.${key}.t` as StringKey)}</dt>
              <dd>{t(`help.t.${key}.d` as StringKey)}</dd>
            </React.Fragment>
          ))}
        </dl>
      </section>
      <section id="privacy" className="pvs-help__section">
        <Heading level={3} as="h2">{t('help.sec.privacy')}</Heading>
        <ul className="pvs-help__list">
          {PRIVACY.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ul>
      </section>
    </Stack>
  );
};

const Guide = ({ doc }: { doc: Exclude<HelpDoc, 'overview'> }) => {
  const { t } = useTranslation();
  const guide = GUIDES[doc];
  const title = HELP_DOCS.find((item) => item.id === doc)?.titleKey ?? 'help.page.title';
  return (
    <Stack gap="group" data-testid={`help-guide-${doc}`}>
      <Heading level={3} as="h2">{t(title)}</Heading>
      <Paragraph>{t(guide.lead)}</Paragraph>
      {'steps' in guide ? (
        <ol className="pvs-help__steps">
          {guide.steps.map((key, index) => (
            <li key={key} className="pvs-help__step">
              <span className="pvs-help__tick" aria-hidden="true">
                <span>{index + 1}</span>
              </span>
              <span className="pvs-help__step-body">{t(key)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="pvs-help__scroll">
          <table className="pvs-help__table">
            <thead>
              <tr>
                {guide.cols.map((col) => (
                  <th key={col} scope="col">
                    {t(col)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {guide.rows.map((row) => (
                <tr key={row[0]}>
                  {row.map((cell, index) => (index === 0 ? <th key={cell} scope="row">{t(cell)}</th> : <td key={cell}>{t(cell)}</td>))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {doc === 'access' && (
        <>
          <Paragraph>{t('help.ga.scopes')}</Paragraph>
          <Paragraph>{t('help.ga.update')}</Paragraph>
        </>
      )}
      <Link to="/help" className="pvs-help__back">
        {t('help.back')}
      </Link>
    </Stack>
  );
};

export const Help = () => {
  const { t } = useTranslation();
  const { search, hash } = useLocation();
  const doc = helpDocFrom(search);

  // A hash names a section of the overview: scroll to it once the page is drawn (and again when the hash changes).
  useEffect(() => {
    if (doc !== 'overview' || hash.length < 2) return;
    const target = document.getElementById(hash.slice(1));
    if (target !== null && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'start' });
  }, [doc, hash]);

  return (
    <Stack gap="section" data-testid="help-page" data-doc={doc}>
      <header className="pvs-frame">
        <Heading level={2} as="h1">{t('help.page.title')}</Heading>
        <Paragraph className="pvs-muted">{t('help.page.lead')}</Paragraph>
      </header>
      <div className="pvs-help">
        <nav className="pvs-help__toc" aria-label={t('help.toc.aria')} data-testid="help-toc">
          <Text className="pvs-help__toc-head">{t('help.toc.overview')}</Text>
          <ul>
            {HELP_SECTIONS.map((section) => (
              <li key={section.id}>
                <Link to={`/help#${section.id}`} aria-current={doc === 'overview' && hash === `#${section.id}` ? 'location' : undefined}>
                  {t(section.titleKey)}
                </Link>
              </li>
            ))}
          </ul>
          <Text className="pvs-help__toc-head">{t('help.toc.guides')}</Text>
          <ul>
            {HELP_DOCS.map((item) => (
              <li key={item.id}>
                <Link to={`/help?doc=${item.id}`} aria-current={doc === item.id ? 'page' : undefined}>
                  {t(item.titleKey)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Panel as="section" pad="roomy" className="pvs-help__content">
          {doc === 'overview' ? <Overview /> : <Guide doc={doc} />}
        </Panel>
      </div>
    </Stack>
  );
};
