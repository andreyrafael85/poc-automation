# Deployment

PoC Automation 3.0 (release 3.9.19) is deployed with the Dynatrace App Toolkit (`dt-app`, a dev dependency of this
project).

## Before the first deploy

1. **Node.js 24** and `npm ci` in the repository.
2. A user on the target environment allowed to install and run apps (`app-engine:apps:install`,
   `app-engine:apps:run`).
3. Review what the repository ships (see the README, "Before you deploy"):
   - `ui/app/config/access.ts` — since 3.9.5 the partners' master password is inside the app: the file holds only its
     PBKDF2-SHA256 verifier (a random salt, 600,000 rounds), never the password, so a standard deploy lets registered
     partners in. Keep it as it is; the gates fail on a source or a build without a verifier. Whoever owns the
     password rotates it with `node scripts/master-verifier.mjs set` (the password from `PVS_MASTER_PASSWORD` or a
     hidden prompt — never written anywhere) and checks it with `verify`;
   - `ui/app/config/appInfo.ts` — the footer's contact address (`se@example.com`, a placeholder);
   - `ui/app/features/wrapup/prints/capture/tenantGuard.ts` — the SHA-256 of placeholder environment ids from which
     the screen decks refuse screenshots; put your own there if needed.
4. The Dynatrace brand kit is included, for Dynatrace collaborators and official Dynatrace partners only (see the
   README's rights notice); anyone else runs `npm run brand:strip` first, and the decks then use a neutral theme.
   `npm run brand:status` reports which one is in use.
5. `ui/app/pulse-assessment/` is a generated copy of Pulse Assessment (3.0.26 in this release). Do not edit it; to
   update it, re-export the kit as [PULSE.md](PULSE.md) describes and run the gates.

`app.config.json` keeps `environmentUrl` as a placeholder (`https://YOUR-ENVIRONMENT-ID.apps.dynatrace.com/`) on
purpose: the target environment is always given on the command line, so every deploy names its destination.

## Run the gates

```bash
npm run typecheck
npm run lint
npm test
npm run analyze
npm run build -- --optimize --enable-code-splitting
npm run docs:catalog        # regenerates docs/QUERY-CATALOG.md; review any drift
```

`scripts/release-gates.sh <label>` runs all of them, plus the visual harness's routes (in English, Portuguese and
Spanish) and exports, and writes the results to `.visual-qa/<label>-*`. Since 3.9.5 it also checks that the source and
the build carry the master-password verifier (`MASTER_SRC`, `MASTER_DIST`). It reads and builds only — no deploy, no
tenant read. `npm run verify` is the short form (typecheck, lint, tests, the untranslated-text scan, the version check
and the build).

When the Tech Wrapup Auto tab or the Lens changes, also run the Lens's own checks in `scripts/deck-screen-auto/`
(`lens-selftest.mjs`, `lens-e2e.mjs`, `lens-lifetime.mjs`) and repack it with `pack-lens.mjs`, which regenerates the
bundle the tab hands out.

## Install from Hub (no terminal)

`release/` holds the ready-to-install app of the current release (`poc-automation-app-<version>.zip` and its
`.sha256`). In Dynatrace: **Hub → Manage → Upload app** (`…/ui/apps/dynatrace.hub/manage`), choose the .zip, confirm
with **Install** and accept the 29 permissions. Hub lists it as a custom app; an update is the same upload with a newer
version. The file is what `dt-app deploy` would send — make it yourself with

```bash
npx dt-app deploy --dry-run --optimize --enable-code-splitting \
  --environment-url https://<your-environment-id>.apps.dynatrace.com/
```

which writes `out/artifact.zip` and installs nothing (the address only resolves the sign-in endpoint). Each release
replaces the file in `release/` with the new version's.

## Deploy from the terminal

```bash
npx dt-app deploy --optimize --enable-code-splitting \
  --environment-url https://<your-environment-id>.apps.dynatrace.com/
```

or, with the same flags, `scripts/deploy.sh https://<your-environment-id>.apps.dynatrace.com/`, which first checks
the version (`npm run release:check`) and can sign in without a browser when an OAuth-client credentials file
exists (`$PVS_DEPLOY_ENV`, mode 600, outside the repository; the script never prints its values).

At install the platform validates the manifest (for instance, the description must stay within 80 characters) and
asks to accept the **29 scopes** ([PERMISSIONS.md](PERMISSIONS.md)) — three of them, since 3.9.0, for the embedded
Pulse Assessment. The two workflow actions in `actions/` are installed with the app and appear in Workflows as
`my.poc.automation:poc-triage` and `my.poc.automation:poc-weekly`.

### After the deploy

Nothing else is installed with the app; these are steps people take in it:

- **Settings first.** The SE and the partner open the app on Settings; until six of the eight readiness steps are
  saved the setup guide stands in for the pages.
- **The service user** (Settings → Automation). The anomaly detectors need one as their actor, and the SRE Agent and
  the reports run as it when it is saved. It is created in Account Management — the app never creates one — and
  Settings shows the policy to give it; each workflow kit shows what its actor needs beyond that.
- **Workflows.** The PoC Builder hands every workflow to the Workflows app (or as a `.json` to import); it runs only
  after a person saves it there. "First day of the PoC" comes with its schedule turned off: run it with Run.
- **Pulse Assessment.** Run a reading under 00 Foundation; the Value cycle page uses the latest one.
- **The PoC Automation Lens** (optional). SE Report → Tech Wrapup Auto hands out the extension (Chrome or Edge, loaded
  unpacked from the downloaded folder); it is not installed by the deploy and asks for consent per app and
  environment.
- **Partners.** A partner enters with the PoC password the SE sets in Settings, or with the master password, and
  since 3.9.8 builds on the PoC Builder with their own permissions on the environment.

## Versions

The version lives in five places that move together: `package.json` `version`, `package-lock.json` (`.version` and
`.packages[""].version`), `app.config.json` `app.version` and `ui/app/config/appInfo.ts` `APP_VERSION`.

```bash
npm run release -- --version x.y.z   # bumps exactly those five
npm run release:check                # verifies they agree
npm run release:pack                 # optimized build → out/poc-automation-x.y.z.zip + .sha256 + .json
```

`release:pack` refuses to overwrite an existing archive and refuses a bundle that contains the builder's home path
or any string listed in `PVS_RELEASE_FORBIDDEN` (comma-separated, for example environment ids you never want in a
bundle). Since 3.9.19 the archive is named after the app, `poc-automation-x.y.z.zip`; up to 3.9.18 it kept the
project's historic `poc-value-studio` prefix.

The Lens has a version of its own (`scripts/deck-screen-auto/lens/manifest.json`, 0.3.1 in this release); an older
lens keeps working and the tab says when a newer one exists.

Each release also adds a "What's new" entry (`WHATS_NEW` in `ui/app/components/HelpPanels.tsx`, with its
publication day) and a line in `CHANGELOG.md`.

**Rules of thumb**

- Deploy each version **once**, always with a new number. A version the platform refused before installing anything
  (at manifest validation or at install) can be fixed and retried under the same number.
- Never edit the manifest's `environmentUrl`; pass the URL on the command line.

## Rollback

Deploy the previous release's tree **under a new, higher version number** (check it out, run
`npm run release -- --version <next>`, the gates, then deploy).

- The app's App State (`pvs.*` keys) stays: the stored documents are parsed field by field, so an older release
  reads a newer document and ignores what it does not know.
- What the PoC Builder created on the environment (dashboards, notebook, launchpad, SLOs, monitors, detectors,
  guardians, the OpenPipeline pipeline and its route) stays there. Remove it first with the Builder's clean-up if the
  older release cannot
  manage it, or remove it in the platform's own apps.
- Workflows saved in the Workflows app keep running as long as the actions they use still exist; an older release
  without an action makes that task fail until it is removed. The two reports (problem impact, first day) use platform
  tasks only, so they keep running; the documents they wrote (a dashboard, PDFs) stay on the environment.
- A release older than 3.9.0 has no Pulse Assessment and no value-cycle menu; a release of this repository older than
  3.9.5 ships a placeholder verifier that no password matches, so a partner who entered with the master password has
  to enter again with the PoC's own password.
- A scope added by the newer release leaves with the older manifest.

## Moving a PoC to another app id or environment

App State belongs to one app id on one environment. Settings → "Export this PoC" writes a file with the shared
configuration, the SE's private figures and, when present, the history and plan of the earlier Coverage page;
"Import a PoC" in the other install reads it back. Moving a PoC stays with the SE. The partner password, the partner
list and any data read from the environment never travel.

## Uninstall

```bash
npx dt-app uninstall --environment-url https://<your-environment-id>.apps.dynatrace.com/
```

Uninstalling removes the app and its App State. Run the PoC Builder's clean-up first to remove what the PoC created
on the environment, and export the PoC if you want to keep its configuration. Workflows saved in the Workflows app
and the documents they wrote are not in the clean-up: remove them in Workflows and in their own apps. The Lens is
removed in the browser's extensions page.
