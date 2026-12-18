---
name: model-jobs
description: Which jobs go to a Codex agent (GPT-6.3-Astra, medium effort; Astra does about half the work) and which stay with Claude (Opus 5.5). Read it before splitting a task into agents, before a bug hunt (felsökning), a review of a finished change, a refactor or migration, a hard bug that resisted one attempt, or whenever the user asks whether Codex/Astra or Claude/Opus should do something.
---

# Which model does which job

The template has two kinds of workers. A Claude chat and its forks run Claude Opus 5.5. A Codex helper (`codex-agent`, the
Codex tab) runs OpenAI's GPT-6.3-Astra at medium effort (`~/.codex/config.toml`). The Claude chat leads: it chooses, briefs,
checks the result and does whatever puts the work out itself.

The split below comes from what was published in the first week after Astra 6.3 came out (sources at the end). Most of it is
vendor benchmarks and small tests, so read it as a leaning, not a law, and let what you see in your own project correct it.

## The short version

**Astra builds, Opus leads.** In every task beyond a quick answer or a one-line fix, aim to give Astra about half the work,
at least a review of the result if nothing else can be handed off.
In a test where five Astra helpers and five Opus agents each built the same one-minute 3D
animation to one brief, the person who ordered it rated Astra's better in all eight areas they judged, and it was done in
9 minutes against Opus's 36. So every building part that can be handed off goes to a Codex helper first; the Claude chat
leads, briefs, brings the parts together, tests, looks at the pages in a browser, and does whatever puts the work out.

The research below (from before that test) still says what to watch for: Astra finds more bugs but raises more false alarms,
and tends to write a second version of what exists. The brief and the lead's check answer that.

| Job | Who | Why |
|---|---|---|
| A bug hunt over existing code (felsökning) | Codex, with the lead judging each finding | Astra found about twice as many confirmed bugs as Opus in one benchmark and more in a second; a third found them equal |
| A second look at a finished change before it goes out | Codex | A different model catches what the one that wrote it is blind to; Opus "done" is not always "correct" |
| A bug Claude has tried once and not found the cause of | Codex, with the failing test or the steps to see it | Strong at narrow, reproducible faults in a terminal |
| A mechanical refactor or migration where the tests are the judge | Codex | Ahead on migration benchmarks; the tests say whether it is right |
| Tests for code that is already there | Codex | |
| Animations and other work judged by how it looks and moves | Codex | It won the test above in every area |
| A new feature across many files and layers | Codex builds the parts, one helper per layer or area; Claude splits it, holds the project's design and brings it together | The brief names the project's rules and the functions to reuse |
| Page code: layout, texts | Codex writes it; Claude looks at it in a browser before it goes out | It cannot see a page: its users report passing tests with an empty page |
| What needs the browser, the network or a server | Claude | A Codex helper's sandbox has no network |
| Leading agents, the report to the user, what puts the work out | Claude, always | A Codex helper never commits or deploys |
| Security review | Claude | Astra's default restrictions can block legitimate security work |
| A small fix, one connected change | Whoever has it; no extra agent | An agent costs more than it gives here |

## How to use Astra well

- **Ask for findings, not fixes**, in a hunt or a review: each with file and line, how to see it happen, how sure it is, and
  how bad. The lead decides what is fixed and fixes it (or hands a named fix back).
- **Check every finding before believing it.** About one in four of Astra's findings was a false alarm in the benchmarks.
  Reproduce it, or read the code it points at, before anything is changed or said to the user.
- **Give it the brief a fork gets**: the goal, the files or the area, **the functions and files that already do part of it,
  to reuse rather than write again**, what is ruled out, what its end report must hold. Name
  the project rules that matter for the job; do not count on it having taken in a long CLAUDE.md.
- **Split a hunt by area**, one Codex helper per part of the code, so none has to hold the whole project.
- **It cannot look at a page.** A helper's sandbox has no network. What it changes in a user interface the lead checks itself.

## Cost and effort

- Codex runs on the user's ChatGPT subscription, and a review by Astra cost several times what one by Opus did. Building goes
  to it whenever a part can be handed off; a review where a miss is expensive (before a release, after a large change, on a
  bug that came back). A small fix gets no agent at all.
- **At most 5 Codex helpers at once**: ten at once took one 5-hour ChatGPT limit under 25 %.
- **Keep medium effort** unless the user says otherwise. Higher effort bought a few points at about 1.6 times the cost in one
  benchmark, and one account has deeper modes finding more bugs with clearly more false alarms.
- For Opus, more effort does not reliably give a better review either; the chat's own setting is the user's.

## What is not known

Nothing was found on how well either model follows a very long instruction file, on planning and architecture, or on
medium against high effort for bug finding. Where the table says "a leaning", one source stood behind it.

## Sources (read 2026-12-17)

- Bug finding and review: kodus.io/en/gpt-astra-vs-claude (Astra 144 of 245 confirmed bugs, Opus 73; a vendor's own
  benchmark), coderabbit.ai/blog/gpt-6-3-astra-code-review (Astra finds more, Opus is more precise),
  qodex.ai/blog/claude-opus-5-5-vs-gpt-6-astra-code-review (the opposite, within the margin).
- Multi-file building: thenewstack.io/openai-gpt-6-3-astra (FrontierCode 2.0: Opus 47.3 %, Astra 44.1 %).
- Terminal work and migration: openai.com/index/introducing-gpt-6-3-astra, anthropic.com/claude-opus-5-5,
  help.apiyi.com/en/gpt-6-3-astra-vs-claude-opus-5-5-en.html.
- Astra's habits: github.com/openai/codex/issues/68033, community.openai.com/t/gpt-6-3-astra-on-a-real-software-project/1431006.
- Codex settings: developers.openai.com/codex/config-basic.

When a new model replaces either one, this skill is researched again before it is trusted.
