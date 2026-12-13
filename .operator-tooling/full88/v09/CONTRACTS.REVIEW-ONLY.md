# Injected boundary contracts — review only

## Protected approval backend

`ProtectedApprovalAdapter` implements the existing V07 ApprovalPort without changing it. It independently checks exact request/base binding, phase, attempt, expiry, schema hash, backup and owner-rule admission returned by a trusted injected backend. Both the V07 artifact digest and a separately supplied V09 code digest are passed through the boundary. Tests use synthetic digest strings and in-memory records only. A computed code hash is not an independently approved authority record.

The real backend must authenticate existing approved authority and artifact custody independently. `authorityVerified: true` is a typed result of that trusted verifier, NOT a browser flag, checkbox, operator claim or substitute for signed authorization. No real verifier, private-key access, approval creation or signing code is supplied.

Backend methods:

- inspect: privately locate an independently approved record; return only an AUTHORIZED, independently verified exact-bound grant. Revoked, consumed, absent or incorrect records fail before transport. Session admission precedes consumption.
- atomicConsume: one serializable/durable transaction consumes the exact grant and acquires an exclusive project lease. Compare binding, adapter digest, approved deadline and current state in that same transaction. Prevent parallel processes, replay and expiry-based reuse. Unknown responses are never retried.
- assertExclusive: independently validate the current consumed grant, exact lease, binding, deadline and absence of revocation or unresolved hold. The coordinator's local mutex is supplemental, not distributed safety.
- atomicTerminal: durably close a fully confirmed outcome, close a no-write rejection, or retain HOLD on partial/uncertain writes. Unknown consumption/terminal responses or process crashes must conservatively retain a reconciliation hold across expiry/restarts. Returning a success while silently dropping such a hold violates the required backend contract. The adapter cannot manufacture persistence or repair an unknown backend transaction by retrying. Release of uncertain state requires separately authorized reconciliation.

In-memory test Maps model these obligations across two adapter objects; they do not demonstrate real cross-host durability, transactions or crash recovery. The actual persistence, permissions, custody, audit/retention and atomic failure behavior remain unimplemented and require independent acceptance.

## Developer session verifier

`SessionBoundary` requires an independently verified evidence result bound to the exact request and approved opaque identity reference, active confirmed non-anonymous account, active Developer role, AAL2, valid issue/expiry times and approved maximum lifetime. It preserves the V07 SDK admission requirement of exactly one verified TOTP and zero unverified/unexpected factors without accepting or displaying factor IDs. A policy ceiling of 15 minutes is enforced; the caller must separately supply the approved lifetime, which may be shorter. It does not change any MFA or receipt deadline.

Revalidation cannot change the opaque admission reference, issue time or extend the originally admitted expiry. A fresh login, refresh or substituted session cannot be silently accepted as revalidation. Expiry, AAL downgrade, identity mismatch and unverifiable evidence stop execution. The verifier must check actual account/role/session revocation and provenance through the reviewed private mechanism. No JWT decoding, signature handling, credentials, cookies, MFA or real identifiers are processed by this implementation.

The session/authority providers are trusted injected implementations, not user-supplied JSON. Policy references and session evidence may be sensitive in real use; private custody/processing approval is mandatory and not granted by these tests. The provider itself must not refresh, reauthenticate or create a replacement admission.

## Supabase transport driver

`BoundedTransport` accepts only the pinned project, authenticated restricted Developer-session RLS context, zero automatic retries and no automatic refresh or reauthentication. The `authenticated` database role means the existing pinned active Developer's Supabase session, not an unrestricted database password. Do not substitute service_role, a database operator or the guest application login; guest-order credentials do not authorize catalog initialization. Real RLS/grants remain authoritative.

Only named V07 catalog/table operations are supported. Mutations must match their independently approved phase. Inserts must exactly match pinned packet rows; table inserts contain only table number and active state. Image uploads must match approved bytes/hashes. Only the two reviewed RPCs, exact argument sets and owner prices/availability are allowed. No historical order relation is available. Selector lookups retain the existing explicit relation keys and readback contracts.

Each operation receives an AbortSignal and a beforeDispatch callback. The driver must invoke the callback immediately BEFORE its only HTTP request, with exact method, project origin and endpoint pathname. The callback rejects duplicate, wrong-origin/path/method, expired-session and expired-approval dispatches. No secret headers, query strings, tokens or bodies are accepted by the accounting callback. The driver must prohibit redirects, hidden requests, automatic SDK retries, session refresh and reauthentication; it must preserve the reviewed SDK parameter/query semantics, including selector null predicates, row bounds, Storage no-upsert and version fencing.

Driver success must mean provider/SDK success and complete validated response reading. Only then may it return the exact operation tag and normalized data/acknowledgment. The wrapper validates reply shape and leaves exact row/price/image readback to V07. A null acknowledgment alone is not evidence of successful provider execution. A real driver must never convert an SDK/provider error into that acknowledgment.

The per-operation timeout is bounded to at most eight seconds and clipped by both lease and session expiry. There is no phase deadline extension. Timeouts/unknown write responses make the coordinator stop and require reconciliation. Abort is a request to stop transport, not proof that a remote write was cancelled: a synthetic late-commit test demonstrates this. Existing writes are never automatically rolled back, repeated or compensated.

`authorizedDispatches`, read/write dispatch counters and blocked callbacks count driver-authorized HTTP attempts. They are not proof of bytes reaching the wire or server commits. A separately reviewed real driver must instrument every actual attempt at the SDK HTTP boundary and retain accurate sanitized final accounting. All actual hosted HTTP counts in this task are ZERO. Logical V07 counters, test model mutations and synthetic callback counts must not be reported as real database or HTTP results.

## Separate approvals and live blockers

Real protected backend/session verifier/SDK HTTP driver remain unconfigured. Before any live use: independently review this V09 code; approve the exact code/authority binding and protected custody route; accept actual backend durability/exclusion/hold behavior; verify pinned runtime and official SDK, no-retry/no-refresh behavior and account/session permissions; satisfy schema/RLS/ACL and coherent backup/restore acceptance; then obtain fresh phase-specific owner approval through the existing authority. No service credential fallback or synthetic authority is permitted.

No safety of a cloud host or this laptop is inferred. No V: access, memory-exposure acceptance, protected v09/i04 replacement, MFA operation, hosted initialization, deployment, public route or checkout approval is included. Original source pins and recovery authority remain unchanged.
