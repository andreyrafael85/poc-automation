import React from 'react';

import './v9.css';

/**
 * 3.8.7 — v9 (the owner approved the v9 proposal): the row of pill menus on top of the PoC Builder and Settings. Each pill
 * has its icon, its name and a count; the open one is filled with the platform's neutral accent. Choosing a pill renders a
 * whole page — nothing opens in a side panel any more. And the breadcrumb pill above the title, the way back from a kit, a
 * step or a tool.
 */

export interface PillItem {
  id: string;
  label: string;
  icon?: React.ComponentType;
  /** A count or a state, already worded. */
  n?: string;
  tone?: 'ok' | 'warn';
  /** The feature's colour family (`data-feature`, shared with the v8 styles). */
  feature?: string;
  testId: string;
  /** A thin rule before this pill (the inventory, the tools). */
  sepBefore?: boolean;
}

export const PillNav = ({ items, current, onSelect, label, testId }: { items: readonly PillItem[]; current: string; onSelect: (id: string) => void; label: string; testId: string }) => (
  <nav aria-label={label} data-testid={testId}>
    <ul className="pvs-v9-pills">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <React.Fragment key={item.id}>
            {item.sepBefore === true && <li className="pvs-v9-pills__sep" aria-hidden="true" />}
            <li>
              <button
                type="button"
                className="pvs-v9-pill"
                data-feature={item.feature}
                aria-current={current === item.id ? 'page' : undefined}
                onClick={() => onSelect(item.id)}
                data-testid={item.testId}
              >
                {Icon !== undefined && (
                  <span className="pvs-v9-pill__icon" aria-hidden="true">
                    <Icon />
                  </span>
                )}
                <span>{item.label}</span>
                {item.n !== undefined && item.n !== '' && (
                  <span className="pvs-v9-pill__n" data-tone={item.tone}>
                    {item.n}
                  </span>
                )}
              </button>
            </li>
          </React.Fragment>
        );
      })}
    </ul>
  </nav>
);

export interface Crumb {
  label: string;
  /** Absent on the last crumb, the page the viewer is on. */
  onClick?: () => void;
  testId?: string;
}

export const Crumbs = ({ items, label }: { items: readonly Crumb[]; label: string }) => (
  <nav aria-label={label} className="pvs-v9-crumb" data-testid="v9-crumbs">
    {items.map((item, index) => (
      <React.Fragment key={`${item.label}-${index}`}>
        {index > 0 && (
          <span className="pvs-v9-crumb__sep" aria-hidden="true">
            /
          </span>
        )}
        {item.onClick === undefined ? (
          <span aria-current="page">{item.label}</span>
        ) : (
          <button type="button" onClick={item.onClick} data-testid={item.testId}>
            {item.label}
          </button>
        )}
      </React.Fragment>
    ))}
  </nav>
);

/** A measured "n of N" as a thin bar — drawn only when both sides are known. */
export const Bar = ({ n, total, label }: { n: number; total: number; label: string }) =>
  total <= 0 ? null : (
    <div className="pvs-v9-bar" role="img" aria-label={label}>
      <span style={{ width: `${Math.min(100, Math.round((n / total) * 100))}%` }} />
    </div>
  );
