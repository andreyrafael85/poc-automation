import React from 'react';

/**
 * 3.9.9 — a part of a kit that opens on a click (the owner: the problem-impact kit "está bem grande de informações e precisa
 * de barra de rolagem"): how the workflow works, what its actor needs. The browser's own disclosure, so it works with the
 * keyboard and its content stays in the page (found by a search, read by the tests) while closed.
 */
export const KitFold = ({ title, children, testId, open }: { title: string; children: React.ReactNode; testId?: string; open?: boolean }) => (
  <details className="pvs-kitfold" data-testid={testId} open={open}>
    <summary className="pvs-kitfold__title">{title}</summary>
    <div className="pvs-kitfold__body">{children}</div>
  </details>
);
