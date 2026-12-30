---
name: "build-a-system"
description: "Use when building or updating a program, tool, script or automation that will be installed and kept running on a real computer, so it follows a safe, reviewed, reversible process."
---

# Building and updating a system

Lessons from building a Windows tray app. Apply them to any app, tool, script set or service that gets installed on a real machine and updated over time.

## 1. Before writing code
- If the system already exists, read its README first (architecture, patterns, rules). If it doesn't have one, write one as part of the first version.
- Size the process to the change:
  - New system or bigger feature: plan, plan review, build, code review, independent final test, install.
  - Small fix: build, then one independent reviewer, then install.
  - Reviewers and testers are separate agents that did not write the code. Give them the spec and the code, not the builder's reasoning, so the work isn't grading itself.
- Ask before decisions that can't be undone. Otherwise pick sensible defaults and say which ones you picked.
- Give realistic time estimates based on how long the same steps took before. Without history: review about 15 min, final test about 12 min, install about 5 min.

## 2. Safety rules (design them in from the start)
- **One safety path.** Every destructive action (delete, move, overwrite, uninstall, settings change) goes through one shared policy function. Refuse protected locations: OS folders, program folders, the app's own folder, game or library folders, user profile root folders, and any folder that contains one of those.
- **Fail closed.** If the safety code fails to load or its self-test fails, refuse the risky actions. If possible, switch off only the affected feature.
- **Reversible by default.** Use the Recycle Bin or trash, not permanent delete. Permanent delete needs two confirmations. Bulk moves come with an undo log and undo script.
- **Log every delete and move** (date, path, size, action), e.g. `state\deleted-YYYY-MM.csv`.
- **Never install, update or delete automatically.** Show a list and let the user tick. Nothing risky is pre-ticked.
- **Elevated access:** ask once to set up a narrow helper (for example a scheduled task) instead of prompting every time. Offer a way to remove it. Fall back to a slower, non-elevated path if it isn't set up.
- Never rename or reorganize the user's files without asking.

## 3. Maintainability
- `version.txt` and `CHANGELOG.md`, bumped on every release.
- README covering: architecture, file layout, coding patterns, rules, how to test, how to restore a backup.
- **Self-check:** a built-in health check. Each new feature adds a check for what it depends on. It runs after OS, driver, runtime or app updates.
- A log file, plus a "Copy report for Claude" button that copies the version, self-check results and recent log errors. Ask the user for that report when they report a problem.
- Smoke tests that run on the real machine without admin rights.
- Remove or clearly flag files that are no longer used.

## 4. Installing an update
1. **Back up first.** Stage the code that is installed now (code only; leave out settings, state, logs, assets and tests).
2. Zip it as one rolling backup, e.g. `<App> Backups\<App> backup (previous version).zip`, containing one folder named `<App> <old version>`, plus `About this backup.txt` with restore steps. Overwriting the zip each time means there is always exactly one backup.
3. Restore steps: first delete any files the newer version added (a leftover module may still load), then unzip over the app folder.
4. Write the new version, then run the smoke tests or self-check where possible.

## 5. Keeping the user informed
- For each update, clear the old task list and make fresh steps for this update. Keep the current step marked in progress.
- If work pauses (e.g. a usage limit), add a step saying so and when it resumes. After resuming, check that agents are really running and their work is saved instead of assuming.
- Post one plain-text line in the chat when each stage starts and finishes (plan, plan review, build, code review, final test, install). Never use the check-mark emoji in progress messages.
- Send a phone notification when the user is needed at the computer (permission prompt, UAC prompt, a test only they can do).
- Instructions to the user: short, numbered, and exactly where to click. Never vague references like "do step 2 again".

## 6. Finish report
Only after the backup is made and the new version is written, end with:
1. A big DONE line: `# ✅ DONE: <App> <version> is installed`
2. **What changed:** a few short bullets in plain words.
3. **Problems found: N** (X fixed, Y not fixed), counting every bug or problem found while building and reviewing. List only the ones the user needs to know about, each ending in ✅ (fixed) or ❌ (not fixed), then one line for the rest, e.g. "The other 12 were small fixes you don't need to do anything about ✅".
4. **How to load it:** e.g. "Exit the app from the tray icon and open it again". Say clearly if anything more is needed.

The ✅ symbol appears only in this final report.

## 7. Platform notes: Windows and PowerShell
- Target Windows PowerShell 5.1 unless told otherwise. No PowerShell 7 syntax (`??`, `?:`, `&&`, `||`, `ForEach-Object -Parallel`).
- Save `.ps1` files as UTF-8 with BOM, or non-ASCII text breaks.
- In WPF event handlers, pass state explicitly (control `Tag`, a script-scope hashtable) instead of relying on closures.
- Long-running console windows: turn off QuickEdit Mode, or a stray click puts the console in Select mode and pauses the process.
- Auto-start: a `.cmd` placed in `shell:startup` with a restart loop and a delay.
