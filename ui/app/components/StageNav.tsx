import React, { useEffect, useMemo, useState } from 'react';

import { Button } from '@dynatrace/strato-components/buttons';
import { SearchInput } from '@dynatrace/strato-components/forms';

import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  UnfoldLessIcon,
  UnfoldMoreIcon,
  AIModelIcon,
  MagnifyingGlassIcon,
  StepIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ApplicationsIcon,
  BagIcon,
  BarChartIcon,
  BugReportIcon,
  CalendarIcon,
  CompareIcon,
  ContainerIcon,
  CycleIcon,
  DatabaseIcon,
  DocumentIcon,
  HeartIcon,
  HomeIcon,
  HostsIcon,
  IdeaIcon,
  KeyIcon,
  LineChartIcon,
  ListIcon,
  LogsIcon,
  MoneyIcon,
  PieChartIcon,
  SecurityIcon,
  ServicesIcon,
  SettingIcon,
  SingleValueChartIcon,
  SmartscapeIcon,
  TechnologiesIcon,
  TemplateIcon,
  WarningIcon,
  WorldmapIcon,
  WorkflowIcon,
} from '@dynatrace/strato-icons';

import { useAudience } from '../hooks/useAudience';
import { CYCLE_CODE, ROUTE_ALIASES, STORY_STAGES, isRouteVisible, menuRouteOf, sectionFor, type StoryStageId } from '../config/navigation';
import { useTranslation } from '../i18n/useTranslation';

/**
 * The story navigation.
 *
 * v2 put 25 page names in one horizontal row; on anything narrower than a wide
 * desktop most of them collapsed into an overflow menu, so a presenter could not
 * see where they were or what came next. This is the same 25 pages, grouped into
 * the nine stages of a PoC and read top to bottom.
 *
 * Position in the story is carried by a numbered step badge and the stage name —
 * text and shape, not hue. The current page is marked with `aria-current="page"`
 * (set by `NavLink`), a filled background and an edge rule, so it is findable
 * without colour too.
 *
 * Sections whose data may be unavailable stay in the list and declare the gap on
 * the page itself, because hiding them would let a permission problem read as a
 * clean result (the v2 rule, unchanged). In executive mode the deep-technical
 * pages are hidden, and a stage left with no pages is omitted entirely.
 */

/**
 * 3.5.2 (owner: "o menu… com cara de app Dynatrace"): a functional icon beside each page, as in the platform's own
 * apps' navigation — decoration only (the label says it), hidden from assistive technology.
 */
// Next release (Strato): one icon per page ("never use the same icon for unrelated purposes"), outlined only (filled is for
// maps), `AiIcon` left to AI content, and the 16px size through the `size` prop instead of a CSS override.
const NAV_ICON: Record<string, React.ReactNode> = {
  '/': <HomeIcon size="small" />,
  '/settings': <SettingIcon size="small" />,
  '/data': <DatabaseIcon size="small" />,
  '/builder': <TemplateIcon size="small" />,
  '/timeline': <CalendarIcon size="small" />,
  '/coverage': <CycleIcon size="small" />,
  '/topology': <SmartscapeIcon size="small" />,
  '/technologies': <TechnologiesIcon size="small" />,
  '/cloud': <WorldmapIcon size="small" />,
  '/business': <BagIcon size="small" />,
  '/experience': <ApplicationsIcon size="small" />,
  '/problems': <WarningIcon size="small" />,
  '/rca': <BugReportIcon size="small" />,
  '/security': <SecurityIcon size="small" />,
  '/competitor': <CompareIcon size="small" />,
  '/services': <ServicesIcon size="small" />,
  '/infrastructure': <HostsIcon size="small" />,
  '/kubernetes': <ContainerIcon size="small" />,
  '/logs': <LogsIcon size="small" />,
  '/automation': <WorkflowIcon size="small" />,
  '/ai-observability': <AIModelIcon size="small" />,
  '/executive': <PieChartIcon size="small" />,
  '/consumption': <BarChartIcon size="small" />,
  '/value': <MoneyIcon size="small" />,
  '/report': <DocumentIcon size="small" />,
  '/opportunities': <IdeaIcon size="small" />,
  '/licensing': <KeyIcon size="small" />,
  // Pulse Assessment (next release).
  '/pulse': <HeartIcon size="small" />,
  '/pulse/summary': <SingleValueChartIcon size="small" />,
  '/pulse/compare': <LineChartIcon size="small" />,
};

export const navIconFor = (route: string): React.ReactNode => NAV_ICON[route] ?? <ListIcon size="small" />;

/**
 * Next release (request: "o menu deve seguir modelo do app de infra e operations nativo"): the menu reads like the
 * platform's Infrastructure & Operations explorer — a search box on top, then one collapsible group per stage with its
 * icon and a chevron, the pages indented beneath it. No stage numbers in the menu (the page crumb keeps them). The
 * group of the open page is always expanded; the other groups remember being collapsed.
 */
const STAGE_ICON: Partial<Record<StoryStageId, React.ReactNode>> = {
  // Next release (request: "apenas o nome do grupo deveria ter ícones"): one outlined icon per group, each distinct.
  // 3.9.1: the groups of the Autonomous Value Cycle.
  manage: <SettingIcon size="small" />,
  follow: <CalendarIcon size="small" />,
  foundation: <HeartIcon size="small" />,
  cvaContext: <MagnifyingGlassIcon size="small" />,
  cause: <BugReportIcon size="small" />,
  impact: <ApplicationsIcon size="small" />,
  action: <WorkflowIcon size="small" />,
  prevention: <StepIcon size="small" />,
  tracks: <SecurityIcon size="small" />,
  result: <BarChartIcon size="small" />,
  next: <MoneyIcon size="small" />,
};

/** 3.9.1: the stages of the Autonomous Value Cycle (00 Foundation → 05 Prevention). */
const CYCLE_STAGES: ReadonlySet<StoryStageId> = new Set(Object.keys(CYCLE_CODE) as StoryStageId[]);
/** The stage's name in the menu: a stage of the cycle carries its code ("02 · Cause"). */
const menuName = (id: StoryStageId, name: string) => (CYCLE_CODE[id] === undefined ? name : `${CYCLE_CODE[id]} · ${name}`);

const COLLAPSED_KEY = 'pvs.nav.collapsed';
const readCollapsed = (): Set<string> => {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_KEY);
    const list: unknown = raw === null ? [] : JSON.parse(raw);
    return new Set(Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : []);
  } catch {
    return new Set();
  }
};
const writeCollapsed = (collapsed: Set<string>) => {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...collapsed]));
  } catch {
    // a browser that keeps nothing just forgets the choice
  }
};
/** Case- and accent-insensitive, so "evolucao" finds "Evolução". */
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const StageNav = () => {
  const { t } = useTranslation();
  const audience = useAudience();
  const { executiveMode } = audience;
  const { pathname } = useLocation();
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(readCollapsed);
  const needle = fold(query.trim());

  const groups = useMemo(
    () =>
      STORY_STAGES.map((stage) => {
        const visible = stage.routes
          .filter((route) => isRouteVisible(route, audience))
          .map((route) => ({ route, section: sectionFor(route) }))
          .filter((item): item is { route: string; section: NonNullable<ReturnType<typeof sectionFor>> } => item.section !== undefined);
        const routes = visible.filter(({ section }) => needle === '' || fold(t(section.labelKey)).includes(needle));
        // Next release (the owner: "categoria é apenas para mais de 1 página"): a stage with one page for this viewer is
        // that page, a link of its own with the stage's icon, never a heading above a single item.
        return { stage, routes, single: visible.length === 1 };
      }).filter(({ routes }) => routes.length > 0),
    [audience, needle, t],
  );

  // Opening a page opens its group, as the platform's explorer does; the user may still collapse it afterwards.
  // An exact match first: /pulse/compare (Result) also starts with /pulse (Assessment).
  // The page an alias address belongs to (/wrapup → /report), so the menu marks it and opens its group.
  const aliasRoute = pathname in ROUTE_ALIASES ? menuRouteOf(pathname) : undefined;
  const currentStage = (
    STORY_STAGES.find((stage) => stage.routes.includes(menuRouteOf(pathname))) ??
    STORY_STAGES.find((stage) => stage.routes.some((route) => route !== '/' && pathname.startsWith(`${route}/`)))
  )?.id;
  useEffect(() => {
    if (currentStage === undefined) return;
    setCollapsed((previous) => {
      if (!previous.has(currentStage)) return previous;
      const next = new Set(previous);
      next.delete(currentStage);
      writeCollapsed(next);
      return next;
    });
  }, [currentStage]);

  const toggle = (id: string) =>
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      writeCollapsed(next);
      return next;
    });

  // Next release (request: "permitir expandir e recolher tudo de uma vez só"): one control for every group. While any
  // group is closed it opens them all; once all are open it closes them all.
  const anyCollapsed = groups.some(({ stage, single }) => !single && collapsed.has(stage.id));
  const toggleAll = () => {
    const next = anyCollapsed ? new Set<string>() : new Set(groups.filter(({ single }) => !single).map(({ stage }) => stage.id));
    writeCollapsed(next);
    setCollapsed(next);
  };

  /** The six stages of the value cycle open with a heading (the first of them still on screen). */
  const firstCycle = groups.findIndex(({ stage }) => CYCLE_STAGES.has(stage.id));
  const renderGroup = ({ stage, routes, single }: (typeof groups)[number]) => {
        const only = routes[0];
        if (single && only !== undefined) {
          return (
            <div key={stage.id} className="pvs-nav__group">
              <NavLink className="pvs-nav__link pvs-nav__single" to={only.route} end={only.route === '/'}>
                <span className="pvs-nav__icon" aria-hidden="true">
                  {STAGE_ICON[stage.id] ?? <ListIcon size="small" />}
                </span>
                {stage.showStage === true ? `${menuName(stage.id, t(stage.labelKey))} · ${t(only.section.labelKey)}` : t(only.section.labelKey)}
              </NavLink>
            </div>
          );
        }
        const headingId = `pvs-stage-${stage.id}`;
        const listId = `pvs-stage-list-${stage.id}`;
        const open = needle !== '' || !collapsed.has(stage.id);
        return (
          <div key={stage.id} role="group" aria-labelledby={headingId} className="pvs-nav__group">
            <button
              type="button"
              id={headingId}
              className="pvs-nav__stage-title"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => toggle(stage.id)}
            >
              <span className="pvs-nav__icon" aria-hidden="true">
                {STAGE_ICON[stage.id] ?? <ListIcon size="small" />}
              </span>
              <span className="pvs-nav__stage-label">{menuName(stage.id, t(stage.labelKey))}</span>
              <span className="pvs-nav__chevron" aria-hidden="true">
                {open ? <ChevronDownIcon size="small" /> : <ChevronRightIcon size="small" />}
              </span>
            </button>
            {open && (
              <ul className="pvs-nav__stage" id={listId}>
                {routes.map(({ route, section }) => (
                  <React.Fragment key={route}>
                  {needle === '' && stage.groups?.find((group) => group.routes.find((r) => routes.some((item) => item.route === r)) === route) && (
                    <li className="pvs-nav__subhead pvs-caption" aria-hidden="true">
                      {t(stage.groups.find((group) => group.routes.find((r) => routes.some((item) => item.route === r)) === route)!.labelKey)}
                    </li>
                  )}
                  <li>
                    {/* Pulse Assessment: `/pulse` (Pulse's Overview) is also the prefix of its other pages, so it matches exactly too. */}
                    {/* Next release: the pages carry no icon — only the group does, so the menu reads as groups of names. */}
                    {aliasRoute === route ? (
                      // An alias of this page (the Tech Wrapup tabs of the SE Report) marks it, as its own address does.
                      <Link className="pvs-nav__link" to={route} aria-current="page">
                        {t(section.labelKey)}
                      </Link>
                    ) : (
                      <NavLink className="pvs-nav__link" to={route} end={route === '/' || route === '/pulse'}>
                        {t(section.labelKey)}
                      </NavLink>
                    )}
                  </li>
                  </React.Fragment>
                ))}
              </ul>
            )}
          </div>
        );
  };

  return (
    <nav className="pvs-nav" aria-label={t('shell.nav.label')}>
      <div className="pvs-nav__search">
        <SearchInput value={query} onChange={(value) => setQuery(value ?? '')} placeholder={t('nav.search')} aria-label={t('nav.search')} />
        <Button
          variant="default"
          size="condensed"
          onClick={toggleAll}
          disabled={needle !== ''}
          aria-label={anyCollapsed ? t('nav.expandAll') : t('nav.collapseAll')}
          title={anyCollapsed ? t('nav.expandAll') : t('nav.collapseAll')}
          data-testid="nav-toggle-all"
        >
          <Button.Prefix>{anyCollapsed ? <UnfoldMoreIcon /> : <UnfoldLessIcon />}</Button.Prefix>
        </Button>
      </div>
      {groups.length === 0 && <p className="pvs-nav__note pvs-caption">{t('nav.searchEmpty')}</p>}
      {groups.map((group, index) => (
        <React.Fragment key={group.stage.id}>
          {/* 3.9.1 (the owner: "deixar claro o framework no app"): the six stages of the Autonomous Value Cycle sit under
              one heading, so the menu reads as the framework. */}
          {index === firstCycle && (
            <p className="pvs-nav__cycle" data-testid="nav-cycle-head">
              {t('nav.cycleHead')}
            </p>
          )}
          {renderGroup(group)}
        </React.Fragment>
      ))}
      {executiveMode && <p className="pvs-nav__note pvs-caption">{t('shell.executiveHidden')}</p>}
    </nav>
  );
};
