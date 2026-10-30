# Phase 6C — security approval decisions

21 October 2026. **Preparation complete; NOT ready for private deployment.** No persistent database access/changes, hosted access, infrastructure, account changes, deployment or Git operations.

## 1. Migration 011 rehearsal: PASS

**46 checks passed on real PostgreSQL 17.11:** 23 with the optional LOCAL role absent, 23 with it present. Dependencies 001–010 and proposed 011 ran in disposable containers: network=none, no ports, read-only root, tmpfs database, no host/persistent mounts, cached image only. Both containers were removed.

Each case reused 19 focused checks: Developer AAL2 success; Owner/Admin/anonymous/AAL1/banned/deleted/revoked denial; active/archived-product and retained-data dependencies; exact-name/version checks; direct DELETE/forged-audit denial; audit actor, removed-ID reuse and history protections. Four additional assertions covered role absence/presence, fixture rollback, successful-removal rollback and **failure after removal/audit restoring the section without an audit row**. The absent case never creates a LOCAL role.

Auth/MFA claims were synthetic SQL fixtures, **not real Supabase Auth/JWT issuance**. An initial harness assertion expected 20 existing cases rather than 19; corrected only that count and reran. Its container was also removed.

**Ready for separate application approval:** `deployment/workers/migration-011-production.proposed.sql`. Only three optional-role revocations change; authorization, dependencies, RLS, audit and history safeguards remain unchanged. Use only in an *unapplied* production migration baseline, not over installed 011. Hosted state must first be inspected with separate approval.

Replay: `node scripts/rehearse-phase6c-011.mjs`. Machine evidence: ignored `tmp/phase6c-rehearsal-results.json`. Isolation—not a repeated persistent fingerprint audit—establishes that the rehearsal could not touch the 145 products/images, historical orders, tables, accounts or counters.

## 2. Exact permission proposal — NOT implemented

Retain existing RLS, MFA/current-account checks, price approval and historical snapshots. No administrator/service-role application credentials or direct guest table grants.

| Area | Required change or retained boundary |
| --- | --- |
| Catalog | New **`private.read_customer_catalog(p_section_id uuid DEFAULT NULL,p_product_id uuid DEFAULT NULL) RETURNS jsonb`**. Fixed read-only SQL, empty search path, narrow SECURITY DEFINER DTO. Explicitly enforce existing customer visibility plus active category/section, approved non-placeholder prices, no draft/archive/identity hold; include active options and section navigation. Approved sold-out items may display but cannot order. Return public fields only—not review provenance, approval actors, guest data or raw storage metadata. |
| Guest permissions | Revoke default PUBLIC/anon/authenticated/service-role EXECUTE on the new helper; grant only `earvins_guest_server`. Grant that role EXECUTE on **existing `private.resolve_table_qr(uuid)`**, not table SELECT. Restricted `earvins_guest_app` login may assume only that role. Audit exactly five permitted functions: create_guest_session, place_order, read_customer_catalog, read_guest_order, resolve_table_qr. No LOCAL overlays/bypasses. |
| Images | Reuse private bucket, existing published-image RLS, WebP/1 MiB and authenticated replacement/delegation/deletion restrictions. Worker checks current visibility and price eligibility before every image/304 response; private caching and redirect rejection remain. **No new Storage write grants.** Published photos remain customer-readable, not confidential merely because the bucket is private. |
| Developer publication | Existing Developer/AAL2 draft creation stays. Publication is currently absent/blocked by 012. Propose **`public.publish_product(uuid product_id,timestamptz expected_updated_at,bigint expected_price_revision,text reason) RETURNS jsonb`** and private append-only publication audit. Lock active Developer/Auth/role and product state; require exact approved prices, non-placeholder provenance, image object, active category/section and no hold. Publish only—never auto-approve prices or enable availability. |
| Publication guard | A separately reviewed migration must adapt `private.force_product_draft()` for that narrow protected publisher. Keep publication column UPDATE unavailable to browser roles. Exact transaction-local context must additionally require Developer/AAL2 and a trusted narrow execution path: **a GUC/boolean alone is not authorization**. No trigger disabling. Full implementation review/testing precedes application. |
| Owner/Admin | Reuse authenticated JWT, MFA/RLS atomic editor, explicit full-price confirmation, availability, image replacement and archive/restore. No product INSERT/permanent DELETE, publication, private Developer drafts or category-definition management. |
| Categories/tables | Category creation/rename/order/removal stays Developer/AAL2-only. Staff may assign existing sections. Reuse staff table INSERT restricted to table_number/is_active, database QR default, restricted updates, rotation RPC and active-only resolver. No arbitrary QR update, table DELETE or new table-management grants. Resolve only the supplied token; no customer token inventory. |
| Checkout | Retain server-managed hashed guest sessions, secure cookies/CSRF, authoritative prices/options, approval gate, guest ownership, idempotency and atomic Manila queues in the protected transaction. QR/order UUID alone never grants ownership. |

**Required tests for the proposed changes:** restricted-login allowlist/direct-table denial; anonymous RPC denial; draft/hold/archive/inactive/unapproved exclusion; sold-out/option/DTO correctness; no private fields; image/revocation restrictions; Owner creation/publication denial; stale/concurrent publication and forged-context rejection; audit/rollback; QR rotation/deactivation with old-order snapshots unchanged; checkout ownership, approval, idempotency and queue regressions.

These helper/publication changes require **new reviewed privileged SQL**; none was prepared as an executable migration or applied here. Preserve RLS and explicitly test the definer DTO against its predicates. Review existing direct REST column exposure during hardening; Worker projection alone does not hide raw-table columns. Production imports must not copy LOCAL bypass/publication authority or automatically publish unapproved products.

## 3. Recommend C — native bursts + existing DB controls

| Option | Assessment |
| --- | --- |
| A: native API alone | Low overhead; shared across Worker instances within a location, but permissive/eventually consistent. Not an exact global counter or order-integrity mechanism. |
| B: existing Supabase controls alone | Authoritative cross-instance checkout quotas/idempotency, but no cheap catalog/status/Auth ingress shield. New DB writes for every read waste resources. |
| **C: minimal combination** | **Recommended for 25–100/day, 10–25 concurrent:** native burst admission before expensive work; PostgreSQL remains authoritative for orders, ownership, prices, quotas and queues. No new DB limiter, KV, Durable Object or paid service. |

Proposed integration only:

- Separate browsing/images, tracking, session creation, checkout attempts, staff login and authenticated admin budgets. Use server-derived route keys; identity limits follow guest/staff validation. Never trust query IDs or unlimited attacker-chosen cookies as identity.
- Hash identifiers; no raw tokens/IPs in logs/keys. Coarse pre-auth route budgets protect validation work. Trust peer IP only at the verified Cloudflare ingress boundary; shared café IP/table traffic is an aggregate risk signal, not a unique customer or permanent ban.
- Preserve DB **3 new orders/minute, 10/hour, two unpaid**, IP/table safeguards and same-key retries. Retries may consume ingress attempts but must not consume another *new-order* allowance. Honor Retry-After; never exempt unlimited same-key spam.
- Ten Preparing trackers produce about 60 reads/minute; twenty-five produce 150. Separate tracking from browsing/checkout budgets to avoid starvation. Current LOCAL 180/minute guest and 240/minute admin caps remain unchanged.
- Fail checkout closed on DB failure; return retryable write failure if its limiter is unavailable. Retain MFA, CSRF and bounded connection admission.

[Cloudflare documents](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) location-local, asynchronous enforcement and warns against IP-only identity. This is not an exact worldwide ingress ceiling. Approve a short numeric budget matrix and bounded LOCAL tests before implementation; confirm Free account availability without activating Paid services before provisioning. No new capacity claim or hosted entitlement verification occurred.

## 4. Approvals and remaining blockers

1. Approve corrected 011 for the reviewed **unapplied production baseline**, after authorized hosted inventory/backup—not application to either real database now.
2. Approve preparation/disposable testing of the catalog helper, existing QR EXECUTE grant and five-function audit; separately approve publication/audit/guard implementation.
3. Approve architecture **C**, followed by LOCAL-only binding/configuration tests with explicit budgets. Create no online resources yet.

Private deployment still needs those implementations/reviews, private access gate, production route wiring, authorized hosted preflight/backup/provisioning, actual restricted-login Supavisor TLS and later small hosted CPU/Images tests. Owner price/option confirmation and explicit public activation remain mandatory. Phase 6B's immutable closed entry remains untouched.

**Files added:** this report and `scripts/rehearse-phase6c-011.mjs`; machine results are ignored under tmp/. Focused script lint passed. Phase 6A/6B evidence reused; no application edits, full build/browser reruns, load tests or persistent database operations.
