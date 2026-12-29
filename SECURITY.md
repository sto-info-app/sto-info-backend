# Security Policy

## Required Status Checks & "Smart Skips"

To maintain high standards without making the development process frustrating, we use a "Smart Skip" strategy for our required PR checks.

- **Behavior**: All required workflows (`Lint and Test`, `Audit`, `CodeQL`, etc.) trigger on every PR to `development` and `production` to ensure status checks are never "stuck."
- **Efficiency**: A lightweight filter job identifies if relevant code was changed. If only documentation, READMEs, or configs were updated, the heavy jobs are skipped.
- **Compliance**: This ensures that even "Skipped" jobs report as a success to GitHub, preserving the green "All checks passed" status while saving significant CI minutes.

## Workflow Security

We enforce the principle of least privilege for our GitHub Actions workflows.

- **Default Permissions**: All workflows default to `permissions: {}` at the top level.
- **Job-Level Granularity**: Permissions are only granted at the job level for specific tasks (e.g., `contents: read` for fetching code, `security-events: write` for uploading CodeQL scans).
- **Hardened Runners**: Workflows run on standard GitHub-hosted runners with automated smart-skipping to minimize the attack surface of continuous integration.

## Supported Versions

We provide security updates for the following versions:

| Version         | Supported                           |
| --------------- | ----------------------------------- |
| `development`   | :white_check_mark: (Ongoing)        |
| Production Tags | :white_check_mark: (Latest release) |

The `development` branch is the primary target for all security fixes. Production releases are tagged and should be considered the latest stable state.

## Automated Security Testing

This repository employs multiple layers of automated security testing to identify vulnerabilities early in the development lifecycle.

### Property-based fuzz testing with fast-check

**What it does:**
Property-based fuzz testing generates thousands of random inputs to test code behaviour under unexpected conditions. This helps identify edge cases, crashes, and unhandled exceptions.

**When it runs:**

- **Pull requests**: Lightweight tests (~50 iterations per property) to provide fast feedback
- **Weekly schedule**: Comprehensive tests (~1000 iterations per property) for deep analysis
- **Manual trigger**: Available via workflow_dispatch with configurable iteration counts

**How to run locally:**

```bash
# Lightweight (fast feedback)
npm run test:fuzz

# Comprehensive (deep analysis)
npm run test:fuzz:full

# Custom iteration count
FUZZ_NUM_RUNS=500 npm run test:fuzz
```

**Current test coverage:**

- DTO validation (class-validator integration)
- String manipulation and parsing utilities
- JSON parsing robustness
- Type conversion edge cases

### OWASP ZAP DAST scanning

**What it does:**
ZAP (Zed Attack Proxy) performs Dynamic Application Security Testing by actively scanning the running API for common web vulnerabilities including:

- SQL injection
- Cross-site scripting (XSS)
- Security header misconfigurations
- Authentication/authorisation bypass
- Information disclosure
- Insecure API endpoints
- And 50+ other vulnerability types

**When it runs:**

- **Automated Version Bumps**: ZAP baseline scan against the dev API `/health` endpoint (fast, ~10 minutes). This runs after a successful version bump is merged into `development`.
- **Weekly schedule**: ZAP full scan against the dev API base URL (comprehensive, ~30 minutes, deep spider + active scan).
- **Manual trigger**: Available via workflow_dispatch with configurable scan type.

**Scan execution:**

- ZAP scans run against the development API environment.
- Scans are triggered by automated version bump commits or the weekly schedule. A 7-minute deployment wait is used to ensure the environment is ready.
- Reports stored as workflow artifacts for 30 days.

**Failure criteria:**

- Scan fails on Medium or High severity findings
- Low and Informational findings logged but do not fail the build

**Limitations:**

- **Authentication**: Scans run against unauthenticated endpoints only; authenticated endpoints requiring JWT tokens are not currently tested
- **Coverage**: Baseline scans target only `/health`; weekly/manual full scans spider from the base URL but may not discover all routes
- **Version matching**: On `development` pushes, the ZAP workflow checks that the deployed `/version` matches this repo's `package.json` version before scanning
- **False positives**: Some findings may be false positives; tune via `.zap/rules.tsv`

**Tuning false positives:**

Edit `.zap/rules.tsv` to suppress known false positives:

```tsv
# Format: <scanId>	<action>	<url>
10202	IGNORE	https://dev-api\\.sto-info\\.com/api/known-safe-endpoint
```

Common scan IDs are documented in `.zap/rules.tsv`.

**How to interpret results:**

1. Download ZAP report artifact from workflow run
2. Open `index.html` in browser
3. Review findings by severity
4. Investigate Medium/High findings first
5. Add legitimate false positives to `.zap/rules.tsv`

**Future enhancements:**

- Add authenticated scan context with JWT token
- Include OpenAPI/Swagger definition for better route discovery
- Add custom ZAP scripts for API-specific vulnerability tests

### Continuous updates

Both fast-check and ZAP are updated regularly via Dependabot to ensure the latest vulnerability signatures and testing capabilities.

## Known Dependency Advisory Follow-up

Both the production audit gate (`npm audit --audit-level=high --omit=dev`) and the full audit (`npm audit`) report **zero advisories at any severity** (last verified 2026-12-29). On 2026-12-29 Dependabot had no open alerts. `nodemailer` moved to `11.4.1` for three fixes that exist only in 11.x, among them GHSA-7pv9-32cg-2c45 (an SMTP connection URL could run a command; GitHub's advisory database did not list it yet, so no audit reports it). The backend never uses SMTP URLs, so it was not exposed. The `ws` override was removed because its last consumer now asks for a fixed release, and Node.js moved to `24.24.0` (see below). On 2026-12-23 a new `domutils` override took the copy under `html-to-text` to `4.1.2` for six advisories published the day before, two of them high and all in the production tree; see the list below. On 2026-12-17 the `semver@6` copies that Jest and Istanbul bring in moved from `6.3.1` to `6.3.2` for [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6) (moderate, development tree). Their parents already allowed the fixed release, so `npm audit fix` resolved it without an override. The `deepmerge` advisory [GHSA-gcqx-w48m-w2h4](https://github.com/advisories/GHSA-gcqx-w48m-w2h4), which Jest still brings in through `jest-config`, was withdrawn on 2026-11-16; `deepmerge@4.3.1` is unchanged.

The current overrides remediate these upstream dependency advisories:

- `domutils` [GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf), [GHSA-67qx-9g9r-35qr](https://github.com/advisories/GHSA-67qx-9g9r-35qr) (both high), [GHSA-qx47-vpjg-465w](https://github.com/advisories/GHSA-qx47-vpjg-465w), [GHSA-f3vc-4w2g-4762](https://github.com/advisories/GHSA-f3vc-4w2g-4762), [GHSA-5pwf-qwq7-cwxj](https://github.com/advisories/GHSA-5pwf-qwq7-cwxj) and [GHSA-pvqx-4ghw-x6gp](https://github.com/advisories/GHSA-pvqx-4ghw-x6gp) — `html-to-text@10.0.1`, which writes every email's plain-text part (production tree), depends on `htmlparser2@10.1.0` → `domutils@^3.2.2`. Only `domutils@4.1.0` fixes them, so an override covering every earlier release lifts that copy across a major version to `^4.1.2`. The plain-text output was checked to be unchanged. Added 2026-12-23.
- `glob` [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4), [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c) and [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) — `@nestjs-modules/mailer@4.0.0` exact-pins `glob@13.0.6` (production tree), and Jest and `test-exclude` ask for `glob@^13` and `^10`. Only `14.0.6` fixes all three, so an override scoped to the vulnerable range (`9.0.0` to `14.0.5`) lifts those copies to `^14.0.6`. Added 2026-11-13; range widened 2026-12-02.
- `minimatch` [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) and [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w) — ESLint, `typescript-eslint`, `test-exclude` and Stryker ask for `minimatch@^10` (development tree), and `@nestjs/cli` exact-pins `minimatch@11.0.9`, the copy the production `glob` shared. An override scoped to the vulnerable range (`7.0.0` to `11.0.9`) lifts those copies to `^11.0.10`; every copy is now `11.0.12`. Added 2026-11-13; range widened 2026-12-02 and again 2026-12-09.
- `qs` [GHSA-q8mj-m7cp-5q26](https://github.com/advisories/GHSA-q8mj-m7cp-5q26), [GHSA-x5fp-wj9c-mxmx](https://github.com/advisories/GHSA-x5fp-wj9c-mxmx), [GHSA-4mjr-xmp4-gh2g](https://github.com/advisories/GHSA-4mjr-xmp4-gh2g), [GHSA-6pq8-jhm2-2vcw](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw) — `typed-rest-client@2.3.1` (via `@stryker-mutator/core`) exact-pins `qs@6.15.1`; an override scoped to `typed-rest-client` (`^6.17.1` since 2026-11-13) keeps it on a release patched against all four.
  As of **2026-12-29**, re-checked by removing each in turn, these are the only four overrides this repository needs. The `ws` entry (GHSA-37g9-w4hg-h9qr, added 2026-12-02) went on 2026-12-29: `engine.io-client@6.6.9`, under the test suite's `socket.io-client`, now asks for `ws@^8.23.0`, so every copy resolves to `ws@8.23.4` without it. The nested `multer` entry under `@nestjs/platform-express` went on 2026-11-13, when `@nestjs/platform-express@12.5.0` began pinning the patched `multer@2.5.0` itself. The `argparse` entry went on 2026-10-27; the `sprintf-js` advisory behind it (GHSA-hp3w-g68c-fv3c) was withdrawn on 2026-10-22. See `docs/security.md` for the evidence and for the removal criteria on the remaining entries.

The backend has been on **NestJS 12** since 2026-09-11. TypeScript stays on `^6.0.3`: `@nestjs/cli` cannot drive `typescript@7.0` (it needs the programmatic compiler API, which TypeScript 7.0 does not ship), `ts-jest` still declares `typescript <7`, and `typescript-eslint` declares `<6.1.0`. Dependabot ignores TypeScript majors until that changes, and the code already type-checks under TypeScript 7. The blockers were re-checked on 2026-12-29 against `typescript@7.1.2`. `fast-check` stays on `^4.11.1` for now: 5.x makes every `fc.assert` asynchronous and drops the CommonJS bundle, so it needs a change of its own to the fuzz specs. See `docs/security.md`.

### Runtime and CA trust (2026-10-27)

In October 2026 the private keys of eight eMudhra (emSign) intermediate certificates were confirmed compromised, and Node.js shipped security releases that distrust them and fix TLS hostname-check and Brotli flaws. The backend's response:

- **Node.js `24.22.1`** everywhere: `.nvmrc`, the `package.json` engine range (`>=24.22.1 <25`) and every workflow's `NODE_VERSION`. Render's native Node runtime takes the version from `.nvmrc`, so the next deploy picks it up. Node's TLS client uses its own compiled-in CA list rather than the OS store, so the Node upgrade, not an OS update, is what removes the eMudhra trust.
- **SonarQube scan action `v8.4.0`** (scanner CLI `8.3.0`), pinned by commit SHA in `lint-test.yml`, in line with Sonar's eMudhra advisory.
- Dependencies refreshed to their latest minor/patch releases; `npm audit` is clean at every severity.

To confirm a running service no longer trusts the affected chains, both of these must fail with a certificate error from inside it:

```bash
node -e "fetch('https://dv-g3b-emudhra.we-have-a-problem.com/').then(() => console.log('TRUSTED'), e => console.log('rejected:', e.cause?.code))"
node -e "fetch('https://dv-g3b-aaa-emudhra.we-have-a-problem.com/').then(() => console.log('TRUSTED'), e => console.log('rejected:', e.cause?.code))"
```

### Node.js 24.22.3 (2026-11-22)

Node.js 24.22.3, released on 2026-11-10, is a security release fixing nine high-severity TLS and HTTP/2 flaws, among them a remotely reachable TLS server crash (CVE-2026-126051) and TLS resumption or renegotiation changing the SNI (CVE-2026-123872). The backend serves HTTPS and makes outbound TLS calls (AWS, Cloudflare), so it moved to **Node.js `24.22.3`** in `.nvmrc`, the engine range (`>=24.22.3 <25`) and every workflow. Render picks the version up from `.nvmrc` on the next deploy.

### Node.js 24.24.0 (2026-12-29)

Node.js 24.24.0, released on 2026-12-07, is a security release with four high-severity fixes: an HTTP/2 use-after-free while a file is being sent (CVE-2026-143941), TLS renegotiation keeping a stale `authorized` flag (CVE-2026-143942), bracketed IPv6 server identities in TLS hostname checks (CVE-2026-143943) and prompts while parsing public PEM keys (CVE-2026-143948). It also brings eleven moderate TLS, HTTP/2 and HTTPS fixes, among them per-request identity-check reuse in `https` (CVE-2026-144276) and proxy credentials in error messages (CVE-2026-144275). The backend moved to **Node.js `24.24.0`** in `.nvmrc`, the engine range (`>=24.24.0 <25`) and every workflow's `NODE_VERSION`. Render picks the version up from `.nvmrc` on the next deploy.

### Non-breaking remediation strategy

1. Prefer upstream patch adoption over `npm audit fix --force` (which can propose breaking package jumps).
2. Where upstream pins a vulnerable transitive version, use a minimal `overrides` entry — see `docs/security.md` for the active list and removal criteria.
3. Re-evaluate at each Dependabot PR and remove any temporary constraints/patches once a safe non-breaking path is available.

### Verification command

```bash
npm audit
npm audit --audit-level=high --omit=dev
```

## Reporting a Vulnerability

If you believe you have discovered a security vulnerability, please report it privately through one of the following channels:

- **GitHub Private Reporting**: Use the "Report a vulnerability" button on the [Security tab](https://github.com/sto-info-app/sto-info-backend/security/advisories/new).
- **Email**: Send a report to [security@startrekonline.info](mailto:security@startrekonline.info).

### What not to include publicly

Please do **not** create public issues for security vulnerabilities. Avoid including sensitive data such as:

- Production credentials or API keys.
- Personally Identifiable Information (PII).
- Detailed exploit code that could be used maliciously before a fix is available.

### What to expect

- We will acknowledge receipt of your report within 48 hours.
- We will provide an estimated timeline for a fix and keep you updated on progress.
- We follow a coordinated disclosure process; we ask that you do not disclose the vulnerability publicly until a fix has been released.
