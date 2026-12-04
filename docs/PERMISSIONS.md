# Permissions

The app's manifest (`app.config.json`) declares **26 scopes**, each with a comment. The platform shows them at
install time and the installing administrator accepts them. Scopes limit what the **app** may call; what a person
can actually read or change is still decided by their own IAM permissions on the environment. A query whose scope
the user lacks shows an explicit "no permission" state — never "no data".

A test (`ui/app/tests/catalog.test.ts`) fails if a catalog query needs a scope that is not declared, or if a storage
scope is declared but never used.

## Grail — reading data

| Scope | Why the app needs it |
| --- | --- |
| `storage:entities:read` | The inventory of hosts, services, applications, processes, Kubernetes and synthetic monitors; since 3.8.5 also the OneAgent versions, coverage by host group and cloud and the single-point-of-failure candidates on Coverage. Entity-model reads scan 0 bytes. |
| `storage:smartscape:read` | Smartscape on Grail (`smartscapeNodes` / `smartscapeEdges`): cloud service families and Kubernetes pods. Without it those queries are refused. |
| `storage:events:read` | Problems (`dt.davis.problems`), Kubernetes operational events and synthetic events. Since 3.8.5 six problem panels share one read of the problems (`prob.digest`). |
| `storage:system:read` | `dt.system.events`: usage, workflow and query execution events, platform adoption, and the usage of the app's own queries (Licensing → App consumption; since 3.8.5 also what the app read day by day and its heaviest queries, by the app's id). |
| `storage:buckets:read` | `dt.system.buckets`: retention, volume and access per bucket. |
| `storage:logs:read` | Log volume, levels and data quality. Every log read is scan-limited and sampled or kept to a short window; since 3.8.5 the share of logs with service context reads a 1:10 sample, and the heavier log reads can wait for a click in economy mode. |
| `storage:metrics:read` | Timeseries for hosts, services, Kubernetes and real users, the SLO indicators and the GenAI metrics of AI Observability; since 3.8.5 the log counts by level and entity (`dt.log.status_per_entity_count`), read first, before the logs themselves. |
| `storage:bizevents:read` | Business observability. |
| `storage:security.events:read` | Vulnerabilities and runtime risk. Without it the Security page shows an explicit no-permission state. |
| `storage:user.sessions:read` | Real user sessions. Without access the app shows an explicit gap. |

## App State — the PoC's configuration

| Scope | Why the app needs it |
| --- | --- |
| `state:app-states:read` | Read the shared PoC configuration (customer, scope, logos, plan, partner access, Coverage history and action plan). |
| `state:app-states:write` | Save the shared PoC configuration, so it is still there when the app is reopened. |
| `state:app-states:delete` | "New PoC": delete the shared configuration. |
| `state:user-app-states:read` | Read the user's own working figures (baseline, language, window and the other figures only the SE sees). Readable only by that user. |
| `state:user-app-states:write` | Save the user's own working figures. |
| `state:user-app-states:delete` | "New PoC": delete the user's own figures. |

## Documents — what the PoC Builder and the real proofs keep

| Scope | Why the app needs it |
| --- | --- |
| `document:documents:read` | Read the version of a document the app created, so "Update" replaces the same document instead of creating a copy; read back the SE's private real-proofs set; since 3.8.5 list the environment's dashboards, notebooks and launchpads for Platform adoption's "what the customer built" (owners counted, never named; the PoC's own documents apart; only what the signed-in person may read). |
| `document:documents:write` | Create and update the Builder's dashboards, investigation notebook and launchpad — only when the SE clicks and confirms; keep the SE's private real-proofs set (a JSON and a ZIP of screenshots); and, with the workflow actor's permissions, the weekly report notebook. |
| `document:documents:delete` | The end-of-PoC clean-up: remove the documents in the PoC's Register, only after the SE ticks them and confirms. |

## Building on the environment

| Scope | Why the app needs it |
| --- | --- |
| `slo:slos:read` | Read an SLO's current version before removing it (the platform's optimistic lock); since 3.8.5 list the environment's SLOs for Coverage → SRE and platform, read only. |
| `slo:slos:write` | Create the availability, performance and fleet SLOs the SE picks, and remove them in the clean-up. |
| `environment-api:synthetic:read` | List the environment's public synthetic locations, so the SE picks where the monitors run. |
| `environment-api:synthetic-monitors:write` | Create the Browser and HTTP monitors the SE confirms, and remove them in the clean-up. |
| `settings:objects:write` | Create and remove the PoC's anomaly detectors (`builtin:davis.anomaly-detectors`, run by the service user set in Settings → PoC plan; a `validateOnly` call asks the platform whether it accepts that actor before it is saved, and the PoC Builder can ask again) the OpenPipeline logs pipeline (`builtin:openpipeline.logs.pipelines`) and, since 3.8.3, the PoC's Site Reliability Guardians (`app:dynatrace.site.reliability.guardian:guardians`) — updated in place by "Update" since 3.8.4, and write the logs routing back with the PoC's route. |
| `settings:objects:read` | Read the OpenPipeline logs routing (`builtin:openpipeline.logs.routing`) — one settings object whose routes every pipeline shares — so only the PoC's route is added or removed; the existing anomaly detectors, to offer the service users already running them; and, since 3.8.5, the alerting profiles (`builtin:alerting.profile`) and problem notifications (`builtin:problem.notifications`) for Coverage → SRE and platform — names, counts and whether each is enabled, read only. |
| `iam:service-users:use` | Write the anomaly detectors with the service user set in Settings → PoC plan as their actor (`executionSettings.actor`); without it the settings service answers "User has no permission to use service users". Since 3.8.2. Since 3.8.3 it also lists, by name, the service users the signed-in person may use (`GET /platform/iam/v1/organizational-levels/environment/{environment}/service-users`), for Settings → PoC plan. |

Release 3.8.5 adds **no scope**: its new reads (ten more catalog queries, 138 in all, the customer's documents, the
SLOs, the alerting profiles and problem notifications) all use the scopes above. The optional read budget of a PoC is
stored inside the existing PoC plan; Spanish and the new Settings and PoC Builder layouts are text and presentation
only.

## What the app does not request

- **No `automation:*` scope.** The platform reserves workflow writing to Dynatrace's own apps. The PoC Builder builds
  the workflow and hands it to the Workflows app through its intent; the SE saves it there with their own
  permissions.
- **No scope to create service users.** The anomaly detectors run as a service user (the platform does not take a
  person's own account as a detector's actor); the app never creates one — the SE creates it in Account Management and
  the app only uses its id, with `iam:service-users:use` (since 3.8.2).
- **No scope for the SRE Agent.** Since 3.9.6 its workflow runs as the service user saved in Settings → Automation (the
  Workflows app's intent takes the actor), so the service user holds the permissions, not the app: the policy Settings
  shows covers the anomaly detectors (`davis:analyzers:execute`, `storage:buckets:read`, `storage:metrics:read`,
  `storage:entities:read`, `storage:smartscape:read`) and the SRE Agent (`storage:events:read` and `storage:logs:read`
  for the PoC triage, `ai:operator:execute` for the incident agent, `email:emails:send` for the e-mail). The service user
  does not need `iam:service-users:use` — that permission belongs to whoever picks a service user as an actor.
- **No scope for the token security agent.** Its workflow reads the access tokens and the credential vault (metadata
  only) with the permissions of whoever saves it in Workflows; the app itself reads no token (since 3.8.3).
- **No scope to read workflows.** Coverage → SRE and platform does not count the workflows that react to problems:
  the app declares no `automation:*` scope, so the panel says so instead of guessing.
- **No API token and no client secret.** Authentication is handled by AppEngine at runtime and by the `dt-app`
  session at deploy time.

## Workflow actions

The two workflow actions (`poc-triage`, `poc-weekly`) declare no scope of their own. They run with the **workflow
actor's** permissions and read only query-catalog entries, using the storage scopes above; the weekly action writes
its notebook with the actor's `document:documents:write`.

## Pulse Assessment (next release)

The Assessment stage carries Pulse Assessment's pages (`/pulse`, generated into `ui/app/pulse-assessment/`). Pulse
reads with its own queries, not the catalog, and needs every scope listed in its `kit.json`. Three are new to this
app:

| Scope | Why |
| --- | --- |
| `storage:spans:read` | Pulse's tracing criteria (service coverage, root-cause and trace-based checks) read spans. |
| `davis-copilot:conversations:execute` | Pulse's smart report and page reading call Dynatrace Assist. |
| `app-engine:apps:run` | Pulse reads the installed app names for its platform-adoption view. |

`tests/catalog.test.ts` checks both lists: every catalog scope and every Pulse scope is declared, and a storage scope
used by neither is still refused.

## Content security policy

One addition: `img-src blob:`, so the real-proofs thumbnails, editor and crop dialog can show the SE's own
screenshots from in-memory Blobs. Nothing is loaded from another origin.

## Changing the scopes

Adding or removing a scope is a manifest change: add it with a comment in `app.config.json`, document it here,
deploy a new version and accept it at install. Some scopes are reserved by the platform to Dynatrace's own apps and
are refused at install.
