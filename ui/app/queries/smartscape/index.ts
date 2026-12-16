import type { SmartscapeTwin } from '../types';
import { TWINS_ESTATE } from './estate';
import { TWINS_PROBLEMS } from './problems';
import { TWINS_SERVICES } from './services';
import { TWINS_SIGNALS } from './signals';
import { TWINS_TOPOLOGY } from './topology';

/**
 * 3.9.17: the Smartscape twin of every catalog read written for the classic entity model, by catalog id. `getQuery`
 * hands a twin out only when `queries/entityModel.ts` found an environment without the classic tables; the test
 * `tests/v3917.test.ts` fails when a classic read has no twin here, or a twin still uses a classic construct.
 *
 * - `estate`: the inventory, hosts, capacity, cloud, Kubernetes, processes, coverage and licensing reads;
 * - `services`: the service ranking, breakdown, owners and their SLO indicators;
 * - `topology`: the call graph, the RCA trail and the single-point-of-failure reads;
 * - `signals`: the logs, the evidence reads of the real-prints deck and the other signal reads keyed by an entity;
 * - `problems`: the problem reads, whose classic entity fields are empty on a Smartscape-only environment.
 */
export const SMARTSCAPE_TWINS: Readonly<Record<string, SmartscapeTwin>> = {
  ...TWINS_ESTATE,
  ...TWINS_SERVICES,
  ...TWINS_TOPOLOGY,
  ...TWINS_SIGNALS,
  ...TWINS_PROBLEMS,
};

export const hasSmartscapeTwin = (id: string): boolean => Object.prototype.hasOwnProperty.call(SMARTSCAPE_TWINS, id);
