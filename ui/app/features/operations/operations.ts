import { httpClient } from '@dynatrace-sdk/http-client';

import { listSlos } from '../builder/pocAutomation';

/**
 * F-12 (3.8.5; docs/v3.4/PROPOSTA-3.4.md §C8): is there an SLO, an alerting profile, a notification — where do the
 * problems go? Read with scopes the app already declares: `slo:slos:read` (the SLO service) and `settings:objects:read`
 * (the alerting profiles, `builtin:alerting.profile`, and the problem notifications, `builtin:problem.notifications`).
 * Workflows that react to problems are not readable by this app (the platform keeps `automation:workflows:*` to its own
 * apps), so the panel says so instead of counting them. Read only; nothing is written.
 */

const SETTINGS_API = '/platform/classic/environment-api/v2/settings/objects';

export interface AlertingProfile {
  name: string;
  /** Severity rules and event filters the profile carries. */
  rules: number;
  filters: number;
}

export interface Notification {
  type: string;
  name: string;
  enabled: boolean;
}

export interface OperationsReadout {
  slos: { id: string; name: string }[] | null;
  profiles: AlertingProfile[] | null;
  notifications: Notification[] | null;
}

async function settingsValues(schemaId: string): Promise<Record<string, unknown>[] | null> {
  try {
    const response = await httpClient.send({
      url: `${SETTINGS_API}?${new URLSearchParams({ schemaIds: schemaId, scopes: 'environment', fields: 'objectId,value', pageSize: '500' }).toString()}`,
      method: 'GET',
    });
    const body = (await response.body('json')) as { items?: { value?: unknown }[] };
    return (body.items ?? []).map((item) => (typeof item.value === 'object' && item.value !== null ? (item.value as Record<string, unknown>) : {}));
  } catch {
    return null;
  }
}

export function profilesOf(values: readonly Record<string, unknown>[]): AlertingProfile[] {
  return values.map((value) => ({
    name: typeof value['name'] === 'string' ? value['name'] : '',
    rules: Array.isArray(value['severityRules']) ? value['severityRules'].length : 0,
    filters: Array.isArray(value['eventFilters']) ? value['eventFilters'].length : 0,
  }));
}

export function notificationsOf(values: readonly Record<string, unknown>[]): Notification[] {
  return values.map((value) => ({
    type: typeof value['type'] === 'string' ? value['type'] : '',
    name: typeof value['displayName'] === 'string' ? value['displayName'] : typeof value['name'] === 'string' ? value['name'] : '',
    enabled: value['enabled'] !== false,
  }));
}

export async function readOperations(): Promise<OperationsReadout> {
  const [slos, profiles, notifications] = await Promise.all([
    listSlos().catch(() => null),
    settingsValues('builtin:alerting.profile'),
    settingsValues('builtin:problem.notifications'),
  ]);
  return {
    slos,
    profiles: profiles === null ? null : profilesOf(profiles),
    notifications: notifications === null ? null : notificationsOf(notifications),
  };
}

export type OperationsVerdict = 'routed' | 'profilesOnly' | 'nothing' | 'unknown';

/** Where the problems go: notified (an enabled notification), only filtered (profiles, no notification), or nowhere known. */
export function operationsVerdict(readout: OperationsReadout): OperationsVerdict {
  if (readout.notifications === null || readout.profiles === null) return 'unknown';
  if (readout.notifications.some((item) => item.enabled)) return 'routed';
  return readout.profiles.length > 0 ? 'profilesOnly' : 'nothing';
}
