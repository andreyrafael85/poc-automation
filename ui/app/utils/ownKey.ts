/**
 * 3.9.15 (review of the internal asset library, PR 97): a lookup table keyed by text that comes from
 * the tenant — a service type, a problem category, a cloud service, a placeholder value — answers only
 * for its own keys. A plain object literal also "has" `constructor`, `toString`, `__proto__` and the
 * rest of `Object.prototype`, so a tenant value spelled like one of them returned a function (a table
 * cell that disappeared or a label that read as code). `ownKey` returns `undefined` for those.
 */
export function ownKey<T>(map: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;
}
