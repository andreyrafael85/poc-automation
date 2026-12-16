// Types of scripts/smartscape-compare-lib.mjs, for the tests that read it.
export interface CompareResult {
  onlyA: string[];
  onlyB: string[];
  same: string[];
  differ: string[];
  counts: [number, number];
  rowsSame: boolean;
}
export declare const norm: (v: unknown) => string;
export declare function compare(a: readonly Record<string, unknown>[], b: readonly Record<string, unknown>[]): CompareResult;
export declare function verdict(classic: { error?: unknown }, twin: { error?: unknown }, diff: CompareResult): 'error' | 'fields-differ' | 'count-differs' | 'values-differ' | 'rows-differ' | 'same';
