<div align="center">

# PoC Automation 3.0

### All in One — run a Dynatrace proof of concept end to end, from one app

![Version](https://img.shields.io/badge/version-3.9.20-1496ff)
![Dynatrace AppEngine](https://img.shields.io/badge/Dynatrace-AppEngine-6f2da8)
![Strato](https://img.shields.io/badge/Strato%20Design%20System-3.19-00a1b2)
![React](https://img.shields.io/badge/React-18-61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6)
![Node](https://img.shields.io/badge/Node.js-24-5fa04e)
![License](https://img.shields.io/badge/license-MIT-blue)

</div>

**PoC Automation 3.0** is a Dynatrace AppEngine app that Sales Engineers and partners use to run a proof of
concept from the first day to the closing deck. It reads the customer's own Dynatrace environment, tells the
story of the PoC along the **Autonomous Value Cycle** — a foundation, then context, cause, impact, action and
prevention, closing on the result — builds the PoC's dashboards, notebooks, SLOs, workflows, monitors and
OpenPipeline configuration on the tenant with one click each, and exports the **SE Report**, the **Value cycle PDF**
and the **Tech Wrapup decks** — in English, Brazilian Portuguese or Spanish. Every number on screen and on paper comes from a catalogued DQL query, with its
evidence class, the exact query and the time it was read — nothing estimated, nothing invented.

<p align="center">
  <img src="docs/images/overview.png" alt="PoC Automation 3.0 — the Overview page for the fictitious company ACME Corp: three gauges, five number cards with their evidence class, when problems begin over the week and the estate by layer, beside the menu grouped by the Autonomous Value Cycle" width="900">
</p>
<p align="center"><em>The Overview, in the menu's Follow-up group (fictitious company ACME Corp, synthetic data).</em></p>

> **What's new in 3.9.20** — the app reads the environment's profile by itself, in reads of 0 B, and decides by what
> the environment answers: beside the classic entity tables, whether `entityName()` still answers
> (in the form the app's reads use it) and whether the metrics still carry the classic entity dimension — Smartscape is
> taken only on positive evidence, classic is kept wherever it answers, and a slow check never holds the pages up; whether
> the environment recorded a usage event in the last 30 days (Licensing then opens on the matching sizing); and Traces on
> Grail from the first spans read — a read the environment does not include says so instead of asking for a permission. Settings →
> overview shows it all ("This environment"). The ready-to-install app is in [`release/`](release) —
> `poc-automation-app-3.9.20.zip`, Hub → Manage → Upload app ([how](#install-from-hub-no-terminal)).
>
> **In 3.9.19** the fix of 3.9.18, from a code review: on an environment with only the Smartscape entity
> model, Tech Wrapup Auto offers the web frontends and reads the evidence of the incident's frontend; a check of the
> entity model that gets no answer no longer keeps the session on the classic model (the workflow actions try it twice);
> the SRE and AIOps dashboards draw the root-cause trend over the window you select (a past week, a whole month); the
> Kubernetes fleet SLO is planned only where a cluster reports; the AI reading of the triage, weekly, capacity and token
> workflows uses the platform's built-in "Prompt generative AI" action — the preview "Define prompt" it replaces is
> missing on newer environments ("App not found"), so open those workflows again from the PoC Builder and save them; and
> the twin comparison script compares whole rows.
>
> **In 3.9.18** the fix of 3.9.17, from comparing two environments read by read: a read that joins several
> measures keeps what one of them lacks (frontends without an error series, workloads throttled without an out-of-memory
> kill, namespaces with errors only); the sparklines of AIOps & RCA read the problems that began in the latest week; a
> page opened from the menu starts at its top; Day 0 says when nothing was monitored yet. The Smart Dashboards take the
> best of two dashboard skills: the success share with its own sparkline, real users on a world map, when problems begin
> as a weekday × hour heat map, the services as points, the services' response time as a band (the median within
> p10–p90), the time to close problems as a histogram, each database through the services that call it, compact tables
> without entity ids, one unit per bar chart, and a footer that says what else the dashboard can show.
>
> **In 3.9.17** the app works on an environment that has only the Smartscape entity model: it finds the model once a
> session and reads, writes and builds everything in that model's form — the pages, the dashboards and notebooks, the
> detectors, the guardian, the forecasts, the SRE Agent's trigger and the workflows' reports; an environment with both
> models keeps its classic reads. The SLO kit shows the platform's own words when it refuses, and the findings by
> Dynatrace Intelligence come up to five, each with its next step.
>
> **In 3.9.16** a secret inside JSON written as a string that carries its own quote, or escaped more than once, is
> redacted whole, and the Tech Wrapup photographs the value chain only once every read it depends on answered.
>
> **In 3.9.15** the fix of 3.9.14, from a code review: a secret written as a quoted JSON key
> (`"password": "…"`), with escaped quotes, inside a string or cut mid-value is now redacted in the logs and texts that
> reach the reports and decks; a tenant value spelled like a built-in name (`constructor`, `toString`) no longer breaks a
> table cell or a label; a missing figure of the value chain says why (still reading, not allowed, not read) instead of
> "no telemetry"; the "PoC Automation · Triage" action added straight in Workflows saves the problem id it shows; and a
> limitation of the review is listed after every measured finding.
>
> **In 3.9.14** the three Tech Wrapup decks (App, Auto and Manual) now tell the story answer first:
> "In short" with the criteria met, the incident explained, the time to close with × without a root cause named and the
> three messages, then the scoreboard of the plan's criteria; every slide carries an action title built from the facts
> it read; a slide compares the time to close with and without a named root cause; a deck QA lists what to check before
> presenting; and, on a click, Dynatrace Intelligence writes up to three findings over the deck's figures — each kept only
> when it cites a figure the app read, with that figure's own numbers. The Tech Wrapup Auto brings the PoC Builder's best
> three dashboards (environment health and SLOs, operation and reliability, digital experience when there are real users),
> each only when the data the plan reads shows it has data and it still exists; the deck keeps up to 14 screens. The
> PoC Automation Lens 0.3.3 reads a collapsed platform navigation as the content's edge, marks a screen that shows
> "No data available" or the platform's "not found" page, and says in its log which plan ran and how old it is. Also: a
> Help page with six guides, the First-day report with the plan's targets, the SE Report's PDF with no heading stranded
> at a page's foot, and "Recover the register" finding documents whose name carries a kit's name anywhere.
>
> **In 3.9.13** the two PDFs the workflows write were redesigned (cards with progress bars, a donut, rankings), the
> register is recovered from the environment after a reinstall, and the response-time detector watches the mean.
>
> **In 3.9.12** AI Observability started reading the traces (agents, tools and models), the header shows the customer as
> a card with its logo and the PoC's day, and Settings says when a change is saved.
>
> **In 3.9.9** the PoC Builder gained "First day of the PoC" (the first 24 hours as a PDF with charts) and the SE
> Report's tabs took the names of what they do: Tech Wrapup Auto, Tech Wrapup App and Tech Wrapup Manual.
>
> **In 3.9.8** partners build on the PoC Builder with their own permissions, the daily problem-impact report joined the
> workflows (the SRE Agent on the top problem groups, a PDF and a dashboard), and the PoC Automation Lens captures in the
> background, waits for each page and can be stopped from the app. **In 3.9.7** the SE Report gained the capture of the
> environment's own screens through the PoC Automation Lens, a Chrome/Edge extension the app hands out.
>
> **In 3.9.6** the SRE Agent's workflow runs as the service user saved in Settings → Automation and its e-mail goes out
> whether the agent answered or not. **In 3.9.5** the PoC Builder opened each kit in a window over its cards and gained
> the SRE Agent kit; the Smart Dashboards took the platform's new tiles; the Tech Wrapup gained an executive summary and
> speaker notes; the partners' master password ships inside the app (only its hash is in the code).
>
> **In 3.9.4** Pulse Assessment was re-exported for accessibility. **In 3.9.0–3.9.3** Pulse Assessment became the
> analysis and discovery engine, and the menu follows the Autonomous Value Cycle.
>
> Earlier releases: see the git history of this repository.

---

## Contents

- [Pulse Assessment — the analysis and discovery engine](#pulse-assessment--the-analysis-and-discovery-engine)
- [What's inside](#whats-inside)
- [How it works](#how-it-works)
- [Getting started](#getting-started)
- [Permissions](#permissions)
- [Quality](#quality)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Português (Brasil)](#português-brasil)
- [Status and support](#status-and-support)
- [Disclaimer](#disclaimer)
- [License](#license)

---

## Pulse Assessment — the analysis and discovery engine

**Pulse Assessment is the one source for decisions in PoC Automation.** Every judgement of how the platform is used
(criteria, scores, verdicts, adoption, governance) and every discovery that drives a decision (what needs attention,
where to act first, opportunities, next steps, remediation) comes from Pulse. PoC Automation shows Pulse under
`/pulse` and builds the PoC around it; it does not judge the platform or derive discoveries of its own.

- `ui/app/pulse-assessment/` is a generated copy of Pulse: never edit it, re-export it.
- A new or changed analysis is **not** implemented here: open an issue or pull request in the
  Pulse Assessment repository for its maintainer's review.

Rules, the request checklist and the overlaps still being retired: [docs/PULSE.md](docs/PULSE.md).

---

## What's inside

### The menu follows the Autonomous Value Cycle

The side menu starts with the SE's and the partner's own work, then follows the cycle from the foundation to
prevention, and closes on the result. It leads from one page to the next and respects what the current audience may
see.

| Group | Pages |
| --- | --- |
| **Preparation** | Settings (where the app opens for the SE and the partner) · Bring your data (what to connect, with the prerequisites guide for the customer's teams) · **PoC Builder** |
| **Follow-up** | Overview — the environment and the PoC on one screen · PoC timeline — the road of the PoC (up to ten milestones it really had), daily signals and the success criteria · Value cycle |
| **00 · Foundation** | **Pulse Assessment**: Capabilities · Overall score · Evolution |
| **01 · Context** | Infrastructure · Kubernetes · Cloud · Topology · Technologies · Services & tracing · Logs & data quality |
| **02 · Cause** | Dynatrace Intelligence · AIOps & RCA (propagation, investigation, affected entities) |
| **03 · Impact** | Digital experience · Business events |
| **04 · Action** | Automation |
| **05 · Prevention** | Opportunities, with the **30-60-90 action plan** |
| **Tracks** | AI Observability (GenAI tokens, models, services) · Security |
| **Result** | Executive summary (Day 0 against today, MTTR) · Value & ROI · **SE Report** (General report · First day · Tech Wrapup Auto · Tech Wrapup App · Tech Wrapup Manual) |
| **Next steps** | Licensing (sizing for the SE and partners; the estimates and the app's own consumption for Dynatrace SEs only) · Consumption and events · Competitor overlap |

The **Value cycle** page tells what the PoC already delivered: around a Foundation, five links that feed each other
— Context, Cause, Impact, Action and Prevention — each with what was demonstrated and its next step, guided by the
latest Pulse Assessment reading; an autonomy ladder (observe, explain, prioritise, propose, act) shows the rungs
demonstrated and the target agreed with the customer.

A setup guide walks the SE or the partner through eight readiness steps (customer, logo, scope, dates, success criteria, a
dashboard, the service user that runs the anomaly detectors, the team's working figures). While the PoC is being
prepared the menu stays hidden; the whole app opens at six of the eight steps. Settings is laid out as that
preparation path, with the same pill menus as the PoC Builder: an overview of five numbered steps (customer, plan,
automation, value and commercial, partner and access) as cards, the next one highlighted, and a Tools page (assumptions,
the read budget, move or start a PoC); each step is a page of its own, with what the customer sees beside the form and
"Save and go to <next step>" at the bottom.

### The PoC Builder — build on the tenant, one click at a time

The Builder has a **row of pill menus with the Dynatrace features** it builds on, each with its Strato icon and its
count — an Overview, then Dashboards, Notebooks and launchpad, SLOs, Workflows, Synthetic, Anomaly detection, Site
Reliability Guardian, OpenPipeline, and Inventory and clean-up. Each menu is a whole page: the feature's kits as cards or
a list, with a search and their state — the result, the Dynatrace product behind it, what has to be ready — and each kit
opens in a large window over its page, its form beside what it creates and reads. A **recommended
path** of six steps shows what to build next, a **starter pack** creates the four dashboards most PoCs open with
(only those missing, after one confirmation), and a short guide greets the first visit. Everything the Builder
creates is listed in an **inventory** with its link, as a timeline, and the **end-of-PoC clean-up** removes what the
SE ticks. Every text it writes on the
tenant follows the language of the screen (English, Brazilian Portuguese or Spanish).

| Feature | What it builds |
| --- | --- |
| **Dashboards** | Ten dashboards — Environment health and SLOs · Operations and reliability · Infrastructure and cloud · Digital experience and business · Runtime security · Logs and data quality · Kubernetes and containers · Databases and dependencies · **AIOps command center** (the pulse of problems, what is open now, behaviour over time, noise and impact) · **Cloud — integrations and health** (whatever of AWS, Azure and Google Cloud is connected, its managed services and their health signals) — each with section banners in the customer's brand colour and the customer's logo in the corner |
| **Notebooks and launchpad** | An investigation notebook on the golden signals (it opens with its charts already drawn) and a PoC launchpad |
| **SLOs** | Availability and performance SLOs of the busiest services, and fleet SLOs (host CPU, host memory, Kubernetes workloads without restarts) |
| **Site Reliability Guardian** | Five **Site Reliability Guardians** — the PoC's SLOs, infrastructure performance (the mean over every host), services, applications, security (vulnerabilities) — with "Update" for the ones already created, and a daily validation workflow handed to the Workflows app |
| **Anomaly detection** | **Anomaly detectors** on the golden signals (failure rate, response time p90, traffic drop), read at one-minute samples — one per signal over the services ticked, or one per signal and per service — with a request floor so quiet services do not alert, created by the app and run by the **service user** set in Settings (the top five offered by name, with the least policy it needs; the Builder checks it again and shows "Ready"), or opened in the Anomaly Detection app with the event already filled in. |
| **Workflows** | Seven kits, each handed to the Workflows app ready to save. **First day of the PoC**: the first 24 hours as a PDF with charts for the customer — what Dynatrace discovered and analysed, where problems concentrate and which reached the most users — linked from its e-mail. **Daily problem-impact report**: the day's problems grouped and ranked, the SRE Agent's analysis of the top groups, a PDF and a dashboard, linked from its e-mail. **SRE Agent**: on each problem with a root cause, the platform's incident agent investigates and annotates the problem. A **problem-triage** workflow and a **weekly PoC summary**, handed to the Workflows app ready to save — both run the app's own workflow actions, add a Dynatrace Assist reading and send a formal Markdown e-mail; the weekly run also writes a notebook with the week's charts. **Predictive capacity**: four daily Dynatrace Intelligence forecasts (host disk, host memory, host CPU, Kubernetes memory against its limit) that e-mail and raise a predictive event only when the forecast reaches its line. **Token security agent**: a daily audit of the access tokens and the credential vault (metadata only) with what to disable or rotate and Dynatrace Assist's reading |
| **Synthetic** | **Browser monitors** (a real browser: load times, Core Web Vitals, a screenshot on failure) and **HTTP monitors** of the customer's addresses |
| **OpenPipeline** | An OpenPipeline logs pipeline that gives a level to records written without one, the route that sends the sources the SE ticks to it, and a check of what went through |
| **Inventory and clean-up** | The inventory, with links, as a timeline, and the clean-up |

### Workflow actions

Two actions ship with the app and appear inside Workflows:

| Action | Reads | Returns |
| --- | --- | --- |
| `my.poc.automation:poc-triage` — **PoC Automation · Triage** | The problem, its error and warning logs around the incident, and who calls its root cause | A subject, the problem's sections and the links — ready for an e-mail with a summary callout and a table of facts |
| `my.poc.automation:poc-weekly` — **PoC Automation · Weekly** | This week against the week before: problems, MTTR, the share closed with a root cause, what repeated most, the services failing most | The week's tables with ▲ / ▼ "better" / "worse", links to platform pages, and the week's report notebook |

Both run with the workflow actor's own permissions and read only entries of the app's query catalog.

### Exports

| Export | Format | Content |
| --- | --- | --- |
| **SE Report** | PDF (browser print) | The value report with provenance, plus the first-day message |
| **Value cycle** | PDF (browser print) | The cycle's stages with what the PoC demonstrated and the next steps, with the customer's and the partner's logos |
| **Prerequisites** | PDF | A guide for the customer's teams: connectivity, addresses to allow, six checklists with documentation links |
| **Tech Wrapup App** | PPTX + PDF | The closing deck, with pictures of the app's panels and numbered pins explained in a "How to read" legend |
| **Tech Wrapup Auto** | PPTX + PDF | The environment's own screens, captured in your browser by the PoC Automation Lens (a Chrome/Edge extension the app hands out), checked and explained by the app |
| **Tech Wrapup Manual** | PPTX + PDF | The same deck from screenshots added by hand (optional): read by the app, pinned where the labels were found, masked on export |
| **First day of the PoC** | PDF | A workflow built on the PoC Builder: the first 24 hours — what Dynatrace discovered, analysed and detected, where problems concentrate and which reached the most users — with charts, linked from its e-mail |
| **Problem-impact report** | PDF + dashboard | A daily workflow built on the PoC Builder: what must be fixed and by whom, with the SRE Agent's analysis, linked from its e-mail |

Every export has a **profile**: *Customer* (no licensing nor consumption figures) or *SE* (keeps the SE's working
data and marks each page as internal; offered to Dynatrace SEs only).

### Access levels

| Level | How it is decided | What it can do |
| --- | --- | --- |
| **SE** | The platform's session e-mail belongs to the Dynatrace corporate domain | Everything, including building on the tenant, the licensing estimates and managing partner access |
| **Partner** | Enters the PoC password set by the SE (or the partners' master password), for a limited time | Every page and export except the licensing estimates; builds on the PoC Builder with their own permissions on the environment. Managing partner access and moving the PoC stay with the SE |
| **Customer** | Everyone else | A read-only executive view: Overview, PoC timeline, Executive summary |

**Executive mode** is a presentation switch in the header: before sharing the screen, it hides the technical
pages, Settings, the PoC Builder and every commercial figure. Passwords are kept only as PBKDF2-SHA256 verifiers,
never in clear.

---

## How it works

- **A query catalog with scan guards.** Every read from Grail is one of **138 catalogued DQL queries**
  (`ui/app/queries/`), each with its purpose, required scope, time window, a validation record and scan guards sent
  as request fields (scan limit, record limit, timeout). Queries that need an id are typed templates whose values
  are validated before rendering — an id is never concatenated into DQL. Pages read data only through
  `useCatalogQuery`.
- **Light reads.** Log counts come from metrics first (falling back to the logs only when the metric does not
  answer), six problem panels share one read of the problems, and the heavier reads can wait for a click in
  **economy mode** — turned on in Settings, or by itself once the PoC's optional read budget (in GiB) is used. Licensing
  → App consumption shows what the app itself read on the tenant, from the platform's own record of its queries.
- **Provenance on every number.** A number is a `Fact`: value, unit, evidence class (*observed*, *derived*,
  *partial*, *projection*…), the query that produced it and the read time. A missing value says why — no
  permission, no telemetry, failed — and is never shown as zero. A capped list is shown as "top N" and never summed.
- **App State.** The PoC's shared configuration, the SE's private working figures and partner access
  live in the platform's App State service. The storage keys keep the historic `pvs.*` prefix, and a PoC
  can be exported and imported as a file.
- **Licensing stays with the SE and the partner.** Its sizing tabs are for both; the estimate tabs, the app's own
  consumption and the SE export profile are for Dynatrace SEs only. The page is hidden in executive mode and never
  reaches a customer export.
- **Nothing created on the tenant without a click.** Every Builder kit writes only after the SE or the partner clicks
  and confirms; workflows are never written by the app — they are handed to the Workflows app and saved there.
- **Pulse Assessment judges, the app shows.** Scores, bands, criteria and discoveries come from the embedded Pulse
  Assessment; the app's pages and reports read its latest reading and never judge the platform again.
- **Three languages.** English, Brazilian Portuguese and Spanish (neutral Latin-American, `es-419`), in a typed
  dictionary where every key has its three texts — a test fails on a key without one.
- **The Dynatrace look.** The pages are built on the Strato Design System, with the platform's own charts wrapped
  in a thin layer (`ui/app/engine/strato/`) that also prints cleanly on paper.

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Getting started

### Prerequisites

- **Node.js 24** (see `.nvmrc`) and npm.
- A **Dynatrace SaaS environment** on the latest platform, and a user allowed to install and run apps
  (`app-engine:apps:install`, `app-engine:apps:run`).
- The Dynatrace App Toolkit (`dt-app`) comes with the dev dependencies; its documentation is at
  <https://developer.dynatrace.com/>.

### Install from Hub (no terminal)

The quickest way, for SEs and partners alike — only a browser and permission to install apps on the environment:

1. Download the ready app from [`release/`](release): `poc-automation-app-3.9.20.zip` (its SHA-256 is beside it).
2. In Dynatrace open **Hub → Manage** (`https://<your-environment-id>.apps.dynatrace.com/ui/apps/dynatrace.hub/manage`)
   and click **Upload app**.
3. Choose the .zip and confirm with **Install**; accept the app's permissions.
4. Open it in **Apps → PoC Automation 3.0**. To update, upload the newer .zip (its version is always higher).

The .zip is the very package `dt-app deploy` sends: the app, its two workflow actions, the Tech Wrapup template, the
DT Flow font, the PoC Automation Lens and the embedded Pulse Assessment. Hub lists it as a custom app. Whoever has the
code makes the same file with `npx dt-app deploy --dry-run --environment-url https://<your-environment-id>.apps.dynatrace.com/`
(it builds `out/artifact.zip` and installs nothing; the address is only needed to resolve the sign-in endpoint).

### Install and run locally

```bash
npm ci
npx dt-app dev --environment-url https://<your-environment-id>.apps.dynatrace.com/
```

The `environmentUrl` in `app.config.json` is a placeholder on purpose: always pass the target environment on the
command line.

### Before you deploy

- **Partner master password.** The app carries the partners' master password: `ui/app/config/access.ts` holds only
  its PBKDF2-SHA256 verifier (a random salt, 600,000 rounds), never the password, so every deploy — the standard
  `dt-app deploy` below — lets registered partners in. The password is handed over by the app's owner, under control.
  Keep the verifier as it is; `scripts/release-gates.sh` fails when the source or the build carries no verifier.
- **Contact address.** `ui/app/config/appInfo.ts` carries a placeholder (`se@example.com`) for the footer's
  feedback link.
- **Blocked tenants.** `ui/app/features/wrapup/prints/capture/tenantGuard.ts` holds the SHA-256 of placeholder
  environment ids from which the Real proofs refuse screenshots; put your own there if needed.
- **Dynatrace brand.** The repository includes the Dynatrace brand kit, so the decks and PDFs come out in the
  Dynatrace brand; it is for Dynatrace collaborators and official Dynatrace partners only — read the
  [rights notice](#dynatrace-brand--rights-notice). If you are neither, run `npm run brand:strip` before any use: the
  app then builds every deck on a neutral theme. `npm run brand:status` tells which one is in use.

### Deploy

```bash
npx dt-app deploy --optimize --enable-code-splitting \
  --environment-url https://<your-environment-id>.apps.dynatrace.com/
```

At install time the platform asks you to accept the app's scopes ([Permissions](#permissions)). Deploy each
version once, with a new version number; to roll back, deploy the previous release under a new, higher number.
Step by step in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Permissions

The manifest (`app.config.json`) declares **29 scopes**, each with a comment. Details in
[docs/PERMISSIONS.md](docs/PERMISSIONS.md).

| Scope | Why |
| --- | --- |
| `storage:entities:read` | Inventory of hosts, services, applications, processes, Kubernetes and synthetic monitors |
| `storage:smartscape:read` | Smartscape on Grail: cloud service families and Kubernetes pods |
| `storage:events:read` | Problems, Kubernetes operational events and synthetic events |
| `storage:system:read` | System events: usage, workflow and query execution, the app's own reads on the tenant |
| `storage:buckets:read` | Bucket retention, volume and access |
| `storage:logs:read` | Log volume, levels and quality — always scan-limited, sampled or in a short window |
| `storage:metrics:read` | Host, service, Kubernetes and real-user trends, SLO indicators, GenAI metrics |
| `storage:bizevents:read` | Business observability |
| `storage:security.events:read` | Vulnerabilities and runtime risk |
| `storage:user.sessions:read` | Real user sessions |
| `storage:spans:read` | Traces: the embedded Pulse Assessment's criteria, and AI Observability's agents, tools and models (a 1:10 sample of 24 hours) |
| `state:app-states:read` | Read the shared PoC configuration |
| `state:app-states:write` | Save the shared PoC configuration |
| `state:app-states:delete` | "New PoC": delete the shared configuration |
| `state:user-app-states:read` | Read the user's own working figures |
| `state:user-app-states:write` | Save the user's own working figures |
| `state:user-app-states:delete` | "New PoC": delete the user's own figures |
| `document:documents:read` | Read back the documents the app created and the SE's private real-proofs set |
| `document:documents:write` | Create and update the Builder's dashboards, notebook and launchpad, the real-proofs set and the weekly notebook |
| `document:documents:delete` | End-of-PoC clean-up of the documents in the Register |
| `slo:slos:read` | Read an SLO's version before removing it; list the SLOs on the Automation page |
| `slo:slos:write` | Create the PoC's SLOs and remove them in the clean-up |
| `environment-api:synthetic:read` | List the public synthetic locations |
| `environment-api:synthetic-monitors:write` | Create and remove the PoC's Browser and HTTP monitors |
| `settings:objects:write` | Create and remove the anomaly detectors and the OpenPipeline pipeline, and write the PoC's route in the logs routing |
| `settings:objects:read` | Read the logs routing, so that only the PoC's route is added or removed, the service users already running detectors, and the alerting profiles and problem notifications (the Automation page) |
| `iam:service-users:use` | Write the anomaly detectors with the service user set in Settings as their actor |
| `davis-copilot:conversations:execute` | The embedded Pulse Assessment's AI reading of its own results; since 3.9.14, the Tech Wrapup decks' findings, asked on a click |
| `app-engine:apps:run` | The embedded Pulse Assessment reads which Dynatrace apps are in use |

The app declares no `automation:*` scope: workflows are handed to the Workflows app and saved there with the
user's own permissions.

---

## Quality

| Gate | Command | Result for 3.9.20 |
| --- | --- | --- |
| Types (UI and workflow actions) | `npm run typecheck` | clean |
| Lint | `npm run lint` | clean |
| Unit and component tests | `npm test` | **2,673 passed**, 188 test files |
| Query catalog | `npm run docs:catalog` | 138 queries |
| AppEngine analysis | `npm run analyze` | part of `scripts/release-gates.sh` |
| Delivery build | `npm run build -- --optimize --enable-code-splitting` | part of `scripts/release-gates.sh` |

The **visual harness** (`scripts/visual/`) builds the app for production and serves it with mocks of the platform
SDKs and two fixtures (`rich` and `sparse`) — no tenant is read. It walks every route on desktop, tablet and
phone, light and dark, English, Portuguese and Spanish; checks contrast, keyboard focus, touch-target size, duplicate ids,
the console and the layout fit; renders every export (`--exports`) and runs interaction states (`--states`).
`scripts/release-gates.sh <label>` runs the gates above in one go. See
[scripts/visual/README.md](scripts/visual/README.md).

---

## Project structure

```text
.
├── app.config.json          # AppEngine manifest: id, name, version, 29 scopes, the two workflow actions
├── actions/                 # Workflow actions "Triage" and "Weekly" and their forms
├── ui/
│   ├── main.tsx
│   └── app/
│       ├── App.tsx          # Shell: lazy routes, access gate, header, menu
│       ├── config/          # Navigation, access, PoC context, persistence, assumptions
│       ├── queries/         # The query catalog, parameterised templates, scan metadata
│       ├── hooks/           # useCatalogQuery — the single door to Grail
│       ├── models/          # Pure models: provenance, PoC plan, licensing, RCA…
│       ├── engine/          # Visual engine: panels, figures, evidence, Strato chart layer, print styles
│       ├── features/        # Builder, dashboards, triage, weekly, setup, wrapup (decks, Lens tab), value cycle, consumption…
│       ├── pulse-assessment/ # The embedded Pulse Assessment (generated — never edited here)
│       ├── pages/           # One page per route
│       ├── i18n/            # Typed English / Brazilian Portuguese / Spanish dictionary (es/ for the Spanish)
│       └── tests/           # Vitest + Testing Library
├── scripts/                 # Release, gates, deploy, query-catalog generator, brand pack, visual harness, the Lens (deck-screen-auto/)
└── docs/                    # Architecture, permissions, deployment, query catalog, images
```

---

## Documentation

| Document | Content |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the app is built: stages and routes, access, the query catalog and provenance, persistence, the PoC Builder, the workflow actions, exports, languages |
| [docs/PERMISSIONS.md](docs/PERMISSIONS.md) | The 29 scopes and why each one is needed |
| [docs/PULSE.md](docs/PULSE.md) | Pulse Assessment as the analysis and discovery engine: the rules and the request checklist |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Build, deploy, versioning and rollback with `dt-app` |
| [docs/QUERY-CATALOG.md](docs/QUERY-CATALOG.md) | Every catalogued query with its DQL, guards and validation record (generated) |
| [CHANGELOG.md](CHANGELOG.md) | Release notes |

---

## Português (Brasil)

O **PoC Automation 3.0** é um app do Dynatrace AppEngine para SEs e parceiros conduzirem uma prova de conceito do
primeiro dia ao deck de encerramento — "All in One". Ele lê o próprio ambiente Dynatrace do cliente e organiza a PoC
pelo **Ciclo de Valor Autônomo**: Preparação (Configurações, Traga seus dados, PoC Builder), Acompanhar (Visão geral,
Linha do tempo, Ciclo de valor), 00 Fundação (Pulse Assessment), 01 Contexto, 02 Causa, 03 Impacto, 04 Ação,
05 Prevenção (Oportunidades, com o **Plano de ação 30-60-90**), as trilhas de Observabilidade de IA e Segurança, o
Resultado (Resumo executivo, Valor e ROI, Relatório SE) e os Próximos passos (Licenciamento, Consumo e eventos).

O **PoC Builder** cria no ambiente, com um clique e uma confirmação por item: dez dashboards, o notebook de
investigação e o launchpad, SLOs, monitores sintéticos, detectores de anomalia (rodados pelo usuário de serviço
definido em Configurações), cinco Site Reliability Guardians e o pipeline do OpenPipeline. Os workflows — Primeiro dia
da PoC (um PDF com gráficos para o cliente), relatório diário de
impacto dos problemas, Agente SRE, triagem, resumo semanal, capacidade preditiva e o agente de segurança de tokens —
são montados pelo app e entregues ao app Workflows, onde são salvos. Tudo o que o Builder cria fica no inventário e sai
na limpeza do fim da PoC. Desde a 3.9.8 o parceiro também constrói, com as próprias permissões no ambiente.

O **Relatório SE** tem cinco guias: Relatório geral, Primeiro dia, **Tech Wrapup Auto** (a extensão PoC Automation ·
Lente, para Chrome e Edge, captura as telas do próprio ambiente no navegador de quem usa, em segundo plano, e o app
confere e explica cada uma), Tech Wrapup App (o deck que o app escreve) e Tech Wrapup Manual (telas adicionadas à mão,
opcional). O app exporta ainda o PDF do Ciclo de valor e o guia de pré-requisitos. Cada número vem de uma consulta DQL
catalogada, com a classe de evidência, a consulta e o momento da leitura; o sizing do Licenciamento fica com o SE e o
parceiro, e as estimativas só com SEs da Dynatrace. A interface está em inglês, português do Brasil e espanhol.

**Status e suporte.** O PoC Automation é um ativo de campo criado por um Solutions Engineer da Dynatrace para apoiar
SEs e parceiros nas PoCs. Não é um produto oficial da Dynatrace, não está publicado no Dynatrace Hub e não tem suporte
da Dynatrace; é mantido pelo autor na medida do possível. O código está sob a licença MIT (veja [LICENSE](LICENSE)):
você pode usar, adaptar e ampliar, e melhorias são bem-vindas. O uso é por sua conta e risco: revise os escopos e o que
cada kit cria antes de instalar.

**Marca Dynatrace — aviso de direitos.** O repositório inclui a marca Dynatrace (nome, logos, a fonte DT Flow e
modelos de apresentação) para que colaboradores da Dynatrace e parceiros oficiais Dynatrace gerem decks e
relatórios na marca. Todos os direitos sobre a marca e esses ativos pertencem exclusivamente à Dynatrace LLC; o uso
é restrito a colaboradores e parceiros oficiais da Dynatrace, conforme as diretrizes de marca da Dynatrace. Qualquer
outra pessoa deve removê-los antes de qualquer uso (`npm run brand:strip` volta o app ao tema neutro).

**O Pulse Assessment é o motor de análise e de discovery do app — a fonte única para decisões.** Todo julgamento do uso
da plataforma e toda descoberta que leva a uma decisão (o que precisa de atenção, onde agir primeiro, oportunidades,
próximos passos) vêm do Pulse; o PoC Automation não julga a plataforma nem deriva descobertas próprias. A pasta
`ui/app/pulse-assessment/` é uma cópia gerada: não edite. Uma análise nova ou alterada não é feita aqui: abra uma issue
ou um pull request no repositório do Pulse Assessment para a
revisão do mantenedor. Regras e checklist do pedido: [docs/PULSE.md](docs/PULSE.md).

Para começar: `npm ci`, depois `npx dt-app dev --environment-url https://<id-do-ambiente>.apps.dynatrace.com/`.
Antes de implantar, veja "Before you deploy" acima: a senha mestra dos parceiros já vem no app (só o hash, no código);
endereço de contato e tenants bloqueados são marcadores de lugar.

---

## Status and support

PoC Automation is a **field asset built by a Dynatrace Solutions Engineer** to help Dynatrace SEs and partners run
proofs of concept. It is shared through Dynatrace's internal SE Asset Library and here.

- It is **not an official Dynatrace product**, is not published on Dynatrace Hub and is **not covered by Dynatrace
  Support**.
- It is maintained on a best-effort basis by its author. Issues and ideas are welcome in this repository.
- Under its [MIT License](#license) you are free to use, adapt and extend the code; improvements are welcome.

## Disclaimer

- **Use at your own risk.** The app reads data from the environment where it is installed and, only on your click,
  creates dashboards, SLOs, monitors and other objects there. Review the code, the scopes it requests and what each
  kit creates before installing it. The queries it runs consume the environment's resources like any other query.
- **Provided as is**, without warranty of any kind, express or implied, as stated in the license.
- **Trademarks.** Dynatrace, Grail, Smartscape, OneAgent, Strato and related marks belong to Dynatrace LLC. The
  Dynatrace brand assets in this repository are covered by the rights notice below. Other marks belong to their
  owners.
- **No customer data.** This repository contains no customer data, no tenant ids and no credentials. Validation
  notes in the query catalog refer to an internal lab environment only by that description.
- **Example screens.** The screenshot shows a fictitious company, **ACME Corp**, with synthetic data produced by the
  visual harness.

### Dynatrace brand — rights notice

This repository includes the **Dynatrace brand** — the Dynatrace name, logos and product logomarks, the **DT Flow**
typeface and the presentation templates (`ui/assets/techwrapup-brand-template.pptx`, `ui/assets/Dynatrace_Logo.svg`
and the embedded assets in `ui/app/features/wrapup/` — `brand.ts`, `fonts.ts`, `productLogos.ts` —,
`ui/app/components/spectrum/brandGlyphs.ts` and `ui/app/models/cloudLogos.ts`) — so that **Dynatrace collaborators
and official Dynatrace partners** produce decks and reports in the Dynatrace brand.

- **All rights** to the Dynatrace brand and to those assets belong **exclusively to Dynatrace LLC**. Cloud provider
  logos belong to their owners. Their inclusion here grants no licence of any kind.
- **Their use is restricted** to Dynatrace employees and official Dynatrace partners, under Dynatrace's brand
  guidelines.
- **Anyone else must remove them before any use** of this repository: `npm run brand:strip` replaces the Dynatrace
  assets with empty stubs and turns the app back to a neutral theme (`npm run brand:status` confirms it); the cloud
  provider logomarks are removed by emptying the three entries of `ui/app/models/cloudLogos.ts` (`AWS`, `Azure`,
  `GCP`), after which the deck names the provider without a mark.

## License

The code is released under the **[MIT License](LICENSE)** — Copyright (c) 2026 Andrey Rafael — Dynatrace.

The MIT License covers the code only. The **Dynatrace brand assets** listed in the
[rights notice](#dynatrace-brand--rights-notice) are not covered by it: they belong exclusively to Dynatrace LLC and
their use stays restricted to Dynatrace employees and official Dynatrace partners.
