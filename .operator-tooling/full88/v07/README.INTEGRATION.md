# V08 controlled V07 operator-tooling integration

Offline operator tooling only. No application route, Worker import, initializer entry point, session loader or production approval port is connected. The six source modules and immutable inputs are byte-identical to the approved V07 seal. Tests use synthetic identities and in-memory approvals in tests/, outside src/ and generated dist/. Test fixtures must never be used as live authority.

The dot-prefixed directory is deliberate: the unchanged root TypeScript wildcard excludes it. Run the supplied package-local strict TypeScript and lint checks explicitly. No root compiler options, application scripts, dependencies or existing initializers have changed. The runtime input-v06 directory must stay beside src/ and dist/ so immutable packet and image loading resolves correctly. It contains public catalog/source metadata and images, not live authorization material.

Private package; no publish/deploy/start/install hooks or live CLI are provided. productionCoordinator() always rejects. A separately reviewed trusted operator/session/approval implementation is still required. Do not import the tooling from src/app, public assets or a Worker entry. Do not copy tests/, evidence/, development dependency links or synthetic authority into a future live runtime artifact.

Targeted checks: use existing pinned development dependencies and Node 24; run `node --require ./network-deny.cjs tests/run.mjs` then `node check.mjs` from this directory. The latter builds two local ESM bundles and checks their fail-closed entry; it does not deploy. All resulting evidence and bundles are ignored/generated, never source authority. No installation is required or authorized. The local node_modules link is development-only and is not a portable dependency or approval.

Restoration: no pre-existing application files were edited by V08. The 20 inherited V03 uncommitted paths are baseline source, not V08 changes. Review the outside-worktree restoration manifest before removing only the explicitly inventoried V08 tooling files. Never reset/clean the repository, discard inherited work, or alter canonical files, databases, demo processes or protected evidence. No rollback was executed.

The package-local .gitattributes disables Git text normalization for all reviewed bytes and image inputs. Verify Git index/blob hashes as well as working-file hashes before any commit or later checkout.
