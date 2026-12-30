---
name: "secure-dev-workflow"
description: "Use for any software build, feature, bugfix, debugging or security check - brainstorm before building, test-first coding, root-cause debugging, verify before claiming done, and audit config and dependencies."
---

# Secure Development Workflow

One skill, six disciplines, adapted from obra/superpowers and trailofbits/skills
(credits and licences at the end). They fit together as one lifecycle:

| Stage | Section | Trigger |
|---|---|---|
| Before building | **1. Brainstorming** | Anything new: a feature, component, behaviour change, project |
| While building | **2. Test-Driven Development** | Writing any production code or bugfix |
| When something breaks | **3. Systematic Debugging** | Any bug, test failure, build failure, unexpected behaviour |
| Before shipping | **4. Insecure Defaults Audit** | Config, auth, secrets, crypto, permissions, error handling; before a release |
| Before shipping | **5. Supply-Chain Risk Audit** | Adding dependencies; before a release; when asked to audit packages |
| Before saying "done" | **6. Verification Before Completion** | Every claim that work is complete, fixed or passing |

Use only the sections the moment calls for. A one-line, fully specified change
("make the icon cornflower blue") skips brainstorming but never skips verification.

---

## 1. Brainstorming

You build what you believe the person wants, and that belief is usually thinner than
it feels. Find out what they actually want, and why, before anything gets built.

### What do you actually know?
- **Everything that matters is in the request:** do it and say what you did.
- **Something non-trivial is missing:** start the conversation.

### Look before you ask
In an existing project, or when given context (spec, plan, files, earlier
conversation), read it and the code it connects to until you can explain how the
relevant parts work today and what the change would touch. Never ask what the project
already answers.

### First message
- **They already said what they want:** about 200 words. Echo the request back in your
  own words (what, for whom, why). Add what you found that bears on it. Flag any
  constraint, conflict or cheaper path they may not have considered. End with one line
  inviting corrections, then the one question whose answer would most change what
  gets built.
- **They haven't:** one open question, in their terms, about the biggest unsettled
  thing, and say what the answer would change.
- If they did not ask for a design discussion, add a one-line offer to just dive in.
  If they take it, state any significant how-it-gets-made choice (platform, language)
  in one plain line and proceed.

### The conversation
- One question per message, a single sentence, no list of example answers.
- Open questions first; offer a short menu only when they are stuck. If they say
  "just guess", propose something concrete.
- Find out early which choices (platform, language, libraries) they want to make and
  which they hand to you. Build on what existing work already uses. Any choice you
  make goes into the design as *your* call, never as something they agreed to.
- Ground to cover (territory, not a script): what this is and what makes it special;
  why now and what success looks like; goals, non-goals and anti-goals (what would
  make it a failure even if it technically works); prior art; current state; the
  details they care about.
- Ask Socratically: build each question on their last answer or on something you
  found, so it surfaces a consequence or case they missed.
- Offer recon (deeper into the codebase, their files, the web) when it would help;
  they decide whether you go.
- **Lay out the approaches** in a message of its own once you understand what they
  want: two or three real options grounded in the project, each with its trade-off,
  plus your recommendation and why. If there is genuinely one sensible way, say so.
- **Spike to feel things out:** a quick throwaway build is often the cheapest way to
  learn. Offer one when useful. Spikes stay labelled throwaway; keeping one is a new
  request that comes back through the gate.
- **Play it back:** as soon as you understand one part, describe it back in 200-300
  words. Only what they said goes in as theirs; anything you filled in is your
  proposal with your reason. End each playback by asking what is wrong or missing.

### Size the work and write the design
Say how big the work is; they can override it.

| Size | Design doc |
|---|---|
| Small change | Short: what you covered, written down, a line or two per point |
| Project | Full written design |

Both contain an **Approaches** part (options considered, trade-offs, which they
picked, why). A full design covers: intent and the why; goals, non-goals,
anti-goals; constraints; approaches; the parts of the how they decided; what is left
to the builder. In a software repo save it as
`docs/specs/YYYY-MM-DD-topic-design.md`; otherwise ask.

**Builder check (projects only):** have a fresh subagent (or yourself, reading cold)
read the doc as the builder who must plan from it, and list every question it would
need answered. Sort them: *answered already* (add to the doc), *minor* (settle it,
mark as your call), *theirs* (only the person can answer and it changes what gets
built). Bring the "theirs" pile in one message, most important first.

> **HARD GATE:** Nothing gets built until the person approves the design doc.
> Building includes product code, scaffolding, installing dependencies and creating
> projects. Reading and exploring are fine. Exceptions: they opted out of the
> questions, or an approved throwaway spike.

| Thought | Reality |
|---|---|
| "I'll offer a menu of what they might want" | Options steer. Ask them to describe it first. |
| "I'll fill in sensible defaults" | Good. Say them out loud. |
| "They said 'sounds good' to the idea" | Approval covers what you showed. An unwritten doc is not approved. |
| "The spike works, I'll keep building on it" | Keeping it is a new request. Back through the gate. |

---

## 2. Test-Driven Development

> **IRON LAW: NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST.**
> Wrote code before the test? Delete it and start over. Do not keep it as
> "reference" or adapt it.

Applies to new features, bug fixes, refactoring and behaviour changes. Exceptions
(ask the person first): throwaway prototypes, generated code, configuration files.

### Red-Green-Refactor
1. **RED:** write one minimal test for one behaviour, with a clear name, using real
   code (mocks only if unavoidable). Before writing it, name the production change
   that would make it fail.
2. **Verify RED (mandatory):** run it. It must *fail* (not error), with the expected
   message, because the feature is missing (not a typo). Passes immediately? You are
   testing existing behaviour; fix the test.
3. **GREEN:** the simplest code that passes. No extra options, no YAGNI features, no
   "while I'm here" refactors.
4. **Verify GREEN (mandatory):** the test passes, *the project's whole suite* passes
   (run the repo's real test command, not just your file), output is clean. Report
   any failure by name, including ones you did not cause.
5. **REFACTOR:** only when green. Remove duplication, improve names, extract helpers.
   Stay green; add no behaviour.
6. Repeat for the next behaviour.

### Good tests
- One thing per test ("and" in the name means split it).
- Assert on real behaviour, never on mock behaviour.
- Keep test-only code in test utilities, out of production classes.
- Understand a dependency's side effects before mocking it.

### When stuck
| Problem | Solution |
|---|---|
| Don't know how to test it | Write the wished-for API; write the assertion first. |
| Test too complicated | Design too complicated; simplify the interface. |
| Must mock everything | Code too coupled; use dependency injection. |
| Huge setup | Extract helpers; if still complex, simplify the design. |

### Rationalizations to reject
"Too simple to test" · "I'll test after" (tests written after pass immediately and
prove nothing) · "Already manually tested" · "Deleting X hours is wasteful" (sunk
cost) · "TDD is dogmatic, I'm being pragmatic" · "This case is different".
**All mean: delete the code, start over with TDD.**

### Checklist before marking complete
- [ ] Every new function or method has a test
- [ ] Watched each test fail, for the expected reason
- [ ] Wrote minimal code to pass each test
- [ ] Full suite passes, output clean
- [ ] Edge cases and errors covered

Bug found? Write a failing test that reproduces it first. Never fix a bug without a test.

---

## 3. Systematic Debugging

> **IRON LAW: NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST.**
> Symptom fixes are failure. Use this *especially* under time pressure, when a quick
> fix looks obvious, or after a fix has already failed.

### Phase 1 - Root cause investigation
1. **Read error messages fully:** whole stack trace, line numbers, paths, codes.
2. **Reproduce consistently:** exact steps; if not reproducible, gather more data.
3. **Check recent changes:** git diff, recent commits, new dependencies, config,
   environment differences.
4. **Multi-component systems** (CI → build → deploy, API → service → database): add
   diagnostic logging at each boundary (what enters, what exits, whether config/env
   propagates), run once, and let the evidence show *which layer* breaks before
   investigating that layer.
5. **Trace data flow backwards:** where does the bad value originate? Who called
   this with it? Keep going up until you reach the source. Fix at the source.

### Phase 2 - Pattern analysis
Find similar working code in the same codebase. If implementing a known pattern, read
the reference implementation completely. List every difference between working and
broken, however small. Identify the dependencies, config and assumptions involved.

### Phase 3 - Hypothesis and testing
State one hypothesis: "I think X is the root cause because Y." Test it with the
smallest possible change, one variable at a time. Wrong? Form a new hypothesis; do
not stack fixes. Do not know? Say "I don't understand X" and research or ask.

### Phase 4 - Implementation
1. Write a failing test that reproduces the bug (Section 2).
2. One fix for the root cause. No bundled refactoring.
3. Verify (Section 6): the test passes, nothing else broke, the original symptom is gone.
4. Fix did not work? If fewer than 3 attempts, return to Phase 1 with the new
   information. **At 3 failed fixes, stop and question the architecture** (each fix
   revealing new coupling elsewhere is the signal) and discuss it with the person
   before attempt 4.

After the root cause is fixed, consider defence in depth: validation at more than one
layer so the same class of bug is caught earlier next time. Replace arbitrary sleeps
and timeouts in tests with polling for the actual condition.

### Red flags - stop and return to Phase 1
"Quick fix for now, investigate later" · "Just try changing X" · several changes at
once · "Skip the test, I'll verify manually" · "It's probably X" · proposing fixes
before tracing data flow · "One more fix attempt" after 2+ failures.

The person saying "stop guessing", "is that not happening?" or "we're stuck?" means
the same thing.

If investigation shows the issue really is environmental or timing-dependent:
document what you checked, add appropriate handling (retry, timeout, clear error) and
logging for next time. But most "no root cause" cases are incomplete investigation.

---

## 4. Insecure Defaults Audit

Finds configuration that is insecure *as it actually runs*. Collect candidates
broadly, then try hard to refute each one before reporting it.

**Scope:** whatever path is named, defaulting to the whole repo. If the person
points at `tests/`, audit the tests. Outside the named scope, exclude fixtures,
docs and vendored code.

### Step 1 - Recon
Identify the stack (languages, frameworks), deployment manifests (Dockerfile,
docker-compose, Kubernetes, Helm, Terraform, CI files, `.env.example`), and the
project's own config wrappers, flagging any that can return a default
(e.g. `get_setting("X", "default")`).

### Step 2 - Sweep (collect, don't judge)
One sweep per category. Start from the seed patterns below (POSIX ERE, run with
`grep -rEn`), then **derive patterns for this stack**: framework config keys,
idioms such as `ENV.fetch`, `System.getProperty(k, d)`, `${VAR:-default}`,
`default =` in HCL, `ENV` in Dockerfiles, and the project's own wrappers. Seeds are
a floor, not the search. Use `[[:space:]]` and `[0-9]`, never `\s`, `\d` or `\b`,
because some grep builds silently match nothing. A sweep with no derived patterns is
a coverage gap; say so in the report.

| Category | Report when | Skip when |
|---|---|---|
| **Fallback secrets** | A default used when the env var is absent feeds signing, encryption, session or token machinery | Defaults randomly generated per boot; values only used as cache keys or correlation ids |
| **Default credentials** | A credential literal a running deployment can authenticate with, including accounts seeded on first boot | Accounts created disabled or with forced reset; credentials in docs, READMEs, fixtures |
| **Fail-open switches** | The unconfigured value disables a security control (read the default, not the flag name) | The unconfigured value is the secure one; flags never consulted at the enforcement point |
| **Weak crypto** | A broken or non-cryptographic primitive used for passwords, tokens, encryption or signatures | Checksums, ETags, cache keys, dedup hashes, test vectors, non-security randomness |
| **Permissive access** | Access granted to a party who should not have it, hardcoded or as the unconfigured fallback (ask *who* gains access) | Deliberate public endpoints with a stated reason; loopback-only dev servers; gated by an outer authz layer |
| **Debug leakage** | Internal detail reaches a response, open port or readable log, via a default-on flag or unconditionally | Log-verbosity flags with no user-facing output; debug servers on loopback and off by default |

Seed patterns:
```
# fallback-secrets
(getenv|environ\.get|get_config|get_setting|getOrDefault|GetString|LookupEnv)\([^)]*,[[:space:]]*['"]
(getenv|environ\.get|os\.environ\.get)\([^)]*\)[[:space:]]*(or|\|\|)[[:space:]]*['"]
process\.env\.[A-Za-z_][A-Za-z0-9_]*[[:space:]]*(\|\||\?\?)[[:space:]]*['"]
ENV\.fetch\([^)]*,[[:space:]]*['"]
(SECRET|SECRET_KEY|JWT_SECRET|SESSION_KEY|SIGNING_KEY|TOKEN|SALT|PEPPER)[[:space:]]*[:=]

# default-credentials
(password|passwd|pwd|secret|token)[[:space:]]*[:=][[:space:]]*['"][^'"]{4,}['"]
(api[_-]?key|access[_-]?key|client[_-]?secret)[[:space:]]*[:=][[:space:]]*['"][^'"]+['"]
(username|user|login|uid|account)[[:space:]]*[:=][[:space:]]*['"](admin|administrator|root|sa|guest|test|demo)['"]
(hash_password|make_password|set_password|hashpw|generate_password_hash)\([^)]*['"][^'"]{3,}['"]
(postgres(ql)?|mysql|mariadb|mongodb|redis|amqp|mssql)(\+[a-z]+)?://[^:@[:space:]]+:[^@[:space:]]+@

# fail-open-security
(AUTH|AUTHENTICATION|AUTHZ|REQUIRE_AUTH|LOGIN_REQUIRED|VERIFY|TLS_VERIFY|SSL_VERIFY|CSRF|SIGNATURE_CHECK)[A-Z_]*[[:space:]]*[:=][[:space:]]*(False|false|0|['"](false|0|no|off)['"])
(verify|check_hostname|validate)[[:space:]]*=[[:space:]]*(False|false)
(getenv|environ\.get|getOrDefault|get_config|get_setting)\([^)]*,[[:space:]]*['"]?(false|0|no|off|none|disabled)['"]?[[:space:]]*\)
InsecureSkipVerify[[:space:]]*:[[:space:]]*true

# weak-crypto
(md5|sha1|MD5|SHA1)[[:space:]]*\(
(^|[^A-Za-z])(DESede|DES|RC2|RC4|Blowfish|ECB|PKCS1v15)([^A-Za-z]|$)
(algorithm|alg|cipher|mode)[[:space:]]*[:=][[:space:]]*['"](md5|sha1|none|HS256|DES|RC4|ECB)
(token|secret|key|password|salt|nonce|otp|session|csrf)[A-Za-z_]*[[:space:]]*[:=][[:space:]]*[^=]{0,60}(random\.|Math\.random|mt_rand|rand\()

# permissive-access
(cors|CORS|Access-Control-Allow-Origin|allow_origins|allowedOrigins).{0,80}['"]?\*
(^|[^0-9.])0o?(777|776|766|707|666|000)([^0-9]|$)
(ACL|acl|canned_acl|predefined_acl)[[:space:]]*[:=][[:space:]]*['"]?(public-read|public-read-write|authenticated-read)
(allUsers|AllUsers|AuthenticatedUsers|0\.0\.0\.0/0|::/0)
(AllowAny|permitAll|anonymous[[:space:]]*=[[:space:]]*true|privileged[[:space:]]*:[[:space:]]*true|runAsUser[[:space:]]*:[[:space:]]*0)

# debug-features
(DEBUG|debug|DEVELOPMENT|TRACE)[A-Za-z_]*[[:space:]]*[:=][[:space:]]*(True|true|1)
(introspection|playground|graphiql|swagger|actuator|pprof|expvar)[[:space:]]*[:=][[:space:]]*(True|true|1)
(traceback\.format_exc|format_exc|printStackTrace|getStackTrace|exc_info)
(show_exceptions|PROPAGATE_EXCEPTIONS|display_errors|full_stack)
```

Deduplicate on `category:file:line`. The same line flagged by two categories stays
as two candidates, because each needs its own verdict.

### Step 3 - Verify (start every candidate at "refuted")
Candidates come in two shapes:
- **Configurable:** a lookup with a fallback. `env.get('K', 'x')` runs with the
  fallback (a finding); `env['K']` crashes instead (fail-secure, fine).
- **Unconditional:** insecure as written, no configuration involved. About half of
  real findings. A missing env var is *not* grounds to refute one.

With the file open, stop at the first step that kills the candidate:
1. Is the file reachable in production?
2. Is the insecure value the one that runs? (Configurable: does it fail-secure
   instead? Unconditional: this step cannot refute it.)
3. Is the value actually insecure?
4. Does it reach a security decision? **Cite the sink** (file:line where it is used).
5. Configurable only: does deployment always supply the var? Every manifest setting it
   lowers severity; none setting it is the CRITICAL case; partial or unknown counts as
   reachable. This step never fully refutes.

An incomplete trace means refuted. Do not report what you could not trace.

### Step 4 - Report
Per finding: category, `file:line`, the trace (value → sink), severity, and a concrete
fix (usually: fail-secure by requiring the variable, a stronger primitive such as
bcrypt/Argon2 or AES-GCM or HMAC-SHA256, restrictive permissions, generic
user-facing errors). Also list refuted candidates briefly, and a coverage section
naming categories with no derived patterns. **Zero candidates is a result, not proof
of absence;** say so.

Not the right tool when a fixed lint/Semgrep rule fits with no reachability question,
or for scanning committed secrets across history (use gitleaks or trufflehog).

---

## 5. Supply-Chain Risk Audit

Assesses a project's dependencies for: known advisories at the resolved version
(direct and transitive), abandoned or archived upstreams, concentrated publishing
control, and install-time script execution.

> **Measure, never estimate.** Every figure is a claim about someone else's project.
> Do not estimate maintainer counts, downloads, staleness or CVE history from memory,
> web snippets or GitHub contributor counts (repo contributors and registry publish
> rights are different populations). Use a tool or an authoritative API and quote
> what it returned.

### Two rules for every criterion
- **Unavailable data is never evidence of risk.** Each criterion is assessed-clean,
  assessed-flagged, or unassessable-with-a-reason.
- **An absent measurement is never a clean verdict.** If nothing could be measured,
  say the audit did not complete; do not report "no findings".

### Workflow
1. **Find manifests:** `package.json`, `pyproject.toml`, `requirements*.txt`, `go.mod`
   (others: say whether they are supported by available tools). No manifests: say so
   and stop. Note which lockfile pins exact versions; without one, say versions were
   checked at the pinned range or latest release, and keep that label.
2. **Advisories (version-matched)** with whatever is available, in this order of
   preference: `osv-scanner` (any ecosystem, reads lockfiles); `npm audit --json`;
   `pip-audit`; `govulncheck ./...`; or the OSV.dev query API. Record which tool,
   which versions, and how many packages were assessed.
3. **Maintenance health** for direct dependencies: last release date from the
   registry, and whether the source repo is archived (`gh repo view --json
   isArchived,pushedAt` if `gh` is authenticated; unauthenticated GitHub allows very
   few requests per hour, so say when rows came back unassessable for that reason).
4. **Publisher concentration (npm):** `npm view PKG maintainers` gives the real
   publish ACL. PyPI and Go publish no equivalent; mark those unassessable.
5. **Install-time scripts (npm):** check `preinstall`, `install`, `postinstall` in each
   installed package's `package.json`, or the `hasInstallScript` flag in
   `package-lock.json`.
6. Never install, build or execute the project for this audit; work from manifests,
   lockfiles and registry/advisory metadata only.

### Report
Facts first, in a table: package, version (and whether lockfile-resolved), criterion,
verdict, datum. Then a **coverage table** (assessed vs unassessable per criterion).
Then, clearly separated as judgment:
- What to act on first, and why.
- Upgrade path for each advisory: patch, minor or major version away.
- Replacements for abandoned packages (verify each candidate exists in the registry
  before naming it).
- For install scripts: whether `npm ci --ignore-scripts` is viable for this build.

Style: impersonal and declarative, active voice, no intensifiers. State the finding,
the datum, and the action ("upgrading to 1.19.0 clears all 25 advisories"). Quote
figures verbatim; do not round or re-derive.

### Rationalizations to reject
- "No findings, so the dependencies are safe." Check the coverage table first.
- "The unassessable rows would confuse the reader." They are the boundary of every
  claim; dropping them turns partial coverage into a false clean bill of health.
- "The version is probably close enough." Latest-release and lockfile-resolved are
  different claims.

Out of scope: licence compliance, scanning the project's own source (use Section 4),
whether the project builds.

---

## 6. Verification Before Completion

> **IRON LAW: NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE.**
> If you have not run the verification in this message, you cannot claim it passes.

### The gate, before any claim of success
1. **Identify** the command that proves the claim.
2. **Run** it, fresh and complete.
3. **Read** the full output: exit code, failure count.
4. **Verify** it confirms the claim. If not, state the actual status with evidence.
5. **Only then** make the claim, with the evidence.

| Claim | Requires | Not sufficient |
|---|---|---|
| Tests pass | Test command output: 0 failures | Earlier run, "should pass" |
| Linter clean | Linter output: 0 errors | Partial check |
| Build succeeds | Build command: exit 0 | Linter passing, logs look fine |
| Bug fixed | Original symptom re-tested: gone | Code changed, assumed fixed |
| Regression test works | Red-green verified: revert fix → test fails → restore → passes | Test passes once |
| Subagent finished | Diff shows the changes, independently checked | Agent reported success |
| Requirements met | Line-by-line checklist against the plan | Tests passing |

### Red flags - stop
Words like "should", "probably", "seems to" · satisfaction before evidence ("Done!",
"Perfect!") · committing, pushing or opening a PR unverified · trusting an agent's
report · partial verification · "just this once".

Applies to exact phrases, paraphrases and any implication of success, before
commits, PRs, moving to the next task, or handing work back.

---

## Credits and licences

- Sections 1, 2, 3 and 6 are adapted from **obra/superpowers** by Jesse Vincent
  (https://github.com/obra/superpowers), MIT License, Copyright (c) 2025 Jesse Vincent.
- Sections 4 and 5 are adapted from **trailofbits/skills** by Trail of Bits
  (https://github.com/trailofbits/skills), licensed CC BY-SA 4.0. Changes: condensed
  into one document, the multi-agent audit pipeline replaced by a manual
  sweep-and-verify procedure, and the bundled collector scripts replaced by standard
  tools (osv-scanner, npm audit, pip-audit, govulncheck, registry queries). These two
  sections are shared under CC BY-SA 4.0
  (https://creativecommons.org/licenses/by-sa/4.0/).
