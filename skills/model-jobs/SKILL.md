---
name: model-jobs
description: How a Claude chat leads a task with helpers, and which jobs go to a Codex helper (GPT-6.3-Astra, medium effort; Astra does about half the work, as far as the ChatGPT limit allows; under 10 % left of the 5-hour limit no Codex agent) and which stay with Claude (Opus 5.6). Read it before splitting a task into agents, before a bug hunt (felsökning), a review of a finished change, a refactor or migration, a hard bug that resisted one attempt, or whenever the user asks whether Codex/Astra or Claude/Opus should do something.
---

# Leading a task with Opus and Astra

The template has two kinds of workers. A Claude chat and its forks run Claude Opus 5.6. A Codex helper (`codex-agent`, the
Codex tab) runs OpenAI's GPT-6.3-Astra at medium effort (`~/.codex/config.toml`). The user writes the task to a Claude chat;
that chat leads: it plans, briefs, takes the parts in, checks the whole and does whatever puts the work out.

What follows comes from what was published on leading the two together, read 2026-12-17 and 2026-12-18 (sources at the end).
It was written about Opus 5.5, which Opus 5.6 has replaced since. Much of it is vendors and small tests, so read it as a leaning, and let what you see in your own project correct it.

## How the lead runs a task

1. **Plan before anyone starts**, in a few lines: the parts, one owner for each file, and the names and data shapes the
   parts share, fixed first. Parallel helpers that met the same problem gave no speedup in Anthropic's compiler project until
   each had a part and a failing test of its own; owning separate files gave one practitioner no merge conflicts at all.
   Work where the parts wait on each other stays in one hand.
2. **Choose the width by the task**: one helper for one bounded part, 2 to 5 for parts that are truly separate, more only for
   clearly separate areas. Conflicts grew with the number of parallel helpers in one practitioner's report, and many agents use
   about 15 times the tokens of one chat (Anthropic). At most 5 Codex helpers at once: ten took one 5-hour ChatGPT limit under 25 %.
3. **Brief each helper fully** (a short brief made Anthropic's helpers misread the task and repeat each other's work):
   - the goal, and **what done means**: the test, command or check that proves it. A concrete test to meet did more than
     "write tests first", which on its own made agents skip the failing step or break more;
   - the files it owns, and that another file is named in its report rather than changed;
   - **the functions and files that already do part of it**, to reuse: agents write their own copy more and more as a
     workspace fills;
   - what is ruled out;
   - the end report (a Codex helper started with `run` gives it as JSON; a fork in the shape the brief names).
4. **Start them, then work too.** Codex helpers with `codex-agent run <name> @<brief file>` in the background (add
   `--with-changes` when it needs the uncommitted work of the folder), forks in one
   message. The lead does its own part meanwhile, or prepares the next brief.
   **Once they run, the user is shown who does what in a table**, one row per agent, numbered by model, with its part in
   plain words, for example:

   | Agent | Part |
   |---|---|
   | Astra 1 | The data rules: weight, spreads, placement |
   | Astra 2 | The browser code: crashes, missing texts, phone CSS |
   | Opus 1 | Access and undo (Astra refused it as security work) |
   | Opus 2 | Clicks through every page per role, PC and phone |

   A part one model refused, and who took it instead, is said on its row.
5. **Take each part in as it lands**, not all at the end: read every changed line, run its tests, then bring it in. A helper's
   "done" or a passing exit code is no proof. A helper whose base has moved gets the new work applied before it goes on.
   A follow-up to the same helper (`run` again with the same name) goes on in its session, which costs less than a new one.
6. **The other model checks.** Each model catches more in the other's work than in its own: what Opus built, an Astra helper
   reviews before it goes out; what Astra built, the lead reads and tests. A review gives findings with how to see each one
   happen, and only what reproduces is fixed.
7. **The report** to the user says what each helper did, agent by agent as in the table.

## Who does what

**Astra builds, Opus leads, and Astra does about half the work** (the user's rule): in every task beyond a quick answer or a
one-line fix, a Codex helper gets a real share, at least the review of what Opus built. In one test where five Astra helpers
and five Opus agents each built the same one-minute 3D animation to one brief, the person who ordered it rated Astra's better
in all eight areas they judged, and it was done in 9 minutes against Opus's 36. No published source sets a share by number;
they route by kind of job, as below.

| Job | Who | Why |
|---|---|---|
| Planning, the split, design across many modules, the brief | Claude (the lead) | Every published setup but one kept these on the Claude side |
| A bounded part with a check that proves it done | Codex | Bounded, provable work with an exit code is what the setups send to Codex |
| A new feature across many files and layers | Codex builds the parts, one helper per layer or area; Claude splits and brings them together | The brief names the shared names and the functions to reuse |
| A bug hunt over existing code (felsökning) | Codex, one helper per area, the lead judging each finding | Astra found about twice as many confirmed bugs as Opus in one benchmark and more in a second; a third found them equal |
| A second look at what Opus built | Codex | A model is blind to its own mistakes |
| A bug Claude has tried once and not found the cause of | Codex, with the failing test or the steps to see it | Strong at narrow, reproducible faults in a terminal |
| A mechanical refactor or migration where the tests are the judge | Codex | Ahead on migration and terminal benchmarks |
| Tests for code that is already there | Codex | |
| Animations and other work judged by how it looks and moves | Codex | It won the test above in every area |
| Page code: layout, texts | Codex writes it; Claude looks at it in a browser | Astra cannot see a page; Opus did better at fixing from screenshots |
| What needs the browser, the network or a server | Claude (a fork) | A Codex helper's sandbox has no network |
| Security review | Claude | Astra's default limits can block legitimate security work |
| A quick answer or a one-line fix | Whoever has it; no extra agent | An agent costs more than it gives; Opus also writes faster |
| Leading the helpers, the report to the user, what puts the work out | The chat the user wrote to: a Claude chat, or the Codex window for its own sub-agents | A helper never commits or deploys |

## Briefing Astra

- **The outcome and the checks, not the steps.** Say what done looks like and what you will look at; a list of steps, or
  strict wording made for weaker models, makes it stop early.
- **Never "stop after the first version" or "check in with me first"**: it then stops early. It is told to carry the task to
  completion, running and fixing its tests without asking at each step.
- **It tests by itself**, often more than needed; the brief need not order tests. On a shared computer it is told the limit
  instead: only the tests its change touches, one file at a time.
- **It asks more and hands off less than wanted**: a brief that answers the obvious questions saves a round trip.
- **Name the project rules that matter for the job**; do not count on it having taken in a long CLAUDE.md. Its own
  `AGENTS.md` is kept short: only what it cannot see in the code, tests and docs.
- **In a hunt or a review, ask for findings, not fixes**: each with file and line, how to see it happen, how sure, how bad.
  About one in four of its findings was a false alarm in the benchmarks: reproduce each before anything is changed or said.

## When the ChatGPT limit runs low

Every Codex agent, the Codex window's own too, uses one ChatGPT limit: a 5-hour window and a week. Five helpers at once have
used most of a 5-hour window in about ten minutes, so the limit is looked at, not assumed. The box Agenter totalt in herdr's
sidebar shows it (`5 h`, `Vecka`, and when each resets).

- **Under 10 % left of the 5-hour limit: no Codex agent.** `codex-agent start`, `ask` and `run` refuse and say how much is
  left and when it resets. Opus does Astra's parts, the lead or a fork, and the share line says what really happened. Astra's
  half is what the limit allows.
- **10 % or more: give Astra what fits.** Fewer helpers when little is left; one bounded review rather than five builders.
- **While helpers run:** when the box nears 10 %, the lead hands the remaining parts to Opus before the window runs dry,
  rather than leaving a helper to stop halfway without a report.
- The week has no rule of its own; when under 10 % of it is left, the report says so.

## Cost and effort

- Codex runs on the user's ChatGPT subscription, and a review by Astra cost several times what one by Opus did. A small fix
  gets no agent at all.
- **Keep medium effort** unless the user says otherwise. OpenAI's own advice: medium for most work, high when a cause must
  be traced across systems, the highest only for several causes at once. Higher effort bought a few points at about 1.6 times
  the cost in one benchmark. Astra has no effort level "none".
- For Opus, more effort does not reliably give a better review either; the chat's own setting is the user's.

## What is not known

Nothing measured how long a lead sits idle while it waits, whether two models building the same part and the lead choosing
pays for itself in code, or how well either model follows a very long instruction file.

## Sources (read 2026-12-17 and 2026-12-18)

- Leading helpers: anthropic.com/engineering/multi-agent-research-system, anthropic.com/engineering/building-c-compiler,
  claude.com/blog/subagents-in-claude-code, addyosmani.com/blog/code-agent-orchestra,
  dev.to/aviadr1/zero-conflict-architecture-the-8020-of-parallel-development-5aok, flaviocopes.com/parallel-agent-conflicts,
  docs.openwebui.com/ecosystem/computer/use-cases/parallel-agents-on-worktrees.
- Opus leading Astra: qcode.cc/en/claude-code-codex-orchestrator-workflow,
  eigenwise.io/writing/using-gpt-6-astra-inside-claude-code-is-the-new-meta, harness-engineering.fr/en/blog/gpt-6-3-astra-claude-code,
  dev.to/sebastian_chedal/claude-code-and-codex-together-driverworker-orchestration-in-production-20ml.
- Briefing Astra: developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra,
  developers.openai.com/api/docs/guides/latest-model/gpt-6-astra, learn.chatgpt.com/guides/prompting-gpt-6-2-astra,
  developers.openai.com/codex/noninteractive, developers.openai.com/codex/config-basic.
- Tests and reuse: arxiv.org/html/2510.23761v2, arxiv.org/pdf/2603.17973v2, arxiv.org/pdf/2609.35357,
  martinfowler.com/articles/exploring-gen-ai/tdd-in-the-agent-loop.html.
- Reviews across models: zenodo.org/records/20519585, greptile.com/blog/model-inversion, flowhunt.io/blog/ai-code-review-false-positives.
- Comparisons: kodus.io/en/gpt-astra-vs-claude, coderabbit.ai/blog/gpt-6-3-astra-code-review,
  qodex.ai/blog/claude-opus-5-5-vs-gpt-6-astra-code-review, thenewstack.io/openai-gpt-6-3-astra,
  atomicagent.io/blog/gpt-6-3-astra-vs-opus-5-5, projetcelsius.com/en/blog/gpt-6-3-astra-vs-opus-5-5,
  openai.com/index/introducing-gpt-6-3-astra, anthropic.com/claude-opus-5-5, github.com/openai/codex/issues/68033.

When a new model replaces either one, this skill is researched again before it is trusted.
