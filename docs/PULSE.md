# Pulse Assessment inside PoC Automation

**Pulse Assessment is the analysis and discovery engine of PoC Automation — the one source for decisions.** Every
judgement of how the customer uses the Dynatrace platform — criteria, scores, verdicts, coverage, utilization, adoption,
governance — and every discovery that drives a decision — what needs attention, where to act first, the opportunity,
the next step and the action that closes each gap — is made by Pulse, once, and PoC Automation shows it. PoC
Automation never judges the platform or derives its own discoveries.

One engine, one verdict per fact: the same environment must never get two different answers from two pieces of code,
and nobody should build the same analysis twice.

## Who does what

| | Pulse Assessment | PoC Automation |
| --- | --- | --- |
| Role | Measures and judges the platform's use | Runs the PoC: story, evidence, builder, timeline, reports |
| Owns | Criteria, thresholds, scores, verdicts, tiers, adoption, governance, discoveries (needs attention, where to act first, opportunities, next steps), remediation actions, the Pulse screens | Evidence pages (raw facts with provenance), PoC plan, PoC Builder, value and ROI, exports, the stage navigation |
| Code | Pulse repository: [github.com/mbdccoletta/Pulse-Assessment-App](https://github.com/mbdccoletta/Pulse-Assessment-App) | This repository |
| In this app | `ui/app/pulse-assessment/` — a **generated copy**, mounted under `/pulse` | Everything else |

PoC Automation reads Pulse in two ways only:

- **The Pulse screens**, mounted under `/pulse` from the kit's entry (`ui/app/pulse-assessment/index.ts`).
- **The latest Pulse reading** (score, capabilities, criteria), from `ui/app/pulse-assessment/summary.ts`
  (`usePulseLatest`, `scoreBand`, `criterionText`), for summaries on PoC pages such as the value cycle guide.

## Is my change an analysis?

Ask before writing code:

| If the change… | It belongs to |
| --- | --- |
| decides whether something is good, bad, met, missing, healthy or at risk | **Pulse** |
| finds something to act on: an insight, a discovery, an opportunity, a priority, a next step | **Pulse** |
| adds or changes a criterion, a threshold, a score, a verdict, a tier or a recommendation | **Pulse** |
| measures adoption, governance, coverage or the depth of a capability | **Pulse** |
| shows a fact with its source and read time, without judging it (a count, a list, a trend) | PoC Automation |
| organises the PoC (plan, stages, builder, exports, presentation) | PoC Automation |

When in doubt, it is an analysis: send it to Pulse.

## How to propose a change to the analysis

Do **not** implement it in PoC Automation. Send it for review in the Pulse repository:

1. Open an **issue** in the Pulse repository (or a **pull request**, if you already have the change).
2. Describe:
   - the need: what the customer or the SE cannot see today, and in which capability;
   - the proposed criterion: what is measured, and the Dynatrace rule or documentation the threshold comes from
     (no invented thresholds);
   - the data: source (metric, Smartscape, settings, events, logs…), the DQL, what it scans and its scan limit;
   - the scopes it needs, and why it adds no security risk (no stored credentials, aggregates only);
   - the languages: English, Portuguese and Spanish text.
3. The Pulse maintainer reviews it and decides. Nothing reaches the analysis without that review.
4. Once merged and released in Pulse, it reaches PoC Automation by re-exporting the kit (below).

A pull request to PoC Automation that adds or changes a judgement is not accepted; it is redirected to Pulse.

## Updating the embedded Pulse

`ui/app/pulse-assessment/` is generated. **Never edit files inside it** — the next export overwrites them, and an edit
there is a fork of the engine. It is excluded from lint for that reason (`eslint.config.mjs`).

```bash
# in the Pulse repository
node scripts/export-coverage-kit.mjs
# then, from the Pulse repository root
rsync -a --delete out/pulse-coverage-kit/ <poc-automation>/ui/app/pulse-assessment/
```

`ui/app/pulse-assessment/kit.json` records the Pulse version and commit the copy came from. After a re-export, run the
gates (`npm run verify`) and align the host dependencies and scopes with the kit's `INTEGRATION.md`.

## Overlaps still being retired

Older PoC code that judges the platform, from before Pulse was embedded. It must not grow; it is being replaced by the
latest Pulse reading.

| Code | Still used by | Plan |
| --- | --- | --- |
| `ui/app/features/assessment/` (`useAssessment`, `coverageIndex`, `findings`, `maturity`, `lenses`, `radar`, `personas`, `actionPlan`) | SE Report assessment section (`features/wrapup/assessmentSection.ts`), report captures (`features/wrapup/captures.tsx`), Licensing gap expansions (`pages/Licensing.tsx`) | Read Pulse's latest reading instead. The SE Report changes need the owner's approval before they are made. |
| `ui/app/features/insights/` (`deriveInsights`), `ui/app/hooks/useInsightSignals.ts`, `ui/app/features/discoveries/` (`KeyDiscoveries`), `ui/app/features/opportunities/` (`ActionPlan`) | Improvement opportunities (`/opportunities`), AI insights center, the executive story (`features/executive/ExecStory.tsx`), the SE Report's executive input (`features/wrapup/useExecutiveInput.ts`), and since 3.9.5 the Tech Wrapup's executive summary and 30-60-90 sections (`features/wrapup/pocSections.ts`, `useWrapupViewModel.ts`) | Take the discoveries, priorities and actions from Pulse (its "needs attention", "what to do" ordered by score gain, and its remediation actions). The SE Report changes need the owner's approval. |
| `/assessment`, `/adoption` | — | Already redirect to Pulse (`/coverage`, `/pulse/summary`). |

`ui/app/tests/pulseBoundary.test.ts` keeps these rules: the PoC reads Pulse only through the kit's two entries, and no
new file joins the folders above (`features/assessment/`, `features/insights/`, `features/discoveries/`,
`features/opportunities/`).
