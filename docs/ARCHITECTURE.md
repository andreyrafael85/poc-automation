# Architecture

> **App:** PoC Automation 3.0 · **id:** `my.poc.automation` · **platform:** Dynatrace AppEngine · **release:** 3.9.20
>
> The code is the source of truth. This document describes how the app is built and the rules it keeps.

## Contents

1. [Purpose and audience](#1-purpose-and-audience)
2. [Platform pieces and folders](#2-platform-pieces-and-folders)
3. [The menu: pages and routes](#3-the-menu-pages-and-routes)
4. [Access and roles](#4-access-and-roles)
5. [Data: the query catalog and provenance](#5-data-the-query-catalog-and-provenance)
6. [Persistence](#6-persistence)
7. [Visual engine, print and the visual harness](#7-visual-engine-print-and-the-visual-harness)
8. [The PoC Builder](#8-the-poc-builder)
9. [Workflow actions](#9-workflow-actions)
10. [Exports](#10-exports)
11. [Languages](#11-languages)
12. [Glossary](#12-glossary)

---

## 1. Purpose and audience

PoC Automation 3.0 runs **inside** the customer's Dynatrace environment and turns the real telemetry of a proof of
concept into a traceable, auditable story of value:

- **where the PoC stands** on the Autonomous Value Cycle and what to do next (Value cycle);
- **how the customer uses the platform**, judged once by the embedded **Pulse Assessment** (since 3.9.0 the one engine
  of analysis and discovery — [PULSE.md](PULSE.md));
- **what the platform discovered** (problems, root cause, security);
- **how the environment behaves** (services, infrastructure, Kubernetes, logs, automation, AI workloads);
- **what the impact and value were** (executive summary, value and ROI);
- **what to do next** (opportunities with the 30-60-90 action plan, licensing);
- and **what the PoC can build on the environment** with one click (the PoC Builder).

| Audience | What they do |
| --- | --- |
| **Sales Engineer (SE)** | Sets up the PoC (customer, scope, logos, success criteria), runs the demo, produces the reports and the Tech Wrapups, creates kits on the PoC Builder, sets the partner password and moves the PoC. The only one who sees the licensing estimates (since 3.9.5). |
| **Partner** | Works with the SE: the pages, the exports and, since 3.9.8, the PoC Builder — a partner creates what the PoC needs with their own permissions on the environment. Enters with the PoC password (or the master password) for a limited time. Keeps Licensing's sizing tabs; manages no access and does not move the PoC. |
| **Customer** | A read-only executive view (Overview, PoC timeline, Executive summary). Never sees licensing or consumption figures. |
| **Executive mode** | Not a role but a presentation switch: hides technical pages, Settings, the PoC Builder and all commercial data. |

What the app never does:

- creates anything on the environment on its own — every kit needs the click and the confirmation of whoever builds
  (the SE or a partner);
- writes a workflow — every workflow is built by the app and handed to the Workflows app, where a person saves it;
- judges the platform on its own — criteria, scores and verdicts come from Pulse Assessment;
- shows licensing figures outside Licensing, or to a customer (in the app or in an export);
- sums or counts a capped list;
- invents a number — absence is stated as absence, never as zero;
- runs DQL outside its catalog or concatenates an id into query text;
- keeps a partner password in clear or stores tenant credentials.

---

## 2. Platform pieces and folders

| Piece | What the app uses it for | Where |
| --- | --- | --- |
| **AppEngine** | Hosts the React UI and the two workflow-action functions | `app.config.json`, `ui/`, `actions/` |
| **React + Strato** | Every page, on Strato Design System components (Strato 3.19) | `ui/app/pages`, `ui/app/components`, `ui/app/engine` |
| **Grail / DQL** | Every data read, through the query catalog | `ui/app/queries/`, `ui/app/hooks/useCatalogQuery.ts` |
| **App State** | The shared PoC configuration and each user's private working figures | `ui/app/config/stateStore.ts`, `persistence.ts` |
| **Document service** | Dashboards, notebook and launchpad of the Builder; the set of screens added by hand; the weekly notebook; and, written by the workflows themselves, the problem-impact report (a dashboard and a PDF) and the first-day PDF | `features/dashboard`, `features/builder/pocDocuments.ts`, `features/wrapup/prints`, `features/weekly/weeklyNotebook.ts`, `features/builder/pocImpact.ts`, `pocFirstDay.ts` |
| **SLO API** | Create and remove the PoC's SLOs | `features/builder/pocAutomation.ts` |
| **Synthetic API** (Environment API v2) | List public locations; create and remove Browser and HTTP monitors | `features/builder/pocAutomation.ts` |
| **Settings 2.0** | The anomaly detectors (run by a service user), the OpenPipeline logs pipeline and its route in the logs routing | `features/builder/pocSettings.ts` |
| **Intents** | Hand a ready workflow to the Workflows app (with its actor, when a service user is saved), and optionally an anomaly detector (event filled in) to the Anomaly Detection app; a person saves them there | `pocAutomation.ts`, `pocSettings.ts` |
| **Workflow actions** | "PoC Automation · Triage" and "PoC Automation · Weekly", offered inside Workflows | `actions/*.action.ts`, `features/triage`, `features/weekly` |
| **Dynatrace Assist** | A workflow task that reads the summary and writes a short reading into the e-mail | `dynatrace.davis.workflow.actions:prompt-generative-ai` ("Prompt generative AI", since 3.9.19) |
| **The incident agent** | The platform's built-in agent, run as a workflow task by the SRE Agent and the problem-impact report | `dynatrace.davis.workflow.actions:run-agent` |
| **Pulse Assessment** | The embedded analysis engine: its own screens under `/pulse` and its latest reading, read by the Value cycle page | `ui/app/pulse-assessment/` (generated, never edited), [PULSE.md](PULSE.md) |
| **PoC Automation Lens** | A Chrome / Edge extension the SE Report hands out; it captures the environment's own screens in the user's browser | `scripts/deck-screen-auto/lens/`, `features/wrapup/screenauto/` |

```mermaid
flowchart LR
  subgraph Browser["Browser — UI served by AppEngine"]
    UI["React + Strato UI<br/>(ui/app)"]
    PULSE["Pulse Assessment kit<br/>(generated)"]
    LENS["PoC Automation Lens<br/>(browser extension)"]
  end
  subgraph AppEngine["AppEngine · my.poc.automation"]
    ACT1["Triage action"]
    ACT2["Weekly action"]
  end
  subgraph Platform["Platform services"]
    GRAIL[("Grail · DQL")]
    STATE[("App State · pvs.*")]
    DOCS[("Document service")]
    SLO[("SLO API")]
    SYN[("Synthetic API")]
    SET[("Settings 2.0")]
    WF["Workflows app"]
    AD["Anomaly Detection app"]
    AI["Dynatrace Assist"]
    MAIL["E-mail action"]
  end
  UI -- "useCatalogQuery" --> GRAIL
  PULSE -- "its own queries" --> GRAIL
  UI -- "latest reading" --> PULSE
  UI -- "capture plan / screens" --> LENS
  UI -- "stateStore" --> STATE
  UI -- "documents client" --> DOCS
  UI -- "builder's click" --> SLO
  UI -- "builder's click" --> SYN
  UI -- "builder's click" --> SET
  UI -- "intent (saved there)" --> WF
  UI -- "intent (saved there)" --> AD
  WF -- "problem trigger" --> ACT1
  WF -- "weekly schedule" --> ACT2
  ACT1 -- "catalog, actor's permissions" --> GRAIL
  ACT2 -- "catalog, actor's permissions" --> GRAIL
  ACT1 --> AI --> MAIL
  ACT2 --> AI
  ACT2 -- "weekly notebook" --> DOCS
```

| Folder | Content |
| --- | --- |
| `ui/app/App.tsx` | Shell: lazy routes, access gate, the setup guide, header, menu, footer, presentation mode |
| `ui/app/config/` | Navigation, access, the PoC context, persistence, assumptions, PoC transfer, app info |
| `ui/app/queries/` | The query catalog, parameterised templates, parameter rendering, Grail metadata |
| `ui/app/hooks/` | `useCatalogQuery` — the single door to Grail — and hooks built on it |
| `ui/app/models/` | Pure models: provenance, PoC plan, licensing, RCA, series, maps |
| `ui/app/engine/` | Visual engine: panels, figures, evidence styles, print styles, `engine/strato/`, `engine/chart/` |
| `ui/app/features/` | Features by domain: `builder`, `dashboard`, `triage`, `weekly`, `setup`, `wrapup`, `valueCycle` (the Autonomous Value Cycle framework and the guide of the Value cycle page, since 3.9.0), `prerequisites` (the guide shown on Bring your data), `assessment` (the older reading the SE Report and the Tech Wrapup still use, being retired — see [PULSE.md](PULSE.md)), `opportunities` (the 30-60-90 action plan), `consumption` (the app's own reads, economy mode), `operations` (SLOs, alerting, notifications), `wrapup` (the decks; `wrapup/screenauto` is the Tech Wrapup Auto tab, `wrapup/prints` the screens added by hand), `v7` (the Settings menu and the first-visit guide), `v8` (the side-menu layout of 3.8.6, styles still shared), `v9` (the pill menus and whole pages of the PoC Builder and Settings, since 3.8.7), `timeline` (the road of the PoC, since 3.8.6), `licensing`, `cockpit`, `rca`, `logs`… |
| `ui/app/pages/` | One page per route |
| `ui/app/pulse-assessment/` | Pulse Assessment 3.0.26, a **generated copy** (`kit.json` records its version and scopes); never edited here, excluded from lint, re-exported from the Pulse repository |
| `ui/app/i18n/` | The typed en / pt-BR / es dictionary, in fragments (`i18n/es/` holds the Spanish of the fragments written before 3.8.5) |
| `ui/app/tests/` | Vitest + Testing Library |
| `actions/` | The two workflow actions and their forms (widgets) |
| `scripts/` | Release, gates, deploy, the visual harness, the catalog generator, the brand pack (`brand:status`, `brand:install`, `brand:strip`), the master-password verifier (`master-verifier.mjs`) and `deck-screen-auto/` (the Lens, its packer and its self-tests) |

Execution principles:

- **Nothing is preloaded.** Every page is a lazily loaded chunk and every query lives inside a page.
- **One error boundary per route.** A failing page shows a recovery card; header, menu and footer keep working.
- **Unknown routes** show a "not found" page (an unknown `/pulse/…` address opens Pulse's Overall score). **Old
  addresses** stay valid (`/assessment` → `/coverage`, `/adoption` → `/pulse/summary`, `/wrapup`, `/wrapup/prints` and
  `/wrapup/screen-auto` open the SE Report's tabs, `/settings?tab=dashboards` opens the PoC Builder, `/roadmap` opens
  the 30-60-90 action plan on Opportunities).
- **The SE and the partner open the app on Settings**, where the PoC is registered; a customer and executive mode open
  on the Overview.

---

## 3. The menu: pages and routes

Since 3.9.1 the menu groups the pages by the **Autonomous Value Cycle** (`STORY_STAGES` in
`ui/app/config/navigation.ts`): two groups to run the PoC (Preparation, Follow-up), the six stages of the cycle with
their codes (00 Foundation to 05 Prevention), the two tracks that run across it, the result and the next steps. A
stage with one page keeps its name in the menu ("04 · Action · Automation"), and the page crumb reads the same. No
pager closes the pages: the menu and each page's own way back lead on.

| Group | Page | Route | Purpose |
| --- | --- | --- | --- |
| Preparation | Settings | `/settings` | Pill menus on top: an overview of the five steps as cards and a Tools page, each step a page with "Save and go to <next step>". Five steps (customer, plan, automation — with the service user that runs the anomaly detectors and the SRE Agent —, value and commercial, partner and access) and three tools (assumptions, the read budget, move or start a PoC); the old `?tab=…` addresses still open their step |
| | Bring your data | `/data` | For an environment that receives nothing yet: one button opens the platform's own onboarding in the Hub, and the prerequisites guide for the customer lives here (it left Settings in 3.9.x) |
| | PoC Builder | `/builder` | What the PoC created on the environment and what else to create |
| Follow-up | Overview | `/` | The environment and the PoC on one screen: the flow from the user to the cloud, change since Day 0, problem arrivals |
| | PoC timeline | `/timeline` | The road of the PoC (at most ten milestones it really had, from the kick-off to the planned end), daily signals, success criteria |
| | Value cycle | `/coverage` | Where the PoC is on the Autonomous Value Cycle, the next steps and the framework stage by stage; prints as the PoC's action plan |
| 00 Foundation | Capabilities | `/pulse` | Pulse Assessment: each capability of the platform, criterion by criterion |
| | Overall score | `/pulse/summary` | Pulse's overall reading, what needs attention and the platform's adoption |
| | Evolution | `/pulse/compare` | Pulse's readings over time |
| 01 Context | Infrastructure | `/infrastructure` | The estate and its saturation, a capacity map per host, the depth map and, under Host inventory, the OneAgent versions, coverage by host group and cloud and the single-point-of-failure candidates |
| | Kubernetes | `/kubernetes` | Clusters, workloads, restarts, pressure |
| | Cloud | `/cloud` | Which clouds and how deep |
| | Topology | `/topology` | Who calls whom and the layer map |
| | Technologies | `/technologies` | Technologies and versions actually running |
| | Services & tracing | `/services` | Health, quadrants, trend, ranking |
| | Logs & data quality | `/logs` | Volume, levels, retention per bucket, a console of recent errors with counts |
| 02 Cause | Dynatrace Intelligence | `/problems` | Problems, recurrence, status rows by category, the problem console |
| | AIOps & RCA | `/rca` | From the noisiest incident to its cause: propagation, investigation, affected entities, history |
| 03 Impact | Digital experience | `/experience` | Real users: the experience funnel, Core Web Vitals, audience |
| | Business events | `/business` | Business observability |
| 04 Action | Automation | `/automation` | What is automated and whether it is reliable; the SLOs, alerting profiles and problem notifications of the environment |
| 05 Prevention | Opportunities | `/opportunities` | Next capabilities to enable, and the **30-60-90 action plan** (a tab) |
| Tracks | AI Observability | `/ai-observability` | GenAI tokens in and out, models, services and calls (tokens only), with a link to the platform's AI Observability app |
| | Security | `/security` | Vulnerabilities reachable at runtime and where they run |
| Result | Executive summary | `/executive` | The verdict for sponsors: Day 0 against today, MTTR |
| | Value & ROI | `/value` | Measured and projected value from visible assumptions |
| | SE Report | `/report` | Five tabs: General report, First day, Tech Wrapup Auto, Tech Wrapup App, Tech Wrapup Manual ([Exports](#10-exports)) |
| Next steps | Licensing | `/licensing` | Sizing for the SE and partners; the licensing estimates and App consumption (what the app read on the environment, its heaviest queries, economy mode) for Dynatrace SEs only |
| | Consumption and events | `/consumption` | How use is spread across capabilities (SE and partner only) |
| | Competitor overlap | `/competitor` | Other monitoring tools running in the environment (SE and partner only) |

What left the menu in 3.9.x: **Platform adoption** as a page of the app (`/adoption` opens Pulse's Overall score, which
carries the adoption reading), and the Coverage page's tabs — its "What is mapped" inventory lives on the Overview and
Infrastructure, its SRE and platform panels on Automation, and its judgements in Pulse.

### The Autonomous Value Cycle

The cycle is a **Foundation** and five stages that feed each other — **Context, Cause, Impact, Action, Prevention** —
with three tracks across every stage (AI Observability, runtime security, and MCP with dtctl). The
framework is data (`ui/app/features/valueCycle/framework.ts`): for each stage its objective, prerequisites, exit
criterion and what the customer's team takes over, and the steps to take "in Dynatrace" and with services.

The **Value cycle** page (`pages/Assessment.tsx`, `features/valueCycle/ValueCycleGuide.tsx`, `guide.ts`,
`useGuide.ts`) says where the PoC is and what comes next. Each step states how it is proven, and only then counts:

- by a **Pulse Assessment criterion** — the latest reading, nothing is run again;
- by **what the PoC already knows** — its plan and what the PoC Builder created (dashboards, SLOs, monitors,
  detectors, the pipeline);
- or **declared** by the SE or the partner, for what no API can prove (a workshop, a validation, an approval).

A step links to the page of the app that shows its evidence and to the PoC Builder kit that carries it out; each
PoC Builder card names the stage its kit serves. An **autonomy ladder** (Observe → Explain → Prioritise → Propose →
Act) keeps the target agreed with the customer (`autonomyTarget` in the PoC plan). A customer, and executive mode, see
the value, not the internal steps. The page prints as the **PoC's action plan**, with the customer's and the
partner's logos on the cover.

The Tech Wrapup App and the General report still read the earlier model (`features/assessment/`: value events, the
coverage section and the "Value cycle" capture); [PULSE.md](PULSE.md) lists it among the overlaps being retired.

### The 30-60-90 action plan

A tab of Opportunities (`ui/app/features/opportunities/ActionPlan.tsx`): the same live insights as the
opportunities list, placed into three horizons — 30, 60 and 90 days — by effort and dependency. An item appears only
when the environment produced a signal for it; owners are named by role, never by person.

Who sees what:

| Set | Routes | Effect |
| --- | --- | --- |
| `EXECUTIVE_HIDDEN_ROUTES` | `/builder`, `/settings`, `/data`, `/competitor` and the technical pages | Leave the menu in executive mode (the whole Preparation group disappears) |
| `SE_ONLY_ROUTES` | `/licensing`, `/consumption`, `/competitor` | Commercial material: SE and partner only, outside executive mode; blocked even by URL |
| `RESTRICTED_ROUTES` | `/`, `/executive`, `/timeline` | What a customer without access can open; everything else asks for the partner password |

---

## 4. Access and roles

Files: `ui/app/config/access.ts` (pure rules), `ui/app/config/AccessContext.tsx` (state),
`ui/app/components/AccessGate.tsx` (the partner's entry screen).

| Level | How it is decided | `canWork` | `canBuild` | `canManageAccess` | `commercialVisible` | `pricesVisible` |
| --- | --- | --- | --- | --- | --- | --- |
| `se` | The session e-mail given by the platform belongs to the Dynatrace corporate domain (never typed) | yes | yes | yes | yes, outside executive mode | yes, outside executive mode |
| `partner` | Another user who entered the PoC password (or the master password) and is within its validity | yes | yes | no | yes, outside executive mode | no |
| `customer` | Everyone else | no | no | no | never | never |

- **Who builds** (`canBuild`, since 3.9.8). The SE and the partner create on the PoC Builder — the kits, the workflows
  handed to Workflows, the service user of the detectors, the clean-up — each with **their own permissions on the
  environment**. Setting the partner password and its validity, the list of admitted partners and "Move this PoC" stay
  with the SE (`canManageAccess`).
- **The partner password.** No built-in password: a PoC without one admits no partner until the SE sets it in
  Settings → Partner access. Only a **PBKDF2-SHA256** verifier is kept (random 16-byte salt, 32-byte output),
  compared in constant time. Changing the password invalidates every partner who entered with the old one.
  Validity: 5 to 90 days. Wrong attempts are throttled (30 s, 120 s, 600 s). It is a **presentation gate**, not data
  security: what anyone can query is still decided by their IAM permissions on the environment.
- **The master password.** For partners who install the app on their own environment, where no SE has set a PoC
  password. Since 3.9.5 the app carries it: `ui/app/config/access.ts` holds only its **PBKDF2-SHA256 verifier**
  (`MASTER_VERIFIER`, a random salt, 600,000 rounds) — never the password — so a standard deploy lets registered
  partners in. `node scripts/master-verifier.mjs set` rotates it (the password comes from an environment variable or a
  hidden prompt), `verify` says whether a typed password is the one in the code, and the gates fail on a source or a
  build without a verifier (`check-src`, `check-dist`).
- **The setup guide** (`ui/app/features/setup/`). Eight readiness steps for whoever builds (a dashboard created on the
  PoC Builder and the service user of Settings → Automation among them); until five sevenths of them are saved (six of
  eight), the SE and the
  partner see the guide instead of the pages and the menu stays hidden — Settings and the PoC Builder stay open.
  Customers and executive mode never see it.
- **Commercial data and executive mode.** Commercial pages are native to the SE and the partner
  (`commercialVisible`); since 3.9.5 the licensing estimates, the app-consumption tab and the SE profile of the report
  are for Dynatrace SEs only (`pricesVisible`), and a partner keeps Licensing's sizing tabs. `CommercialScope` reduces
  both for the whole tree when executive mode is on, so pages, menu, `SeOnly` blocks and the export profile all follow.
  Licensing figures appear only in Licensing.

---

## 5. Data: the query catalog and provenance

### The catalog

Every read of the app's own pages from Grail is a catalog entry: **132 queries**, 106 fixed in
`ui/app/queries/catalog.ts` and 26
parameterised in `ui/app/queries/catalogTemplates.ts`, in 15 domains. The readable register,
[QUERY-CATALOG.md](QUERY-CATALOG.md), is generated by `npm run docs:catalog`. The one exception is the embedded Pulse
Assessment, which reads with its own queries inside the generated kit ([PULSE.md](PULSE.md)); the app reads Pulse only
through the kit's two entries (its screens and its latest reading), and a boundary test keeps it so.

| Field | Meaning |
| --- | --- |
| `id` | A stable identifier, cited by every number shown |
| `purpose` | The decision the query supports (translated as `catalog.purpose.<id>`) |
| `dql` | The DQL text, with no time window and no interpolation — or a template with `{{name}}` |
| `params` | Typed parameters of a template (`eventId`, `entityId`, `entityIdList`) |
| `requiredScope` | The scope it needs; drives the "no permission" state |
| `timeframe` | Global (follows the selector), fixed relative, anchored to the PoC, or set by the caller with a maximum |
| `guards` | Limits sent as **request fields**: `scanLimitGbytes`, `maxResultRecords`, `fetchTimeoutSeconds` |
| `validation` | The record of a real run: date, duration, bytes scanned, rows, outcome, notes |

**Parameters are never concatenated.** A query that needs an id is a template; each value is checked by a strict
validator (`queries/params.ts`), quoted as a DQL literal and only then substituted. A refused value produces no
query.

### `useCatalogQuery` — the single door to Grail

```mermaid
sequenceDiagram
  participant P as Page
  participant H as useCatalogQuery
  participant R as params.ts
  participant D as useDql (SDK)
  participant G as Grail
  P->>H: useCatalogQuery(id, scope, options)
  H->>H: resolve the time window
  H->>R: render the template with validated values
  alt value refused
    R-->>H: refusal
    H-->>P: outcome = refused (nothing sent)
  else ok
    H->>D: query + timeframe + guards
    D->>G: execute
    G-->>D: records + metadata (bytes, truncation, sampling)
    H-->>P: records, outcome, provenance, evidence, quality
  end
```

The hook memoises the request, sends the scan guards as request fields, and **classifies** the result:
`loading`, `ok`, `empty`, `no-permission`, `scan-limit`, `error`, `refused`, since 3.8.5 `deferred` and since 3.9.17
`unavailable` — a missing scope is never shown as "no data". A test fails if `useDql` is imported anywhere else. The workflow actions, which run
outside React, read the same catalog through the query execution client with each entry's guards.

**Economy mode and the problem digest (since 3.8.5).** Two branches inside `useCatalogQuery`, so no page changes how
it reads:

- *Economy.* An entry may carry `economy: 'on-demand'` (`log.errors.grouped`, `biz.events.total`, `rum.sessions`,
  `log.quality`, `log.quality.service` — since 3.9.0 the records with a service are read in full, never sampled, so
  the count is exact). When the scope says economy (from Settings, or forced once the PoC's optional
  read budget is used), such a read does not run: the outcome is `deferred`, the records are empty and "Read now" runs
  it (`features/consumption/economy.ts`); `QueryStateBoundary` draws the deferred state.
- *Digest.* Six problem entries (`prob.summary`, `prob.timeline`, `prob.exposure`, `prob.exposure.rca`,
  `prob.recurrent.total`, `prob.topentities.total`) are answered from one shared read, `prob.digest` (the problems of
  the last 7 days, one row per problem record, duplicates out), derived exactly in `queries/digest.ts` — the same
  filters, groups and order; counts, sums, averages and maxima only (`prob.mttx`, a percentile, keeps its own read).
  When the digest stops at its scan ceiling, is truncated or fails, each entry reads its own DQL as before.
- *Metrics first.* `hooks/useMetricFirst.ts` (`useLogQuality`, `useRcaLogs`) reads the log-count metric entries
  (`log.quality.metric`, `rca.logs.metric`) and falls back to `log.quality` / `rca.logs` when the metric does not
  answer on the environment.

**The environment's profile (since 3.9.20).** Before the first page, `features/entityModel/EntityModelProbe.tsx` reads
at 0 B which entity model the environment has — the classic host table (`env.entity.model`), the host series by the
classic and the Smartscape dimension (`env.entity.dims`), the same series named through `entityName()`
(`env.entity.names`), and Smartscape (`env.smartscape`) only when a switch is on the table — and whether DPS usage was
recorded in the last 30 days (`env.billing.dps`). A read written for the classic model runs its Smartscape twin only on
positive evidence (`decideEntityModel` in `queries/entityModel.ts`); classic stays wherever it answers, and past 8 s a
check still running never holds the pages up. The licence itself is never read. A read the environment does not include
at all (an entitlement it lacks, as spans without Traces on Grail) is `unavailable` with its own words. Settings →
overview shows the profile ("This environment"); the workflow actions run the same rule.

What the app itself read on the environment comes from the platform's record of its query executions
(`app.query.daily`, `app.query.top`, by the app's id) and is shown in GiB on Licensing → App consumption.
On screen a table or chart footer reads the window and the rows; the query id is its tooltip and the DQL one click
away in "View query" (since 3.9.3).

### Provenance

`ui/app/models/provenance.ts` defines `Fact<T>`: value, unit, evidence class, confidence and an `EvidenceRef` with
the query id, source, window and read time.

| Class | Meaning |
| --- | --- |
| `observed` | Measured by the platform and read from Grail as is |
| `derived` | Deterministic arithmetic over observed values |
| `partial` | A lower bound: the read hit its ceiling or the list hit its limit ("≥ N") |
| `platform-estimate` | A count the platform itself reports as an estimate |
| `projection` | Computed from visible, editable assumptions |
| `recommendation` / `hypothesis` | A suggested action / a plausible reading to validate |
| `not-configured` / `no-telemetry` / `no-permission` / `loading` / `failed` | Absence states, each stated as such |

Absence is `unavailable(...)`, never `?? 0`. Provenance is drawn in neutral styles (never a health colour), and the
provenance badge opens the exact DQL.

- **Assumptions.** `ui/app/config/assumptions.ts` holds every number the app chose (thresholds, review lines,
  defaults), each with its origin (platform, industry or convention) and audience; Settings → Assumptions
  lists them.
- **Capped lists.** A list with `| limit` or `maxResultRecords` shows "top N"; totals come from an aggregate
  companion query registered in `tests/catalogCaps.test.ts`.
- **The app's own consumption.** A session meter adds up the bytes each Grail answer reports; a pre-flight projects
  what one full visit reads on this environment; Licensing → App consumption shows it, in GiB, for Dynatrace SEs.
- **Percentages are cut, never rounded up** (`utils/truncPct.ts`, since 3.9.2): a share above 0 and under 1 keeps a
  decimal, so a small share never reads 0 %.

---

## 6. Persistence

App State is stored per app id, in two scopes: `app` (read by every user of the app) and `user` (private). The single
door is `ui/app/config/stateStore.ts`, which turns every outcome into a value (`found`, `missing`, `forbidden`,
`failed`, `too-large`). The keys keep the historic `pvs` prefix:

| Key | Scope | Content |
| --- | --- | --- |
| `pvs.shared.v1` | app | The PoC: customer, engagement, scope, logos, partner, the customer's main web address, pillars and the **PoC plan** (no commercial data) |
| `pvs.private.v1` | user | The SE's working figures: manual baseline, language, window, Tech Wrapup choices and the other figures only the SE sees |
| `pvs.access.v1` | app | The partner-password verifier, validity and admitted partners |
| `pvs.assessment.history.v1` | app | Readings kept by the earlier Coverage page (up to 12). No page writes it since 3.9.x; it still travels with "Export this PoC" and is removed by "New PoC" |
| `pvs.assessment.plan.v1` | app | The action plan agreed on the earlier Coverage page, by finding. Same status |

Every stored document is parsed as untrusted input, field by field; a value that no longer makes sense falls back to
an empty default. **The PoC plan** (`models/pocPlan.ts`) keeps the PoC's dates, up to 12 success criteria and a
reference to everything the Builder created (dashboards, notebook, launchpad, SLOs, monitors, detectors, guardians,
pipeline) — the basis of the Register and the clean-up —, the service user saved in Settings → Automation, the
optional read budget and the autonomy target.

**Moving a PoC.** Settings → "Export this PoC" writes a file (format 2, the historic `poc-value-studio.poc` format
name) with the shared configuration, the SE's private figures and, when present, the earlier Coverage history and
plan; "Import a PoC"
passes each part through the same parsers. The partner password, the partner list and any data read from the
environment never travel.

---

## 7. Visual engine, print and the visual harness

- **The engine** (`ui/app/engine/`): panels, stacks and page canvas; `Figure`, `KpiTile` and `FactTile`, which
  require a `Fact`; evidence styles; shared print rules (`printStyles.ts`); the app's own charts where Strato has no
  equivalent (`engine/chart/`); `v6.css` (the dark surfaces from Strato tokens, the side menu, number cards, maps
  and consoles — tokens only, font weight ≤ 600, text ≥ 12 px) and `spectrum.css`, the only sheet allowed to
  decorate.
- **Strato charts** (`ui/app/engine/strato/`): pages never import `@dynatrace/strato-components/charts` directly.
  `StratoKpi` (on `SingleValue`), `StratoTimeseries`, `StratoDonut`, `StratoBars` / `StratoTopList`, `StratoGauge`,
  `StratoMeter`, `StratoSplit`, `StratoArc` and `StratoGoal`, with `StratoModeProvider` (`screen` / `capture` /
  `print`), `WhenSized` (a chart draws only when its block has a width) and `usePrintWidth`. Printed pages show
  every reading as the app's own text, because a canvas sizes its text from a screen measure that paper loses.
- **On screen:** a header with the customer chip (the customer's logo, since 3.9.5), the access chip (signing in
  and out), executive-mode switch, time window, language and refresh; the Help menu holds "What's new" and, since
  3.9.5, **Presentation mode**, which walks the page's panels one at a time. A long explanatory note shows its first
  sentence and keeps the rest behind an information mark (`components/Explain.tsx`); on paper it prints whole.
  Accessibility:
  a skip link, focus moved to the content on route change, WCAG 2.5.8 target sizes.
- **The visual harness** (`scripts/visual/`): a production build served with mocks of the platform SDKs and the
  `rich` and `sparse` fixtures — no tenant is read. `capture.mjs` walks the routes on desktop, tablet and phone,
  light and dark, en, pt-BR and es, and checks contrast, keyboard, touch targets, duplicate ids, the console, layout fit
  and accessibility; `--exports` renders and checks the PDFs and the decks; `--states` runs interaction states.

---

## 8. The PoC Builder

Route `/builder`, in the Preparation group. Page `ui/app/pages/PocBuilder.tsx`; logic in `ui/app/features/builder/`
and `ui/app/features/dashboard/`.

**Principles.** Nothing is created automatically: each kit writes only after the click and the confirmation of
whoever builds, and shows what was created or why not. The SE and, since 3.9.8, the partner build (`canBuild`), each
with their own permissions on the environment; never in executive mode. Everything the app creates enters the
**Register** and can leave through the **clean-up**. Every name, title and prompt follows the language of the screen.
The customer's logo is redrawn at most 320 × 120 px in the top-left corner of each dashboard, notebook and launchpad.

**The page.** A row of pill menus (`features/v9/`): an Overview — six figures from the PoC plan and the next steps —
and the **nine Dynatrace features**, each with its Strato icon and its count: Dashboards, Notebooks and launchpad,
SLOs, Workflows, Synthetic, Anomaly detection, Site Reliability Guardian, OpenPipeline, Inventory and clean-up. Each
feature is a page with its kits as cards or a list, a search and a state filter. Since 3.9.5 a kit opens in a **large
window over its feature page** (`KitModal`): the header, the form and "About this kit" (what it creates, what it
reads, what has to be ready) side by side, with "Previous kit" / "Next kit" at its foot; the address keeps it
(`?kit=<feature>&item=<kit>`), so a reload opens the same window, and on a phone it takes the full screen. What is
read once folds away (`KitFold.tsx`), so a kit fits its window. Under Dashboards a **starter pack** (Environment health
and SLOs, Operations and reliability, AIOps command center, Cloud — one confirmation, only those missing); a
first-visit guide (`features/v7/PartnerTour.tsx`, per viewer, in browser storage); the inventory shows the clean-up
first. Settings (`pages/Settings.tsx`, `features/v7/SettingsRail.tsx`) uses the same pill menus for its five steps and
three tools.

| Feature | Kit | What it creates | API |
| --- | --- | --- | --- |
| **Dashboards** | Dashboard cards | 10 Smart Dashboards, on dashboard content version 22 since 3.9.5 ("Update" replaces the same document) | Document service |
| **Notebooks and launchpad** | `PocDocumentKit` | The "PoC investigation" notebook and the "PoC launchpad" | Document service |
| **SLOs** | `SloKit` | Availability and performance SLOs per service and fleet SLOs | SLO API |
| **Workflows** | Seven kits: `WorkflowKit` (problem triage), `SreAgentKit`, `ImpactKit` (daily problem-impact report), `FirstDayKit` (first day of the PoC), `WeeklyKit`, `CapacityKit`, `TokenKit` | Workflows built by the app and handed to the Workflows app (or downloaded as `.json`); never written by the app | Workflows intent |
| **Synthetic** | `MonitorKit` | Browser and HTTP monitors of the customer's addresses | Synthetic API |
| **Anomaly detection** | `AnomalyKit` | Detectors on the golden signals, run by the service user set in Settings → Automation — checked with the platform when the kit opens, a "Ready" badge enabling the creation (or opened in the Anomaly Detection app) | Settings 2.0 (and the Anomaly Detection intent) |
| **Site Reliability Guardian** | `GuardianKit` | Five Site Reliability Guardians (the PoC's SLOs, infrastructure, services, applications, security) and a daily validation workflow handed to Workflows | Settings 2.0 (`app:dynatrace.site.reliability.guardian:guardians`) and the Workflows intent |
| **OpenPipeline** | `OpenPipelineKit` | A logs pipeline, its route, and a check | Settings 2.0 |
| **Inventory and clean-up** | inventory + `CleanupPanel` | — | per type |

**The dashboards** (`features/dashboard/blueprints.ts`): Environment health and SLOs (the platform's SLO tiles for
the SLOs the Builder created), Operations and reliability, Infrastructure and cloud, Digital experience and business,
Runtime security, Logs and data quality (record reads sampled 1:100 and labelled), Kubernetes and containers,
Databases and dependencies, and, since 3.8.5, the AIOps command center (the pulse of problems, what is open now,
behaviour, noise and impact — one record per problem, duplicates out, over the dashboard's own window) and, since 3.8.6,
Cloud — integrations and health (whatever of AWS, Azure and Google Cloud is connected, its managed services and their
health signals, read one by one so a cloud or service not connected drops out; metrics and entities only), in place of
Capacity and efficiency (a PoC that created it keeps it in the register, the launchpad and the clean-up —
`RETIRED_SPECIALTY_IDS`). Each tile reads a catalog entry or a query of `VALIDATED_DQL`, each with its validation
record; the section banners use Strato colour tokens, or, since 3.8.1, the customer's brand colour chosen in Settings
(which offers navy and green too; since 3.9.5 "No colour (Dynatrace default)" is the first swatch and every new PoC's
tone). Since 3.9.5 the dashboards are written in **content version 22** (`DASHBOARD_VERSION`): section banners as
coloured Markdown (no query), figures with status colour and icon rules on the app's review lines, threshold lines and
bands on charts, cell colours on tables, donut totals and declared units; a lone honeycomb opens its section across
the page and pairs sit side by side.

**The notebook** follows the order an engineer investigates (status, traffic, latency, errors, saturation,
problems, logs, Kubernetes, security); the app runs each section once on create or update, with the user's own
permissions, so it opens with its charts drawn. **The launchpad** lists the PoC's documents and the app's pages.

**SLOs.** The 8 busiest services are offered, 3 ticked. Availability (target 99 %, warning 99.5 %) and performance
(minutes with mean response time ≤ 1 s; target 95 %, warning 98 %) per service; fleet SLOs for host CPU ≤ 80 %, host
memory ≤ 85 % and Kubernetes workloads without restarts. Removal uses the optimistic lock.

**Workflows.** The platform reserves `automation:workflows:write` to its own apps, so the app builds the whole
workflow and hands it to the Workflows app through the "Create a new workflow" intent (or as a `.json` to import);
a person reviews and saves it there. The intent also takes the workflow's **actor**: since 3.9.6 the SRE Agent — and
the reports below — carry the service user saved in Settings → Automation when there is one, and otherwise run as
whoever saves them.

| Workflow | Trigger | Tasks |
| --- | --- | --- |
| Triage | A Dynatrace Intelligence problem with analysis ready, every category; the trigger is on, so saving turns it on | `poc_triage` → `dynatrace_assist` → `notify_team` |
| SRE Agent (since 3.9.5) | A Dynatrace Intelligence problem, analysed; the trigger is on | `annotate_start` → `poc_triage` → `run_agent` → `annotate_result` or `annotate_failure` → `notify_team` (optional) |
| Daily problem-impact report (since 3.9.8) | Cron `0 8 * * *`, on | `select_problems` → `analyze` (the incident agent, once per top group) → `build_report` → `send_report` |
| First day of the PoC (since 3.9.9) | Cron `0 8 * * *`, **turned off** — run it with Run at the end of the first day | `first_day_report` → `send_report` |
| Weekly summary | Cron `0 9 * * 1` in the SE's time zone | `poc_weekly` → `weekly_assist` → `notify_team` |
| Predictive capacity (four: host disk, host memory, host CPU, Kubernetes memory against its limit) | Cron `0 7 * * *` (daily) | `forecast_capacity` → `capacity_assist` → `notify_team` and `raise_event` |
| Token security agent | Cron `30 7 * * *` (daily) | `token_audit` → `token_assist` → `notify_team`, only when there is a finding |
| Guardian validation | Cron `0 8 * * *` (daily, over the last 24 hours) | one platform validation task per guardian created |

**The SRE Agent** (`SreAgentKit.tsx`, `buildSreAgentWorkflow` in `pocAutomation.ts`, since 3.9.5). On every analysed
problem the workflow writes a "started" annotation on the problem, runs the app's triage action, then the platform's
built-in incident agent (`dynatrace.davis.workflow.actions:run-agent`, the prompt in the screen's language with the
triage summary) and writes the agent's analysis on the problem — or a note that there was none; an optional e-mail
follows both annotations in any state, and every read of another task's result has a fallback, so a failed or blank
answer never ends the run in error (3.9.6). The kit says who the workflow runs as and links to Settings → Automation,
which shows the policy that service user needs.

**The daily problem-impact report** (`pocImpact.ts`, `impactPdf.ts`, `ImpactKit.tsx`, since 3.9.8). Every day the
problems that began in the last 24 hours are read (one record per problem, duplicates out), grouped by kind and
entity and ranked (users first, then the widest and most recurrent); the incident agent analyses the top five groups;
then one JavaScript task writes the report as a **PDF** — with a small PDF writer of its own, since the runtime has
none — kept as one document of type `pdf`, keeps a "Problem impact report" dashboard on the PoC Builder's look (the
customer's colour and logo, fixed when the workflow is saved) and writes a short e-mail with both links. Dynatrace's
e-mail action takes no attachment, so the e-mail carries links. Both documents are found by name and rewritten on
each run; an answer of the agent is matched to its group by the problem id it echoes; a percentage is shown only over
a base of ten or more; on a quiet day the agent, the report and the e-mail are skipped. The PDF carries the Dynatrace
logo only.

**The first day of the PoC** (`pocFirstDay.ts`, `FirstDayKit.tsx`, since 3.9.9). One JavaScript task reads the last
24 whole hours — the entities and technologies discovered, the requests hour by hour, the busiest services, what
Dynatrace Intelligence detected, real users, logs, cloud hosts and open vulnerabilities — by the catalog's own query
text plus a few reads of its own for the hourly shape, and writes them as a PDF with charts (the same writer; one
document of type `pdf`, rewritten on each run); a second task e-mails the figures with the PDF's link. The report also
says **where the problems concentrate** (the five entities named by the most problems) and which had the **widest
reach among users**, and counts the relations Smartscape mapped and the events evaluated. A read that does not answer
leaves its part out; nothing is estimated; a share is cut, never rounded up. Since 3.9.10 the report reads only the
environment's own figures (the optional Pulse pages of 3.9.9 left) and the workflow runs as the service user saved in
Settings; the kit says where its security part comes from (Runtime Vulnerability Analytics). "What this PoC prepared" (dates, criteria, what
the Register holds) is fixed when the workflow is saved. Past the first days the report titles itself by its 24 hours
rather than as the first day.

**Predictive capacity** (`features/builder/pocCapacity.ts`, `CapacityKit.tsx`, since 3.8.2). Each workflow runs a
JavaScript task that asks Dynatrace Intelligence's forecast analyzer (`dt.statistics.GenericForecastAnalyzer`, through
`@dynatrace-sdk/client-davis-analyzers`) for the fullest series seven or fourteen days ahead, reading metrics only, and
acts only when the forecast reaches the line the SE set on the kit: an e-mail with Dynatrace Assist's reading and,
since 3.8.3 always, a predictive resource-contention event — titled and described for the customer — for each series
over the line now or crossing it. The forecast runs as the workflow's actor — no scope of this app is involved.

**The token security agent** (`features/builder/pocTokens.ts`, `TokenKit.tsx`, since 3.8.3). A JavaScript task reads,
with the permissions of whoever saves the workflow, the environment's access tokens (API tokens, personal access
tokens, ActiveGate tokens) and its credential vault — the APIs return metadata only, never a secret. Each enabled
token gets its findings (no expiry, expiring within 14 days, unused for 30 days, never used, high-privilege scopes) and
one recommendation: disable (never used, or unused for 90 days), set an expiry and rotate, or review. Only when there
is a finding does it send an e-mail (private by default: it names tokens and their owners) with a table, Dynatrace
Assist's reading and, as steps, the account-level checks an environment workflow cannot reach (OAuth clients, platform
tokens, administrator roles). It never changes anything.

**Site Reliability Guardians** (`features/builder/pocGuardians.ts`, `GuardianKit.tsx`, since 3.8.3). Five guardians,
each a settings object of the Site Reliability Guardian app: the PoC's SLOs (each SLO's own indicator as a DQL
objective — the guardian's SLO reference takes only classic SLO metric keys), infrastructure performance, services,
applications and security (the last 2 hours of vulnerability reports). Each objective has a comparison, a failing line
and a warning. Created on the builder's click after a confirmation (`settings:objects:write`), kept in the Register and
removed by the clean-up. The validation workflow runs the platform's validation action for each guardian every day;
the results stay in the Site Reliability Guardian app. Since 3.8.4 the infrastructure guardian reads the mean over every
host (CPU, memory, disk), "Update" rewrites a guardian already created in place (`PUT …/settings/objects/{id}`, keeping
its validation history), and the tab notes that the Site Reliability Guardian app's own "Automate" creates a different
workflow, started by a deployment event (`guardian.validation.triggered`), which has no timeframe when run on demand.

Not written by the app, workflows are in neither the Register nor the clean-up — remove them in Workflows. The same
holds for what a workflow writes on each run (the weekly notebook, the problem-impact dashboard, the reports' PDFs).

**Synthetic monitors.** The main address comes from Settings (only `https`); others can be typed, up to 10 per PoC.
A **Browser monitor** runs a real browser (a navigate step; load times, Core Web Vitals, a screenshot on failure); an
**HTTP monitor** is a GET with the default status check. A public location and a frequency are chosen; the
confirmation says each run is synthetic consumption.

**OpenPipeline: logs without a level.** Records without a level never count as errors, so they escape alerts and
log metrics.

```mermaid
flowchart TD
  A["Preview: share of records without a level<br/>(1:100, 30 min)"] --> B["SE creates the pipeline"]
  B --> C["Sources without a level (1:100, 30 min, up to 12)"]
  C --> D["SE ticks sources and confirms"]
  D --> E["Route at the top of the logs routing<br/>(read, insert, write back with the update token)"]
  E --> F["Check: records that went through and their final level"]
```

The pipeline sets ERROR, WARN or INFO from the text of records without a level and leaves the rest untouched; it is
created without a route, so on its own it changes nothing. The logs routing is **one settings object** whose list of
routes every pipeline shares: the app reads it, puts the PoC's route at the top (replacing an earlier route of the
same pipeline), and writes the list back with its update token, so a change made meanwhile is refused rather than
overwritten. The clean-up removes the route first, then the pipeline.

**Anomaly detection.** One detector per golden signal: failure rate (static threshold above 5 % for 3 of 5 minutes),
response time p90 (auto-adaptive, above, 5 of 10 minutes) and a traffic drop (auto-adaptive, below, 10 of 15 minutes).
Since 3.8.3 a minute counts only with at least 10 requests and the traffic detector watches only services that average
that many a minute, so quiet services do not alert; the events name the service's problem, not the PoC. Since 3.8.4
the queries ask for one-minute samples (`interval: 1m`), which the platform requires of a detector's query. With no
service ticked, a
detector watches every service; the SE may also create one detector per signal and per service ticked. A detector
runs its query on behalf of an actor, and the platform takes a **service user** as that actor (a person's own account
is refused). Since 3.8.1 that service user is set in Settings (`ServiceUserPicker`, today the **Automation** step), a
step of the preparation: the account's UUID opens its service users in Account Management; the SE picks one already
running
detectors on the environment (offered once the platform accepts them) or pastes the id of one made for the PoC, and
the settings service checks it with a `validateOnly` call (nothing written) before it is saved with the PoC. The kit
only reads it and can check it again; creating a service user stays in Account Management. Since 3.8.3 Settings lists
the service users the signed-in person may use by name (the IAM service, under `iam:service-users:use`), saves the
name with the id, and shows the least policy a detector's actor needs, ready to paste in Account Management. Since
3.8.4 it offers the top five (those already running detectors first) and always saves the id checked, naming it. The
detectors are created only on the builder's click after a confirmation, kept in the Register and removed by the
clean-up.
A detector can also be opened in the **Anomaly Detection app** through its documented intent, with its event already
filled in, and saved there by the SE (then it is not in the Register). The kit links to Settings → all the alerts.

**Register and clean-up.** The Register lists everything the PoC created, with absolute links on the environment.
The clean-up removes what is ticked: documents at their current version, SLOs with the optimistic lock, monitors,
detectors, guardians, the pipeline (its route first); a 404 just leaves the Register.

---

## 9. Workflow actions

The actions are declared in the manifest's `actions` block and installed with the app. In Workflows they are
`my.poc.automation:poc-triage` and `my.poc.automation:poc-weekly`. They authenticate with the **workflow actor's
permissions** (no connection, no app-settings scope) and read **only catalog entries** with each entry's guards. The
logic is pure and tested (`features/triage/triage.ts`, `features/weekly/weekly.ts`); the action files only wire the
query execution client to it. There are still two actions in 3.9.9: the SRE Agent workflow reuses the triage action,
and the two reports run platform tasks only (JavaScript, the incident agent, e-mail).

| Action | Inputs | Reads | Outputs |
| --- | --- | --- | --- |
| **Triage** | `problemId` (default `{{ event()["event.id"] }}`), `language` | `triage.problem`, the incident's logs, `rca.callers` | `found`, the problem's fields, logs, callers, `subject`, `summary`, `body`, `closing`, links |
| **Weekly** | `customer`, `language`, `dashboardId` (optional), `notebook` (on by default) | This week and the week before: `prob.summary`, `prob.mttx`, `prob.mttx.rca`; this week: `prob.recurrent`, `svc.ranking` | `subject`, `summary`, `body`, `closing`, both weeks' figures, recurring, failing, links |

An id that is not an event id is refused before any query; a read that fails leaves its part out and says so in the
action log. The weekly e-mail links only platform pages (the customer has no access to the app).

**The e-mail.** It opens with a summary callout and a table of facts, then the problem (or the week), then the
Dynatrace Assist reading, and ends with the links. Formal Markdown, no emoji (the e-mail action renders Markdown
only). In the weekly tables every change reads ▲ or ▼ with "better" or "worse". The AI answer is filtered so the
platform's appended note is cut and "—" appears if the AI did not answer; the e-mail waits for the AI in any state,
so an environment without generative AI still gets its e-mail.

**The weekly notebook.** Each weekly run writes a notebook with the week's tables and the platform's charts over the
same absolute week (problems by category, recurrence, response time, failure rate, services), shared with the
tenant's users and linked first in the e-mail; `notebook: "off"` leaves it out. A failure to write it goes to the
action log and the e-mail is still sent.

---

## 10. Exports

Every export has a **profile**: *Customer* (default, no licensing nor consumption figures) or *SE* (internal, each
page marked as such). Since 3.9.5 the SE profile of the report and the Tech Wrapup App is for Dynatrace SEs only;
since 3.9.8 a partner may choose the SE profile of the two screen decks (Tech Wrapup Auto and Manual), marked as
internal to the SE and partners — it unmasks hosts and keeps the screens not approved, and carries no licensing
figure.

Since 3.9.9 the SE Report's tabs are named for what they do (`SE_REPORT_TAB_ORDER` in `pages/SeReport.tsx`; routes
pass a tab's name, since the Auto tab exists only for the SE and the partner):

| Export | Where | How | Content |
| --- | --- | --- | --- |
| **General report** | SE Report → General report | Browser print (PDF) | The value report with provenance |
| **First day** | SE Report → First day | Two steps | The first-day message to copy and, for whoever builds, a link to the "First day of the PoC" workflow kit |
| **Tech Wrapup Auto** | SE Report → Tech Wrapup Auto (SE and partner) | The Lens captures; PPTX / "Print as PDF" | The environment's own screens, captured in the user's browser by the PoC Automation Lens; a screen whose checks all answer is approved on its own. Every screen slide says "Why it matters", carries a technical sheet read from its own evidence and pins by rank |
| **Tech Wrapup App** | SE Report → Tech Wrapup App | PPTX written in the browser + an HTML preview that prints a 16:9 PDF | The closing deck the app writes: sections by domain, pictures of the app's panels with 3–5 numbered pins anchored on the app's text and a "How to read" legend; since 3.9.5 six PoC sections (executive summary, the road of the PoC, what the PoC built, PoC SLOs, Pulse maturity, the next 30-60-90 days) and speaker notes on every slide |
| **Tech Wrapup Manual** | SE Report → Tech Wrapup Manual | PPTX / PDF | Optional — the tab opens on a notice that points to the Auto tab. Screens added by hand, read by the app (it finds the platform's labels by drawing them in the platform's typeface and correlating), pinned only where found, masked when the deck is built; screenshots from blocked environments are refused by SHA-256 |
| **Value cycle** | Value cycle → "PoC action plan (PDF)" | Browser print | Where the PoC is, the next steps and every stage of the framework, both logos on the cover |
| **Prerequisites** | Bring your data | A print document of its own, A4 landscape | A guide for the customer: connectivity drawing, where to find the addresses to allow, six checklists with documentation links |

**The PoC Automation Lens** (`scripts/deck-screen-auto/lens/`, version 0.3.1; a Manifest V3 extension for Chrome and
Edge). The Tech Wrapup Auto tab hands it out as a zip (`screenauto/lensBundle.generated.ts`, packed by
`scripts/deck-screen-auto/pack-lens.mjs`) and talks to it through `externally_connectable`, which the manifest limits
to `https://*.apps.dynatrace.com/*`. It declares two permissions only, `debugger` and `storage`, and asks for consent
in a window of its own, per app and per environment, in English, Portuguese or Spanish. The tab sends a plan of
screens; the lens opens each one in the user's own signed-in browser, waits for the page to finish loading (progress
bars and skeletons counted, the page's texts stable), reads the labels the plan asks for and takes the picture. Since
0.3.0 the capture runs in the background by default (a window out of the way; if no place paints, the rest is taken
in front), can be stopped from the app ("Stop the capture"), and tells the tab what it did. The tab keeps the capture
alive across a change of tab (`lensSession.ts`, in memory only), never approves alone a screen still loading or one
taken by a lens that predates the loading wait, and offers the update when a newer lens exists. Nothing the lens
captures is stored by the app outside the page's memory.

A fingerprint test (`tests/deckFingerprint.test.ts`) pins the Tech Wrapup App deck's structure; a deck change re-pins it
deliberately.

**The Dynatrace brand.** The repository includes the Dynatrace brand kit — the deck template
(`ui/assets/techwrapup-brand-template.pptx`), the vendor mark (`ui/assets/Dynatrace_Logo.svg`), the DT Flow typeface,
the logos and product logomarks (`ui/app/features/wrapup/fonts.ts`, `brand.ts`, `productLogos.ts`), the technology
glyphs (`components/spectrum/brandGlyphs.ts`) and the cloud logomarks (`models/cloudLogos.ts`) — so the decks and
PDFs come out in the Dynatrace brand (`BRAND_PACK_INSTALLED` in `features/wrapup/brandPack.ts`; `npm run
brand:status`). It is for Dynatrace collaborators and official Dynatrace partners only; all rights belong to
Dynatrace LLC (see the rights notice in the README). `npm run brand:strip` replaces the Dynatrace assets with empty
stubs: the app then writes every deck on a neutral template of its own (`features/wrapup/neutralTemplate.ts`).

---

## 11. Languages

- Three languages, `en`, `pt-BR` and, since 3.8.5, `es` (neutral Latin-American Spanish; `es-419` for numbers and
  dates). The language comes from the platform or from what the user saved (saved wins).
- The dictionary is **typed**, split into fragments in `ui/app/i18n/`. An entry is `{ en; 'pt-BR'; es? }`: the
  fragments written before 3.8.5 keep their two languages and take their Spanish from `i18n/es/<fragment>.ts`
  (merged in `ES_STRINGS`); a fragment written since carries `es` on each entry. `textOf` / `textFor` in
  `i18n/strings.ts` pick the text; `tests/v385.test.tsx` fails on a key with no Spanish anywhere, and the i18n tests
  check every language's placeholders. A new fragment needs three edits: the file, the import and spread in
  `i18n/strings.ts`, and the `fragments` list in `ui/app/tests/i18n.test.ts`; a value of an older fragment changed in
  place needs its Spanish changed too.
- `scripts/scan-untranslated.mjs` (run by a test) fails on a literal text left in a component.
- Everything the PoC Builder writes on the environment — names, titles, sections, the AI prompts — comes from the
  dictionary in the screen's language, and the workflows pass that language to the actions (whose forms offer
  English, Português and Español).
- The embedded Pulse Assessment and the Lens come in the same three languages.
- Portuguese and Spanish UI text is positive and hedged ("in progress", "to confirm", "next step").

---

## 12. Glossary

| Term | Meaning |
| --- | --- |
| **AppEngine** | The platform's runtime for apps (UI and functions) |
| **App State** | The platform's key-value store per app; `app` (shared) or `user` (private) scope |
| **Catalog** | The 132 validated DQL queries, the only data source of the app's own pages |
| **Autonomous Value Cycle** | The framework the menu and the Value cycle page follow: a Foundation and five stages (Context, Cause, Impact, Action, Prevention), each with steps proven by Pulse, by the PoC or declared, and an autonomy ladder |
| **Day 0** | The PoC's first day (start date in Settings), the base of "since Day 0" changes |
| **Dynatrace Assist** | The platform's generative AI, used as a task in the triage, weekly, capacity and token workflows |
| **Dynatrace Intelligence** | How the app refers to the platform's causal AI |
| **Evidence class** | What kind of number a figure is (observed, derived, projection…) |
| **`Fact`** | A value with unit, evidence class and a reference to its query |
| **Golden signals** | Failure rate, response time, traffic (and saturation) |
| **Grail** | The platform's observability data store |
| **Guards** | Scan and record limits sent as request fields |
| **Incident agent** | The platform's built-in agent (`run-agent`), used by the SRE Agent and the problem-impact report |
| **Intent** | Cross-app navigation; the Builder uses it to hand a ready workflow or detector to its app |
| **Lens** | The PoC Automation Lens, the browser extension behind Tech Wrapup Auto |
| **PoC plan** | Dates, success criteria and references to everything the Builder created |
| **Pulse Assessment** | The embedded analysis and discovery engine (`/pulse`), the one source of judgements |
| **Register** | The list of everything the PoC created, the base of the clean-up |
| **SE** | Sales Engineer |
| **Strato** | Dynatrace's design system (React components, tokens, icons) |
| **Tech Wrapup** | The PoC's closing decks (PPTX and PDF): Auto (captured by the Lens), App (written by the app) and Manual (screens added by hand) |
