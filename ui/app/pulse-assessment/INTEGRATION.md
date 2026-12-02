# Pulse Coverage kit 3.0.24

Pulse Assessment (engine and every screen) as one React component, to mount as the
Coverage section of another Dynatrace app. It is the same code the Pulse app runs:
same criteria, queries, cost controls, score, history and reports.

Source commit: `cc2e9ea` (built with uncommitted changes).

## 1. Copy

Copy this folder into the host app, for example to `ui/app/pulse-coverage-kit/`.
Do not edit files inside it: regenerate it from the Pulse repo
(`node scripts/export-coverage-kit.mjs`) and copy it again.

## 2. Mount

```tsx
import { PulseCoverage } from "./pulse-coverage-kit";

// inside the host's <Routes>
<Route path="/coverage/*" element={<PulseCoverage basePath="/coverage" embedded />} />
```

| Prop | Default | Meaning |
| --- | --- | --- |
| `basePath` | `""` | Route the section is mounted under. Every Pulse link is prefixed with it. |
| `embedded` | `false` | Draws Pulse's section bar (Overview, Overall score, Evolution, Guide) and its Refresh / Reports actions at the top of the section, because the host owns the AppHeader. |
| `headerSlotId` | `"pulse-header-actions"` | Element id for Refresh / Reports. Change only if the host uses that id. |

Pulse routes under the base path: `/` Overview, `/summary` Overall score,
`/compare` Evolution, `/guide` Guide, `/capability/:name` capability detail.

The host must render it inside its own `AppRoot` and a react-router v6 router
(`BrowserRouter` or `MemoryRouter`), and inside the content area of its `PageLayout`.
Load the route lazily (`React.lazy`), so Pulse's screens stay out of the host's first bundle.

A host page that only shows a summary of the latest reading (`usePulseLatest`, `scoreBand`,
`criterionText`) imports from `./pulse-coverage-kit/summary`, never from the full entry: the
full entry carries every Pulse screen, and loading it eagerly in a host page made that page's
queries cancel and never run again.

## 3. Dependencies (host package.json)

| Package | Version |
| --- | --- |
| `@dynatrace-sdk/app-environment` | `^1.1.6` |
| `@dynatrace-sdk/client-davis-copilot` | `^2.1.1` |
| `@dynatrace-sdk/client-document` | `^1.35.2` |
| `@dynatrace-sdk/client-query` | `^1.29.0` |
| `@dynatrace-sdk/client-state` | `^1.11.1` |
| `@dynatrace-sdk/navigation` | `^2.3.2` |
| `@dynatrace/strato-components` | `^3.19.0` |
| `@dynatrace/strato-design-tokens` | `^1.8.1` |
| `@dynatrace/strato-icons` | `^2.7.0` |
| `jspdf` | `^4.2.1` |
| `react-router-dom` | `^7.18.7` |

Peer: `react` ^18.2.0, `react-dom` ^18.2.0.

## 4. Scopes (host app.config.json)

All of them are required for the screens to show what Pulse shows. A missing scope
shows the same "no permission" state Pulse shows, it does not break the page.

| Scope | Why |
| --- | --- |
| `storage:logs:read` | Log Analytics coverage |
| `storage:events:read` | Security, Delivery, Problems |
| `storage:spans:read` | AI Obs, App Obs tracing |
| `storage:metrics:read` | Infrastructure metrics |
| `storage:entities:read` | All entity queries |
| `storage:bizevents:read` | Business Observability |
| `storage:buckets:read` | Grail bucket access for DQL metrics queries |
| `storage:system:read` | System table access |
| `document:documents:read` | Load assessment history |
| `document:documents:write` | Save assessment snapshots |
| `document:documents:delete` | Cleanup old snapshots |
| `davis-copilot:conversations:execute` | Dynatrace Intelligence answers and the Smart Report |
| `settings:objects:read` | Read configuration: anomaly detectors, log pipelines, classic SLOs, masking and privacy settings |
| `slo:slos:read` | Count SLOs created in the Service-Level Objectives app (criterion SLOs defined) |
| `storage:security.events:read` | Security findings (vulnerabilities, detections, compliance) live in security.events |
| `app-engine:apps:run` | Read installed app names from the registry for the adoption view |
| `storage:smartscape:read` | Read Smartscape nodes and edges, so the assessment works on environments without the classic entity model |
| `state:app-states:read` | Read the estate target the team set for this environment |
| `state:app-states:write` | Save the estate target (hosts, applications, clusters planned) |
| `state:app-states:delete` | Clear the estate target |

## 5. Shared with the Pulse app

- **History** (Evolution) is stored as documents of type `ppa-snapshot`. If the Pulse app
  is installed in the same environment, both read and write the same history.
- **Query cache** is the per-user document `pulse-querycache-2`, shared the same way.
- Dynatrace Assist calls report the **host's** app id (read with `getAppId()`).

## 6. Update

1. In the Pulse repo: `node scripts/export-coverage-kit.mjs`.
2. Replace the folder in the host with `out/pulse-coverage-kit`.
3. Check `kit.json` for new dependencies or scopes.
