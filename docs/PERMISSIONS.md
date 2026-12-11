# Permissions

The app's manifest (`app.config.json`) declares **29 scopes** (release 3.9.15), each with a comment. The platform shows
them at
install time and the installing administrator accepts them. Scopes limit what the **app** may call; what a person
can actually read or change is still decided by their own IAM permissions on the environment. A query whose scope
the user lacks shows an explicit "no permission" state — never "no data".

A test (`ui/app/tests/catalog.test.ts`) fails if a catalog query or the embedded Pulse Assessment needs a scope that is
not declared, or if a storage scope is declared but used by neither.

Since 3.9.8 a partner let in by the PoC password or the master password builds on the PoC Builder as the SE does.
Wherever this page says "whoever builds", it means the SE or that partner — each with **their own** IAM permissions on
the environment; the app's scopes give nobody a permission they do not hold.

## Grail — reading data

| Scope | Why the app needs it |
| --- | --- |
| `storage:entities:read` | The inventory of hosts, services, applications, processes, Kubernetes and synthetic monitors; since 3.8.5 also the OneAgent versions, coverage by host group and cloud and the single-point-of-failure candidates (on Infrastructure → Host inventory since 3.9.2). Entity-model reads scan 0 bytes. |
| `storage:smartscape:read` | Smartscape on Grail (`smartscapeNodes` / `smartscapeEdges`): cloud service families and Kubernetes pods. Without it those queries are refused. |
| `storage:events:read` | Problems (`dt.davis.problems`), Kubernetes operational events and synthetic events. Since 3.8.5 six problem panels share one read of the problems (`prob.digest`). |
| `storage:system:read` | `dt.system.events`: usage, workflow and query execution events, and the usage of the app's own queries (Licensing → App consumption; since 3.8.5 also what the app read day by day and its heaviest queries, by the app's id). |
| `storage:buckets:read` | `dt.system.buckets`: retention, volume and access per bucket. |
| `storage:logs:read` | Log volume, levels and data quality. Every log read is scan-limited and sampled or kept to a short window; the heavier log reads can wait for a click in economy mode — among them, since 3.9.0, the records with a service, read in full (never sampled) so the count is exact. |
| `storage:metrics:read` | Timeseries for hosts, services, Kubernetes and real users, the SLO indicators and the GenAI metrics of AI Observability; since 3.8.5 the log counts by level and entity (`dt.log.status_per_entity_count`), read first, before the logs themselves. |
| `storage:bizevents:read` | Business observability. |
| `storage:security.events:read` | Vulnerabilities and runtime risk. Without it the Security page shows an explicit no-permission state. |
| `storage:user.sessions:read` | Real user sessions. Without access the app shows an explicit gap. |
| `storage:spans:read` | Since 3.9.0, for the embedded Pulse Assessment: its tracing and AI Observability criteria read spans. Since 3.9.10 one catalog query reads them too: `ai.spans`, AI Observability's agents, tools and models (a 1:10 sample of the last 24 hours). |

## App State — the PoC's configuration

| Scope | Why the app needs it |
| --- | --- |
| `state:app-states:read` | Read the shared PoC configuration (customer, scope, logos, plan, partner access). |
| `state:app-states:write` | Save the shared PoC configuration, so it is still there when the app is reopened. |
| `state:app-states:delete` | "New PoC": delete the shared configuration. |
| `state:user-app-states:read` | Read the user's own working figures (baseline, language, window and the other figures only the SE sees). Readable only by that user. |
| `state:user-app-states:write` | Save the user's own working figures. |
| `state:user-app-states:delete` | "New PoC": delete the user's own figures. |

## Documents — what the PoC Builder and the screens added by hand keep

| Scope | Why the app needs it |
| --- | --- |
| `document:documents:read` | Read the version of a document the app created, so "Update" replaces the same document instead of creating a copy; read back the user's private set of screens added by hand (SE Report → Tech Wrapup Manual). |
| `document:documents:write` | Create and update the Builder's dashboards, investigation notebook and launchpad — only when whoever builds clicks and confirms; keep the user's private set of screens added by hand (a JSON and a ZIP of screenshots). The documents the workflows write — the weekly report notebook, the problem-impact dashboard and PDF, the first-day PDF — are written with the **workflow actor's** permissions, not through this scope. |
| `document:documents:delete` | The end-of-PoC clean-up: remove the documents in the PoC's Register, only after whoever builds ticks them and confirms. |

## Building on the environment

| Scope | Why the app needs it |
| --- | --- |
| `slo:slos:read` | Read an SLO's current version before removing it (the platform's optimistic lock); since 3.8.5 list the environment's SLOs (shown on the Automation page since 3.9.2), read only. |
| `slo:slos:write` | Create the availability, performance and fleet SLOs picked on the PoC Builder, and remove them in the clean-up. |
| `environment-api:synthetic:read` | List the environment's public synthetic locations, to pick where the monitors run. |
| `environment-api:synthetic-monitors:write` | Create the Browser and HTTP monitors confirmed on the PoC Builder, and remove them in the clean-up. |
| `settings:objects:write` | Create and remove the PoC's anomaly detectors (`builtin:davis.anomaly-detectors`, run by the service user set in Settings → Automation; a `validateOnly` call asks the platform whether it accepts that actor before it is saved, and the PoC Builder can ask again) the OpenPipeline logs pipeline (`builtin:openpipeline.logs.pipelines`) and, since 3.8.3, the PoC's Site Reliability Guardians (`app:dynatrace.site.reliability.guardian:guardians`) — updated in place by "Update" since 3.8.4, and write the logs routing back with the PoC's route. |
| `settings:objects:read` | Read the OpenPipeline logs routing (`builtin:openpipeline.logs.routing`) — one settings object whose routes every pipeline shares — so only the PoC's route is added or removed; the existing anomaly detectors, to offer the service users already running them; and, since 3.8.5, the alerting profiles (`builtin:alerting.profile`) and problem notifications (`builtin:problem.notifications`) — names, counts and whether each is enabled, read only (shown on the Automation page since 3.9.2). |
| `iam:service-users:use` | Write the anomaly detectors with the service user set in Settings → Automation as their actor (`executionSettings.actor`); without it the settings service answers "User has no permission to use service users". Since 3.8.2. Since 3.8.3 it also lists, by name, the service users the signed-in person may use (`GET /platform/iam/v1/organizational-levels/environment/{environment}/service-users`), for Settings → Automation. |

## The embedded Pulse Assessment

| Scope | Why the app needs it |
| --- | --- |
| `davis-copilot:conversations:execute` | Since 3.9.0, for the embedded Pulse Assessment: its Dynatrace Intelligence answers and its smart report. Since 3.9.14 also the Tech Wrapup decks' findings, asked only on a click, with the person's own permissions; money and the executive figures are never sent. |
| `app-engine:apps:run` | Since 3.9.0, for the embedded Pulse Assessment: read the installed app names from the registry for its adoption view. |

`storage:spans:read`, listed with the Grail scopes, is the third scope Pulse brought.

**The 3.9.x line adds three scopes** — `storage:spans:read`, `davis-copilot:conversations:execute` and
`app-engine:apps:run` — all for the embedded Pulse Assessment (below); 29 in all. Nothing else in 3.9.0–3.9.9 adds one:
the SRE Agent, the daily problem-impact report and the first day of the PoC are workflows that run with their actor's
permissions; the Tech Wrapup Auto tab captures through a browser extension, not through the platform's APIs; the
catalog holds 132 queries, all on the scopes above.

## What the app does not request

- **No `automation:*` scope.** The platform reserves workflow writing to Dynatrace's own apps. The PoC Builder builds
  the workflow and hands it to the Workflows app through its intent (or as a `.json` to import); a person saves it
  there with their own permissions. This holds for all seven workflow kits and the guardians' validation workflow.
- **No scope to create service users.** The anomaly detectors run as a service user (the platform does not take a
  person's own account as a detector's actor); the app never creates one — it is created in Account Management and
  the app only uses its id, with `iam:service-users:use` (since 3.8.2).
- **No scope for the SRE Agent.** Since 3.9.6 its workflow runs as the service user saved in Settings → Automation (the
  Workflows app's intent takes the actor), so the service user holds the permissions, not the app: the policy Settings
  shows covers the anomaly detectors (`davis:analyzers:execute`, `storage:buckets:read`, `storage:metrics:read`,
  `storage:entities:read`, `storage:smartscape:read`) and the SRE Agent (`storage:events:read` and `storage:logs:read`
  for the PoC triage, `ai:operator:execute` for the incident agent, `email:emails:send` for the e-mail). The service
  user
  does not need `iam:service-users:use` — that permission belongs to whoever picks a service user as an actor.
  Without a service user saved, the workflow runs as whoever saves it.
- **No scope for the daily problem-impact report** (since 3.9.8). Its workflow reads the problems, runs the incident
  agent and writes its PDF and its dashboard as its actor, who needs, besides the SRE Agent's permissions above,
  `automation:workflows:read`, `document:documents:read`, `document:documents:write` and `storage:spans:read`; the kit
  shows the policy.
- **No scope for the first day of the PoC** (since 3.9.9). Its one JavaScript task reads and writes its PDF as the
  workflow's actor, who needs, besides the reads of the policy in Settings → Automation, `document:documents:read`,
  `document:documents:write`, `storage:system:read`, `storage:security.events:read` and `storage:smartscape:read`; a
  part whose read is not permitted is left out of the report. Its security part also needs Runtime Vulnerability
  Analytics turned on in the environment (Settings → Analyze and alert → Application Security → Vulnerability
  analytics); until it reports, that part is left out.
- **No e-mail attachment.** The platform's e-mail action sends text only, so the reports' e-mails carry the links of
  their PDF and dashboard; whoever opens them needs access to those documents.
- **No scope for the token security agent.** Its workflow reads the access tokens and the credential vault (metadata
  only) with the permissions of whoever saves it in Workflows; the app itself reads no token (since 3.8.3).
- **No scope to read workflows.** The operations panel on the Automation page does not count the workflows that react
  to problems: the app declares no `automation:*` scope, so the panel says so instead of guessing.
- **Nothing for the PoC Automation Lens.** The browser extension behind SE Report → Tech Wrapup Auto is not part of
  the app's manifest. It declares two browser permissions of its own, `debugger` and `storage`, can only be reached
  from `https://*.apps.dynatrace.com/*`, asks for consent per app and per environment, and captures in the user's own
  signed-in browser session — it sees what that person may see, nothing more.
- **No API token and no client secret.** Authentication is handled by AppEngine at runtime and by the `dt-app`
  session at deploy time.

## Workflow actions

The two workflow actions (`poc-triage`, `poc-weekly`) declare no scope of their own. They run with the **workflow
actor's** permissions and read only query-catalog entries, using the storage scopes above; the weekly action writes
its notebook with the actor's `document:documents:write`. There are still two actions in 3.9.9; the SRE Agent
workflow reuses `poc-triage`.

## Pulse Assessment (since 3.9.0)

The 00 Foundation stage of the menu carries Pulse Assessment's pages (`/pulse`, `/pulse/summary`, `/pulse/compare`),
generated into `ui/app/pulse-assessment/` (Pulse 3.0.26 in this release; never edited here — see [PULSE.md](PULSE.md)).
Pulse reads with its own queries, not the catalog, and needs every scope listed in its `kit.json`. Three of them were
new to this app:

| Scope | Why |
| --- | --- |
| `storage:spans:read` | Pulse's tracing criteria (service coverage, root-cause and trace-based checks) read spans. |
| `davis-copilot:conversations:execute` | Pulse's smart report and page reading call Dynatrace Assist. |
| `app-engine:apps:run` | Pulse reads the installed app names for its platform-adoption view. |

`tests/catalog.test.ts` checks both lists: every catalog scope and every Pulse scope is declared, and a storage scope
used by neither is still refused. Pulse keeps each reading private to the person who ran it.

## Content security policy

One addition: `img-src blob:`, so the thumbnails, editor and crop dialog of the screens added by hand can show the
user's own
screenshots from in-memory Blobs. Nothing is loaded from another origin.

## Changing the scopes

Adding or removing a scope is a manifest change: add it with a comment in `app.config.json`, document it here,
deploy a new version and accept it at install. Some scopes are reserved by the platform to Dynatrace's own apps and
are refused at install.
