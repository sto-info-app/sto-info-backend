# Security Documentation

This document outlines the security architecture and procedures for the `sto-info-backend`. The project aims to meet **OpenSSF Best Practices Silver** level (and Gold where practical) to ensure high standards of software supply chain security and application hardening.

### Dependency Overrides

This repository uses `npm overrides` in `package.json` to address security issues that originate in transitive dependencies where upgrading a top-level package is not yet possible or would require a breaking change.

**General removal checklist** (apply to any override before removing it):

1. Remove the entry from the `overrides` block in `package.json`.
2. Run `npm install --legacy-peer-deps` to regenerate `package-lock.json`. CI installs with `npm ci --ignore-scripts --legacy-peer-deps`, so the lockfile must be produced with the same peer-resolution mode.
3. Run `npm audit --omit=dev --audit-level=high` — this is the same gate used by `npm run verify` in CI.
4. Run `npm run test:cov` to confirm coverage tooling is unaffected.
5. If either check fails, restore the override and track the upstream fix instead.

Overrides reduce exposure to known vulnerabilities quickly, but they change the dependency tree independently of what upstream packages tested against. Keep them minimal and prefer removing them as soon as upstream dependencies have caught up.

Current overrides in `package.json`:

```json
"overrides": {
  "domutils@<4.1.0": "^4.1.2",
  "glob@>=9.0.0 <14.0.6": "^14.0.6",
  "minimatch@>=7.0.0 <11.0.10": "^11.0.10",
  "typed-rest-client": {
    "qs": "^6.17.1"
  }
}
```

Re-checked on **2026-12-29**. Each entry was removed in turn, the tree resolved again and re-audited. Four are still needed: without `domutils` the production audit reports its advisories (high), and the full audit also needs `glob` (GHSA-3g3m-2fjr-6pw4 and GHSA-qxr8-q827-836c), `minimatch` (GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4) and `qs` (its four advisories, still under `@stryker-mutator/core@10.3.0` → `typed-rest-client@2.3.1`). The `ws` entry was removed: `engine.io-client@6.6.9`, published on 2026-12-11, asks for `ws@^8.23.0`, and with the lock file updated to it every copy resolves to `ws@8.23.4` without the override (see [Recently Removed Overrides](#recently-removed-overrides)). With the four in place, `npm audit --omit=dev` and the full `npm audit` both report nothing at any severity.

On **2026-12-23**, when the `domutils` entry was added for six advisories published the day before, each of the then five entries was confirmed by removing it, resolving the tree again and re-auditing: without `domutils` the production audit reports all six `domutils` advisories, two of them high. Without `glob` it reports GHSA-3g3m-2fjr-6pw4 and GHSA-qxr8-q827-836c in the production tree too. The full audit also needs `minimatch` (GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4), `qs` (its four advisories, still under `@stryker-mutator/core@10.2.0`) and `ws` (GHSA-37g9-w4hg-h9qr). With all five in place, `npm audit --omit=dev` and the full `npm audit` both report nothing at any severity.

On **2026-12-09**, when the `minimatch` entry was raised for a third advisory, each of the then four entries was confirmed the same way: without `glob` the audit reports GHSA-3g3m-2fjr-6pw4, GHSA-qxr8-q827-836c and GHSA-c6wh-w8c3-cv3g, without `minimatch` GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 and GHSA-3924-r96c-gp9w, without `qs` its four advisories, and without `ws` GHSA-37g9-w4hg-h9qr. `npm audit --omit=dev` and the full `npm audit` both report nothing at any severity. The `deepmerge` advisory (GHSA-gcqx-w48m-w2h4) the full audit used to report was withdrawn on 2026-11-16, see [SECURITY.md](../SECURITY.md#known-dependency-advisory-follow-up).

The `glob` and `minimatch` keys carry a version range, so each applies only to copies inside its advisories and leaves patched copies alone. Once every consumer asks for a fixed release the key matches nothing and can be deleted. The `glob` and `minimatch` keys move a dependency across a major version from what its parent declared, so `npm run lint`, `npm run build`, the full test suite with coverage and `npm run test:fuzz` were run against them on 2026-11-13. Two more advisories published on 2026-12-01 reach past their old upper bounds, so on 2026-12-02 the keys were widened from `<14.0.2` and `<11.0.1` to `<14.0.6` and `<11.0.8`. The forced releases were already patched, so nothing installed changed. On 2026-12-09 the `minimatch` key was widened again, from `<11.0.8` to `<11.0.10`, and its floor raised to `^11.0.10`, for GHSA-3924-r96c-gp9w. This time the installed tree did change: `@nestjs/cli` exact-pins `minimatch@11.0.9`, which sat inside the new advisory, and every copy now resolves to `11.0.12`.

#### `glob`

- **Vulnerabilities**: [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) — cancelling a glob walk through its `AbortSignal` does not stop it, so the walk keeps traversing the filesystem after a timeout. Moderate. Covers `glob` `9.0.0` to `13.0.6` and `14.0.0` to `14.0.1`. [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c) (published 2026-12-01) — `ignore` patterns skip the brace-expansion limit applied to the main pattern. Moderate. Covers `13.0.5` to `14.0.5`. [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) (published 2026-12-04) — an absolute `ignore` pattern is silently skipped when the `root` or `cwd` path contains braces. Moderate. Covers every release up to `14.0.5`. Together they leave `14.0.6` as the only fixed line.
- **Root cause**: `@nestjs-modules/mailer@4.0.0` exact-pins `glob@13.0.6`, which puts it in the **production** tree, although the backend never passes the mailer a template directory to glob. In the development tree `test-exclude@7.0.2` (under `babel-plugin-istanbul`) asks for `glob@^10.4.1`, and `@jest/reporters`, `jest-config` and `jest-runtime` `30.5.2` for `glob@^13.0.6`.
- **Override**: `"glob@>=9.0.0 <14.0.6": "^14.0.6"` — every vulnerable copy resolves to the same `glob@14` that `rimraf` and `@sentry/bundler-plugins` already use.

**When it can be removed**: when the mailer, `test-exclude` and Jest all ask for `glob@14.0.6` or later. Check with:

```sh
npm view @nestjs-modules/mailer@latest dependencies.glob
npm view test-exclude@latest dependencies.glob
npm view jest-config@latest dependencies.glob
```

#### `minimatch`

- **Vulnerabilities**: [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) — a crafted pattern multiplies the number of pattern parts `minimatch` builds (denial of service). Moderate. Covers `7.0.0` to `11.0.0`. [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) (published 2026-12-01) — `minimatch.escape()` output can match more or less than the literal input. Moderate. Covers `7.4.0` to `11.0.7`. [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w) (published 2026-12-04) — a pattern such as `__proto__` bypasses the cache-key weighting in `minimatch`'s shared matcher cache. Low. Covers `11.0.6` to `11.0.9`, fixed in `11.0.10`. None of the fixes was backported to the 9.x or 10.x lines.
- **Root cause**: `@nestjs/cli@12.0.15` exact-pins `minimatch@11.0.9`, inside GHSA-3924-r96c-gp9w. The production `glob@14.0.6` (under `@nestjs-modules/mailer`) shared that top-level copy, so GitHub raised the 2026-12-04 alert against the production tree. In the development tree `eslint@10.14.0`, `@eslint/config-array@0.23.5`, `@typescript-eslint/typescript-estree@8.72.2`, `test-exclude@7.0.2` and `@stryker-mutator/core@10.1.1` all ask for `minimatch@^10` (`~10.2.4` for Stryker), and the `glob@10` under `test-exclude` for `minimatch@^9`.
- **Override**: `"minimatch@>=7.0.0 <11.0.10": "^11.0.10"`. Raised from `^11.0.8` to `^11.0.9` on 2026-11-24 to track the current release; the key widened from `<11.0.1` to `<11.0.8` on 2026-12-02 for the second advisory, and to `<11.0.10` with a `^11.0.10` floor on 2026-12-09 for the third. `glob@14.0.6` asks for `minimatch@^11.0.5`, so no new major enters the tree; every copy resolves to `11.0.12`.

**When it can be removed**: when `npm ls minimatch` shows nothing between `7.0.0` and `11.0.9` with the entry deleted. Check with:

```sh
npm view @nestjs/cli@latest dependencies.minimatch
npm view eslint@latest dependencies.minimatch
npm view @typescript-eslint/typescript-estree@latest dependencies.minimatch
npm view @stryker-mutator/core@latest dependencies.minimatch
```

#### `qs`

- **Vulnerabilities**: [GHSA-q8mj-m7cp-5q26](https://github.com/advisories/GHSA-q8mj-m7cp-5q26) — remotely triggerable DoS (`qs.stringify` crashes on null/undefined entries in comma-format arrays); [GHSA-x5fp-wj9c-mxmx](https://github.com/advisories/GHSA-x5fp-wj9c-mxmx) — array-limit bypass via bracket-key comma parsing; [GHSA-4mjr-xmp4-gh2g](https://github.com/advisories/GHSA-4mjr-xmp4-gh2g) — DoS via attacker-controlled `isBuffer`; [GHSA-6pq8-jhm2-2vcw](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw) — `qs.stringify` throws on array elements with a non-callable own `toString`. Together these cover `qs` up to and including `6.16.0`; `6.16.1` is the first release patched against all four.
- **Root cause**: `typed-rest-client@2.3.1` (via `@stryker-mutator/core`) pins `qs@6.15.1` exactly. Development tree only.
- **Override**: `"typed-rest-client": { "qs": "^6.17.1" }` — scoped to the one consumer that pins a vulnerable version. Every other `qs` in the tree (Express, `body-parser`, `supertest`) resolves to a patched `6.16.1` or later from its own range. The scoped form replaced the global `"qs"` entry on 2026-10-27 and was raised from `^6.17.0` on 2026-11-13 to track the current release; `npm ls qs` shows `typed-rest-client` on `6.17.1`.
- **Raised from `^6.15.2` on 2026-09-03**: the later advisories extended the vulnerable range past `6.15.3`, which the old caret range still permitted.

**When it can be removed**: When Stryker moves to `typed-rest-client@3`. Re-checked 2026-12-02: `typed-rest-client` moved to `qs@^6.16.0` in `3.1.1` (`3.1.0` and earlier are still flagged), but `@stryker-mutator/core@10.1.1`, still the newest Stryker, pins `typed-rest-client@~2.3.0`, whose newest release (`2.3.1`) keeps the exact `qs@6.15.1` pin. Check with:

```sh
npm view @stryker-mutator/core@latest dependencies.typed-rest-client
npm view typed-rest-client@2 dependencies.qs
```

#### `domutils`

- **Vulnerabilities**: six advisories published on 2026-12-22, all fixed in `4.1.0` and none in any `3.x` release. Two are high: [GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf) (`removeSubsets()` uses excessive CPU on deeply nested or wide documents; covers `1.3.0` to `4.0.2`) and [GHSA-67qx-9g9r-35qr](https://github.com/advisories/GHSA-67qx-9g9r-35qr) (nested feed items multiply media objects in `getFeed()`; `2.8.0` to `4.0.2`). Four are moderate, all about deeply nested documents: [GHSA-qx47-vpjg-465w](https://github.com/advisories/GHSA-qx47-vpjg-465w) (`find()` and `findAll()` take quadratic time; `3.1.0` to `4.0.2`), [GHSA-f3vc-4w2g-4762](https://github.com/advisories/GHSA-f3vc-4w2g-4762) (text extraction overflows the call stack; `1.1.0` to `4.0.2`), [GHSA-5pwf-qwq7-cwxj](https://github.com/advisories/GHSA-5pwf-qwq7-cwxj) (`findOne()`, `existsOne()` and `getElementById()` overflow the call stack; `1.0.0` to `4.0.2`) and [GHSA-pvqx-4ghw-x6gp](https://github.com/advisories/GHSA-pvqx-4ghw-x6gp) (comparing node positions takes quadratic time; `1.5.0` to `4.0.2`).
- **Root cause**: production tree. `MailService` builds every email's plain-text part with `html-to-text@10.0.1`, the newest release, which depends on `htmlparser2@^10.1.0`. `htmlparser2@10.1.0`, the newest 10.x, depends on `domutils@^3.2.2`. `htmlparser2@11` and `12` use `domutils@4`, but `html-to-text` hasn't moved to them, and `npm audit fix --force` only offers to downgrade `html-to-text` to `2.1.3`.
- **Exposure**: low. `html-to-text` only converts HTML that the backend renders itself from its own EJS templates, and it walks the document itself, not through the affected `domutils` helpers. `htmlparser2` only calls `getFeed()` from its own `parseFeed()`, which the backend never uses.
- **Override**: `"domutils@<4.1.0": "^4.1.2"`, added 2026-12-23. The key spans every release before `4.1.0`, so it covers the widest advisory range. It lifts the copy under `htmlparser2@10.1.0` across a major version, from `3.2.2` to `4.1.2`. `domutils@4` is ESM-only and brings `domhandler@6` and `dom-serializer@3` beside the `domhandler@5` the rest of `html-to-text` uses. Node 24 loads it through `require()`, and nothing in `html-to-text` imports `domutils` itself.
- **Evidence**: the plain-text part `html-to-text` writes from the branded layout (headings, lists, a table, links, a quote, line breaks and the footer) is byte-for-byte the same with and without the override. The mail specs (`src/mail`, including `branded-email-templates.spec.ts`, which uses the real `html-to-text`), the full suite with coverage, `npm run test:fuzz`, lint and the build were run against it on 2026-12-23.

**When it can be removed**: when `html-to-text` moves to `htmlparser2@11` or later, or `htmlparser2` publishes a 10.x release on `domutils@>=4.1.0`. Check with:

```sh
npm view html-to-text@latest dependencies.htmlparser2
npm ls domutils
```

#### `nodemailer@11` (2026-12-29)

`nodemailer` moved from `10.6.11` to `11.4.1`. There is no 10.x release after `10.6.11`, and three advisories are fixed only in 11.x:

- **GHSA-7pv9-32cg-2c45**, fixed in `11.3.1` (2026-12-26): an SMTP connection URL could make Nodemailer run a command. Versions `3.0.0` to `11.3.0` are affected. On 2026-12-29 GitHub's advisory database did not list it yet, so neither Dependabot nor `npm audit` reports it; the source is the Nodemailer release notes.
- **GHSA-6jq5-7362-344c**, fixed in `11.2.0`: a malicious SMTP server can block the event loop during CRAM-MD5 authentication.
- `11.0.0` replaced the address parser, so a malformed value can no longer be read as an address at a different domain from the one the application checked. `10.6.11` fixed the known cases, and 11.0.0 removes the cause.

**Exposure** was low on 10.x. The backend sends through the SES transport with an options object (`MailModule`), never an SMTP URL or SMTP authentication, and it validates addresses before sending. **What changed for the backend**: 11.x refuses malformed addresses and fails a send whose sender is invalid (`EENVELOPE`). The backend builds senders as `"Name" <address>` from configured addresses, which 11.x accepts unchanged. The 11.3 change to the `list` option doesn't apply, because the one-click `List-Unsubscribe` headers are set through `headers`. `@nestjs-modules/mailer@4` declares `nodemailer >=8.0.5`. The mail specs, the full suite with coverage, `npm run test:fuzz`, lint and the build were run against `11.4.1` on 2026-12-29.

#### `@nestjs-modules/mailer@4` and SendGrid removed (2026-10-27)

Amazon SES is now the only email sender. `@sendgrid/mail` and the SendGrid
fallback are gone, and `MailService` no longer reads the AWS secret:
`sendEmail` sends through SES and logs a failure instead of throwing, which is
what a failed send without a SendGrid key already did. Removing
`@sendgrid/mail` also removed the only production path to `deepmerge`
(GHSA-gcqx-w48m-w2h4, low, no patched release); see
[SECURITY.md](../SECURITY.md#known-dependency-advisory-follow-up).

`@nestjs-modules/mailer` moved from `3.0.2` to `4.0.0` in the same change.
The application only calls `MailerService.sendMail` through nodemailer's SES
transport, so of v4's breaking changes these apply:

- **Retries are on by default.** A transient SES failure (timeout, dropped
  connection, 4xx/429/5xx) is retried up to three attempts in total, backing
  off from 1s, before `sendEmail` logs it. Without SendGrid this is the only
  recovery a failed send gets.
- **Errors are typed** (`MailerError` subclasses). `sendEmail` only reads
  `message`, which is unchanged.
- **Messages are validated before sending.** A malformed address now fails
  with `MailerMessageError`; `ValidatorsService` already rejects those
  first. The `"Name" <address>` and empty-name `"" <address>` forms that
  `sendEmailViaSES` builds were checked against a real v4 `MailerService`
  (nodemailer `jsonTransport`) and are accepted.
- **A plain-text part is added when missing.** Every message already carries
  `text`, so the MIME structure is unchanged.

The event emitter, preview module and test module changes do not apply: the
backend has no mailer event listeners and imports neither module.

#### `@nestjs-modules/mailer@3` and `ejs@7` (2026-10-06)

Both majors were taken together because the first one changes what the second
one sits next to.

- **`@nestjs-modules/mailer` `2.3.7` → `3.0.2`**: version 3 stops declaring every
  template engine as an `optionalDependency`, so `ejs`, `handlebars`, `pug`,
  `liquidjs`, `nunjucks`, `mjml` and `preview-email` are no longer installed
  unless the application asks for them. The backend declares `ejs` itself and
  renders every template through `ejs.renderFile` before handing finished HTML
  to `MailerService.sendMail`; it never passes `template`, `context` or an
  adapter, so the 3.0 behaviour changes (HTML-escaped `{{placeholders}}`,
  `loadRemoteStylesheets: false`, the Pug compile change, the health indicator
  no longer returning transporter error text) do not touch a code path the app
  uses. Net effect on the tree: **311 packages removed**, including the whole
  `mjml` / `mailparser` / `preview-email` family.
- **`ejs` `6.0.1` → `7.0.1`**: the two breaking changes are a rewritten CLI
  argument parser (the CLI is not used here) and the removal of the Express 2
  "options in data" compatibility path, where keys such as `filename`, `cache`
  or `delimiter` inside the data object were read as compiler options. The
  backend's `renderFile` calls pass only template data (`user`, `appTitle`,
  `firstName`, `verifyUrl`, `loginUrl`, `passwordResetUrl`, `contactUsUrl`,
  `termsOfUseUrl`), none of which collides with an option name. `ejs@7` still
  ships no type declarations, so `@types/ejs` stays.

Two things stopped being needed as a direct result and were removed in the
same change:

- the **`nodemailer` override** (`"nodemailer": "$nodemailer"`, added
  2026-10-04), which existed only to lift the nested
  `preview-email/node_modules/nodemailer@9.1.1` copy onto the top-level
  `10.x`; `preview-email` is no longer in the tree
  (`npm ls preview-email mailparser mjml` → `(empty)`);
- the **`postinstall` patch script** (`scripts/patch-nested-packages.js`) — see
  [Postinstall patch script — removed](#postinstall-patch-script-removed-2026-10-06).

#### `html-to-text`

- **Vulnerability**: [GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) — `deepmerge-ts` can stack-exhaust when recursively merging object graphs. Affected `deepmerge-ts` versions are patched from `8.0.0`.
- **Current project state (2026-10-06)**: the app's own `html-to-text@10.0.1` is now the only copy (`mailparser` left the tree with `mailer@3`), and it depends on `deepmerge-ts@^8.0.1`. No override is required.
- **Previously**: the app pinned `html-to-text@^9.0.5` and left a nested `10.0.0` copy under `preview-email`. That nested copy is gone after the mailparser / preview-email refresh.

**When it can be re-checked**: If `html-to-text` regresses onto `deepmerge-ts < 8`. Check with:

```sh
npm ls deepmerge-ts html-to-text
```

#### Babel 7 (Jest) and Babel 8 (Stryker)

- **Issue**: `@jest/transform` and related Jest packages depend on `@babel/core@^7.27.4`. `@stryker-mutator/core@10` instruments through Babel 8. `ts-jest@29` still declares an optional Babel 7 peer. CI installs with `npm ci --legacy-peer-deps`, which keeps both lines: Babel 7 at the top of the tree for Jest, Babel 8 nested under `@stryker-mutator/instrumenter`.
- **No override**: forcing `ts-jest` onto Babel 8 drops `@babel/core@7.29.7` from the lockfile. `npm ci --legacy-peer-deps` then fails with "Missing: @babel/core@7.29.7 from lock file".
- **How to refresh the lockfile**: `npm install --legacy-peer-deps` (never a plain `npm install` / `npm update`). Confirm with `npm ci --ignore-scripts --legacy-peer-deps` and `npm ls @babel/core`.

##### `.npmrc` — `legacy-peer-deps=true` (added 2026-09-03)

Until 2026-09-03 this repo had no `.npmrc`, so a plain `npm install` failed
outright with `ERESOLVE could not resolve`:

```
While resolving: ts-jest@29.4.12
Found: @babel/core@8.0.1
Could not resolve dependency:
peerOptional @babel/core@">=7.0.0-beta.0 <8" from ts-jest@29.4.12
```

CI already installs with `npm ci --ignore-scripts --legacy-peer-deps`
(see [.github/actions/cached-dependencies/action.yml](../.github/actions/cached-dependencies/action.yml)),
and the frontend repo already carried the matching `.npmrc`, so local installs
were the only place the flag was missing. The committed `.npmrc`:

```ini
legacy-peer-deps=true
```

makes a bare `npm install` / `npm update` resolve the same way CI does, which
keeps the lockfile reproducible. **Do not remove it** while the Babel 7 / Babel 8
split above persists.

#### NestJS 12 — adopted 2026-09-11

The backend has run on `@nestjs/*` 12.x since 2026-09-11 (`chore(deps): upgrade
NestJS and Node runtime`), when `nestjs-cls@7` (`@nestjs/core >= 10 < 13`) and
`@sentry/nestjs@11` (`^8 || … || ^12`) published Nest 12-compatible peer
ranges and removed the two blockers recorded here through 2026-09-03. Earlier
revisions of this section described the upgrade as deferred; that is no longer
true, and the text was corrected on 2026-10-06.

What the cutover did and did not involve:

- The whole `@nestjs/*` set (`common`, `core`, `config`, `jwt`, `passport`,
  `platform-express`, `schedule`, `swagger`, `terminus`, `typeorm`, `cli`,
  `schematics`, `testing`) moved together, with `@nestjs-modules/mailer@3`
  following on 2026-10-06 (its first release to declare Nest 12 support).
- The test runner stayed on Jest 30 + `ts-jest` under CommonJS. Nest 12
  packages are native ESM, and Jest 30's `require(esm)` support is gated on
  `vm.SourceTextModule`, so the Jest npm scripts and Stryker
  `testRunnerNodeArgs` set `--experimental-vm-modules`. Runtime
  (`node dist/src/main`) does not need the flag: Node 24 can `require()` the
  ESM builds via their `default` export condition.
- `@nestjs/cli@12` builds with plain `tsc` (it no longer bundles webpack);
  `nest-cli.json` declares no builder, so nothing changed for `npm run build`.

#### TypeScript compatibility gate (re-checked 2026-12-29)

On 2026-12-29 `typescript@7.1.2` is the latest release, and all three blockers below still hold: `ts-jest@29.4.16` declares `typescript >=4.3 <7`, `@nestjs/cli@12.1.0` depends on `typescript ~6.0.2`, and `@typescript-eslint/parser@8.79.0` declares `<6.1.0`.

`typescript@7.0.2` is published, but the backend stays on `^6.0.3`. TypeScript
7 no longer ships the JavaScript compiler API (its package exports only
`unstable/*` entry points), and three tools that load that API gate on 6.x:

| Blocker                            | Declared constraint            | Effect                                                                               |
| ---------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------ |
| `ts-jest@29.4.15`                  | peer `typescript >=4.3 <7`     | The Jest transform chain excludes TypeScript 7 outright; `ts-jest` has no 30.x line. |
| `@nestjs/cli@12.0.15`              | dependency `typescript ~6.0.2` | Even the newest Nest CLI still installs a TypeScript 6 compiler for itself.          |
| `@typescript-eslint/parser@8.74.0` | peer `typescript <6.1.0`       | ESLint's TypeScript parser refuses to load ("does not support TS 7.0").              |

The Nest CLI also fails at runtime under TypeScript 7 with
`The installed TypeScript version (7.0.2) does not expose the programmatic
compiler API that the Nest CLI requires.`

`.github/dependabot.yml` ignores TypeScript major updates so a Dependabot PR
(which skips CI) cannot land one by accident.

**Ready for TypeScript 7** (done 2026-10-27): `tsconfig.json` no longer sets
`baseUrl` or `ignoreDeprecations` (both removed in 7.0); the `src/*` alias is
an explicit `paths` entry relative to the config file, and the one `config/`
import that relied on `baseUrl` is now relative. The one TypeScript 7 type
error, a named import from `@sendgrid/mail` (which declared `export =` beside
named exports), went when SendGrid was removed on 2026-10-27. With those
changes `npx -p typescript@7.0.2 tsc -p tsconfig.spec.json --noEmit`
reports no errors.

**When it can be retried**: when `ts-jest` publishes a release whose peer range
admits TypeScript 7 (or the project moves off `ts-jest`), the Nest CLI depends
on a TypeScript 7 compiler, and `typescript-eslint` admits it. Check with:

```sh
npm view ts-jest@latest peerDependencies.typescript
npm view @nestjs/cli@latest dependencies.typescript
npm view @typescript-eslint/parser@latest peerDependencies.typescript
```

#### `fast-check` stays on 4.x (checked 2026-12-29)

`fast-check@5.0.1` is published (Dependabot PR #1192), but the fuzz specs stay on `^4.11.1`. 5.x is not a security release, and moving to it means more than a version bump:

- `fc.assert` always returns a promise in 5.x. Forty of the backend's 49 `fc.assert` calls are not awaited, so a failing property would no longer fail its test until each is awaited.
- 5.x ships no CommonJS bundle, and its type declarations aren't found under the default `moduleResolution` that the backend's `"module": "commonjs"` tsconfig implies. The guide asks for `nodenext` or `bundler`.
- Several runner options move into plugins, and the 5.x migration guide recommends its codemods (`@fast-check/codemod`).

**When to retry**: as a change of its own. Await every `fc.assert`, settle the module resolution for the spec tsconfig, then run `npm run test:fuzz` and the full suite.

#### Unused dependencies removed (2026-09-03)

A dependency audit (`depcheck`, then a manual check of every candidate against
the source, the npm scripts, and every config file) removed ten packages that
nothing in the project referenced. Each removal was confirmed by reinstalling
and re-running `npm run lint`, `npm run format:check`, `npm run build`,
`npm run test:cov`, and `npm run test:fuzz`.

| Removed                  | Section | Why it was safe                                                                                                                                                       |
| ------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@nestjs/throttler`      | prod    | Never imported. Throttling is the `express-rate-limit` + `rate-limit-redis` stack in `src/main.ts`. Removing it also cleared one NestJS 12 blocker.                   |
| `crypto`                 | prod    | Dead npm placeholder that shadows Node's builtin — see below.                                                                                                         |
| `superagent`             | prod    | Not imported. `supertest` (dev) pulls the same `10.3.0` for e2e tests, so the tree is unchanged.                                                                      |
| `swagger-ui-express`     | prod    | Not imported, and `@nestjs/swagger@11` neither depends on nor peers on it — it bundles `swagger-ui-dist` and serves the UI itself. `SwaggerModule.setup` still works. |
| `uuid`                   | prod    | Not imported. Every id in the codebase comes from `randomUUID` in `node:crypto` or from Postgres.                                                                     |
| `@eslint/config-array`   | dev     | Not referenced by `eslint.config.mjs`; leftover from an old transitive-deprecation workaround.                                                                        |
| `@eslint/object-schema`  | dev     | Same.                                                                                                                                                                 |
| `eslint-config-prettier` | dev     | An **optional** peer of `eslint-plugin-prettier` and never referenced by the flat config, which spreads only `prettierPlugin.configs.recommended.rules`.              |
| `source-map-support`     | dev     | Not imported. `tsconfig.json` sets `"sourceMap": true`, which only controls emit; Node 24 reads source maps natively.                                                 |
| `ts-loader`              | dev     | Only needed for webpack builds. `nest-cli.json` declares no builder, so `nest build` uses `tsc`. The project already omitted `webpack` and its other webpack peers.   |

**Verified against CI**: no workflow in `.github/` references any removed
package, and none of the removals touch a command the workflows run.

Two pieces of dead configuration went with them:

- **`eslintConfig` in `package.json`** — a legacy `.eslintrc`-style block naming
  `eslint:recommended`, `plugin:@typescript-eslint/recommended`, and
  `plugin:prettier/recommended`. ESLint 10 uses flat config exclusively and never
  reads it, so it described rules that were not being applied.
- **`arrayBracketSpacing` in `.prettierrc`** — not a Prettier option at all (it is
  an ESLint rule name). Prettier logged `Ignored unknown option` for it on every
  run. Also removed from the frontend's `.prettierrc`, which carried the same key.

#### Import ordering is now actually enforced (2026-09-03)

`.prettierrc` had declared an `importOrder` for some time, but **it never ran**.
Three separate faults:

1. **The plugin was never loaded.** `@ianvs/prettier-plugin-sort-imports` was
   installed but `.prettierrc` had no `plugins` key, so Prettier logged
   `Ignored unknown option { importOrder: ... }` and formatted without it.
2. **Two options had been removed upstream.** `importOrderSeparation` and
   `importOrderSortSpecifiers` are v3 options; the project is on v4, where
   separation is expressed with `""` entries in `importOrder` and specifier
   sorting is unconditional.
3. **Two of the five groups matched nothing.** `^@sto/` and `^@/` are not
   TypeScript path aliases in this project — `tsconfig.json` defines only
   `"src/*"`, and 139 files import through it.

`eslint-plugin-simple-import-sort` was not covering the gap either: it is
registered as a plugin in `eslint.config.mjs` but none of its rules are enabled.
So import order was unenforced by both tools.

The working configuration:

```json
"plugins": ["@ianvs/prettier-plugin-sort-imports"],
"importOrder": [
  "^node:",
  "",
  "^@nestjs/(.*)$",
  "",
  "<THIRD_PARTY_MODULES>",
  "",
  "^src/(.*)$",
  "",
  "^[./]"
],
"importOrderParserPlugins": ["typescript", "decorators-legacy"]
```

`importOrderParserPlugins` is required: without `decorators-legacy` the plugin's
Babel parser aborts on every decorated Nest class with
`This experimental syntax requires enabling one of the following parser plugin(s): "decorators", "decorators-legacy"`.

Turning it on reformatted the imports of **588 files**. That is a one-off cost,
not optional: CI runs `npm run format:check` (`prettier --check "src/**/*.ts"`)
in [lint-test.yml](../.github/workflows/lint-test.yml), and `eslint-plugin-prettier`
surfaces the same formatting through `npm run lint`, so the tree has to match the
config either way. VS Code picks the plugin up automatically through
`esbenp.prettier-vscode` with the existing `editor.formatOnSave`.

#### `crypto` package removed (2026-09-03)

The backend declared a direct dependency on the npm package `crypto@1.0.1`. That
package is a long-dead placeholder — npm marks it
`This package is no longer supported. It's now a built-in Node module.` — and
having it in `node_modules` risks shadowing Node's real `crypto` builtin in any
resolver that prefers `node_modules` over builtins.

It has been removed from `dependencies`, and the two files that imported the
bare specifier now use the explicit builtin form, matching the other eight
`node:crypto` call sites already in `src/`:

```ts
import { randomUUID } from 'node:crypto';
```

Affected files: [src/common/http/request-id.middleware.ts](../src/common/http/request-id.middleware.ts)
and its spec (whose `jest.mock('crypto', ...)` became `jest.mock('node:crypto', ...)`).

#### Recently Removed Overrides

Override removed on **2026-12-29** during the dependency refresh:

| Override             | Previously forced | Resolves to without the override | Reason for removal                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------- | ----------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ws@>=8.0.0 <8.23.0` | `^8.23.1`         | `ws@8.23.4`, one copy            | Added 2026-12-02 for [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) (high; unbounded pong replies to a ping flood), because the test suite's `socket.io-client@4.8.4` → `engine.io-client@6.6.8` pinned `ws@~8.21.0`. The server side (`engine.io`, `socket.io-adapter`) had already moved to `ws@^8.23.0`. `engine.io-client@6.6.9` (2026-12-11) asks for `ws@^8.23.0` as well, so `npm ls ws` shows the single `8.23.4` copy with the entry deleted and `npm audit` stays clean. |

Override removed on **2026-11-13** during the dependency refresh:

| Override                          | Previously forced         | Resolves to without the override | Reason for removal                                                                                                                                                                                                                                                                            |
| --------------------------------- | ------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@nestjs/platform-express.multer` | `$multer` (i.e. `^2.5.0`) | `multer@2.5.0`, one copy         | Added 2026-10-27 to hold the `multer` nested under `@nestjs/platform-express` on the application's own version, clear of GHSA-q7qp-rjg7-q26m (`<=2.4.0`). `@nestjs/platform-express@12.5.0` pins `multer@2.5.0` itself, so `npm ls multer` shows the same single copy with the entry deleted. |

Override removed on **2026-10-27**:

| Override   | Previously forced | Resolves to without the override                 | Reason for removal                                                                                                                                                                                                                                                               |
| ---------- | ----------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `argparse` | `^2.0.1`          | `argparse@1.0.10` under `js-yaml@3`, as declared | It removed `sprintf-js` from the tree for GHSA-hp3w-g68c-fv3c, which GitHub withdrew on 2026-10-22. `sprintf-js@1.0.3` is installed again (`ts-jest` → `babel-plugin-istanbul` → `@istanbuljs/load-nyc-config` → `js-yaml@3` → `argparse@1`) and `npm audit` does not report it. |

Override removed on **2026-10-06** with the `@nestjs-modules/mailer@3` upgrade:

| Override     | Previously forced               | Resolves to without the override | Reason for removal                                                                                                                                                                                                                                                                                                                                                             |
| ------------ | ------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `nodemailer` | `$nodemailer` (i.e. `^10.0.13`) | `nodemailer@10.0.15`, one copy   | Added 2026-10-04 to lift `preview-email/node_modules/nodemailer@9.1.1` (GHSA-p6gq-j5cr-w38f) onto the top-level `10.x`. `@nestjs-modules/mailer@3` no longer installs `preview-email` (or any other template engine) on the application's behalf, so the nested copy — and the override's only reason to exist — is gone. `npm ls nodemailer` shows the single top-level copy. |

The same change retired the `postinstall` patch script; see
[Postinstall patch script — removed](#postinstall-patch-script-removed-2026-10-06).

Overrides removed on **2026-09-03** during dependency and audit maintenance. Each
was verified against the removal checklist above: with the override deleted and
the lockfile regenerated, `npm audit` reports **0 vulnerabilities** at every
severity, and `npm run lint`, `npm run test:cov`, `npm run test:fuzz`, and
`npm run build` all pass.

| Override          | Previously forced                            | Resolves to without the override            | Reason for removal                                                                                                                                                                       |
| ----------------- | -------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nanoid`          | `3.3.18`                                     | `nanoid@3.3.18`                             | `postcss@8.5.26` accepts `^3.3.16` and npm now selects the patched `3.3.18` on its own, so the pin no longer changes the tree.                                                           |
| `js-yaml`         | `>=5.2.2`                                    | `js-yaml@3.15.2`, `4.3.2`, `5.3.0`, `5.4.1` | Every installed copy is at or above its advisory's patched version, so audit is clean. Dropping the global force also returns each consumer to the `js-yaml` line it was tested against. |
| `mailparser`      | `{ ".": "^3.9.10", "nodemailer": "^9.0.1" }` | `mailparser@3.9.17`, `nodemailer@9.1.1`     | `preview-email@3.4.0` now resolves a patched `mailparser`, and no nested `nodemailer` copy is installed anywhere in the tree.                                                            |
| `typeorm.ioredis` | `^6.0.0`                                     | `ioredis@6.0.0`                             | `typeorm@1.1.1` resolves `ioredis@6.0.0` natively; the nested override no longer has any effect.                                                                                         |

The postinstall patches in `scripts/patch-nested-packages.js` were kept at the
time as no-op safety nets; they were removed outright on 2026-10-06 (see below).

The `preview-email/node_modules/uuid` postinstall patch was removed on **2026-08-31**: `preview-email@3.4.0` no longer installs a nested `uuid`, and the top-level `uuid@14.0.2` is the only copy.

Overrides removed on **2026-08-15** during dependency and audit maintenance:

| Override  | Previously forced | Reason for removal                                                                                        |
| --------- | ----------------- | --------------------------------------------------------------------------------------------------------- |
| `ioredis` | `^5.11.1`         | Direct dependencies already constrain the tree to `5.11.1`; regenerating the lockfile leaves audit clean. |

Overrides removed on **2026-08-05** during dependency and audit maintenance:

| Override          | Previously forced | Reason for removal                                                                                |
| ----------------- | ----------------- | ------------------------------------------------------------------------------------------------- |
| `brace-expansion` | `^5.0.8`          | Dependency tree now resolves naturally to `5.0.9` or newer; `npm audit` remains clean without it. |

Overrides removed on **2026-07-21** during the dependency security review — all verified redundant by the removal checklist above (audit clean, lint, build, and full test suite pass without them):

| Override               | Previously forced | Reason for removal                                                                                                                                                                                            |
| ---------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lodash`               | `^4.18.1`         | Whole tree now resolves naturally to `4.18.1`                                                                                                                                                                 |
| `ajv` (global)         | `^8.18.0`         | Consumers resolve naturally to `8.18.0`; no vulnerable copies installed                                                                                                                                       |
| `eslint.ajv` (nested)  | `^6.14.0`         | `eslint@10.7.0` resolves `ajv@6.14.0` natively and `npm run lint` passes without the override                                                                                                                 |
| `form-data`            | `^4.0.6`          | Whole tree resolves naturally to `4.0.6`                                                                                                                                                                      |
| `js-yaml`              | `4.2.0`           | This older constraint was removed after consumers resolved the then-patched `4.3.0` and `5.2.1` lines naturally. A new `>=5.2.2` override was added on 2026-07-25 for the later GHSA-pm4m-ph32-ghv5 advisory. |
| `anymatch.picomatch`   | `^2.3.2`          | `anymatch` resolves `picomatch@2.3.2` natively                                                                                                                                                                |
| `micromatch.picomatch` | `^2.3.2`          | `micromatch` resolves `picomatch@2.3.2` natively                                                                                                                                                              |

Overrides removed on **2026-04-05** as part of the TypeScript 6 upgrade review — all were found to be redundant because the dependency tree now resolves naturally to safe versions:

| Override               | Previously forced | Reason for removal                                                                                  |
| ---------------------- | ----------------- | --------------------------------------------------------------------------------------------------- |
| `glob`                 | `^13.0.0`         | All consumers (jest, rimraf, typeorm, @nestjs/cli, ts-jest) resolve naturally to `13.x`             |
| `test-exclude`         | `^8.0.0`          | Resolves naturally to `8.0.0` via `babel-plugin-istanbul`                                           |
| `brace-expansion`      | `^5.0.5`          | Resolves naturally to `5.0.5` via `minimatch` across the tree; `npm audit` clean without it         |
| `fast-xml-parser`      | `^5.5.6`          | `@aws-sdk/xml-builder` now resolves naturally to `5.5.9`                                            |
| `mjml`                 | `^5.0.0-beta.1`   | `@nestjs-modules/mailer` now pulls `mjml@5.0.0-beta.2` directly                                     |
| `serialize-javascript` | `^7.0.5`          | No longer installed anywhere in the dependency tree (`terser-webpack-plugin` no longer requires it) |

Overrides removed on **2026-05-30** and **2026-06-24** during dependency tree review:

| Override             | Previously forced | Reason for removal                                                                                                  |
| -------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| `uuid`               | `^11.1.1`         | Removed as a global override once dependency updates and postinstall patch coverage made the global pin unnecessary |
| `file-type`          | `^21.3.3`         | No longer required after upstream package updates and lockfile refresh; audit stays clean without it                |
| `path-to-regexp`     | `^8.3.1`          | No longer required after upstream dependency updates; audit stays clean without it                                  |
| `preview-email.uuid` | `^11.1.1`         | Removed from overrides; nested copy remains covered by postinstall patch until upstream chain resolves natively     |

#### `mjml-core` — no override available (known vulnerability, no upstream fix)

- **Vulnerability**: [SNYK-JS-MJMLCORE-14417285](https://security.snyk.io/vuln/SNYK-JS-MJMLCORE-14417285) / CVE-2025-67898 — Directory Traversal via the `ignoreIncludes` parameter in `mjml-core`. CVSS Medium. **Fixed in: Not Fixed** (as of 2026-04-04).
- **Root cause (historical)**: `@nestjs-modules/mailer@2` depended on `mjml`, which pulled in `mjml-core@5.x`. No patched release exists in any branch.
- **Resolved 2026-10-06 by removal**: `@nestjs-modules/mailer@3` no longer installs `mjml` (or any other template engine) unless the application declares it, and this backend renders with `ejs` only. `npm ls mjml mjml-core` reports `(empty)`, so the advisory no longer applies to this tree. If `mjml` is ever added as a direct dependency, re-read the Snyk entry first.

---

### Postinstall patch script — removed 2026-10-06

Until 2026-10-06 `scripts/patch-nested-packages.js` ran from a `postinstall`
hook after every local `npm install`. It existed to work around an npm 11.x
bug where a nested override (`"A": { "B": "^x.y.z" }`) is not applied when `B`
is also a direct top-level dependency: it copied the safe top-level copy of a
package over a stale nested install and rewrote `package-lock.json` to match.
Its four entries covered:

- `@nestjs/platform-express/node_modules/multer` — a no-op since
  `@nestjs/platform-express` moved to `multer@2.4.0`, which dedupes against the
  app's own `^2.4.0`;
- `mailparser/node_modules/nodemailer`, `preview-email/node_modules/nodemailer`
  and `preview-email/node_modules/mailparser/node_modules/nodemailer`
  ([GHSA-c7w3-x93f-qmm8](https://github.com/advisories/GHSA-c7w3-x93f-qmm8),
  [GHSA-p6gq-j5cr-w38f](https://github.com/advisories/GHSA-p6gq-j5cr-w38f)) —
  paths that can no longer exist, because `@nestjs-modules/mailer@3` stopped
  installing `preview-email` and `mailparser` altogether.

With every entry pointing at a path that is no longer in the tree, the script
and its `postinstall` hook were deleted. Two further points made it safe to drop
rather than keep as a "safety net":

1. CI never ran it: every workflow installs with `npm ci --ignore-scripts`, so
   the lockfile CI audits was always the one npm produced on its own.
2. The nodemailer advisories it guarded against are now handled by npm's own
   resolution — `nodemailer@10.0.15` is the only copy in the tree
   (`npm ls nodemailer` shows one top-level entry and no nested copies).

If a nested, vulnerable copy of a direct dependency ever reappears, prefer a
global `overrides` entry (which npm applies reliably) and record it in the
active list above. The script can be recovered from git history (last present
at `development` on 2026-10-05) if a nested override genuinely cannot be
expressed that way.

#### `uuid` (nested under `preview-email`) — removed 2026-08-31

- **Vulnerability**: [GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq) — Missing buffer bounds check in UUID v3/v5/v6 when `buf` is provided (`uuid < 11.1.1`). Severity: Moderate.
- **Previous patch**: `['preview-email/node_modules/uuid', 'uuid']` copied the safe top-level `uuid` into nested preview-email installs.
- **Removed**: `preview-email@3.4.0` no longer installed a nested `uuid`, and since 2026-10-06 `preview-email` itself is no longer in the tree. The app has no direct `uuid` dependency; `npm ls uuid` shows only `jest-junit`'s copy.

## CORS Configuration

### Purpose

CORS (Cross-Origin Resource Sharing) controls which domains can make requests to the backend API from browsers.

### Configuration Location

CORS is configured in `src/main.ts`.

### Development CORS Settings

**Allowed Origins:**

```typescript
origin: [
  'http://localhost:4200', // Local frontend dev server
  'https://dev.startrekonline.info', // Development frontend
];
```

**Development Environment:**

- `NODE_ENV=dev`
- CORS allows both localhost and dev subdomain
- Credentials: `true` (allows cookies/auth headers)

**Outside production** (`local`, `e2etest`, `dev` and `staging`), `APP_FRONTEND_URL` is added to
that list when it names something else. A local checkout serving the site on another port and the
staging site, `https://tribble.startrekonline.info` (its blueprint sets the variable), are let in
that way; the chat socket accepts the same origins. Production keeps its fixed list.

### Production CORS Settings

**Allowed Origins:**

```typescript
origin: [
  'https://startrekonline.info', // Production frontend
];
```

**Production Environment:**

- `NODE_ENV=prod`
- CORS restricted to production domains only
- Credentials: `true`

> TODO: Confirm the production allowed origins list (and whether `www.` or additional subdomains should be included).

### CORS Headers

**Allowed Headers:**

- `Origin`
- `X-Requested-With`
- `Content-Type`
- `Accept`
- `Authorization`

### Troubleshooting CORS Errors

**Error:** "No 'Access-Control-Allow-Origin' header is present"

**Causes:**

1. Frontend origin not in allowed origins list
2. Request blocked by browser preflight/CORS negotiation
3. Preflight OPTIONS request failing

**Solutions:**

1. Add frontend origin to CORS configuration
2. Ensure the request includes the required headers (for example `Authorization`) and uses an allowed method/header set
3. Check backend logs for OPTIONS request failures

Note: The backend currently uses bearer tokens (the `Authorization` header). Cookie-based auth is not currently used; only enable `withCredentials` client-side if you intentionally introduce cookie-based authentication.

**Testing:**

- Use browser DevTools Network tab to inspect CORS headers
- Check `Access-Control-Allow-Origin` in response headers
- Verify `Origin` in request headers matches allowed list

## File Upload Security

### Allowed MIME Types

**Permitted:**

- `image/png`
- `image/jpg`
- `image/jpeg`

### Why Block SVG?

**Security Risk:**

SVG files can contain embedded JavaScript, making them a vector for:

- Cross-Site Scripting (XSS) attacks
- Malware injection
- Social engineering attacks

**Recommendation:**

Always block SVG uploads unless you have a specific need and implement SVG sanitisation.

### File Upload Size Limits

**Maximum File Size:** Controlled by `MAX_IMAGE_SIZE_IN_BYTES` (defaults to 10 MB if not set)

**Rationale:**

**Rationale:**

- Prevents excessive storage usage
- Limits impact of denial-of-service attacks
- Ensures reasonable upload times for users
- Aligned with Cloudflare Images size limits

**Enforcement:**

- Frontend validation (immediate user feedback)
- Backend Multer validation (defence in depth)
- Both should use the same limit for consistency

### File Upload Validation

**Defence in Depth:**

1. **Frontend Validation**: Check MIME type and size before upload
2. **Backend Validation**: Multer checks MIME type and size
3. **Signature check**: the encoding is read out of the bytes, so a file that claims to be a
   PNG and is not one is refused before it is stored anywhere
4. **Malware scanning**: the bytes are held in a private bucket and scanned by ClamAV in the
   file scan worker, and nothing is published until it answers

**What a rejected upload is told.** The word `REJECTED`, and nothing else. Since FC-012 the API
carries no sentence about a refusal at all: the status endpoint answers with an asset identifier
and one of five words, and the wording a person reads lives in the frontend, in
`asset-scan.constants.ts`. The rejection code, the engine and the signature stay on the
`file_asset` row, where an administrator can reach them.

That is deliberate rather than incidental. Naming what matched tells somebody probing the
scanner precisely what gets through it, which is information the person who uploaded a holiday
photograph has no use for. One word covers an infection, an unsupported payload and a scanner
that would not answer, because to the uploader those are the same event.

**How an upload actually goes, since FC-012.** There is no synchronous scan any more, and no
Cloudmersive: the call, the client and the key were removed when the last caller moved across.
A picture is checked against its slot, registered in `file_asset`, written to the private
quarantine bucket, and scanned by ClamAV in the worker. Only when the verdict is clean does a
separate publication job push it to Cloudflare Images, mark the asset `AVAILABLE` and point the
owning record at it — in that order, so no reference ever names bytes the registry has not
published.

Two consequences are worth stating here rather than in the registry's own document.
**There is no route to a bucket that goes round the registry**, which is what makes the gate
unconditional rather than a rule each caller remembers.
**A refused upload changes nothing**: the record keeps the picture it had, and the person is
told the file was not accepted and nothing more.

See [File assets](file-assets.md) for the registry, the inventory of every delivery path, what
withdrawing an object costs on each one, and
[ADR-0021](../../../Plans/Fleets/ADR/0021-asynchronous-publication-and-placements.md) for why
publication is a queue rather than a step in the verdict.

**Magic Bytes Validation:**

Consider checking file magic bytes (file signature) to verify file type independently of MIME type and extension (prevents type spoofing).

> TODO: Decide whether to implement magic-bytes validation (and document the chosen approach/library if implemented).

### Roster CSV uploads are a different boundary

Everything above is about images. A roster CSV upload
(`POST /fleet-communities/:communityId/fleets/:fleetId/roster-imports`) follows different rules,
and the differences are deliberate:

- **No MIME filter.** A CSV has no magic number, and a browser sends `text/csv`,
  `application/vnd.ms-excel` or `application/octet-stream` for the same file depending on the
  operating system's file association. Filtering on it would refuse real uploads while stopping
  nothing, since the header is supplied by whoever is uploading. What the bytes are is decided by
  parsing them.
- **A 2 MiB ceiling**, not 10 MB, along with caps on rows, line length, field length, quotes per
  line and the work one row's parse may cost.
- **Memory storage is load-bearing**, not a performance choice. Multer's disk storage would write
  the received bytes to a temporary file before any of this application's code had seen them, and
  those bytes may contain private officer notes.
- **The received bytes are overwritten** once parsed, on the failure path as well as the success
  one.
- **A refused upload leaves nothing**: no sample in the response, the log, a dead-letter payload
  or Sentry. The caller gets a structural code and a line number, both produced by this
  application rather than read out of the file.

See [Roster imports](roster-imports.md) for the grammar, the limits and how the absence of officer
data is tested.

### MIME Type Constants

**Centralised Constants:**

File upload limits and allowed MIME types are defined in:

```
src/shared/constants/file-upload.constants.ts
```

**Benefits:**

- Single source of truth
- Easy to update across all upload endpoints
- Consistent validation rules

## Password Security

### Hashing Algorithm

**Bcrypt:**

- Industry-standard password hashing
- Computationally expensive (resists brute force)
- Salted automatically (prevents rainbow table attacks)

**Salt Rounds:**

- Document current salt rounds (typically 10-12)

> TODO: Set and document the actual `AUTH_SALT_ROUNDS` used in each environment.

- Higher rounds = more secure but slower
- Balance security with performance

**Never Store Plaintext:**

- Passwords are always hashed before storage
- Even admins cannot retrieve plaintext passwords
- Password reset required if user forgets password

### Password Requirements

**Policy:**

- Minimum 8 characters.
- Must include uppercase, lowercase, numbers, and symbols.
- Enforced via `class-validator` `IsStrongPassword` on registration and reset DTOs.

## JWT Security

### JWT Secret

JWT signing secrets are loaded from AWS Secrets Manager via `SecretsService`.

**Requirements:**

- Long random string (at least 256 bits)
- Rotate on suspected compromise
- Never commit to version control

### JWT Secret Rotation

**Current Policy:**

> **Policy:** JWT secrets are rotated every 180 days or immediately upon suspected compromise. Rotation is owned by the Lead Developer.

**Rotation Process:**

1. Generate new secret
2. Update the AWS Secrets Manager secret value (`jwtSecret`)
3. Redeploy the backend so it picks up the updated secret
4. All existing tokens become invalid (users forced to re-login)
5. Consider grace period with dual-secret validation for smooth transition

### Token Expiry

**Expiry Duration:**

Document current token expiry (e.g., 1 hour, 24 hours).

> TODO: Record the current `AUTH_TOKEN_EXPIRES_IN` and `AUTH_REFRESH_TOKEN_EXPIRES_IN` values used in prod.

**Security Considerations:**

- Shorter expiry = more secure (limits window for token theft)
- Longer expiry = better UX (less frequent logins)
- Implement refresh tokens for long-lived sessions without compromising security

## Rate Limiting

### Global Rate Limits

**Configuration:**

- Implemented via `express-rate-limit` in `src/main.ts`
- Standard window length is 15 minutes
- GET/HEAD (read): 1500 per window (only failed requests are counted)
- POST/PUT/PATCH/DELETE (write): 200 per window
- Rate limit state is stored in **Redis** to ensure scalability and prevent memory leaks. While Redis
  cannot answer, each instance counts in its own memory, so limits still apply (FC-042; see
  [Rate Limiting](backend.md#when-redis-cannot-answer-fc-042)).
- Each rate limiting category (Read, Write, Auth, Expensive) uses a dedicated RedisStore instance with its own key prefix (e.g., `rl:read:`, `rl:auth:`).

**Purpose:**

- Prevent brute force attacks (login, password reset)
- Mitigate denial-of-service attacks
- Protect server resources

### Endpoint-Specific Rate Limits

**Login Endpoint:**

- Auth endpoints are rate limited as a group: 20 per 15 minutes
- Auth endpoints include `/auth/login`, `/auth/register`, `/auth/refresh`, and password reset flows

**File Upload Endpoints:**

- Upload/search endpoints are rate limited as a group: 50 per 15 minutes

### Rate Limit Bypass

**Considerations:**

- Authenticated users might have higher limits
- Trusted IPs (e.g., internal services) might bypass limits
- **Automated Bots**: Known CI runners (e.g., GitHub Actions) can bypass certain WAF and rate limiting blocks by providing a custom `User-Agent: Mozilla/5.0`. This is used for automated health and version checks.

> TODO: Document any additional rate-limit bypass rules (trusted IPs, admin tooling) and where they are configured (Cloudflare vs backend).

## Proxy, client IP, and IPv6

- The backend serves only what comes through Cloudflare (FC-044): a request must carry the origin
  secret Cloudflare adds in `X-Origin-Verify`, or it is refused `403`, `/health/` aside. Chat's
  socket too. Outside `local` and `e2etest` the backend does not start without the
  secret
- Only on such a request is `CF-Connecting-IP` believed; no other header the caller wrote is. A
  request Cloudflare named no address for is keyed on its connection's own peer
- That one address (`req.clientIp`) keys every rate limit and fills the login, audit and site
  admin logs, so none of them can be steered by a forged header
- IPv6-mapped IPv4 values like `::ffff:192.0.2.1` are normalised to IPv4
- See [Infrastructure: origin proxy trust](infrastructure.md#origin-proxy-trust)

## Compliance & OpenSSF Best Practices

The project maintains an **OpenSSF Best Practices Badge**. This documentation serves as the base for our **Assurance Case** (Silver/Gold requirement).

### Secrets Management Policy (Silver/Gold)

1. **Storage**: All production secrets (database credentials, API keys, signing secrets) MUST be stored in **AWS Secrets Manager**.
2. **Access Control**: Runtime access is provided via IAM roles with least-privilege policies. Only the `SecretsService` should interface with the secret store.
3. **No Hardcoding**: Secrets or credentials MUST NEVER be committed to version control. This is enforced via automated CI checks and `.env.example` templates.
4. **Rotation**:
   - **JWT Secrets**: Rotated every 180 days.
   - **API Keys**: Rotated annually or following a leaver event with access.
   - **HMAC Service Keys**: Rotated only if compromised (see note on data migration in `Email address hashing`).
5. **Incidents**: Upon suspected compromise, secrets are revoked in the provider (e.g., Cloudflare, AWS) and updated in Secrets Manager immediately.

### Cryptography (Silver/Gold Standard)

The project adheres to the following cryptographic standards:

- **Algorithms**: Only industry-standard, non-deprecated algorithms are used.
  - **Password Hashing**: `Bcrypt` (with adaptive cost).
  - **PII Hashing**: `HMAC-SHA256` (SHA-256 remains secure for the foreseeable future).
  - **Digital Signatures**: `RS256` or `HS256` for JWTs.
- **Implementations**: No custom cryptography. We use the Node.js native `crypto` module, `bcrypt`, and `jsonwebtoken`.
- **Key Lengths**:
  - HMAC keys must be at least 32-64 random bytes.
  - JWT keys must be at least 256-bit entropy.
- **Entropy**: All random values (tokens, secrets) are generated using cryptographically secure PRNGs (`crypto.randomBytes`).

### Coding Standards & Quality

- **Static Analysis**: Automated linting (`eslint`) and type-checking (`tsc`) run on every PR.
- **Dependency Scanning**: `npm audit` is a blocking step in CI (`npm run verify`).
- **DCO (Developer Certificate of Origin)**: All commits must be signed-off (`Signed-off-by`) to ensure clear chain of ownership and licensing.

## Proxy, client IP, and IPv6

### Audit tables

| Table                  | PII stored                                   | Retention                                                                                                                                                              |
| ---------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_audit`               | `ipAddress` (nullable), `userId`             | `ipAddress` nulled after `AUDIT_IP_NUKE_THRESHOLD_DAYS`; records deleted after `AUDIT_DATA_NUKE_THRESHOLD_DAYS`                                                        |
| `_audit_login_attempt` | `email` (nullable), `ipAddress` (nullable)   | Same as above                                                                                                                                                          |
| `site_admin_action`    | `ipAddress` (nullable), the actor and target | Same as above (FC-039); see [Admin audit](admin-audit.md)                                                                                                              |
| `_audit_ses_event`     | `emailHashed` (HMAC-SHA256 — not plaintext)  | Non-suppressing records deleted after `SES_AUDIT_RETENTION_DAYS` (180 days); suppression records deleted after `SES_SUPPRESSION_RETENTION_DAYS` (2557 days / ~7 years) |
| `contact_request`      | `emailMasked` (nullable)                     | Email nulled after `CONTACT_REQUEST_EMAIL_MASK_RETENTION_DAYS`; records deleted after `CONTACT_REQUEST_RECORD_RETENTION_DAYS`                                          |

- A daily cron job (UTC, 03:26 and 00:00) runs all retention cleanup jobs in sequence.
- A failed individual job is logged and swallowed so the others continue.

## Email Delivery Security

### SES Webhook (`POST /webhooks/ses`)

The endpoint receives SNS HTTP notifications containing SES bounce, complaint, and delivery events.

**TopicArn validation:**

Every incoming notification is validated against `AWS_SNS_TOPIC_ARN`. Requests with a non-matching `TopicArn` are rejected with `403 Forbidden`. This prevents spoofed SNS notifications from arbitrary topics being processed as legitimate SES events.

**Idempotency:**

SNS guarantees at-least-once delivery. The `snsMessageId` field is stored with a `UNIQUE` constraint. Duplicate deliveries of the same message are silently skipped before any write is attempted.

### Email address hashing

Email addresses received via SES bounce/complaint/delivery events are **never stored in plaintext**. Before any database write the address is passed through:

```
HMAC-SHA256(key = SES_EMAIL_HMAC_SECRET, data = email.toLowerCase())
```

The resulting 64-character hex digest (`emailHashed`) is stored instead. This means:

- The database contains no reversible PII, even if it is exfiltrated.
- Suppression lookups are O(1) index scans (deterministic output per address + key pair).
- Rainbow tables cannot be used without the secret key.

**Key rotation warning:** Changing `SES_EMAIL_HMAC_SECRET` invalidates all existing suppression records because the stored hashes will no longer match re-hashed lookups. If rotation is required, plan a migration to rehash existing rows with the new key before cutting over.

### Monitoring Rate Limits

**429 Errors:**

- Log all rate limit violations with client IP
- Monitor for patterns (DDoS attacks, misconfigured clients)
- Adjust limits if legitimate traffic is being blocked

## Logging Sensitive Data

### Never Log:

- **Passwords**: Plaintext or hashed
- **JWT Tokens**: Full token strings
- **API Keys/Secrets**: Cloudflare tokens, R2 credentials
- **Credit Card Numbers**: If payment processing added
- **Personal Identification Numbers**: Social security, passport, etc.
- **User-authored content**: Custom Tracking values, picture descriptions and
  the video identifiers a member chose. These are the one category a user can
  put anything into, including things about themselves we asked them not to.

Custom Tracking enforces the last of those in a way an instruction cannot.
`CustomTrackingObservabilityService` is the only place the feature writes about
its own failures, and every parameter it takes is an identifier, a count or a
value from one of our own enumerations. There is no parameter that could carry
what somebody wrote, so no later edit can start logging it by accident. The
reason a value was refused is deliberately not recorded either — validation
messages name the rule, and one of them could one day name the value.

Fleet content goes further (FC-038). Chat, roster, news and form-content
entities are marked `@AuditIdentifiersOnly()`, so the audit trail keeps their
`id` and every `…Id` and nothing a person wrote; Sentry and LogRocket never see
a request's body, and replays mask every text and input. See
[Privacy: erasure, departures and telemetry](privacy-erasure.md#telemetry).

The same rule holds in the audit trail. Value fragments and picture
descriptions are marked `@RedactFromAudit()`, so they are not copied into a
second table with a different retention period and a different set of readers,
where deleting the original would not remove the copy. Field, tab and section
**names** are not redacted: they are what an investigation into a report needs,
and they are already visible to everybody who can see the field.

### What to Log:

- User IDs (not names or emails in high-volume logs)
- Request paths and methods
- Error messages and stack traces
- Client IPs (from `CF-Connecting-IP`)
- Rate limit violations
- Authentication failures (without password values)

### Log Levels and Security

**Production (`LOG_LEVEL=warn`):**

- Reduces log volume
- Minimises risk of sensitive data in logs
- Still captures errors and warnings

**Development (`LOG_LEVEL=debug`):**

- More verbose for debugging
- May include more request details
- Never use in production

## User-authored content (Custom Tracking)

Custom Tracking is the only feature where a member defines their own fields and
writes free text, uploads pictures and chooses videos against them. That makes
it the feature with the widest input surface on the site.

**What limits the damage:**

- Every definition and value is private by default. Public visibility is opt-in
  at each of member profile, STO account, character, section, tab and field, and
  the projection re-asks the database for every gate rather than trusting the
  route that called it.
- The content agreement prohibits personal information about the member or
  anybody else, and the wording does not claim the site can prevent it — free
  text and uploaded pictures cannot be made to refuse it.
- Pictures go through the same `ImageSlotService` pipeline as the rest of the
  site: virus scanning, MIME and dimension checks, and a fixed set of Cloudflare
  variants. A picture cannot be set through the ordinary value route, so a
  caller cannot point a field at an arbitrary image in the Cloudflare account.
- YouTube fields store an eleven-character identifier, validated on the way in
  and again on the way out. No player is loaded, and so none of the cookies and
  scripts a player brings with it, until a reader presses play. The poster
  image is the exception and is worth being straight about: it is fetched from
  Google's thumbnail host as the page loads, so a reader's address is known to
  Google before they have pressed anything. That is the same bargain Storytime
  already makes, and the alternative — proxying or storing thumbnails
  ourselves — is a larger change than this feature should make on its own.
- Markdown is rendered through the site's existing pipeline, under the same CSP
  as everything else.

**What answers abuse:**

- An administrator can suppress a section, tab or field, hiding it from
  everybody but its owner without deleting anything.
- Disabling the account through the existing moderation routes hides everything
  the member has published at once — the public projection checks
  `isAccountDisabled` as its first gate.
- Ceilings are enforced per tab, per scope, and per scope including
  soft-deleted rows, so a member cannot create and delete indefinitely to evade
  the live limit. Refusals are logged with the name of the ceiling, which is
  what makes a pattern of them legible as abuse.

Retention, hard-deletion order and the Cloudflare deletion queue are described
in `docs/custom-tracking.md`.

## What travels to the file scan worker

The worker is a separate application with its own credentials, and the only things that cross
between them are two queue messages. What a scan request carries is fixed by
[ADR-0006](../../../Plans/Fleets/ADR/0006-worker-job-transport-and-ownership.md) and is worth
reading as a list of absences:

| Carried                                 | Not carried                             |
| --------------------------------------- | --------------------------------------- |
| The asset's identifier                  | Any URL                                 |
| The object key the registry built       | Any bucket or endpoint name             |
| The object version and the SHA-256      | Any credential                          |
| The policy version, a campaign, a trace | The original filename                   |
|                                         | Any row, field or byte of a user's file |

The worker resolves where to read from out of its own configuration, so there is no code path in
which a message can influence where a request goes. That is why there is no SSRF surface to defend
here rather than a defence against one.

**The queue is a sink, and the officer-canary sweep treats it as one.** FC-009's
`officer-canary-sinks.spec.ts` drives the whole roster ingress and asserts the canary reaches none
of seven places; FC-010 added the queue message as the sixth, using the real producer rather than a
stand-in so that what is swept is the message that would actually be sent.

A verdict coming back is untrusted input. It is parsed against the contract before a single field
is read, and then rechecked against the registry: a verdict whose object key, version or expected
hash no longer match the row is discarded, because the asset was replaced while the scanner was
working.

## API Key Management

### Cloudflare API Token

**Permissions:**

- Cloudflare Images: Read/Write
- R2 Storage: Read/Write
- Minimum required permissions only

**Security:**

- Store in environment variables, never in code
- Rotate periodically (e.g., every 6 months)
- Revoke immediately if compromised

### R2 Access Credentials

**Access Key ID and Secret:**

- S3-compatible credentials
- Store in environment variables
- Rotate periodically

**Least Privilege:**

- Credentials should only have access to specific bucket
- Read/write only, no delete if possible (or isolate delete permissions)

## HTTP Security Headers

### Helmet Middleware

**Applied in `main.ts`:**

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY` or `SAMEORIGIN`
- `X-XSS-Protection: 1; mode=block`
- `Strict-Transport-Security: max-age=...` (HSTS)

**Purpose:**

- Prevent MIME type sniffing attacks
- Prevent clickjacking
- Enable browser XSS filters
- Enforce HTTPS

### Content Security Policy (CSP)

**Current Status**:
Implemented in `src/main.ts` using a per-request `nonce` provided by `NonceMiddleware`.

- **Policy**: `default-src 'none'; frame-ancestors 'none'; style-src 'self'; img-src 'self'; script-src 'self' 'nonce-{{nonce}}';`
- **Swagger Exception**: A relaxed policy is applied to the `/swagger` endpoint in development to allow styles/fonts required for documentation.

### HSTS (Strict-Transport-Security)

- **Status**: Enabled via Helmet.
- **Policy**: Enforces HTTPS for all sessions. Cloudflare also enforces a "Always Use HTTPS" rule at the edge.

### Software Supply Chain (OpenSSF Gold)

- **Reproducible Builds**: The project uses `package-lock.json` to ensure deterministic builds. CI builds use `npm ci` to guarantee that the exact same dependency tree is used in every environment.
- **Two-Factor Authentication (2FA)**: 2FA is REQUIRED for all developers with merge access to the GitHub repository and access to the AWS Console.
- **Code Review**: All modifications must be submitted via Pull Requests and undergo review by at least one other contributor before merging.

## Security Considerations

### Attack Vectors Addressed

- **SQL Injection**: TypeORM parameterised queries
- **XSS**: Input sanitisation, CSP headers, no SVG uploads
- **CSRF**: Token-based if using cookies (check implementation)
- **Brute Force**: Rate limiting on login endpoints
- **DDoS**: Cloudflare edge protection + backend rate limiting
- **File Upload Attacks**: MIME type validation, size limits, SVG blocking
- **Spoofed SNS Notifications**: `TopicArn` validation on `POST /webhooks/ses`
- **Email PII Exposure**: HMAC-SHA256 hashing of all email addresses in `_audit_ses_event`
- **Credential Storage**: Use of AWS Secrets Manager avoids environment variable leakage on logs or child processes (OpenSSF Silver requirement).

### Known Security Considerations

**Document any known security limitations or areas for improvement:**

- Token refresh strategy (if not implemented, plan to implement)
- Two-factor authentication (if not implemented, consider for future)
- Audit logging (track sensitive operations for security review)
- Dependency vulnerability scanning (npm audit, Dependabot)
