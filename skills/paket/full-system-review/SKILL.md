---
name: "full-system-review"
description: "Multi-agent bug hunt (felsökning) for a web app after many updates: code review, page crawl per role/device, end-to-end flows, update path – then fixes, a patch release and a report with questions."
---

# Full system review (felsökning)

Use when the user asks for a full check of a web app ("kolla igenom hela systemet", "felsökning"). Also suggest it yourself after ~4–6 releases, or right after a release that touched permissions, data migrations or many pages.

## 0. Prepare (main agent, ~5 min)
- Run the test suite and note pass/fail.
- Freeze a snapshot of the code into the scratchpad (`review-snap/`). Reviewers and testers then see a stable version while you fix things in the real tree.
- List the app's routes, roles and devices (who uses phones, who uses PCs), and the features added since the last review (read the changelog).
- Create the task list: crawl, code review, flows, update path, fix + release + report.

## Always show when agents are running
- While any background agent runs, keep a task in the task list, in progress, titled like "⏳ N AGENTER KÖR JUST NU (what they do) – vänta med nya kommandon". Update N as agents finish.
- Start every message to the user while agents run with a bold line: **⏳ N agenter kör fortfarande: …**
- When the last one is done, mark that task completed and say plainly "✅ Alla agenter är klara".
- Never report an agent as running without checking. If no notification has arrived long after the others finished, look at when its transcript file was last written.
- Interrupting the turn that launched an agent (the stop button, or rejecting a tool call in that turn) kills it silently. Restart it and tell the user.
- Tell the user up front: sending messages while agents run is fine; pressing stop or interrupting is what kills them.
- Give an estimate (start time + expected minutes) when launching, and update it on every check-in.

## 1. Fan out: 4 background agents, each with a narrow brief and its own ports/data dirs
1. **Server code reviewer** (read-only).
   - Prioritise the newest server code: migrations, permissions, undo/history, calculations.
   - May run the tests and small scripts against a COPY of the real database.
   - Report CONFIRMED vs PLAUSIBLE, with file:line, scenario and fix.
2. **Client code reviewer** (read-only).
   - Newest views first.
   - Look for runtime errors, missing imports, listeners that pile up per render, keyboard shortcuts firing while typing, and phone-breaking CSS.
   - Run a script-based check of every `t('key')` against both languages.
3. **Page crawler**
   - Runs a crawler over every route × every role × PC (1440) and phone (390).
   - Records page errors, console errors, failed API calls, horizontal overflow, small tap targets and error views.
   - Triages the screenshots and dismisses expected denials.
4. **Flow tester**
   - Tests end-to-end workflows per role through the API, plus a phone UI spot-check.
   - Covers the main job (e.g. build → weigh), boss/admin tools, undo with SEVERAL users editing the same things, history paging, versions, permissions (lower role trying higher-role endpoints), first-run guide and the version endpoint.
   - Uses a COPY of the real database for data-specific features.

Give every agent:
- **A halfway check-in:** "when you estimate you are about halfway, send the main session a short message (SendMessage): what's done, what's left, estimated minutes left". Pass it on to the user right away as a ⏳ line with the new estimate.
- A time box (~20 min for reviewers).
- The goal and the snapshot path.
- How to start a throwaway server, and a port range of its own.
- "Never modify the real database."
- "Kill only processes you started yourself – never pkill a broad pattern."
- A list of problems already known/fixed, so they don't report them again.
- The report format: ranked, max ~500 words.

## 2. Main agent meanwhile
- Update path: install the new build over every earlier release zip with a copy of the real database. Check backup, migration, smoke tests and version.
- Platform files (e.g. Windows .cmd: CRLF, ASCII only).
- Start fixing reports as they arrive (don't wait for all four).
- Draft the user's questions: better ways to solve things, with 2–4 alternatives each.

## 3. Fix
- Verify each reported problem yourself before fixing (reproduce it or read the code). Drop false positives.
- Fix in the real tree and add a regression test per real bug.
- Re-run the full suite, then re-run the browser checks on the changed pages.

## 4. Release and report
- Bump a patch version, write the changelog entry, package, update-test from the previous release, and deliver as usual.
- The report covers:
  - problems found, grouped by severity, each with where it was and how it was fixed (or not fixed, and why)
  - what was checked and passed
  - what could not be tested
  - how many agents were used and whether that was the right number
  - when the next review is recommended.
- Then the questions with alternatives (AskUserQuestion, max 4).

## Agent count guidance
- Small app (< 5k lines, 1–2 roles): 2 agents (one code reviewer, one crawler + flows).
- Medium (5–20k lines, 3–4 roles, phone + PC): 4 agents as above. This worked well on an app of ~13k lines: every agent found problems the others missed.
- Large, or many integrations: split the reviewers by area (auth/permissions, data/migrations, UI), for 5–6 agents.
