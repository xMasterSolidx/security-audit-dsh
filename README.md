# security-audit-dsh

[Cloudflare's `security-audit` skill](https://github.com/cloudflare/security-audit-skill)
ported to [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) as a
plugin bundle.

The skill turns an agent into a security auditor: it orchestrates isolated agents
through reconnaissance, coverage-led hunting, candidate validation, structured
output, independent record verification, and target-neutral reporting. This
package ships the skill **byte-identical** to the pinned upstream commit and adds
only the DeepSeek Harness integration layer around it.

## What you get

One skill, `/security-audit`, with two operating modes taken from upstream:

- **Guidance mode** (default) — security questions, focused reviews, methodology,
  triage, and investigation of specific findings. No output directory, no report
  artifacts.
- **Full audit mode** — an explicit audit or pen-test request runs all six phases
  and writes `findings.json`, `coverage-ledger.json`, `REPORT.md`,
  `FINDINGS-DETAIL.md`, and `NEEDS-VALIDATION.md`.

Everything upstream ships comes with it: the reconnaissance and hunting guides,
ten domain attack-class companions (memory safety and binary, AI and LLM, web
protocol and auth, client side, supply chain and release, cloud and deployment,
protocols/RPC/messaging, resource exhaustion, data isolation and lifecycle, and
desktop/mobile/local IPC) plus the core wildcard set in `ATTACK-CLASSES.md`, the
findings JSON schema, and the zero-dependency coverage-ledger and findings
validators. The companions
stay reachable because the skill's resource base is the vendored
`skills/security-audit/` directory, so the relative links inside `SKILL.md`
resolve to the real files.

## Install

```sh
dsh plugin --profile <profile> add C:\path\to\security-audit-dsh
```

Or, inside a running DeepSeek Harness session, use the plugin manager's
`install_bundle` action with this package's absolute path. The package declares
`dsh.bundle.patch`, so the bundle row is inserted by the plugin manager; do not
edit the profile by hand.

Then ask for it in the ordinary way — "security audit this codebase", "find
security vulnerabilities in ./src", "do a security review, output to
~/audits/my-project" — or invoke `/security-audit` directly.

## Requirements

- A composed `skills` service in the profile (the `web` and `desktop` templates
  have one).
- Node.js for the two zero-dependency validators the workflow runs in Phases 1–5.
- An OS-enforced sandbox for target-controlled builds, tests, processes, browsers,
  emulators, fuzzers, and fixtures: no external network, a sanitized allowlisted
  environment, read-only target and toolchain, and explicit CPU, memory, process,
  file-size, disk, and wall-clock limits. Without those controls the workflow does
  not execute target code and keeps the lead as `needs_validation`. This is a
  property of the environment the skill runs in, not of this package.

Upstream ships two validator test suites. `validate-coverage-ledger.test.cjs`
passes on Windows. `validate-findings.test.cjs` reports failures on Windows
because the validator requires `O_NOFOLLOW` and `O_NONBLOCK` input protection that
Windows does not provide, so the guarded reads are refused before the assertions
that depend on them; the validator itself, the packaging, and the adapter are
unaffected, and both files are shipped unmodified.

## Fidelity

`upstream.lock.json` pins the repository, the commit, and the SHA-256 of every
vendored file. `npm test` re-verifies byte identity, the MIT license text, and
that the manifest packages everything the runtime and the skill need:

```sh
npm test
```

`npm run write:lock` regenerates the lock — run it only for an intentional
upstream bump, and review the resulting diff. `npm run normalize:eol` rewrites the
vendored tree to the LF bytes upstream stores in Git; a Windows clone with
`core.autocrlf=true` checks those files out as CRLF, and `.gitattributes` marks the
tree as unconverted so Git does not reintroduce the difference. A test fails on any
CRLF in a vendored file or on any checksum mismatch.

The one thing the adapter does to the text is what the Harness skill layer does to
every skill: it strips the YAML frontmatter to read `name` and `description`, and
registers the body. No preamble, no rewrite, no harness-specific instructions are
injected.

## Files

| File | Purpose |
|------|---------|
| `adapters/dsh/skills-host.js` | Host half: parses the vendored frontmatter and registers the skill |
| `adapters/dsh/cordis.patch.yml` | Bundle patch that inserts the host plugin row |
| `adapters/dsh/locale/{en,es}.json` | Plugin Manager title and description |
| `adapters/dsh/icon.svg` | Original icon (shield with a lens cut out) |
| `skills/security-audit/` | The twenty upstream files, unmodified |
| `upstream.lock.json` | Pinned repository, commit and per-file checksums |
| `NOTICE` | Attribution and the list of derived versus original files |

## Design principles

Upstream's, unchanged, because they are the reason the skill works:

- **Only confirm established boundary failures.** Keep a source-grounded blocked
  lead as `needs_validation` with its exact unresolved fact.
- **Adversarial validation.** The agent that checks a finding is never the agent
  that found it.
- **Severity requires impact.** Likelihood × impact, not deviation from a
  checklist.
- **Defense-in-depth gaps are not vulnerabilities.** If Layer A prevents the
  attack, the absence of Layer B is a hardening note.
- **Multiple runs improve coverage.** In Cloudflare's test runs, a single run found
  roughly half of the vulnerabilities that repeated runs found in total.

## License

MIT — see [LICENSE](LICENSE). The skill text and the validators are
Copyright (c) 2025-2026 Cloudflare, Inc., reproduced under the same MIT license;
the DeepSeek Harness integration layer is original work under the same terms. See
[NOTICE](NOTICE) for the exact split. No endorsement by Cloudflare, Inc. is
implied.
