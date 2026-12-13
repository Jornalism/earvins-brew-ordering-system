# V09 offline injected adapter boundaries

This package sits beside the exact, unchanged V07 package in the V09 worktree. It is not a new authentication system or recovery authority. There is no live CLI, public route, SDK client, credential loader, network backend or session implementation. `productionAdapters()` always rejects. `prepareInjectedCoordinator()` requires all three explicitly injected dependencies and creates a single-phase V07 coordinator context.

The five new modules are contracts.ts, approval.ts, session.ts, transport.ts and wiring.ts; no V07 source module is replaced. The package name V09 describes this operator preparation, not the protected historical recovery v09.

Run `node --require ./network-deny.cjs tests/run.mjs` and `node check.mjs` with the pinned Node 24 runtime and existing development dependencies. No install is needed. The ignored development dependency junction is not a runtime artifact. The build intentionally preserves external relative imports into `../v07/src`; distribute/review the two sibling packages together. Never import the tooling from customer/admin browser code, Worker handlers or production initializer entry points.

Tests and synthetic authority implementations live only in tests/. Generated dist/ and evidence/ are ignored. The runtime bundle check rejects bundled fixtures and SDK client creation. The unchanged root application's TypeScript wildcard excludes this dot directory, so package-local checks are explicit. `.gitattributes` preserves exact source bytes without Git newline conversion.

See CONTRACTS.REVIEW-ONLY.md for trust boundaries, required backend guarantees, custody restrictions and approvals. All recorded test outcomes are offline simulations, never hosted acceptance. A source manifest or review hash does not create an authentic approval binding.
