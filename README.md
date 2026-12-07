<div align="center">

# PoC Automation 3.0

### All in One — run a Dynatrace proof of concept end to end, from one app

![Version](https://img.shields.io/badge/version-3.9.6-1496ff)
![Dynatrace AppEngine](https://img.shields.io/badge/Dynatrace-AppEngine-6f2da8)
![Strato](https://img.shields.io/badge/Strato%20Design%20System-3.19-00a1b2)
![React](https://img.shields.io/badge/React-18-61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6)
![Node](https://img.shields.io/badge/Node.js-24-5fa04e)
![License](https://img.shields.io/badge/license-UNLICENSED-lightgrey)

</div>

**PoC Automation 3.0** is a Dynatrace AppEngine app that Sales Engineers and partners use to run a proof of
concept from the first day to the closing deck. It reads the customer's own Dynatrace environment, tells the
story of the PoC in **seven stages** — from what exists, to what the platform discovered, to the value it
demonstrated and the recommendations — builds the PoC's dashboards, notebooks, SLOs, workflows, monitors and
OpenPipeline configuration on the tenant with one click each, and exports the **SE Report**, the **Coverage PDF**
and the **Tech Wrapup deck** — in English, Brazilian Portuguese or Spanish. Every number on screen and on paper comes from a catalogued DQL query, with its
evidence class, the exact query and the time it was read — nothing estimated, nothing invented.

<p align="center">
  <img src="docs/images/overview.png" alt="PoC Automation 3.0 — the Overview page for the fictitious company ACME Corp: three gauges, five number cards with their evidence class, problem arrivals over time and the estate by layer" width="900">
</p>
<p align="center"><em>The Overview — stage 1 of 7 (fictitious company, synthetic data).</em></p>

> **What's new in 3.9.9** — a first-day report for your customer: the PoC Builder gains "First day of the PoC", a
> workflow that reads the first 24 hours (what Dynatrace discovered on its own, the traffic hour by hour, the busiest
> services, what Dynatrace Intelligence detected, real users, logs, cloud, runtime security) and writes them as a PDF with
> charts. The SE Report's tabs take the names of what they do — **Tech Wrapup Auto** (the lens), **Tech Wrapup App** (the
> deck the app writes) and **Tech Wrapup Manual** (screens added by hand, optional) — and First day shows both steps.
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
  [Pulse Assessment repository](https://github.com/mbdccoletta/Pulse-Assessment-App) for the maintainer's review.

Rules, the request checklist and the overlaps still being retired: [docs/PULSE.md](docs/PULSE.md).

---

## What's inside

### The story in seven stages

The side menu follows the arc of a PoC. The menu leads from one page of the story to the next and
respects what the current audience may see.

| # | Stage | Pages |
| --- | --- | --- |
| 1 | **Context** | Overview — the environment and the PoC on one screen: from the user to the cloud, change since Day 0, problem arrivals |
| 2 | **PoC objectives** | PoC timeline — the road of the PoC (up to ten milestones it really had, from the kick-off to the planned end), daily signals and the success criteria |
| 3 | **Coverage achieved** | Coverage (index, the **Autonomous Value Cycle**, what is mapped — OneAgent versions, host groups and clouds, single-point-of-failure candidates —, SRE and platform — SLOs, alerting profiles, problem notifications —, findings and an agreed action plan) · Platform adoption (with what the customer built) |
| 4 | **Evidence** | Dynatrace Intelligence · AIOps & RCA (propagation, investigation, affected entities) · Services & tracing · Infrastructure · Kubernetes · Cloud · Topology · Technologies · Logs & data quality · Digital experience · Business events · Automation · **AI Observability** (GenAI tokens, models, services and calls) · Security · Competitor overlap |
| 5 | **Demonstrated value** | Executive summary (Day 0 against today, MTTR) · Value & ROI · SE Report (report, first-day message, Tech Wrapup deck, real proofs) |
| 6 | **Recommendations** | Opportunities, with the **30-60-90 action plan** · Consumption and events · Licensing (sizing for the SE and partners; the estimates and the app's own consumption for Dynatrace SEs only) |
| 7 | **Settings & Build** | **PoC Builder** · Settings |

The **Autonomous Value Cycle** tells what the PoC already delivered: around a Foundation, five links that feed each
other — Context, Cause, Impact, Action and Prevention — each count the value events the PoC demonstrated, from what
the app reads on the environment, with the next wave of each link; an autonomy ladder (observe, explain, prioritise,
propose, act) shows the rungs demonstrated and the target agreed with the customer.

A setup guide walks the SE through eight readiness steps (customer, logo, scope, dates, success criteria, a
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
opens on a page of its own, its form beside what it creates and reads. A **recommended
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
| **Workflows** | A **problem-triage** workflow and a **weekly PoC summary**, handed to the Workflows app ready to save — both run the app's own workflow actions, add a Dynatrace Assist reading and send a formal Markdown e-mail; the weekly run also writes a notebook with the week's charts. **Predictive capacity**: four daily Dynatrace Intelligence forecasts (host disk, host memory, host CPU, Kubernetes memory against its limit) that e-mail and raise a predictive event only when the forecast reaches its line. **Token security agent**: a daily audit of the access tokens and the credential vault (metadata only) with what to disable or rotate and Dynatrace Assist's reading |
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
| **Coverage** | PDF · JSON · CSV | Every Coverage tab with both logos and "Method and sources"; a machine-readable reading; the action plan |
| **Prerequisites** | PDF | A guide for the customer's teams: connectivity, addresses to allow, six checklists with documentation links |
| **Tech Wrapup App** | PPTX + PDF | The closing deck, with pictures of the app's panels and numbered pins explained in a "How to read" legend |
| **Tech Wrapup Auto** | PPTX + PDF | The environment's own screens, captured in your browser by the PoC Automation Lens (a Chrome/Edge extension the app hands out), checked and explained by the app |
| **Tech Wrapup Manual** | PPTX + PDF | The same deck from screenshots added by hand (optional): read by the app, pinned where the labels were found, masked on export |
| **First day of the PoC** | PDF | A workflow built on the PoC Builder: the first 24 hours — what Dynatrace discovered, analysed and detected — with charts, linked from its e-mail |

Every export has a **profile**: *Customer* (no licensing nor consumption figures) or *SE* (keeps the SE's working
data and marks each page as internal; offered to Dynatrace SEs only).

### Access levels

| Level | How it is decided | What it can do |
| --- | --- | --- |
| **SE** | The platform's session e-mail belongs to the Dynatrace corporate domain | Everything, including creating on the tenant and managing partner access |
| **Partner** | Enters the PoC password set by the SE (or a master password), for a limited time | Every page and export except the licensing estimates and the SE export profile (Dynatrace SEs only); creates nothing on the tenant |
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
- **App State.** The PoC's shared configuration, the SE's private working figures, partner access and the Coverage
  history live in the platform's App State service. The storage keys keep the historic `pvs.*` prefix, and a PoC
  can be exported and imported as a file.
- **Licensing stays with the SE and the partner.** Its sizing tabs are for both; the estimate tabs, the app's own
  consumption and the SE export profile are for Dynatrace SEs only. The page is hidden in executive mode and never
  reaches a customer export.
- **Nothing created on the tenant without a click.** Every Builder kit writes only after the SE clicks and
  confirms; workflows are saved by the SE in the Workflows app.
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

The manifest (`app.config.json`) declares **26 scopes**, each with a comment. Details in
[docs/PERMISSIONS.md](docs/PERMISSIONS.md).

| Scope | Why |
| --- | --- |
| `storage:entities:read` | Inventory of hosts, services, applications, processes, Kubernetes and synthetic monitors |
| `storage:smartscape:read` | Smartscape on Grail: cloud service families and Kubernetes pods |
| `storage:events:read` | Problems, Kubernetes operational events and synthetic events |
| `storage:system:read` | System events: usage, workflow and query execution, platform adoption, the app's own reads on the tenant |
| `storage:buckets:read` | Bucket retention, volume and access |
| `storage:logs:read` | Log volume, levels and quality — always scan-limited, sampled or in a short window |
| `storage:metrics:read` | Host, service, Kubernetes and real-user trends, SLO indicators, GenAI metrics |
| `storage:bizevents:read` | Business observability |
| `storage:security.events:read` | Vulnerabilities and runtime risk |
| `storage:user.sessions:read` | Real user sessions |
| `state:app-states:read` | Read the shared PoC configuration |
| `state:app-states:write` | Save the shared PoC configuration |
| `state:app-states:delete` | "New PoC": delete the shared configuration |
| `state:user-app-states:read` | Read the user's own working figures |
| `state:user-app-states:write` | Save the user's own working figures |
| `state:user-app-states:delete` | "New PoC": delete the user's own figures |
| `document:documents:read` | Read back the documents the app created and the SE's private real-proofs set; list the dashboards, notebooks and launchpads the customer built (Platform adoption) |
| `document:documents:write` | Create and update the Builder's dashboards, notebook and launchpad, the real-proofs set and the weekly notebook |
| `document:documents:delete` | End-of-PoC clean-up of the documents in the Register |
| `slo:slos:read` | Read an SLO's version before removing it; list the SLOs for Coverage → SRE and platform |
| `slo:slos:write` | Create the PoC's SLOs and remove them in the clean-up |
| `environment-api:synthetic:read` | List the public synthetic locations |
| `environment-api:synthetic-monitors:write` | Create and remove the PoC's Browser and HTTP monitors |
| `settings:objects:write` | Create and remove the anomaly detectors and the OpenPipeline pipeline, and write the PoC's route in the logs routing |
| `settings:objects:read` | Read the logs routing, so that only the PoC's route is added or removed, the service users already running detectors, and the alerting profiles and problem notifications (Coverage → SRE and platform) |
| `iam:service-users:use` | Write the anomaly detectors with the service user set in Settings as their actor |

The app declares no `automation:*` scope: workflows are handed to the Workflows app and saved there with the
user's own permissions.

---

## Quality

| Gate | Command | Result for 3.8.8 |
| --- | --- | --- |
| Types (UI and workflow actions) | `npm run typecheck` | clean |
| Lint | `npm run lint` | clean |
| Unit and component tests | `npm test` | **2,181 passed**, 0 skipped, 154 test files |
| Query catalog | `npm run docs:catalog` | 138 queries, unchanged |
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
├── app.config.json          # AppEngine manifest: id, name, version, 26 scopes, the two workflow actions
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
│       ├── features/        # Builder, dashboards, triage, weekly, setup, wrapup, coverage, consumption, v7 layouts…
│       ├── pages/           # One page per route
│       ├── i18n/            # Typed English / Brazilian Portuguese / Spanish dictionary (es/ for the Spanish)
│       └── tests/           # Vitest + Testing Library
├── scripts/                 # Release, gates, deploy, query-catalog generator, brand pack, visual harness
└── docs/                    # Architecture, permissions, deployment, query catalog, images
```

---

## Documentation

| Document | Content |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the app is built: stages and routes, access, the query catalog and provenance, persistence, the PoC Builder, the workflow actions, exports, languages |
| [docs/PERMISSIONS.md](docs/PERMISSIONS.md) | The 26 scopes and why each one is needed |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Build, deploy, versioning and rollback with `dt-app` |
| [docs/QUERY-CATALOG.md](docs/QUERY-CATALOG.md) | Every catalogued query with its DQL, guards and validation record (generated) |
| [CHANGELOG.md](CHANGELOG.md) | Release notes |

---

## Português (Brasil)

O **PoC Automation 3.0** é um app do Dynatrace AppEngine para SEs e parceiros conduzirem uma prova de conceito do
primeiro dia ao deck de encerramento — "All in One". Ele lê o próprio ambiente Dynatrace do cliente e conta a
história da PoC em **sete etapas** (Contexto, Objetivos da PoC, Cobertura alcançada — com o **Ciclo de Valor
Autônomo** —, Evidências — com a Observabilidade de IA —, Valor demonstrado — com o Resumo executivo —,
Recomendações — com o **Plano de ação 30-60-90**, Consumo e eventos e o Licenciamento — e Configurações & Construção). O **PoC Builder**, com um menu lateral dos recursos Dynatrace e seus ícones (cada kit um cartão baixo que abre seu formulário num painel lateral, com caminho recomendado, pacote inicial de dashboards e o inventário como linha do tempo), cria no tenant, com um clique e uma confirmação cada: dez Smart Dashboards — entre eles **AIOps — central de comando** e **Cloud — integrações e saúde** — (os banners de seção na cor da marca do cliente), o
notebook de investigação e o launchpad, SLOs, os workflows de triagem e de resumo semanal (com as ações próprias do
app e a leitura do Dynatrace Assist), os quatro workflows de capacidade preditiva (previsões diárias da Dynatrace Intelligence de disco, memória, CPU e memória do Kubernetes), o agente de segurança de tokens (uma auditoria diária dos tokens de acesso e do cofre de credenciais), cinco Site Reliability Guardians com o workflow diário de validação, monitores Browser e HTTP, o pipeline e a rota do OpenPipeline e os detectores
de anomalia (rodados pelo usuário de serviço definido em Configurações → Plano da PoC, um passo da preparação); tudo fica no Registro e sai na limpeza do fim da PoC. O app exporta o
Relatório do SE, o PDF de Cobertura, o guia de pré-requisitos, os decks Tech Wrapup (Auto, App e Manual) e o relatório do Primeiro dia. Cada número
vem de uma consulta DQL catalogada, com a classe de evidência, a consulta e o momento da leitura; o sizing do Licenciamento
fica com o SE e o parceiro, e as estimativas e o perfil SE das exportações só com SEs da Dynatrace. Configurações usa o mesmo menu lateral do PoC Builder (cinco passos e três ferramentas; o passo num painel de tamanho
fixo, com a prévia do que o cliente vê e "Salvar e ir para o próximo passo"). A linha do tempo da PoC é a **estrada da
PoC**: até dez marcos que a PoC realmente teve, do kick-off ao fim planejado. O app acompanha as próprias leituras no ambiente (em GiB), com modo econômico e um orçamento
opcional de leitura da PoC; a Cobertura mostra versões do OneAgent, grupos de hosts, candidatos a ponto único de falha,
SLOs, perfis de alerta e notificações, e a Adoção da plataforma, o que o cliente construiu. A interface está em
inglês, português do Brasil e espanhol.

**Marca Dynatrace — aviso de direitos.** O repositório inclui a marca Dynatrace (nome, logos, a fonte DT Flow e
modelos de apresentação) para que colaboradores da Dynatrace e parceiros oficiais Dynatrace gerem decks e
relatórios na marca. Todos os direitos sobre a marca e esses ativos pertencem exclusivamente à Dynatrace LLC; o uso
é restrito a colaboradores e parceiros oficiais da Dynatrace, conforme as diretrizes de marca da Dynatrace. Qualquer
outra pessoa deve removê-los antes de qualquer uso (`npm run brand:strip` volta o app ao tema neutro).

**O Pulse Assessment é o motor de análise e de discovery do app — a fonte única para decisões.** Todo julgamento do uso
da plataforma e toda descoberta que leva a uma decisão (o que precisa de atenção, onde agir primeiro, oportunidades,
próximos passos) vêm do Pulse; o PoC Automation não julga a plataforma nem deriva descobertas próprias. A pasta
`ui/app/pulse-assessment/` é uma cópia gerada: não edite. Uma análise nova ou alterada não é feita aqui: abra uma issue
ou um pull request no [repositório do Pulse Assessment](https://github.com/mbdccoletta/Pulse-Assessment-App) para a
revisão do mantenedor. Regras e checklist do pedido: [docs/PULSE.md](docs/PULSE.md).

Para começar: `npm ci`, depois `npx dt-app dev --environment-url https://<id-do-ambiente>.apps.dynatrace.com/`.
Antes de implantar, veja "Before you deploy" acima: a senha mestra dos parceiros já vem no app (só o hash, no código);
endereço de contato e tenants bloqueados são marcadores de lugar.

---

## Disclaimer

- **Not an official Dynatrace product.** PoC Automation 3.0 is an independent project. It is not developed,
  endorsed or supported by Dynatrace, and Dynatrace Support does not handle it.
- **Provided as is**, without warranty of any kind, express or implied. Review the code, the scopes it requests and
  what it creates before installing it in any environment; you use it at your own risk.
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

Copyright © 2026 Andrey Rafael. **All rights reserved.** This project is not licensed for redistribution or reuse
(`"license": "UNLICENSED"` in `package.json`). Viewing the source does not grant any right to copy, modify or
distribute it.
