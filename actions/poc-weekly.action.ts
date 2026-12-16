import { getEnvironmentUrl } from '@dynatrace-sdk/app-environment';
import { userLogger } from '@dynatrace-sdk/automation-action-utils/actions';
import { documentsClient } from '@dynatrace-sdk/client-document';
import { queryExecutionClient, type QueryResult } from '@dynatrace-sdk/client-query';

import { getQuery, type CatalogId } from '../ui/app/queries/catalog';
import { detectEntityModelWith, getEntityModelReason } from '../ui/app/queries/entityModel';
import type { QueryWindow } from '../ui/app/features/triage/triage';
import { runWeekly, type WeeklyInput } from '../ui/app/features/weekly/weekly';
import type { GrailRecord } from '../ui/app/utils/records';

/**
 * 3.7.4 — "PoC Automation · Weekly", the app's second workflow action. A scheduled workflow (Mondays) hands it the
 * customer's name and the language; it reads the last seven days of problems against the seven before, what repeated most
 * and the services that failed most, through the app's own catalog (`features/weekly/weekly.ts`) with the workflow actor's
 * permissions, and returns a subject and a summary the next tasks (Dynatrace Assist, the e-mail) use. Since 3.7.7 it also
 * writes the week's report notebook (a document shared with the tenant's users, `document:documents:write` of the actor)
 * and links it in the e-mail; with the input `notebook: "off"` it writes nothing.
 */

const APP_ID = 'my.poc.automation';
const POLL_MS = 1000;
const MAX_POLLS = 60;

/** How long a read may wait: the server's first answer, then the polls of one second. */
interface ReadBudget {
  requestMs: number;
  polls: number;
}
const FULL_READ: ReadBudget = { requestMs: 15000, polls: MAX_POLLS };
/**
 * 3.9.19: the probe of the entity model (0 B, it answers in milliseconds) waits at most 10 s a try. It is tried twice now,
 * and the function has 120 s in all: two tries of a full read's 75 s would have left nothing for the reads.
 */
const PROBE_READ: ReadBudget = { requestMs: 5000, polls: 5 };

async function readCatalog(id: CatalogId, dql: string, window: QueryWindow, budget: ReadBudget = FULL_READ): Promise<GrailRecord[]> {
  const guards = getQuery(id).guards ?? {};
  const started = await queryExecutionClient.queryExecute({
    body: {
      query: dql,
      defaultTimeframeStart: window.startIso,
      defaultTimeframeEnd: window.endIso,
      requestTimeoutMilliseconds: budget.requestMs,
      ...(guards.scanLimitGbytes === undefined ? {} : { defaultScanLimitGbytes: guards.scanLimitGbytes }),
      ...(guards.maxResultRecords === undefined ? {} : { maxResultRecords: guards.maxResultRecords }),
    },
  });
  let result: QueryResult | undefined = started.result;
  for (let poll = 0; result === undefined && started.requestToken !== undefined && poll < budget.polls; poll += 1) {
    const response = await queryExecutionClient.queryPoll({ requestToken: started.requestToken, requestTimeoutMilliseconds: POLL_MS });
    if (response.state === 'SUCCEEDED') result = response.result;
    else if (response.state !== 'RUNNING' && response.state !== 'NOT_STARTED') throw new Error(`${id}: the query ended ${response.state}`);
  }
  if (result === undefined) throw new Error(`${id}: no result in time`);
  return result.records.flatMap((record): GrailRecord[] => (record === null ? [] : [record]));
}

/**
 * 3.9.17: which entity model the environment has, read once before the catalog reads (the probe the app runs too): on an
 * environment with only Smartscape the classic host table is refused at parse time, and every catalog read then takes
 * its Smartscape twin (`getQuery` follows the model). Any other failure keeps the classic reads. 3.9.19: a probe that
 * does not answer is tried once more, and the run log says when it still did not (`detectEntityModelWith`).
 * 3.9.20: the app's whole rule — the table, the same read with `entityName()` and the host series by both dimensions, read
 * together, and Smartscape only when a switch is on the table; all 0 B, inside 3.9.19's two tries.
 */
async function detectEntityModel(): Promise<void> {
  const end = new Date();
  const window: QueryWindow = { startIso: new Date(end.getTime() - 30 * 60_000).toISOString(), endIso: end.toISOString() };
  const probe = (id: CatalogId) => () => readCatalog(id, getQuery(id).dql, window, PROBE_READ);
  const verdict = await detectEntityModelWith({
    table: () => readCatalog('env.entity.model', getQuery('env.entity.model').dql, window, PROBE_READ),
    names: probe('env.entity.names'),
    dims: probe('env.entity.dims'),
    smartscape: probe('env.smartscape'),
  });
  const why = getEntityModelReason();
  if (verdict === 'smartscape') userLogger.info(`This environment reads its entities through Smartscape (${why ?? 'probe'}): the reads use their Smartscape form.`);
  if (verdict === 'classic' && why === 'function-gone-kept') userLogger.info('entityName() did not answer here and neither did Smartscape: the reads keep the classic model.');
  if (verdict === 'inconclusive') userLogger.info('The entity model could not be read (the probes did not answer, twice): the reads use the classic model.');
}

export default async (payload: WeeklyInput) => {
  await detectEntityModel();
  const result = await runWeekly(
    payload,
    {
      query: readCatalog,
      environmentUrl: getEnvironmentUrl(),
      appId: APP_ID,
      writeNotebook: async (content, name) => {
        const blob = new Blob([JSON.stringify(content)], { type: 'application/json' });
        const metadata = await documentsClient.createDocument({ body: { name, type: 'notebook', content: blob, isPrivate: false } });
        return metadata.id;
      },
    },
    (line) => userLogger.info(line),
  );
  userLogger.info(result.subject);
  return result;
};
