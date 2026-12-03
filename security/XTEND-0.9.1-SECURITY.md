# XTend 0.9.1 security update candidate

Prepared on 2026-12-03 against `b0427b80d5e6c2d1e604755daeb5a01c77b22efb`.
Core packages use 0.9.1. The separately released MCP package uses 0.2.1 so its
credential logging correction can ship as well.

## Scope and traceability

The account-visible Daybreak inventory contained 21 canonical XTend findings:
nine observations overlap existing hardening, nine new repository-scan findings
and three additional commit-scan findings. The completed repository scan is
`wfr_f9e1cfb1669e57588101dd8314b3cceab85088787b018f187a81e264db98897d`,
output `wfo_dd4838acce923eca9c53b3d962a9d78d0a0971e2dda1bde287b9aa144cd9dbdc`.
The scan target is the base commit above. Findings remain open in Daybreak;
source changes and local regressions do not constitute a new scan or closure.

| Finding | Severity | Source disposition |
| --- | --- | --- |
| [Setting Classic x-hero background attributes executes injected HTML](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_301dd5bed29f8aa09768d87d823e52c6) | high | Corrected in this update |
| [Serving a symlinked project exposes files outside the root](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_571f16f478480626d947e10c4e19c7d2) | high | Corrected in this update |
| [Building an untrusted Maraca project executes project-supplied code](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_cc8885678de5cc8b89a7de2acec865d4) | high | Corrected in this update |
| [Native SSR shell serialization permits raw-text breakout XSS](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_b6e94f2207658796992ab76a980f1c3f) | high | Corrected in this update |
| [Release preparation trusts a poisonable /tmp module cache](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_03b990882439ffae3057f0e8a1631dd8) | high | Corrected in this update |
| [Rendering a style descriptor applies attacker-controlled CSS and network loads](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_616594a96785d3bb0d6f3894fd8fd6ea) | medium | Corrected in this update |
| [Starting MCP with a configured token exposes it in logs](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_3d115dc0f06179b46364b1bcce977bdc) | medium | Corrected in this update |
| [Displaying Classic x-writer HTML executes attacker-authored markup](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_69c79169fbe3a3d4b1c91dbb23999716) | medium | Corrected in this update |
| [Opening a configured remote surface can exhaust the browser before validation](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_887ef5aebf4da2c61b97793a3a900b88) | medium | Corrected in this update |
| [Publishing unbounded shard fragments exhausts the long-lived server](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_7b5641299544ac8502b415a2ef323440) | medium | Corrected in this update |
| [Oversized Laravel AppService requests can exhaust PHP workers](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_415834173b984f81649b0a4daf310841) | medium | Corrected in this update |
| [Electron app server accepts DNS-rebound requests without Host or capability validation](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_5de77ee8a29fee36d6dc7828603eb195) | medium | Existing hardening retained; Node regressions rechecked |
| [Regex HTML sanitizers allow active content into browser and SSR sinks](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_78cca43f9572c7bc84a775e6e5350f6f) | medium | Existing hardening retained; Node regressions rechecked |
| [Dev Surface accepts a documented guessable token from any web origin](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_b2f3c200e75e82c2f9620ca589633970) | medium | Existing hardening retained; Node regressions rechecked |
| [XScaler SRI protects only the root adapter module](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_caa4dc731400c9d7788ef2d2a5a383af) | medium | Existing hardening retained; Node regressions rechecked |
| [Native repeats lack a materialized-node budget](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_a2b22d9729dad15b8f2101f2f344afef) | low | Corrected in this update |
| [Scaffold WritePlan follows symlinks outside the selected project](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_1897f5a95cb292492ef571c644a2abb5) | low | Existing hardening retained; Node regressions rechecked |
| [Directory requests can crash two local demo servers](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_1f8c437641d1ad8a406035c1b52c30b4) | low | Existing hardening retained; Node regressions rechecked |
| [Animation testbench retains resumability state without a bound](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_373823d82a3693b8e6547817ea89e541) | low | Existing hardening retained; Node regressions rechecked |
| [Loopback AppService testbench accepts cross-origin state changes](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_77975fd79e98ab31fc6f514a54f5d667) | low | Existing hardening retained; Node regressions rechecked |
| [Custom static servers do not preserve their configured public roots](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_a4ff32cc944c2cd3b50be0f5882e8474) | low | Existing hardening retained; Node regressions rechecked |

## Corrections and compatibility

- Classic Hero constructs static markup and applies validated background values
  through CSSOM. Writer sanitizes public values, state deliveries and local
  storage restores using the same fail-closed boundary as managed mode.
- Descriptor rendering rejects active, foreign and parser-sensitive raw-text
  elements before a commit or SSR serialization. Arbitrary stylesheets and these
  restricted tags are no longer accepted as untrusted descriptors.
- The dev server resolves and checks canonical regular files, validates resolver
  results, opens without following a final symlink and checks the actual opened
  descriptor on Linux. Portable Node does not expose descriptor-relative openat;
  on other platforms containment uses repeated identity/path checks. Use roots
  whose ancestors are controlled by the developer.
- Maraca selects compiler implementations relative to the installed toolchain,
  never from input-project `tools/` files. Explicit trusted compiler callbacks
  remain application-code extension points.
- Existing MCP environment credentials are omitted from connection logs; a fresh
  generated process token remains available in the initial handoff.
- Remote preflight defaults to 256 KiB, depth 32 and 10,000 structural members,
  checked before JSON parsing. Positive explicit limits can be configured.
- Shard payloads use iterative JSON copying with defaults of 1 MiB, depth 64 and
  10,000 nodes. Non-finite values, accessors, exotic objects and sparse arrays
  are refused. Fragment history retains bounded metadata, never returned payload
  objects; lifecycle operations clear applicable retained entries.
- Laravel bounds the raw body before decoding once. The existing default is
  1 MiB; only positive configured integer limits are accepted.
- Native repeat traversals share a 50,000-row ceiling; both legacy Native View
  and current Source7/8 Surface materialization enforce aggregate output-node
  ceilings before descriptor allocation, including named-text slot wrappers.
  Canonical Model data is admitted before cloning, with limits of 1,000,000
  visited values, depth 128, 100,000 array entries and 16 Mi UTF-16 string and
  property-name units. Shared references count on each visit.
- Release test peers are freshly installed from the committed lock into an
  unpredictable private directory. Predictable cache markers/version strings
  and explicit preinstalled executable contents are not trusted. Installs are
  cleaned on process exit or through the returned cleanup handle.

## Validation and release boundary

Run `node scripts/security-node-tests.cjs` on both pinned Node 24.18.0 and
26.5.0. New regressions use the suffix `091`. Existing hardening regressions
remain included. Release version synchronization, dependency-lock metadata,
generated sanitizer and kernel-artifact parity are separate checks.

Observed locally: 225 security tests passed without skips on each pinned Node
lane. The required Chromium 151.0.7922.173 security test passed preflight,
product assertions and cleanup with unprivileged namespace/seccomp sandboxing.
Kernel artifact parity passed 291 checks; version synchronization, dependency
lock metadata, sanitizer generation and the Maraca pack file inventory passed.
All 692 release unit tests and 27 MCP tests passed without skips. Additional
Native View/Surface, prewarm and component tests cover the affected integrations.
Detailed execution logs accompany the delivered patch.

This is a source update candidate, not a published or sealed release. Historical
execution receipts have not been relabelled as evidence for changed source.
The mandatory pinned, sandboxed Chromium/Trusted Types evidence and authenticated
two-lane release qualification must be bound to the final candidate commit before
publication. A browser startup failure or unavailable browser coverage cannot
be counted as a product security pass. Local JavaScript DOM tests and lightweight
Laravel request doubles supplement, but do not replace, real browser/framework CI.
