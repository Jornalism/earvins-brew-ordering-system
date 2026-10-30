# Phase 3D: Windows local Supabase setup and test plan

Prepared from read-only checks. No software was installed, no containers started, no migrations applied, and no hosted project/database was contacted. This document is the only file created in this phase. Existing .env.local, credentials, migration drafts, frontend and reference assets remain unchanged.

## What is installed

| Component | Observed status |
| --- | --- |
| Windows | Windows 11 Home Single Language, build 26200, x64 |
| CPU / memory / disk | AMD Ryzen 5 7430U, 12 logical processors; 15.4 GiB RAM; about 179.8 GiB free on C: |
| Node / npm / npx | Installed on PATH; Node v24.19.0 and npm 11.17.0 |
| Windows Package Manager | winget is on PATH; no installation was performed |
| WSL | wsl.exe launcher exists, but --version, --status and --list --verbose report WSL is not installed |
| Docker Desktop / Engine | No detectable installation, executable, running backend or Docker service |
| Supabase CLI | Not on PATH, not a project dependency, and no executable detected in standard global, Scoop, Chocolatey, WinGet or cached npx locations |
| supabase/config.toml | Absent |
| Hosted linking marker | supabase/.temp/project-ref absent; no linking operation performed |

Checks included PATH, machine/user uninstall registry records, all-users Docker location, current per-user DockerDesktop location, Docker app-data locations, package-manager locations and npx cache. An arbitrary manually copied executable in another location cannot be ruled out, but there is no evidence this is merely a PATH issue. Scoop/Chocolatey are also absent; they are not required for the proposed npm CLI installation.

Firmware virtualization reports enabled and a hypervisor is already present. The WMI SLAT property reports false, so hardware readiness should be confirmed by successfully starting WSL 2 rather than treating that single flag as conclusive. Docker Linux-container capability cannot currently be tested because both WSL and Docker are missing. Windows Home supports the required Linux-container route; Windows containers are unnecessary.

## Free prerequisites and installation instructions — not executed

Docker Desktop is free for qualifying small businesses (fewer than 250 employees **and** under US$10 million annual revenue), personal use and other qualifying cases. Confirm eligibility before accepting the license. Do not purchase a subscription/add-on. If licensing does not qualify, stop and select a free Docker-compatible alternative instead. Supabase CLI and WSL are free.

1. After approval, follow [Microsoft's WSL instructions](https://learn.microsoft.com/en-us/windows/wsl/install). In an Administrator PowerShell window:

   ```powershell
   wsl --install
   ```

   Restart Windows if requested and finish local Linux setup. Then:

   ```powershell
   wsl --update
   wsl --set-default-version 2
   wsl --version
   wsl --list --verbose
   ```

   Docker currently requires WSL 2.1.5 or newer. Confirm any installed distribution uses version 2. Do not make BIOS/security/virtualization changes without separate approval if WSL fails.

2. Download Docker Desktop for Windows x86_64 from the [official Windows installer page](https://docs.docker.com/desktop/setup/install/windows-install/). Select the WSL 2 backend. Launch Docker Desktop manually, accept eligible free-license terms yourself, and wait for its engine to be ready. Docker Desktop includes the Linux Docker Engine; no separate Windows Engine installer is required.

   Reopen PowerShell after installation and verify:

   ```powershell
   docker version
   docker info --format '{{.OSType}}'
   ```

   Both client and server must respond, and OSType must be linux. A missing server response means installation alone is insufficient: stop and diagnose the backend. Do not switch to Windows containers or expose a TCP daemon port.

3. Install the official Supabase CLI as a pinned project dev dependency only after installation approval. Node already exceeds its Node 20 minimum. This changes package.json/package-lock.json, but no Git commands are needed:

   ```powershell
   Set-Location -LiteralPath 'C:\Users\nico\Documents\Earvins-Brew-Website'
   npm install --save-dev --save-exact supabase
   npx --no-install supabase --version
   ```

   --save-exact records the selected stable version; --no-install prevents later commands silently fetching another CLI. Do not use npm install -g supabase. Official setup: [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

## Existing project compatibility and local configuration

The folder already has the correct timestamped supabase/migrations layout and all three ordered SQL files. checks/ and tests/ are separate from migrations and will not become schema migrations. The missing config.toml means it is not yet a fully initialized CLI workspace. No seed.sql is present. Do not recreate, rename or overwrite the existing migration files.

After tool approval, initialization is local-only:

```powershell
Set-Location -LiteralPath 'C:\Users\nico\Documents\Earvins-Brew-Website'
npx --no-install supabase init
```

Do not use --force; inspect any existing-file prompt and decline optional VS Code/Deno integrations that would modify unrelated files. The command creates config.toml and does not require cloud login/linking. Before any start, review that generated config and:

- Give project_id a local identifier such as earvins-brew-local. This is not the cloud project reference.
- Keep API schemas limited to public and required standard schemas; do not expose private.
- Disable seeds (`[db.seed] enabled = false`) and anonymous customer Auth. Customer ownership uses private guest sessions; Auth remains for local test staff.
- Enable only local email/password and TOTP needed for the test accounts; use local mail capture. No real email/phone provider or external redirect should be configured.
- Check the generated PostgreSQL major version. Without a hosted metadata read, version parity is unverified; do not claim local parity or contact the hosted DB to obtain it. Use known local supported settings and confirm parity later with approval.
- Bind local services to loopback where supported and verify Docker port publication. The local stack has development defaults and must not be exposed to café LAN/public traffic.
- Keep .env.local unchanged. A separate test process must receive only local URLs/keys in memory, never load Next.js .env.local, and reject any non-loopback HTTP/DB endpoint.

The checked common ports 54321, 54322, 54323, 54324, 54327, 54329 and 8083 were free at inspection time; recheck all ports listed in the generated config before starting. Optional services/shadow databases may use additional ports.

## Exact startup and migration commands — require later local migration approval

**supabase start may apply migrations and seeds automatically on first initialization. It is not just a harmless engine start. Do not run it before approval for local migrations.** This phase deliberately stops before it.

Once Docker is healthy, config is reviewed and LOCAL migration execution is approved, run from the project root. Capture CLI output in memory because it normally prints local keys; do not paste or persist that raw output in reports:

```powershell
Set-Location -LiteralPath 'C:\Users\nico\Documents\Earvins-Brew-Website'
$localSupabaseStartOutput = & npx --no-install supabase start 2>&1
if ($LASTEXITCODE -ne 0) {
    throw 'Local startup failed; review diagnostics privately without sharing credentials.'
}
Remove-Variable localSupabaseStartOutput
Write-Output 'Local Supabase started successfully.'
```

This uses local config, downloads container images and initializes the local cluster. No Supabase login/link/cloud project is needed. With the existing migrations present, expect 001 -> 002 -> 003 in timestamp order. Inspect local migration history before issuing any further migration command; never replay the raw SQL manually after startup has already applied it.

If startup leaves pending local files, first inspect the local history, then apply only the pending files:

```powershell
npx --no-install supabase migration list --local
# Only if the list confirms pending local migrations:
npx --no-install supabase migration up --local
```

These commands are a prepared procedure, not commands run during this phase. Do not use login, link, db push, --linked, a hosted --db-url, or remote reset. Do not start a disposable SQL test file as a production migration.

Default local services should then be API http://127.0.0.1:54321, PostgreSQL 127.0.0.1:54322, Studio http://127.0.0.1:54323; verify actual config rather than guessing. Keep the running website on its existing mocks. Later shutdown uses `npx --no-install supabase stop`, not destructive no-backup/reset flags. Preserve local volumes until a reviewed fresh-database rehearsal is explicitly needed; cluster-level custom roles must be considered before replaying migrations after a reset.

## Local-only test preparation

Use two separate layers. The existing PGlite script remains a fast isolated SQL test; it does not contact Supabase or prove real Auth/Storage/concurrency:

```powershell
node scripts/validate-database-schema.mjs
```

For the real local stack, prepare an integration harness that hard-rejects non-loopback endpoints before connecting, does not load .env.local, never logs keys/cookies/hashes, records only assertions, and creates synthetic identities through **local Auth APIs**. Local test identities are not hosted accounts. Keep their temporary credentials in memory and clean up only the isolated test environment. Use local TOTP enrollment/challenge verification to obtain authentic AAL2 tokens, rather than forging JWT claims or merely inserting auth.users rows.

| Test group | Planned assertions on real local services |
| --- | --- |
| Auth / RLS | Unsigned and unrelated authenticated requests cannot read/write orders. All 16 application tables have RLS. AAL1 staff and developer tokens fail privileged actions; real AAL2 succeeds. Role revocation takes effect on the next request. |
| Developer-only creation | MFA developer inserts a product; café admin/customer INSERT, bulk INSERT, upsert and permanent DELETE fail through PostgREST. No role self-promotion. |
| Café admin | Existing product edits/prices/options/availability/archive/restore work; protected ID/QR/path fields and initial image creation fail. |
| Guest sessions | Dedicated server test connection uses SET LOCAL ROLE in transactions and has no raw table grants. Generate random tokens in memory, store hashes only, verify ownership across two guests, refresh/retry and expiry/revocation. Browsers cannot execute private guest functions. |
| Storage | Developer creates the first image slot/object with actual WebP bytes; admin replaces via Storage update, but cannot INSERT/upsert/delete or rename into an empty slot. Only published images are customer-readable. Verify MIME/size restrictions, no private-schema exposure and broad-policy resistance. |
| Concurrency | Use 5–10 independent PostgreSQL client connections initially and submit 100 requests in batches; assert unique queues for distinct orders, one committed order/allowance for identical retries, conflicts for different payloads and enforcement of guest/IP/table limits. Increase load only within local resource limits. |
| Manila midnight | In the disposable database only, use the test clock under trusted operator control. Hold allocation lock on connection A, block connection B, advance the clock across midnight and release A; verify B uses the new date. Keep previous rows, check 001/999/1000 behavior, cancellation no-reuse and restore the real clock. Production never accepts a client clock. |
| Payment / expiry | Race hold/payment versus expiry on independent connections; cancelled orders cannot prepare. Test paid-cancellation capability, pending manual refund and no automatic refund, duplicate refund rejection and terminal completion. |

Real tests must be adapted from supabase/tests/schema_security.sql. That file currently depends on PGlite test helpers and leaves fixture state for the JS runner; do not pass it blindly to supabase test db or run it against any hosted database. Never install its fake Auth functions, synthetic claims, disabled trigger, broad Storage policy or test clock into production. Integration fixtures/configuration do not exist yet; their preparation/execution follows the approved local stack startup. Raw Storage metadata SQL is not evidence of actual file API behavior.

## Resource requirements and current blockers

Supabase's full local stack recommends at least roughly 7 GiB RAM for services; plan around 7–8 GiB container headroom plus Windows, browser and Next.js memory. With 15.4 GiB total, this laptop may run it with other heavy apps closed, but available RAM/WSL limits need checking after installation. Do not change .wslconfig, BIOS or security settings automatically. Leave tens of GiB of disk headroom for downloaded images/volumes; about 180 GiB is currently free. First image downloads need internet access and may be slow. CPU virtualization reports enabled; WSL 2 and Linux engine readiness remain unverified.

Current blockers: WSL runtime, Docker Desktop/Linux Engine, Supabase CLI and config.toml are missing. Software installation/reboot requires user approval first. Container startup can apply migrations, so startup also awaits explicit local migration approval. The hosted project remains completely out of scope.

Official references: [Microsoft WSL](https://learn.microsoft.com/en-us/windows/wsl/install), [Docker Windows installation](https://docs.docker.com/desktop/setup/install/windows-install/), [Docker free-license eligibility](https://docs.docker.com/subscription-billing/desktop-license/), [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), [local workflow and resource guidance](https://supabase.com/docs/guides/local-development/cli-workflows), [configuration reference](https://supabase.com/docs/guides/local-development/cli/config).
