# Core-only npm release

This is the current release contract for the Core 0.9 migration proposal. It is
not release acceptance. The inventory projection, Candidate v1/v2 coexistence
and exact unreleased registrations are reviewed in the bound authority decision
files. The first-release publication guard is still active. Historical paired Core/Demo evidence cannot authorize this path.

## Ownership

The seven complete product applications belong to
[konnilabs/xtend-demos](https://github.com/konnilabs/xtend-demos). Their Electron,
model-runtime, application-browser and PHP-FPM results belong to that repository.
They are not dependencies of the Core npm publish job. An independent migration
audit may still fail on Demo evidence without changing Core release requirements.

Core keeps its published packages, XTend MCP, deterministic framework fixtures
and runnable documentation examples. Core's own runtime, browser security,
PHP/Laravel, package, type and API checks remain mandatory.

The current Core Nightly captures authenticated committed Core source and prepares
one immutable candidate set on Node 24. Both pinned Node lanes run the existing
strict source/schema and isolated installed-consumer checks against those same
candidate bytes, then execute the complete Core Nightly suite plan. It does not
substitute the frozen 0.9.0 Demo checkout for a 0.9.1 Core consumer. The independent
paired migration audit and `scripts/product-candidate-canary.cjs` retain their
exact Demo pins and all product, ownership and integrity assertions; they remain
separate from current Core Nightly acceptance.

## Immutable contracts

| Concern | Contract |
| --- | --- |
| Profile | `xtend.npm.core-only.v1` |
| Candidate manifest | `xtend.product-candidates.v2` |
| Release artifact | `xtend.release.artifact.v2` |
| Installed consumer canary | `xtend.release.canary.v2` |
| Evidence envelope | `xtend.release.core-evidence.v1` |
| Producer runtime | Node `24.18.0`, npm `11.17.0` |
| Installed consumer lanes | Node `24.18.0` and `26.5.0` |
| Mandatory Core security browser lane | Node `24.18.0` |

Core contracts bind the exact Core source SHA and immutable package bytes. They
reject `demoSha`, `demoRepository`, `productEvidence` and `unionEvidence` fields.
The legacy v1 candidate manifest remains a separate paired migration-audit
contract; its Demo identity cannot be relabeled as Core v2 evidence.

`scripts/release/inventory.json` defines the registered public packages and their release
groups (currently eleven, including `@ccslabs/xtend-rmt-kernel`). Selection must preserve the exact dependency closure. Consumer evidence
must cover both the complete registered SDK and the selected release with its pinned registry
dependencies. Existing package versions, provenance checks and immutable artifact
identities remain enforced.

## Source and authority gates

`core-source-artifact` captures committed Core source and binds the source SHA,
workflow run and attempt, archive and manifest digests. The private source
provider rejects missing, extra or substituted members. Schema assertions execute
against this provider and its authenticated local dependency closure.

The following files must be independently reviewed from a fresh final capture:

- `scripts/release/core-projection-policy.json`
- `tests/schemas/core-release-inventory.json`
- `development/core-release-authority-decision.json`
- `development/core-candidate-authority.json`

Pending/null decisions are blocking. Candidate v1 must retain its genuine fixed
historical complete authority and history. Candidate v2 needs an explicit initial
unreleased registration and an explicit parallel-profile family decision. Existing
v1 contracts remain active; this migration does not deprecate them. The closed profile registry represents both active profiles with exactly one
current version in each verified context. Its exact source/authority registration
is recorded in the reviewed decision files; a structural mapping alone cannot authorize a release. No generated scan, historical green
report or metadata edit may invent a released fingerprint or retire the separate
first-release publication guard.

The schema scanner is private release tooling. The root package exports
`candidate-integrity` and the public runtime/tooling helpers, but does not export
`schema-inventory` or package the entire `tools` tree. Public tooling directories
are enumerated explicitly. The Demo migration audit still needs its remaining
dependency on the former public schema API reconciled; that work must not restore
a Demo dependency in the Core publish chain or silently drop audit assertions.

## Preparation, preflight and publication

Preparation requires a clean committed source, authenticated Core capture and
reviewed authority before producing release bytes. Build checks must reject stale
committed generated assets. Packing, installed consumers, raw evidence and sealing
must refer to the same immutable candidate set.

The Core default workflow retains `full-release-gates`,
`rmt-vnext-primitive-gates`, `package-structure`, `conditional-network-evidence`,
`node-native-toolchain-smoke`, `xtend-mcp-vscode-smoke` and
`laravel-release-gates`, plus authenticated Core source, installed consumers and
Core security evidence. `release-seal` binds their results to the artifact.

CLI preflight verifies Core authority before invoking npm. Direct publisher
preflight performs the same check before registry reads and retains a failure
ledger. A production prepared-plus-canary artifact can preflight without a seal,
but requires authenticated current Core source/run inputs. A sealed artifact
revalidates stored evidence at its original `sealedAt`; resuming cannot refresh
old evidence by rewriting timestamps.

Actual publication additionally requires the original sealed artifact identity,
source-level retirement of the initial-authority guard and a separately authorized
publish action. Registry collisions, dependency drift, missing provenance and
concurrent publish locks continue to fail closed. Do not bypass these controls
to finish the migration.

## 0.9.1 first publication review (pending)

[Run 695](https://github.com/konnilabs/xtend/actions/runs/48879301650)
qualified commit `308b49126e7b31be591a28591a524813ada53afd` for preparation.
Keep artifact `16579902426` as evidence for that commit only. Its bootstrap
allowlist is empty. A different commit must receive its own seal.

Run `node scripts/release/cli.cjs review-first-release` from the checkout.
The command reads the public registry and the local policy and reports all
packages in dependency order. Exit 2 indicates outstanding decisions. Exit 1
indicates a failed check or lookup. Even exit 0 only completes this review.
The command cannot confirm private permissions or OIDC configuration.

### Package decisions

Public npm observations on 2026-12-12, subject to a fresh registry check.
An absent public record does not establish ownership. Each pending decision
requires an owner to verify the scope, name, public access and supported
first-upload method. Record a concrete review reference for each approval.
Keep pending rows out of [the active plan](../scripts/release/bootstrap-plan.json).

| Package | Target | Registry and owner action |
| --- | --- | --- |
| `@ccslabs/xtend-rmt-kernel` | 0.9.1 | Absent, bootstrap pending |
| `@ccslabs/xtend-rmt` | 0.9.1 | Absent, bootstrap pending |
| `@ccslabs/xtend-fabric` | 0.9.1 | Absent, bootstrap pending |
| `@ccslabs/xtend` | 0.9.1 | Existing, verify publisher and target version |
| `@ccslabs/xtend-compiler` | 0.9.1 | Absent, bootstrap pending |
| `@ccslabs/xtend-maraca` | 0.9.1 | Absent, bootstrap pending |
| `@ccslabs/xtend-cli` | 0.9.1 | Absent, bootstrap pending |
| `@ccslabs/xtend-xsurface-shard` | 0.9.1 | Absent, bootstrap pending |
| `@xtend-material/core` | 0.1.0 | Absent, bootstrap pending |
| `@xtend-material/maraca-tailwind` | 0.1.0 | Absent, bootstrap pending |
| `@ccslabs/xtend-mcp` | 0.2.1 | Absent, bootstrap pending |

For each reviewed direct bootstrap, place its exact `name`, confirmed
`ownershipVerified` and `directPublishAllowed` booleans and an `approvedPlan`
evidence reference in the active plan. If direct bootstrap is unavailable,
resolve that package's registration path before the final capture. Never
upload a placeholder at a target version. Check [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
for every package against `konnilabs/xtend`, `xtend-default-gates.yml` and
the `npm-publish` environment. Keep provenance required.

### Source decision and cutover

1. Preserve the legacy v1 audit and its original release history. Review
   the Core v2 declaration and authoritative set against a fresh authenticated
   capture. The proposed set hash at the preparation checkpoint is
   `sha256:70e71098aae9c9c2aef83cf0170d26276de38ff6309d9d518d21294638f03fd3`.
   It is a comparison value only. The recorded release hash remains null.
2. Before merging for publication, obtain separate source retirement review.
   Retire the initial exception in the scanner and reconcile the candidate
   decision, unreleased registrations, validators and projection digests
   together. Preserve regression coverage for the pre-retirement state.
   Changing the boolean alone leaves the registration checks inconsistent.
3. Validate a clean committed capture on both pinned Node lanes, including
   the schema, source, release and bootstrap checks. On final main, run
   prepare-only with no resume ID and the full inventory. Verify the new
   receipt, both consumers, the selected bootstrap list and all eleven archives.
4. Only after explicit publication approval, use the new sealed ID at the
   identical SHA. Reconcile any existing versions against the sealed bytes
   and provenance before attempting uploads.

## Demo handoff

Demo installation can consume legacy paired v1 candidates or explicit Core v2
candidates. For v2, the Demo SHA belongs to the Demo checkout and evidence context,
not the Core manifest. Both paths verify candidate bytes and isolated installed
dependency resolution. Exact source pins must only change to real, reviewable
commits; no integration-tree hash is a commit or a valid replacement pin.

Before final acceptance, reconcile the remaining Demo schema-audit API dependency,
regenerate/check MCP knowledge, run the complete schema and mutation suites, and
produce fresh evidence on the pinned runtimes. A local syntax or fixture result
does not substitute for these gates.


## Private migration audit

The Demo repository prepares a separate, exact clean Core checkout for migration
checks. `tools/schema-inventory/source-audit.cjs` validates the committed source
and executable dependency closure before exposing the private scanner. It is not
an npm export or a runtime dependency of the products. The source audit verifies
candidate archive bytes, installed closure and resolution, 24 historical authority
sources, all 103 selected IDs and their historical governance. The independent
migration canary supplies its already pinned source checkout to the Demo tests.
Core release preparation, seals and publication do not consume this audit.

The existing Demo pin must be updated only after the audited Core commit is
reviewed and durably available. A local integration tree or local review snapshot
is not a replacement remote pin. Exact Core projection/authority verification and the initial-publication guard
remain mandatory and unchanged.

## Compatibility preserved in the local migration

The public `interface CandidateManifest` retains the complete legacy v1 shape,
including `demoSha`. `LegacyCandidateManifest` is an alias to that interface;
`CoreCandidateManifest` is separate. Shared selectors explicitly accept the union.
The original interface remains augmentable. These API decisions do not approve
new exact declaration-byte bindings or retire the first-release guard.

Core produces and validates `xtend.release.canary.v2`, including its Core profile,
source, package/build digests and installed-consumer evidence. Historical
`xtend.release.canary.v1` evidence remains v1 and cannot authorize a Core v2 release.
Legacy candidate, artifact and canary v1 contracts are not deprecated here.

Maraca preserves historical `false`, `0` and empty-string fingerprint inputs: the
producer normalizes them to null before validating. The config loader validates
the same normalized meaning without rewriting the stored config or its digest.
Absent/null and valid lowercase SHA-256 values retain their behavior; malformed
truthy values, wrong service-source hashes and changed config fingerprints still
fail. The reviewed exact source/shape registrations are recorded separately in
`core-unreleased-registration.md` and the bound decision files.

## Closed profile registry

Only the Candidate, Artifact and Canary families support the explicit paired
Legacy-v1 and Core-v2 mapping. They use `profileCurrents` instead of global
`currentVersion`/`activeSchemaId`; all other families retain the one-active-version
rule. The internal Legacy context is `legacy-paired-audit`; this does not add a
profile field to historical v1 payloads.

The source provider assigns context only after authenticating the committed Git
closure. Payload claims, copied providers, uncommitted proposal transports and
missing or contradictory contexts cannot select a profile. Productive resolution
requires the hash-bound decision, complete Core source membership and exact
inventory bytes. Pending decisions always reject; no highest-version or other-
profile fallback exists.

The generator can emit a draft only from a verified context. Baseline acceptance
rejects these profile families before mutating lifecycle or accepted observations.
The Candidate Authority guard preserves active historical v1 and its unchanged
release facts, independently verifies complete current v1/v2 authorities, and
requires a separate exact coexistence registration. The narrow historical initial
authority exception and the first-release publication guard remain unchanged.

## Migration-only functional evidence decision (2026-10-21)

The user accepted the isolated Chromium CI functional profile for the browser
function condition of the migration. `migration-functional-acceptance.json`
records its exact scope. Both Node lanes must execute the same product assertions
at one committed Core head on fresh GitHub-hosted Linux runners, with complete
ownership and cleanup evidence. The profile explicitly disables the browser
sandbox and provides no sandbox proof. A green function result does not establish
general browser support, stability, release readiness or a merge decision.

`scripts/migration-functional-acceptance.cjs` recomputes both lane observations
from their same-run raw artifacts. It recognizes only the browser-function
condition. Core packages/contracts, current paired Demo handoff, durable source
pins and user review remain separate migration conditions. Existing Core release
security contracts and FirstRelease remain unchanged; the release pipeline does
not import the migration decision. Chromium and Firefox remain test adapters;
no browser or driver becomes a production package dependency.
