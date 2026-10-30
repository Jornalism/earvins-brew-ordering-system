# Phase 6D — LOCAL security implementation

21 October 2026. **LOCAL implementation PASS; private deployment remains blocked.** No hosted access/deployment, paid activation, persistent migration/grant, credential/account change, catalog import, price change or Git write.

## 1. Option C rate limiting: PASS locally

Implemented native burst admission in the Workers preparation entry, before its immutable closed-checkout response. Separate 60-second class budgets: browsing/images **600**, tracking **180**, guest sessions **120**, checkout attempts **60**, admin operations **240**, authenticated session/MFA requests **120**, login **12**. Namespaces 61001–61007 are LOCAL preparation identifiers; verify account-wide uniqueness before future provisioning. Normal LOCAL Next.js 180/minute guest and 240/minute admin protections are unchanged.

Keys are server-derived route classes, not IPs, cookies or caller-supplied user IDs. The helper supports additional hashed **server-verified** guest/staff identity; production authenticated-handler wiring remains a later gated step. Coarse admission already runs in the built Worker. Encoded/trailing/duplicate-slash login paths normalize to the login budget; malformed paths fail safely. Missing/failed bindings return 503; throttling returns private/no-store 429 with Retry-After and no cookie deletion. No automatic write retry was added.

**Fairness:** 25 synthetic verified guests sharing one fixture IP each made six mocked tracking reads; all were admitted under independent identity keys. This is 150 offline calls, not a customer load/capacity test. An actual LOCAL workerd native-binding fixture enforced its tiny two-attempt budget. No IP uniquely identifies a customer; existing DB IP/table challenge/session safeguards remain unchanged. Twenty-five Preparing trackers imply 150 reads/minute, fitting the tracking class's 180 budget, but extra tabs/reconnects can still throttle. Honor Retry-After rather than promising unlimited shared-Wi-Fi use.

[Cloudflare's native API](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) is location-local and eventually consistent, not an exact global counter. Existing transactional PostgreSQL quotas/idempotency remain authoritative across instances. No new DB limiter, KV, Durable Object or paid substitute was introduced. LOCAL support is demonstrated; actual account Free entitlement and hosted behavior still require later authorized verification. No infrastructure was provisioned online.

## 2. Production baseline: PASS in disposable PostgreSQL

`scripts/production-baseline.mjs` builds an ordered, checksummed **001–013 plus proposed 014** manifest. It substitutes the tested conditional-role correction for unapplied production 011, rejects LOCAL capability creation/grants, and checks exact source/proposal consistency. A rehearsal ledger skips all 14 matching entries on replay and rejects changed checksums. The CREATE SQL is not intrinsically rerunnable: a real migration-history ledger is mandatory. No automatic hosted apply tool was added.

The full baseline ran on disposable PostgreSQL 17.11 with **no LOCAL order role**, no network/ports/host or persistent mounts, tmpfs storage and synthetic Auth/Storage stand-ins. All containers were removed. Migration 011's 19 security checks plus four role/rollback assertions passed again; its prior 46-check absent/present-role matrix is reused. **67 total SQL assertions passed** in the final full-baseline rehearsal, plus ledger replay/drift checks. This is not verification of managed hosted Auth/Storage versions or TLS.

Preserve approved migration history: never replay corrected 011 over installed 011. Inspect hosted history and take database/Storage backups before any separately approved application. Prefer a reviewed forward correction where history exists. On failure, roll back the failing transaction; after committed use, restore/recover only through a rehearsed operator plan that preserves later orders. No database reset or automatic old-snapshot restore.

## 3. Exact unapplied permission proposal

`deployment/workers/security-014.proposed.sql` remains **outside automatic Supabase migrations**:

- Adds the fixed, read-only, narrow `private.read_customer_catalog(uuid,uuid)` DTO helper. Explicit visibility/price predicates exclude drafts, holds, archives, inactive categories/sections and unapproved/placeholder prices; approved sold-out products can display. No review/approval actors or private order data in the DTO.
- Grants the guest-server role only that helper and existing `private.resolve_table_qr(uuid)`. Its EXECUTE allowlist is exactly five functions, tested; no direct product/order table privileges, administrative membership or browser guest-RPC grants.
- Tightens the shared customer-visibility predicate so **direct REST/Storage RLS**, not just the Worker projection, excludes unapproved production products. Active staff management access remains separate. This production-only proposal must not be applied to the working LOCAL test catalog.
- Adds a Developer/AAL2-only `public.publish_product(uuid,timestamptz,bigint,text)` invoker wrapper, narrow private definer implementation and private append-only audit. It locks live Auth/role/product/category/section/image state, checks price approval/revision and identity holds, rejects stale edits, and publishes without approving prices or enabling availability.
- The publication trigger permits only the trusted implementation-owner context **plus live Developer/MFA and exact transaction-local product/version/revision**. Context alone gives no permission; browser publication-column UPDATE remains denied. Creation still forces unavailable, unapproved drafts. Publication audit rows cannot be forged/edited/deleted by browser roles.
- Existing authenticated Owner/Admin edit/price-confirmation/archive/restore and image replacement permissions remain; Owner creation/publication and permanent product deletion remain denied. Developer-only category management is retained.
- Table management needs **no new write grant**: retain staff/MFA column-restricted INSERT, database QR default, protected rotation, activity checks and historical table snapshots. Guest validation returns the supplied token's table number, not a token inventory. QR possession never grants order ownership.

Tests verified role/MFA/revocation denial, forged context, stale/repeated publication, image-object requirement, audit immutability, DTO privacy, direct anonymous price-visibility restrictions, exact guest grants, QR generation/arbitrary-edit denial/rotation/deactivation and Owner category denial. Physical image decoding/upload and real Auth token issuance were not repeated; prior applicable evidence is reused.

## 4. Checkout integrity and validation

Actual protected functions in the disposable database verified client-price rejection, authoritative PHP 22 fixture totals, same-key retry at the quota limit, guest isolation despite shared Wi-Fi, two-unpaid and three-new-orders/minute limits, unique daily queues, no partial rejected order, unapproved-price denial and unchanged historical totals after a price edit. **10/hour policy is preserved unchanged; not separately time-window tested here.** All fake orders/counters were rolled back and the disposable database removed. No persistent order was created.

The production entry remains unconditionally closed: environment/test flags cannot activate it. **26 built-Worker checks passed** with the actual native bindings, including forged activation and GET/POST rejection. Permission SQL cannot activate the application. Public ordering still requires owner-confirmed real prices, verified hosted setup/security tests and explicit activation approval; no PHP 1 test bypass ships in the proposed baseline.

| Check | Final result |
| --- | --- |
| Native/boundary/fairness tests | 17 passed; tiny actual LOCAL native fixture plus offline fairness |
| Disposable baseline/permissions/quota SQL | 67 passed; all 14 replay entries skipped; altered checksum rejected |
| Built Workers closed-entry regression | 26 passed |
| Existing offline config / error-Auth regressions | 51 / 24 passed |
| Lint / typecheck / vinext build | Passed; existing nonfatal sourcemap/classification warnings |

Harness corrections: installed Miniflare required its V4-options converter; SQL Owner denial had to call the RPC directly rather than select an RLS-hidden draft; anonymous fixtures had to clear Developer claims; catalog ACL assertion needed a name-to-text cast. These were corrected tests, not weakened policies. No large load/browser suite rerun was needed.

## 5. Preservation, files and next approval

Final LOCAL inventory: **145 products/images, three orders, eight tables, thirteen applied migrations**, zero retained app DB connections. The original three order/item/customization/history fingerprints independently match the existing protected baseline. Disposable tests had no path to persistent volumes or database networking. No product/photo/account/QR/counter write was performed against persistent Supabase.

Audit limitation: the initial broad hash query serialized relation labels rather than full hash records, so it cannot prove a complete pre/post fingerprint match. Corrected final hashes cover 19 relations under ignored `tmp/phase6d-final-preservation.json`; do not misrepresent them as a recovered pre-test baseline. Account/MFA and counter preservation relies on verified no-write/isolation boundaries, not a new complete historical snapshot comparison. Physical image bytes were not rehashed in this phase.

Changed: `src/lib/deployment/burst.ts`; `deployment/workers/entry.mjs`, `wrangler.jsonc`, new `security-014.proposed.sql`; new `scripts/production-baseline.mjs`, `test-phase6d-burst.mjs`; extended `rehearse-phase6c-011.mjs`, `test-phase6b-workers.mjs`; new `supabase/tests/phase6d_production.sql`; this report. Existing Phase 5T error JSON refreshed by its unchanged checker; ignored evidence/build packages generated. Original migrations 001–013, UI/design, references and credentials were not edited.

**Separate approval needed:** applying any corrected baseline/014 grants or RLS/publication changes to a persistent database; provisioning the restricted login; hosted access/migrations; online native bindings/private-access configuration; deployment; public activation. Before PRIVATE deployment, complete production Auth/catalog handler wiring and verified identity integration, private access gate, approved hosted inventory/backup/provisioning and real Supavisor TLS/Free-entitlement checks. Later small hosted CPU/Images tests require deployment approval. The closed entry stays until those gates are explicitly reviewed.
