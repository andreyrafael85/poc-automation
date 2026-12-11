/**
 * The input of the "PoC Automation · Triage" workflow action as its form edits it (3.7.0), and the default the form shows.
 * Kept here, without dependencies, so the form (`actions/poc-triage.widget.tsx`) and the tests share it.
 */
export interface PocTriageInput {
  problemId: string;
  language: string;
}

/** The trigger's own problem: a davis-problem trigger hands its event to the action through this expression. */
export const DEFAULT_PROBLEM_ID = '{{ event()["event.id"] }}';

/**
 * 3.9.15 (review of the internal asset library, PR 97): the trigger's expression was shown as the field's default but never
 * written to the input, so an action added straight in the Workflows editor and saved untouched ran with no problem id and
 * read no problem. The input the form opens on, with that default written in; `null` when nothing is missing. A field the
 * person cleared (`''`) stays cleared. (The language needs none: the action reads a missing language as English, the default
 * the form shows.)
 */
export function withDefaultProblemId(value: Partial<PocTriageInput> | undefined): PocTriageInput | null {
  if (typeof value?.problemId === 'string') return null;
  return { ...(value ?? {}), problemId: DEFAULT_PROBLEM_ID } as PocTriageInput;
}
