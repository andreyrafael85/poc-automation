# Changelog

## 3.9.20 — the environment's profile

The app decides by what the environment answers, never by its licence — after a platform notice that the classic entity
function `entityName()` is deprecated (classic entity queries stay supported "for the next year", with no removal date).

- **The entity model from more than one answer:** beside the classic host table (its read unchanged), the host series
  by the classic and the Smartscape dimension, and the same series named through `entityName()` — the form the app's
  reads use it — are read together at 0 B, and a Smartscape read only when a switch is on the table. The reads move to
  their Smartscape form only on positive evidence: the classic table refused; series with the Smartscape host and none
  with the classic one; or the function refused while the same read without it answered, with Smartscape answering.
  Anything else (no series, a timeout, a missing permission) decides nothing new: classic stays wherever it answers.
- **A slow check never holds the pages up:** past 8 s a decision still waiting reads classic when the classic table
  answered, or decides nothing — never Smartscape without proof; a check answering later still moves the session.
- **The workflow actions** (triage, weekly) run the same rule within their probe budget.
- **DPS usage in the last 30 days** (one usage event or none, 0 B): Licensing says when none was recorded and opens on
  the Classic sizing; the licence itself is never read.
- **Traces on Grail** is not probed (a spans read is not free): a read the environment does not include at all — an
  entitlement it lacks — is shown as such, never as a permission to grant nor as a failure.
- **Settings → overview, "This environment":** the entity model and why, DPS usage, Traces on Grail.
- **Harness:** simulated environments — `--model transition` (the classic functions refused), `--model dimsnull`,
  `--model classiconly` (no Smartscape), `--licence classic`; `--smartscape` answers construct by construct.
- The catalog holds 138 queries (four new probes, each 0 B).

## 3.9.19 — the fix of 3.9.18, from a code review

- **Environments with only the Smartscape entity model:** Tech Wrapup Auto offers the web frontends there (each
  frontend is its own Experience Vitals id) and the incident's frontend keeps its id, so its evidence is read; the
  narrative's propagation chain and the cross-links find that frontend too.
- **The entity model's check:** only a check that answered decides the model. One that gets no answer — a timeout, a
  missing permission — lets the reads go on with the classic model and leaves the session free to move to Smartscape
  when a read fails the classic way; the workflow actions try the check twice and say in their log when it did not answer.
- **SRE and AIOps dashboards:** the root-cause trend counts each problem on the day it began inside the window the
  dashboard selects — a past week, a whole month —, in one series (it read the app's fixed last 7 days, and past 8 days
  the oldest ones).
- **PoC Builder:** the Kubernetes fleet SLO is planned only where a cluster reports, also when another box was ticked
  while the clusters were being read.
- **Workflows' AI reading:** the triage, weekly, capacity and token workflows ask "Prompt generative AI" of the
  built-in Dynatrace Intelligence app (`dynatrace.davis.workflow.actions:prompt-generative-ai`). They asked "Define
  prompt" of a preview app, deprecated and missing on newer environments, where Workflows answered "App not found:
  dynatrace.davis.copilot.workflow.actions". Workflows saved before keep the old task until opened again from the PoC
  Builder and saved. The reading needs generative AI on for the environment and `davis-copilot:conversations:execute`
  for the workflow's actor; without them the e-mail goes out without it.
- **Idle CPU:** both averages of the idle-CPU list are guarded explicitly (the rows were already right).
- **Development:** the twin comparison script compares whole rows and record counts, not only each column's values.
- **Release package:** `npm run release:pack` writes `out/poc-automation-x.y.z.zip` (with its `.sha256` and `.json`),
  named after the app; up to 3.9.18 it kept the historic `poc-value-studio` prefix.

## 3.9.18 — the fix of 3.9.17, from comparing two environments read by read

- **Reads that join several measures** keep what one of them lacks: frontends without an error series, workloads
  throttled without an out-of-memory kill, namespaces with errors only, log quality where no Kubernetes reports. An
  average is taken only over a series with values, so an empty series no longer leads a list.
- **AIOps & RCA:** the root-cause trend and its sparklines read the problems that began in the latest week (a long
  problem used to pull in its oldest days); the six-hour log read runs only when the incident names a namespace.
- **Pages:** "Most deployed" names a real technology; a page opened from the menu starts at its top; Day 0 says when
  nothing was monitored yet instead of comparing; Kubernetes with no cluster reads "no telemetry"; the Synthetic kits
  say when the environment does not offer their API; a Kubernetes SLO where no cluster reports says it measures nothing.
- **Smart Dashboards**, the best of two dashboard skills: the success share with its own sparkline, real users on a
  world map, when problems begin as a weekday × hour heat map, the services as points (failure rate × response time),
  one unit per bar chart, SLO rows that fill the width, every tile saying where its figures come from, weekday names in
  the dashboard's language, compact tables without entity ids, problems by category with closed and open stacked,
  minutes with their unit, CPU, memory and disk on a 0–100 % axis, the services' response time as a band (the median
  within p10–p90, log axis), the time to close problems as a histogram, each database through the services that call it
  (also where only the Smartscape entity model exists), and a footer that says what else the dashboard can show.
- **Accessibility:** a sparkline that draws once its data arrives keeps its chart hidden from screen readers, as the
  app's other charts (the figure beside it carries the reading).

## 3.9.17 — the fix of 3.9.16: environments with only the Smartscape entity model

- **The entity model, found once a session:** where the classic entity tables are not available, every read that has
  a Smartscape form uses it — the pages, the dashboards and notebooks the PoC Builder writes, the detectors, the
  guardian, the forecasts, the SRE Agent's trigger and the workflows' reports. An environment with both models keeps
  its classic reads unchanged. A read with no Smartscape form says it is not available there, never an empty answer.
- **SLO kit:** a refusal shows the platform's own words; the Kubernetes SLO is offered only where a cluster reports.
- **Findings by Dynatrace Intelligence:** up to five, each with its next step; a number must still be one the app read.

## 3.9.16 — the fix of 3.9.15, from a second code review

- **Secrets in JSON written inside a string:** a value that carries its own quote (`JSON.stringify(JSON.stringify({ password: 'a"b' }))`),
  or escaped two or three times over, is redacted whole; a quoted value cut right after a backslash is redacted to the end
  of its line. Checked over thousands of seeded cases: no secret readable, the text before the key kept.
- **Value chain:** the Tech Wrapup photographs it only once the competitors' agents were read too, so the "Consolidate" step
  is never left out by a late answer.

## 3.9.15 — the fix of 3.9.14, from a code review

- **Secrets in quoted keys:** a secret written as a quoted JSON key (`{"password":"…"}`), with escaped quotes, as JSON
  inside a string, or cut before its closing quote is redacted in the logs and texts that reach the reports and decks.
- **Lookups keyed by tenant text** (placeholders, problem categories, service and cloud service types) answer only for
  their own keys: a value spelled `constructor` or `toString` no longer breaks a cell or a label.
- **Value chain:** a missing figure says why — still reading, not allowed, not read, or no telemetry — and the Tech
  Wrapup photographs the chain only once its reads answered.
- **Triage action:** added straight in Workflows, it saves the trigger's problem id its form shows.
- **Key discoveries:** a limitation of the review comes after every measured finding, positive ones included.

## 3.9.14 — the decks answer first; the Lens 0.3.3; a Help page

- **Tech Wrapup decks (App, Auto, Manual):** "In short" opens the decks of real screens (criteria met, the incident, the
  root cause, what the PoC built, the time to close, the three messages and the ask), then the scoreboard of the plan's
  criteria. Every slide has an action title built from the facts it read (a missing fact keeps the neutral title). A
  slide compares the mean time to close problems with and without a named root cause (a ratio only over five problems
  on each side). A deck QA lists cut titles, dense slides, screens without "Why it matters", figures without a source
  and slides without notes.
- **Findings by Dynatrace Intelligence (opt-in):** on a click, up to three findings over the deck's figures; a line is
  kept only when it cites a listed figure with that figure's own numbers; money never leaves the app; each finding is
  ticked before it enters the customer deck.
- **Tech Wrapup Auto:** the PoC Builder's best three dashboards, by preference and only with data in the plan's reads,
  dropped when the document no longer exists; up to 14 screens in the deck. The starter pack opens on those three.
- **PoC Automation Lens 0.3.3:** a navigation collapsed to its 48 px rail is read as the content's edge; a screen that
  shows "No data available" or the platform's "not found" page waits for a look; the log names the plan, its age and,
  screen by screen, the window shown; the tab warns when a package came from another plan.
- **Help page** (`/help`): getting started from what is saved, concepts, the path of the PoC, shortcuts,
  troubleshooting, privacy and six guides.
- **Dependencies:** `css-what` 6.2.2 → 8.1.0 through an override of `@vanilla-extract/css` (a Strato dependency), for
  three Dependabot alerts; it is not part of the app's build, so the app in `release/` is unchanged.
- **First-day report:** the plan's targets beside the figures the workflow reads. **SE Report PDF:** no heading left at a
  page's foot. **Recover the register:** a kit's name anywhere in a document's name.

## 3.9.13 — the workflows' PDFs redesigned; the register recovered; the fixes of 3.9.12

- **The PDFs the workflows write** (First day, problem impact), after a dashboard model: a strip with the PoC's day
  under the band, figure cards with a bar of the part of a whole, thinner hour bars with the peak marked and its value,
  the problems by category as a donut with a table legend, the busiest services with a bar and a success chip, the day's
  groups at a glance and the SRE Agent's hypotheses in a box right under each group. Nothing new is read or estimated.
- **Register recovery:** on the PoC Builder's Register tab, "Recover the register" lists what the Builder created on the
  environment (SLOs by `externalId`, guardians by tag and name, detectors by source, the pipeline by `customId`, documents
  by name) and brings the ticked items back into the register; nothing is written on the environment. An SLO that already
  exists (409) joins the register instead of failing.
- **The report PDFs always readable:** created shared whatever the workflow's privacy, so the e-mail's link opens for every
  user; after the first day the report is "The first days of the PoC".
- **Anomaly detection:** the response-time detector watches the mean response time of the services with enough traffic
  (a percentile query never let Dynatrace Intelligence finish training its model); "Update N detector(s)" rewrites the
  detectors already created with the current query.
- **Settings:** an address typed without `https://` is read as https; `http://` is refused with its reason.
- **SE Report PDF:** A4 landscape declared; rows of figures on one line; no card, bar or heading split across pages.
- **Tech Wrapup Auto:** the root-cause service and its callers open on the incident's window (`tf=…`).
- Small: labels on two lines in the PDF tiles, "1 entity · once" in the singular, the team box on three lines.

## 3.9.12 — Settings says when it saved; the app ready to upload in Hub

- **Install from Hub:** the ready-to-install app is in `release/` (`poc-automation-app-3.9.12.zip`): Hub → Manage →
  Upload app, no terminal. Tested: Hub installed the app with its 29 permissions and both workflow actions.
- **Settings:** after "Apply all changes" the bar says the changes are saved on the environment (or why not), and it no
  longer stays on "Unsaved changes" when a field ended with a space.

## 3.9.11 — a compact header

- The customer card is as tall as the other header controls, with a smaller logo tile; the language and the window show
  a globe and a clock.
- SE Report → Tech Wrapup App says its pictures are this app's own screens (the pages of the Autonomous Value Cycle and of
  the AI Observability and Security tracks), not the Dynatrace apps.

## 3.9.10 — AI agents in the traces, the customer in the header

- **AI Observability:** a new table, "Agents, tools and models in the traces" — each AI operation with its agent, tool,
  model and service, how often it shows in a 1:10 sample of the last 24 hours, the share that failed and its p50 and p90.
  One new catalog query (`ai.spans`, 133 in all) on `storage:spans:read`, already declared.
- **Header:** the customer as a card — the logo on a light tile, the name and the PoC's day ("PoC · day 6 of 14");
  language and window in one group; the read time inside Refresh.
- **First day of the PoC:** back to the environment's own figures, without the Pulse pages; the workflow runs as the
  service user saved in Settings again. Its kit explains the security part: Runtime Vulnerability Analytics, often still
  off on a PoC's first day, and where to turn it on.
- **Report e-mails:** the PDF's download link comes first, and again at the end.
- **Screen decks:** an incident's worst-minute p90 counts only minutes with enough requests.
- **Tech Wrapup Auto:** Firefox users are told the lens runs in Chrome and Edge (Firefox offers extensions neither the
  developer tools nor the page-to-extension channel it needs).
- The lock screen's password field speaks the app's language.

## 3.9.9 — the first day of the PoC as a PDF, the wrap-ups under the names of what they do

- **PoC Builder → Workflows, "First day of the PoC":** a workflow that reads the last 24 whole hours — the entities and
  technologies Dynatrace discovered, the requests hour by hour, the busiest services, what Dynatrace Intelligence
  detected, real users, logs, cloud hosts and open vulnerabilities — and writes them as a PDF with charts (one document
  of type `pdf`, rewritten on each run), with its link by e-mail. Its schedule comes turned off: save it in Workflows and
  run it with Run at the end of the first day. A read that does not answer leaves its part out; nothing is estimated.
  The report also says where the problems of the period concentrate (the five entities named by the most problems) and
  which reached the most users, counts the relations Smartscape mapped and the events evaluated, and — with "Include the
  latest Pulse Assessment reading" — adds three pages with Pulse's overall score, what it found in use, the radar and
  each capability part by part. Pulse keeps its readings private to whoever ran it, so with them the workflow runs as
  the person who saves it; without a reading those pages are left out.
- **SE Report:** the tabs are General report · First day · **Tech Wrapup Auto** (the lens, was "Deck Screen Auto") ·
  **Tech Wrapup App** (the deck the app writes) · **Tech Wrapup Manual** (screens added by hand, was "Real proof" — an
  optional path that points to the Auto one). First day shows two steps: the message to copy, and the workflow to create.
- **Problem-impact kit:** fits its window — "How it works" and "What the workflow's actor needs" open on a click.
- **PoC Automation Lens 0.3.1:** the tab's new name in its texts; nothing else changed.
- The Dynatrace e-mail action and the Email API take no attachment (checked again on a lab tenant: a multipart request
  is refused, the body is `text/plain` or `text/html` only), so the reports keep their PDF's link.

## 3.9.8 — partners build, the screen decks for partners, the daily problem-impact report, the Lens 0.3.0

- **Partners build:** a partner let in by the master password or by the PoC's password creates on the PoC Builder what
  the PoC needs (dashboards, SLOs, guardians, the workflows handed to Workflows, the clean-up), with their own
  permissions on the environment. The partner password, its expiry and "Move this PoC" stay the SE's.
- **Daily problem-impact report** (PoC Builder → Workflows): every day at 08:00 the problems of the last 24 hours are
  grouped and ranked, the SRE Agent analyses the top five groups, and the workflow writes a PDF, keeps a dashboard on
  the PoC Builder's look and e-mails a short summary with both links.
- **Screen decks:** every screen slide says "Why it matters", carries a technical sheet read from its own evidence and
  pins by rank; "Print as PDF"; the SE (internal) profile of the two screen decks is open to partners.
- **PoC Automation Lens 0.3.0:** the capture runs in the background by default, waits for each page to finish loading
  (loaders and skeletons counted), can be stopped from the app, and tells the tab what it did.
- **Review before the release:** the capture outlives a change of tab, an older lens never has a screen approved alone,
  the SE Report's ranked bars print in proportion, the Tech Wrapup's agenda lists every section.

## 3.9.7 — Deck Screen Auto: the environment's own screens, captured by a browser extension

- A new SE Report tab captures the planned Dynatrace screens in your own browser through the **PoC Automation Lens**, a
  Chrome/Edge extension the tab hands out (permissions `debugger` and `storage` only; a consent window per app and
  environment), and approves on its own every screen whose checks all answer. Logs open in their Patterns view.

## 3.9.6 — the SRE Agent runs as the service user, and its e-mail always goes out

- **SRE Agent:** the workflow carries `actor`, the service user saved in Settings → Automation (the Workflows app's
  intent `create-workflow` takes it); without one, it runs as whoever saves it. The kit says who it runs as and links to
  Settings.
- **Service user policy:** Settings shows `storage:events:read`, `storage:logs:read`, `ai:operator:execute` and
  `email:emails:send` besides the detectors' lines — permissions of the service user, not scopes of the app (still 29).
- **E-mail:** it follows both annotations (each in any state) and every read of another task's result has a fallback, so
  a failed or blank agent answer no longer ends the run in error ("Undefined variables").
- Tested on a lab tenant as the service user: the triage, the agent's analysis, both annotations and the e-mail.

## 3.9.5 — the kits in a window, the SRE Agent, the new dashboard tiles, the master password inside the app

- **PoC Builder:** each kit opens in a window over its cards (header, form and "About this kit" side by side, "Previous
  kit" / "Next kit" at its foot; `?kit=<feature>&item=<kit>` reopens it; full screen on phones). A new **SRE Agent** kit
  on Workflows hands over a workflow: problem trigger → annotation → PoC triage → `dynatrace.davis.workflow.actions:run-agent`
  (the built-in incident agent, prompt in the screen's language) → the analysis written on the problem, an optional e-mail.
- **Smart Dashboards** on content version 22: section banners as coloured Markdown (no query), figures with status
  colour and icon rules on the app's review lines, threshold lines and bands on charts, cell colours on tables, donut
  totals, declared units; a lone honeycomb opens its section across the page, pairs are 12 × 5.
- **Settings and header:** "No colour (Dynatrace default)" is the first brand swatch and every new PoC's tone; the
  customer chip shows the customer's logo; Presentation mode and a partner's Sign out moved to the Help menu.
- **Tech Wrapup:** executive summary, the road of the PoC, what the PoC built, PoC SLOs, Pulse maturity and the next
  30-60-90 days, and speaker notes on every slide; the real-proofs deck proposes the screens of what the PoC created.
- **Partners' master password inside the app:** `ui/app/config/access.ts` carries its PBKDF2-SHA256 verifier (never the
  password); the standard deploy carries it; `scripts/master-verifier.mjs set` rotates it; the gates fail on a missing
  verifier (`MASTER_SRC`, `MASTER_DIST`).
- **Licensing estimates for Dynatrace SEs only:** the public rate card in Settings, Licensing's estimate and
  app-consumption tabs, and the SE export profile.
- About names the developer.

## 3.9.4 — Pulse re-exported for accessibility

- Pulse Assessment 3.0.26 re-exported (fbe99d5): Overall score and Evolution carry a page h1 (same look) with panel
  titles as h2; the "Needs attention" chips no longer repeat one id on every child; the score-over-time chart is named
  on its own container.

## 3.9.3 — no internal names on screen; explanations behind a mark; Pulse re-exported

- Footers of tables and charts read the window and the rows; the query id is their tooltip, the DQL one click away in
  "View query". Captions no longer cite query ids ("(prob.list)", "From cov.hosts.breakdown:"…); an empty result keeps
  the id in its tooltip, while an error or a missing permission keeps it visible for the SE to diagnose.
- `components/Explain.tsx`: a long explanatory note shows its first sentence and keeps the rest behind an information
  mark; on paper the whole note prints. Applied to the explanatory notes of 20 pages and to the shared notes (page
  summary footnotes, chart captions, metric-card interpretations, the Assist panel). Recommendations built from measured
  figures stay whole.
- Pulse Assessment re-exported: the tier filter is a select (the segmented group cut "Excellence" in a half-width panel),
  "Why it matters" in Portuguese and Spanish for all 151 criteria, the Intelligence answers and the smart report's
  suggestions in the app language, the adoption reading translated, heading levels and a named score gauge for screen
  readers.
- Known and left for the owner's decision: the verdict lines that are not Dynatrace rules (1% failed requests, the
  capacity bands) and the notes that say so.

## 3.9.2 — 3.9.0 on 3.8.8: nothing of 3.8.x left behind, and the menu is the value cycle

3.9.1 reached only the lab tenant; 3.9.2 is the same release with the value-cycle menu and the review fixes below.

3.9.0 was built on 3.7.9 and carried over only part of 3.8.5. 3.9.1 starts from 3.8.8 and puts the 3.9.0 work on top.

**From 3.8.0–3.8.8 (unchanged)**

- The PoC Builder and Settings with pill menus and whole pages, the kit pages with the way back at their foot, the
  starter pack and the ten Smart Dashboards (Cloud in place of Capacity), the PoC road with measured milestones, the
  service user of the anomaly detectors (a setup step), the Site Reliability Guardian kit, the header with two actions
  (signing in and out in the access chip, What's new in the Help menu).

**From 3.9.0 (kept)**

- Pulse Assessment is the analysis and discovery engine (`docs/PULSE.md`, `AGENTS.md` rule 14, the boundary test).
- The menu in the order a partner runs the PoC: Preparation, Bring your data, Assessment, the PoC Builder, then the
  evidence, Intelligence & automation, the result, recommendations and next steps.
- Logs: the counts from the metric at once; the records with a service read in full, never sampled.
- The data the app reads is shown in GiB and never priced (the expected-cost panel and its projection stay out).
- No SE named in the app; "Fill in" lands on the exact field — now also the service user and the PoC Builder's
  dashboards (`/builder?kit=<feature>` opens a feature's page).
- 0 vulnerabilities; the SDKs of 3.9.0 (Strato 3.19, react-router 7, client-document `makePublic` / `makePrivate`).

**The menu is the Autonomous Value Cycle**

- The pages are grouped by the stages of the implementation framework (`features/valueCycle/framework.ts`):
  Preparation (Settings, Bring your data, PoC Builder) and Follow-up (Overview, PoC timeline, Value cycle), then
  00 Foundation (Pulse's assessment), 01 Context, 02 Cause, 03 Impact, 04 Action, 05 Prevention, the AI and security
  tracks, the result and the next steps. No page, query or export changed; only the grouping and the order.
- The menu titles the six stages "Autonomous Value Cycle" and prints each stage's code; a one-page stage keeps its name
  ("04 · Action · Automation"), and the page crumb reads the same. Each PoC Builder card shows the stage its kit
  carries out. Each group's pages hang from a guide line, as in the platform's Kubernetes explorer.
- A new app icon (`icon.svg`): the value cycle around a check.

**Fixed in the functional review (harness on every route, then live on a lab tenant)**

- Percentages on screen are cut, never rounded up — gauges, rings, donuts, ratios, the Overview, Executive summary,
  Value, SE Report and the PoC road (`utils/truncPct.ts`); a share above 0 and under 1 keeps a decimal, so 5 open of
  1,165 reads 0.4 %, never 0 %. The log service context reads one figure on the whole Logs page.
- The 3.8.5 panels found a page again: OneAgent versions, coverage gaps and single points of failure under
  Infrastructure → Host inventory; SLOs, alerting profiles and notifications on Automation.
- Settings: the help box no longer counts "four steps" above the five; the setup guide no longer says "five of the
  seven"; the Partner step no longer promises the prerequisites (they are in Bring your data).
- An unknown `/pulse/…` address opens the Overall score instead of a blank page; a long prerequisite step wraps on a
  phone.

**Left out on purpose**

- The PoC Builder's framework recommendations panel of 3.9.0: the 3.8.7 overview already names the next steps.
- The Prerequisites guide inside Settings: it lives in Bring your data.

## 3.9.0 — Pulse Assessment is the analysis engine

**One engine for every judgement**

- **Pulse Assessment** is embedded under Capabilities, Overall score and Evolution, and is the one source for decisions:
  every judgement of the platform and every discovery comes from Pulse (`docs/PULSE.md`; `AGENTS.md` rule 14; a
  boundary test keeps the PoC's older analysis folders from growing). Contributions to the analysis go to the Pulse
  repository for review.
- Pulse 3.0.24 adds platform governance: platform tokens in use, the IP allowlist (declared by an administrator) and
  the DQL query guardrails, with the app that fixes each gap.
- The value cycle guide reads Pulse's criteria; "Fill in" links land on the exact field to complete.

**Spanish, and reads that cost less without losing a number**

- A third language, neutral Latin-American Spanish, for every page, the exports and the embedded Pulse.
- Metrics first: log counts come from the OpenPipeline metric, the six problem panels share one read of the problems.
- The records with a service are read in full (no 1:10 sample): an exact count, waiting for a click in economy mode,
  shown as not read (never 0 %) until then.
- Economy mode and the PoC read budget, in GiB, with the PoC plan; the data the app read, by day and by query.
- Licensing no longer prices the data the app reads (data read is load on Grail, not the bill); only billed bytes are
  priced.

**Smaller fixes**

- The AI chip reads "Intelligence"; no SE is named anywhere in the app; every other Dynatrace app opens in a new tab.
- On a phone the docked menu starts closed and closes once a page is chosen.
- Unique keys in the recurring-problems list; 0 npm vulnerabilities; lint covers `vitest.config.ts` again.
- Functional review: 35 routes on a live tenant, 108 + 252 harness captures, 168/168 interaction states, 6/6 exports.
## 3.8.8 — the fix of 3.8.7: cards that fit, the way back at the foot of a kit

- The PoC Builder's and Settings' cards take the height of their own content; a row is as tall as its tallest card
  (they no longer cover the row below).
- A kit's page has "Back to <feature>" and "Next kit: <name>" at its foot; the button at the top right left.
- The "Previous / Next" pager no longer closes the app's pages.

## 3.8.7 — the PoC Builder and Settings with pill menus on top and whole pages

- The PoC Builder has a row of pill menus — an Overview and the nine Dynatrace features, each with its Strato icon and
  its count. The Overview shows six figures from the PoC plan and the next steps; each feature is a page with its kits
  as cards or a list, a search and a state filter; each kit opens on a page of its own (its form, and beside it what it
  creates, what it reads and what has to be ready), with the way back above it. The side panel left; the inventory shows
  the clean-up first.
- Settings opens on an overview of its five steps as cards (the next one highlighted) and the tools; each step and each
  tool is a page, with the customer's preview and "Why this step" beside the form, and a bar at the bottom to save and
  go to the next step. The old `?tab=…` addresses still open their step.
- Shared pieces in `ui/app/features/v9/` (`PillNav`, `Crumbs`, `Bar`, `v9.css`), Strato tokens only. Texts in English,
  Portuguese and Spanish (`i18n/v387.ts`). No new scope, query, App State key or dependency.

## 3.8.6 — the fix of 3.8.5: one side menu for the PoC Builder and Settings, the road of the PoC, a Cloud dashboard

**The PoC Builder and Settings**

- The PoC Builder has a side menu of nine Dynatrace features, each with its Strato icon and its count — Dashboards,
  Notebooks and launchpad, SLOs, Workflows, Synthetic, Anomaly detection, Site Reliability Guardian, OpenPipeline,
  Inventory and clean-up. Beside it the feature's kits are low cards, two to a row, each opening its form in a side
  panel; a top line counts what was created on the environment and names the next step; the starter pack sits under
  Dashboards. The 3.8.5 objectives and recommended path left.
- Settings uses the same menu for its five preparation steps (numbered, with their state) and three tools; the step
  opens in a panel of a fixed size with the previous step, discard, save and "Save and go to the next step". Every
  field and save rule is unchanged.

**The road of the PoC**

- The PoC timeline is a road from the kick-off to the planned end: at most ten milestones — the kick-off first, the
  planned end last, today just before it — chosen by weight from what the PoC really had (the first root cause, the
  first automation, what the PoC Builder created, the first real users, problems resolved, the fastest resolution, the
  peak, logs arriving, the quietest day), with six more held in reserve for a milestone that was not measured; at most
  two per day. Every milestone has a measured day, from reads the page already does or the PoC Builder's inventory —
  nothing estimated, no new query. Measured pins above the road, created ones below, the problems per day as bars
  beneath, the cards equal and in order.

**Dashboards**

- "Cloud — integrations and health" in place of "Capacity and efficiency" (also in the starter pack): it finds
  whatever of AWS, Azure and Google Cloud is connected, the cloud services sending metrics, the compute of each cloud,
  the hosts with OneAgent per cloud and the managed services' health signals — read one by one, so a cloud or a
  service not connected drops out; metrics and entities only. A PoC that created "Capacity and efficiency" keeps it in
  the register, the launchpad and the clean-up.

**Also**

- The app-consumption view in Licensing was reorganised; the credit line in Settings is shorter.
- No new scope (26), no new dependency, no new App State key; the query catalog stays at 138.

## 3.8.5 — Spanish, Settings and the PoC Builder by objective, the app's own reads

**Spanish**

- A third language, neutral Latin-American Spanish (`es-419` for numbers and dates): every page, the exports, the
  workflow actions' forms and e-mails, the RCA narrative and everything the PoC Builder writes on the tenant. A test
  fails on a key without its Spanish.

**Settings and the PoC Builder**

- Settings is a preparation rail: five steps (customer, plan, automation, value and commercial, partner and access)
  and three tools (assumptions, the read budget, move or start a PoC), beside the step in cards; a strip showing what
  the customer sees, colour swatches, a drop zone for the logo and a save bar always in view. The old `?tab=…`
  addresses still open their step.
- The PoC Builder is organised by objective — Smart Dashboards, Measure and assure, Detect and notify, Test the
  experience, Organise the data, What the PoC created —, each kit a card (the result, the product, the prerequisites,
  what it reads) that opens its form in a side panel; a recommended path of six steps; a starter pack (Environment
  health and SLOs, Operations and reliability, AIOps command center, Capacity and efficiency — only those missing,
  after one confirmation); a first-visit guide; the inventory as a timeline with the clean-up.
- Two more Smart Dashboards, ten in all: **AIOps command center** (the pulse of problems, what is open now, behaviour,
  noise and impact — one record per problem, duplicates out, over the dashboard's own window) and **Capacity and
  efficiency** (what to reclaim, what is at risk, the trend, Kubernetes; metrics only).

**The app's own reads**

- Licensing → App consumption shows what the app read on the tenant, day by day and by query, from the platform's own
  record of its query executions (in GiB).
- Economy mode: the heavier reads wait for "Read now". An optional read budget for the PoC (in GiB) warns at 80 % and
  turns economy mode on at 100 %.
- Metrics first: the log counts by level read a metric before the logs, and fall back to the logs when the metric does
  not answer; six problem panels share one read of the problems, derived exactly, each reading its own query again when
  that read is incomplete.

**Coverage and adoption**

- Coverage → What is mapped: hosts by OneAgent version, coverage by host group and cloud, single-point-of-failure
  candidates.
- Coverage → SRE and platform: the SLOs, the alerting profiles and the problem notifications (read only).
- Platform adoption: what the customer built — dashboards, notebooks and launchpads, owners counted, never named, the
  PoC's own documents apart.

**Design**

- The header keeps two actions (Present, Refresh); sign in and sign out live in the access chip's menu, and What's new
  in the Help menu.
- The AI chip reads "Intelligence", with a tooltip "AI-powered feature".

No new scope (26), no new dependency, 138 catalogued queries.

## 3.8.4 — the fix of 3.8.3

**Anomaly detectors**

- The detectors' queries ask for one-minute samples (`interval: 1m`): the platform requires them, and the response-time
  (p90) detector was refused without it.

**Site Reliability Guardians**

- The infrastructure guardian reads the mean over every host — CPU, memory and disk use (container mounts left out) —,
  as the services guardian reads every service, with lines to match (CPU 80 % / 70 %, memory and disk 85 % / 75 %).
- "Update" rewrites the guardians already created with the current objectives, keeping their validation history.
- The Guardian tab explains the Site Reliability Guardian app's own "Automate": it creates a different workflow, started
  by a deployment event (`guardian.validation.triggered`, with the guardian's tag and the window to validate), which
  stops when run on demand; for daily runs use the PoC Builder's validation workflow.

**The service user in Settings → PoC plan**

- Five of the service users you may use are offered, those already running detectors first (was twelve).
- The id checked is always the one saved, whatever was chosen before, and the panel says so with its name.

## 3.8.3 — Site Reliability Guardians, the token security agent, sturdier anomaly detectors

**The Guardian tab on the PoC Builder**

- Five Site Reliability Guardians: the PoC's SLOs (each SLO's own indicator as a DQL objective), infrastructure
  performance, services, applications and security (vulnerabilities). Each is created only on the SE's click after a
  confirmation, kept in the Register and removed by the clean-up.
- A validation workflow that runs the guardians every day over the last 24 hours, handed to the Workflows app (or
  downloaded as .json) and saved there by the SE; the results stay in the Site Reliability Guardian app.

**The token security agent**

- The Workflows tab gains a daily workflow that audits the environment's access tokens (API tokens, personal access
  tokens, ActiveGate tokens) and its credential vault — metadata only, never a secret — and, only when it finds
  something, e-mails the findings (no expiry, expiring soon, unused, never used, high-privilege scopes), what to disable
  or rotate, and Dynatrace Assist's reading. It never changes anything; disabling stays a click in the access tokens
  page.

**Anomaly detectors and the service user**

- Sturdier rules: a minute counts only with at least 10 requests, the traffic detector watches only services that
  average that many a minute, and latency and traffic drops need a sustained breach (5 of 10 and 10 of 15 minutes).
- The detectors' events name the service's problem, no longer the PoC.
- Settings → PoC plan shows the service users by name (with their id) and the least policy a detector's actor needs,
  ready to paste in Account Management.

**Predictive capacity**

- The capacity workflows always raise a predictive event for a series over the line now or crossing it, with a title
  and description written for the customer.

## 3.8.2 — predictive capacity, and the service user ready on the anomaly kit

**Predictive capacity on the PoC Builder**

- The Workflows tab gains "Predictive capacity": four workflows that ask Dynatrace Intelligence every day for a
  forecast — the fullest host disks, host memory, host CPU, and each Kubernetes container's memory against its limit.
- Each acts only when the forecast reaches its line (adjustable on the kit, seven or fourteen days ahead): an e-mail
  with Dynatrace Assist's reading and, optionally, a resource-contention event that opens a problem.
- Like the triage and the weekly summary, they are built by the app and handed to the Workflows app (or downloaded as
  .json), where the SE saves them with their own permissions; the forecast runs as the workflow's actor.

**The service user, ready on the anomaly kit**

- The manifest declares `iam:service-users:use`, so the PoC Builder can write the anomaly detectors with the service
  user set in Settings as their actor.
- The anomaly kit checks that service user with the platform when it opens and shows a "Ready" badge; "Ready" enables
  the creation of the detectors.

## 3.8.1 — the service user in Settings, the brand colour on the dashboards, seven stages

**The service user that runs the anomaly detectors moves to Settings**

- Settings → PoC plan holds the service user that runs the PoC Builder's anomaly detectors, as a step of the
  preparation. The account's UUID opens its service users in Account Management; the SE picks one already running
  detectors on the environment or pastes the id of one made for the PoC, and the platform checks it before it is
  saved — the check no longer sends an empty event description.
- The PoC Builder only reads it and can check it again. Creating a service user stays in Account Management.

**Dashboards, AI Observability and the menu**

- The dashboards' section banners take the customer's brand colour chosen in Settings, which gains navy and green.
- AI Observability in proportion: tokens over time across the page, then tokens by model, tokens by service and the
  models in use side by side, with the tables below.
- The menu has seven stages: the Executive summary opens Demonstrated value, and Consumption and events and Licensing
  close Recommendations.

## 3.8.0 — anomaly detectors run by a service user

**The PoC Builder creates the anomaly detectors again**

- A detector runs its query on behalf of an actor, and the platform takes a **service user** as that actor — a
  person's own account is not accepted. The Anomaly detection tab now asks for that service user: those already
  running detectors on the environment are offered once the platform accepts them, or an id is pasted and checked
  with the platform's validate-only call before anything is written. The choice is kept with the PoC.
- One detector per golden signal over the services ticked, or one per signal and per service, named after it;
  created only on the SE's click after a confirmation, kept in the Register and removed by the clean-up.
- Opening a detector in the Anomaly Detection app instead arrives with its event already filled in.

**Links and AI Observability**

- The OpenPipeline link opens the logs' dynamic routes; the detectors' link opens Settings → all the alerts.
- On AI Observability, the models in use sit beside the table of tokens by service and model.

## 3.7.9 — the Autonomous Value Cycle

**Coverage tells the value the PoC delivered**

- The **Autonomous Value Cycle** replaces the maturity journey on the Coverage page: around a Foundation, five links
  that feed each other — Context, Cause, Impact, Action and Prevention — count the **value events** the PoC already
  demonstrated, from what the app reads on the environment (nothing new is queried), with the **next wave** of each
  link. No level, step or score: the count only grows over a PoC.
- An **autonomy ladder** — Observe, Explain, Prioritise, Propose, Act — shows the rungs the PoC demonstrated and the
  target agreed with the customer for this PoC, chosen on the panel and kept in the PoC plan.
- AI Observability and runtime security run across the cycle; for the SE and the partner, each link also says what
  Professional Services brings.
- The Coverage card, the conversation guide and the Tech Wrapup (its Coverage section and a new "Value cycle"
  capture) speak of value events.

**A menu in nine stages**

- Context · PoC objectives · Coverage achieved (Coverage, Platform adoption) · Evidence (every page that reads the
  environment, from Dynatrace Intelligence to Competitor overlap) · Impact (Executive summary, Consumption and
  events) · Demonstrated value · Recommendations · Next steps (Licensing, for the SE and partners) · Settings & Build.
- The Roadmap page became the **30-60-90 action plan**, a tab of Opportunities (the old address opens it).

**The Dynatrace brand kit included**

- The deck template, the DT Flow typeface, the logos, product logomarks and technology glyphs are now part of the
  repository, so the Tech Wrapup, the Real proofs and the PDFs come out in the Dynatrace brand — for Dynatrace
  collaborators and official Dynatrace partners only; all rights belong to Dynatrace LLC (see the README's rights
  notice). `npm run brand:strip` turns the app back to a neutral theme.
- The tests that need the brand kit now run: 2,079 passing, none skipped.

## 3.7.8 — first public release of PoC Automation 3.0

The all-in-one Dynatrace AppEngine app for running a proof of concept end to end.

**The story of the PoC**

- Ten stages in the side menu — Context, PoC objectives, Coverage achieved, Discoveries, Evidence, Impact,
  Demonstrated value, Recommendations, Next steps, Settings & Build — over 28 pages, each read from the customer's
  own environment.
- Coverage with an observable-coverage index, a maturity journey on four pillars, findings, a depth map and an agreed
  action plan; Dynatrace Intelligence and AIOps & RCA with the incident's propagation; Services, Infrastructure,
  Kubernetes, Logs, Automation and **AI Observability** (GenAI tokens, models, services and calls); the Executive
  summary with Day 0 against today; Platform adoption; Value & ROI; Licensing with what the app itself consumes.
- A setup guide of seven readiness steps; while the PoC is being prepared the menu stays hidden and the whole app
  opens at five of the seven.
- Three audiences — SE, partner (PoC password or master password, PBKDF2 verifiers only) and a read-only customer
  view — and an executive mode for presenting.

**The PoC Builder**

- Eight Smart Dashboards, an investigation notebook that opens with its charts drawn, and a PoC launchpad — with the
  customer's logo.
- Service and fleet SLOs; Browser and HTTP monitors of the customer's addresses.
- A problem-triage workflow and a weekly PoC summary, handed to the Workflows app ready to save, running the app's
  own workflow actions **PoC Automation · Triage** and **PoC Automation · Weekly**, with a Dynatrace Assist reading;
  formal Markdown e-mails with a summary callout, a table of facts and ▲ / ▼ changes; a weekly notebook with the
  week's charts.
- An OpenPipeline logs pipeline that gives a level to records written without one, its route and a check.
- Anomaly detectors on the golden signals, opened in the Anomaly Detection app already filled in.
- A Register of everything the PoC created and an end-of-PoC clean-up.

**Exports**

- SE Report (PDF), Coverage (PDF, JSON, CSV), Prerequisites guide (PDF), Tech Wrapup deck (PPTX and PDF) with
  pinned captures of the app's panels, and Real proofs from the platform's own screens.

**Foundations**

- 128 catalogued DQL queries with scan guards and validation records; every number a `Fact` with its evidence class,
  query and read time; licensing figures only in Licensing; nothing created on the tenant without a click.
- Strato Design System 3.18, React 18, TypeScript, Node 24; English and Brazilian Portuguese.
- 25 scopes, each documented in [docs/PERMISSIONS.md](docs/PERMISSIONS.md).
