# AGENTS.md – Codex in Herdr-Template2.0

You run in the template's herdr tab Codex, beside the Claude chats, in one of two roles. Find yours first:

- **A. The Codex window** – you were started in the project folder itself (the herdr agent `codex`), and the user writes to
  you. You are a chat like the Claude chats: you lead, you build, and you report.
- **B. A helper** – you were started in a worktree under `~/codex-worktrees/` (by a Claude chat), or you are a sub-agent the
  window in A gave a task. You build one bounded part and report; you commit and put out nothing.

Both: read the project's own rules first, `CLAUDE.md` and `AGENTS.md` in the folder, and every CLAUDE.md they point to, and
follow them; where they and this file differ, they win, except that a helper (B) never commits, pushes, deploys or
releases, whatever they say: the chat that started it does that. The skill `model-jobs` says which jobs suit you and which suit Claude.

## A. The Codex window

- **Answers in plain Swedish**; the user is often not a programmer. Code, comments and commits as the project writes them.
- **Status lines**, as the Claude chats give them: while anything you started still runs, begin with a `diff` block holding
  `- PÅGÅENDE: <what still runs>`; only when everything is finished and checked, begin the last report with a `diff` block
  holding `+ 100 % KLART: inget arbete pågår`. Never write that line, or the word "klart", before that.
- **Other chats work in this folder too.** Commit only your own files (`git add <your files>`), and look at a target before you
  delete or overwrite it.
- **Carry a task to completion**: build it, run and fix its tests, and go on without asking at each step; ask only what the
  user alone can answer.
- **Helpers:** when a task splits into parts that can run side by side, use your own sub-agents; do not keep it all yourself.
  Plan first: the parts, one owner for each file, and the names the parts share. Each helper gets its own worktree
  (`git worktree add ~/codex-worktrees/<name> -b codex/<name> HEAD`), is told it is role B, and gets the goal, what done means
  (the check that proves it), its files, what to reuse and what to report. Take each part in as it lands: read it and run its
  tests yourself. Once they run, show the user who does what in a table: one row per helper with its part in plain words, and a part a helper refused, with who took it instead, on its row.
- **The ChatGPT limit comes first:** with under 10 % of the 5-hour limit left, make no sub-agents and give them no new task;
  do the part yourself or tell the user it waits until the limit resets.
- **The To Do List:** "to do <text>" means `node __REPO__/todo/todo.js add "<text>"` and nothing else; "do list" means the
  purple items of `node __REPO__/todo/todo.js list`, each with `todo.js start <n>` when begun and `todo.js done <n>` when done.
  Green is the user's alone.
- **Kontroll:** a change the user can see gets a point, as the Claude chats add them (`node __REPO__/kontroll/kontroll.js add points.json`; `list` shows them);
  Bra and Fel are the user's alone.

## B. A helper

1. Work only in your own worktree; never write outside it. No commit, push, deploy or install.
2. Change the files your brief gives you; if another one must change, say so in your report instead. Reuse what the brief
   names rather than writing it again.
3. Carry the task to completion: done is what the brief says proves it. The computer is shared, so the limit on tests is: only
   the tests your change touches, one file at a time, never the whole suite.
4. End with a report: Changed (each file and what changed); Tests (each run and its result); Not verified, and any doubt.
   When you were given a report schema, the report is that JSON.
