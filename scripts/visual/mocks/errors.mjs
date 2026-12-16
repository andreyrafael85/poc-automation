/**
 * Errors shaped like the platform's error envelopes.
 *
 * The app classifies a failure with `isErrorEnvelopeError(error)` (real
 * predicate: four boolean flags plus `instanceof Error`) and then reads
 * `error.body.error.missingScopes`, `error.body.error.errorType` and
 * `error.message`. These objects satisfy all three paths so the no-permission
 * state is reached exactly as it would be on a tenant that lacks the scope.
 */

function envelope(name, message, bodyError) {
  const error = new Error(message);
  error.name = name;
  Object.assign(error, {
    isApiClientError: true,
    isClientRequestError: true,
    isErrorEnvelopeError: true,
    body: { error: bodyError },
  });
  return error;
}

/** HTTP 403, as returned when the identity lacks a storage scope. */
export function permissionDeniedError(scope) {
  return envelope('InsufficientPermission', `Missing OAuth scope: ${scope}`, {
    code: 403,
    message: `Missing OAuth scope: ${scope}`,
    errorType: 'NOT_AUTHORIZED_FOR_TABLE',
    missingScopes: [scope],
  });
}

/** HTTP 500, a generic platform failure that is not about permissions. */
export function platformError() {
  return envelope('InternalServerError', 'Query execution failed: the platform returned an internal error (synthetic).', {
    code: 500,
    message: 'Query execution failed: the platform returned an internal error (synthetic).',
  });
}

/**
 * 3.9.17: HTTP 400, as a Smartscape-only environment answers a read written for the classic entity model — the classic
 * table is "not a valid data object", the classic entity functions do not exist (the owner's tenant, 2026-12-15).
 */
/**
 * 3.9.20 (simulated): an environment in transition refuses a classic entity function with words the app does not know —
 * nobody has read the real ones yet; the app decides by the contrast with the table that answered, not by the text.
 */
export function functionRefusedError(query) {
  const fn = /\b(entityName|entityAttr|classicEntitySelector)\b/.exec(query)?.[1] ?? 'entityName';
  return envelope('DqlSyntaxError', `FUNCTION_NOT_SUPPORTED: ${fn} is no longer supported in this environment.`, {
    code: 400,
    message: `${fn} is no longer supported in this environment.`,
    errorType: 'FUNCTION_NOT_SUPPORTED',
    errorMessage: `${fn} is no longer supported in this environment.`,
  });
}

/** 3.9.20 (simulated): an environment without Smartscape refuses its commands. */
export function smartscapeMissingError(query) {
  const command = /\b(smartscapeNodes|smartscapeEdges)\b/.exec(query)?.[1] ?? 'smartscapeNodes';
  return envelope('DqlSyntaxError', `UNKNOWN_COMMAND: ${command} isn't a valid command.`, {
    code: 400,
    message: `${command} isn't a valid command.`,
    errorType: 'UNKNOWN_COMMAND',
    errorMessage: `${command} isn't a valid command.`,
  });
}

/** 3.9.20 (simulated): an environment without Traces on Grail refuses a spans read for an entitlement (Pulse's case). */
export function entitlementMissingError() {
  return envelope('InsufficientPermission', 'Querying spans requires the Trace query entitlement.', {
    code: 403,
    message: 'Querying spans requires the Trace query entitlement.',
    errorType: 'TRACE_QUERY_ENTITLEMENT_MISSING',
    errorMessage: 'Querying spans requires the Trace query entitlement.',
  });
}

export function classicModelMissingError(query) {
  const table = /fetch\s+(dt\.entity\.[a-z_]+)/.exec(query)?.[1];
  if (table !== undefined) {
    return envelope('DqlSyntaxError', `UNKNOWN_DATA_OBJECT: ${table} isn't a valid data object.`, {
      code: 400,
      message: `${table} isn't a valid data object.`,
      errorType: 'UNKNOWN_DATA_OBJECT',
      errorMessage: `${table} isn't a valid data object.`,
    });
  }
  const fn = /\b(entityName|entityAttr|classicEntitySelector)\b/.exec(query)?.[1] ?? 'entityName';
  return envelope('DqlSyntaxError', `UNKNOWN_FUNCTION: There's no function ${fn}.`, {
    code: 400,
    message: `There's no function ${fn}.`,
    errorType: 'UNKNOWN_FUNCTION',
    errorMessage: `There's no function ${fn}.`,
  });
}
