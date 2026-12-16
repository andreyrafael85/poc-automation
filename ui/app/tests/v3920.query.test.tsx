import React from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppRoot } from '@dynatrace/strato-components/core';

import { QueryStateBoundary } from '../components/QueryStateBoundary';
import { StudioProvider } from '../config/StudioContext';
import { useCatalogQuery } from '../hooks/useCatalogQuery';
import type { CatalogId } from '../queries/catalog';
import { getEntityModelState, resetEntityModelForTests } from '../queries/entityModel';
import { getTracesOnGrail, resetEnvironmentProfileForTests } from '../queries/environmentProfile';
import { v3920Strings } from '../i18n/v3920';

/**
 * 3.9.20 — the hook's side of the environment's profile: a read the environment does not include (an entitlement it
 * lacks, as spans without Traces on Grail) is "unavailable" with the platform's word, never a permission to grant nor a
 * failure; the session's first spans read tells Settings; and the profile's own probes never switch the model as a
 * failing read would.
 */

const answer = vi.hoisted((): { data: unknown; error: unknown } => ({ data: undefined, error: null }));

vi.mock('@dynatrace-sdk/react-hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@dynatrace-sdk/react-hooks')>()),
  useDql: () => ({ data: answer.data, error: answer.error, isLoading: false, refetch: () => Promise.resolve(undefined) }),
}));

const envelope = (code: number, errorType: string, message: string) =>
  Object.assign(new Error(message), { body: { error: { code, errorType, message, errorMessage: message } } });

const Read = ({ id }: { id: CatalogId }) => {
  const result = useCatalogQuery(id, { refreshToken: 0 });
  return (
    <>
      <div data-testid="outcome" data-outcome={result.outcome} data-because={result.unavailableBecause ?? ''} data-code={result.errorCode ?? ''} />
      <QueryStateBoundary result={result}>
        <div>PAYLOAD</div>
      </QueryStateBoundary>
    </>
  );
};
const renderRead = (id: CatalogId) =>
  render(
    <AppRoot>
      <StudioProvider>
        <Read id={id} />
      </StudioProvider>
    </AppRoot>,
  );

beforeEach(() => {
  answer.data = undefined;
  answer.error = null;
});
afterEach(() => {
  resetEntityModelForTests();
  resetEnvironmentProfileForTests();
});

describe('3.9.20 — a read the environment does not include', () => {
  it('says so for spans without Traces on Grail, and tells Settings', () => {
    answer.error = envelope(403, 'TRACE_QUERY_ENTITLEMENT_MISSING', 'Querying spans requires the Trace query entitlement.');
    renderRead('ai.spans');
    const outcome = screen.getByTestId('outcome');
    expect(outcome).toHaveAttribute('data-outcome', 'unavailable');
    expect(outcome).toHaveAttribute('data-because', 'entitlement');
    expect(outcome).toHaveAttribute('data-code', '403');
    expect(screen.getByText(v3920Strings['env.entitlement.title'].en)).toBeInTheDocument();
    expect(screen.getByText(v3920Strings['env.entitlement.body'].en.replace('{object}', 'spans'))).toBeInTheDocument();
    expect(screen.queryByText('PAYLOAD')).not.toBeInTheDocument();
    expect(getTracesOnGrail()).toBe('not-entitled');
  });

  it('records Traces on Grail as answering when a spans read comes back', () => {
    answer.data = { records: [], types: [], metadata: { grail: {} } };
    renderRead('ai.spans');
    expect(getTracesOnGrail()).toBe('answered');
  });

  it('keeps a missing scope a permission, not an entitlement', () => {
    answer.error = Object.assign(new Error('Missing OAuth scope: storage:spans:read'), { body: { error: { code: 403, errorType: 'NOT_AUTHORIZED_FOR_TABLE' } } });
    renderRead('ai.spans');
    expect(screen.getByTestId('outcome')).toHaveAttribute('data-outcome', 'no-permission');
    expect(getTracesOnGrail()).toBeNull();
  });
});

describe('3.9.20 — the profile’s probes never switch the model as a failing read', () => {
  it('leaves the names probe’s refusal to the probe component', () => {
    answer.error = envelope(400, 'UNKNOWN_FUNCTION', "There's no function entityName.");
    renderRead('env.entity.names');
    expect(screen.getByTestId('outcome')).toHaveAttribute('data-code', '400');
    expect(getEntityModelState()).toBe('classic');
  });

  it('still lets an ordinary read failing the classic way switch the session before the probes answer (3.9.17)', () => {
    answer.error = envelope(400, 'UNKNOWN_DATA_OBJECT', "dt.entity.service isn't a valid data object.");
    renderRead('svc.owners');
    expect(getEntityModelState()).toBe('smartscape');
  });
});
