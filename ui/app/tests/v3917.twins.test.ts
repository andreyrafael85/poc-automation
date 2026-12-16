import { describe, expect, it } from 'vitest';

import { CATALOG, getQuery } from '../queries/catalog';
import { usesClassicEntityModel } from '../queries/entityModel';
import { SMARTSCAPE_TWINS } from '../queries/smartscape';

/**
 * 3.9.17: every catalog read written for the classic entity model has a Smartscape twin — the read a Smartscape-only
 * environment runs in its place — and no twin reads the classic model (a classic table, `entityName`, `entityAttr`,
 * `classicEntitySelector`, a `dt.entity.*` dimension or field). A template's twin keeps its placeholders.
 */
// 3.9.20: the profile's probes read the classic model on purpose (the table, its function, its dimension) — no twin.
const PROBES = new Set(['env.entity.model', 'env.entity.names', 'env.entity.dims']);
const classicReads = Object.values(CATALOG).filter((entry) => !PROBES.has(entry.id) && usesClassicEntityModel(entry.dql));
const placeholders = (text: string) => [...new Set(text.match(/\{\{\w+\}\}/g) ?? [])].sort();

describe('3.9.17 — the Smartscape twins', () => {
  it('gives every classic read a twin', () => {
    const missing = classicReads.filter((entry) => SMARTSCAPE_TWINS[entry.id] === undefined).map((entry) => entry.id);
    expect(missing).toEqual([]);
  });

  it('keeps every twin off the classic model', () => {
    const classic = Object.entries(SMARTSCAPE_TWINS).filter(([, twin]) => usesClassicEntityModel(twin.dql)).map(([id]) => id);
    expect(classic).toEqual([]);
  });

  it('has no twin without its catalog read, and no twin of a read that needs none', () => {
    const orphans = Object.keys(SMARTSCAPE_TWINS).filter((id) => !(id in CATALOG) || !usesClassicEntityModel(CATALOG[id]!.dql));
    expect(orphans).toEqual([]);
  });

  it('keeps a template twin on the same placeholders', () => {
    for (const entry of classicReads.filter((e) => e.params !== undefined)) {
      const twin = SMARTSCAPE_TWINS[entry.id];
      if (twin === undefined) continue;
      expect(placeholders(twin.dql), entry.id).toEqual(placeholders(entry.dql));
    }
  });

  it('records a validation for every twin', () => {
    for (const [id, twin] of Object.entries(SMARTSCAPE_TWINS)) {
      expect(twin.validation.validatedOn, id).toMatch(/^2026-12-\d\d$/);
      expect(twin.validation.outcome, id).not.toBe('no-permission');
    }
  });

  it('hands the twin out only on a Smartscape-only environment', () => {
    for (const entry of classicReads) {
      expect(getQuery(entry.id as Parameters<typeof getQuery>[0], 'classic').dql).toBe(entry.dql);
      const twin = SMARTSCAPE_TWINS[entry.id];
      if (twin === undefined) continue;
      const smart = getQuery(entry.id as Parameters<typeof getQuery>[0], 'smartscape');
      if (twin.unavailable !== undefined) {
        expect(smart.unavailableReason).toBe(twin.unavailable);
        expect(twin.dql).toBe('');
        continue;
      }
      expect(smart.dql).toBe(twin.dql);
      expect(smart.entityModel).toBe('smartscape');
      expect(smart.requiredScope === entry.requiredScope || smart.requiredScope === 'storage:smartscape:read').toBe(true);
    }
  });
});
