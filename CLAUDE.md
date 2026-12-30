# CLAUDE.md – working on Herdr-Template2.0

This repository is the template itself, public on GitHub (`perstorpen/Herdr-Template2.0`). Anyone may clone and install
it; only its owner pushes. The people who use it are often not programmers: every text they see is plain Swedish.

## Rules

1. **Nothing personal goes in.** No names, e-mail addresses, home paths, computer names, chats, token figures, company
   or project names. Commits use the GitHub no-reply address
   (`git -c user.name=perstorpen -c user.email=351072806+perstorpen@users.noreply.github.com commit ...`).
2. **Everything starts empty** for a new user: the To Do List, the counter, the months, Kontroll.
3. **Never install the template on the owner's own computer.** It has its own setup with the same
   buttons and status line, so a second set would double them. Test in a throwaway HOME or a separate WSL distribution
   (`wsl --install -d Ubuntu --name Malltest`).
4. Each part keeps its tests green: `./test.sh` before every push.
5. What a user types or sees is described in three places that must agree: `hooks/info.js` (the `info` command),
   `README.md` and, for installing, `lib/claude-install.md`. A new command or button is added to all three, and
   `hooks/agent.js` learns to leave it alone if a hook answers it.

## Releasing a new version

Users get a notice in their status line within six hours of a push and take it with the command `uppdatera`, which
shows them the CHANGELOG sections that are new to them. So for every change people should get:

1. Make the change and run `./test.sh`.
2. Raise `version.txt` (semver: `2.0.1` a fix, `2.1.0` something new, `3.0.0` something that works differently).
3. Add a section at the top of `CHANGELOG.md`: `## <version> – <date>`, then short Swedish lines on what the user
   will notice. No technical words.
4. Commit and push to `main`. That is the release.

## Optional extras (tillval)

Things not everyone needs lie on the branch `tillval` of this repository, never on `main`, and the two are never merged. Nobody gets one
without asking for it. Work on the branch in a folder of its own: `git worktree add ../herdr-tillval-dev tillval`.

```
README.md        the list for people who read it on GitHub, in Swedish
tillval.json     { "tillval": [ { "id": "prev", "namn": "PreV", "version": "1.0.0", "kort": "<one Swedish line>", "kraver": "windows" or null } ] }
<id>/            installera.sh, ta-bort.sh, NYTT.md (sections as in CHANGELOG.md), and all it needs
```

- The id is small letters, digits and `-`. It never changes: what people have installed is kept by it.
- `installera.sh` and `ta-bort.sh` are run with bash in the folder where the extra stays (`~/.claude/herdr-template/tillval/<id>/`). Exit 0
  means done; what they print is shown to the person, so plain Swedish. Nobody can answer a question there, and `sudo` cannot be used.
- `installera.sh` can be run again over itself and over an older version, and leaves nothing outside the folder but links and files that
  `ta-bort.sh` takes away. `ta-bort.sh` also works after an install that stopped halfway. It keeps a file that is not the extra's own.
- An extra that puts a skill in `~/.claude/skills/` or a command in `~/.local/bin/` first looks whether someone else's is there, and then stops.
- Rule 1 above holds there too: nothing personal. So does the language: plain Swedish for people, English in code.

To release a new extra or a new version: run its tests; try `installera.sh`, a second time, and `ta-bort.sh` in a throwaway HOME; raise
`version` in `tillval.json`; add the section `## <version> – <date>` at the top of its `NYTT.md`; bring the README list up to date; commit
and push the branch `tillval`. That is the release. `main` needs no new version for it: the status line finds the extra within six hours.

## Where things are

| Part | Files |
|---|---|
| Installing | `install.sh`, `lib/claude-install.md` (what Claude follows), `lib/merge-settings.js`, `config/settings.template.json` |
| The tabs, and a space per project (`nytt projekt`) | `start.sh` (`--space`), `hooks/project.js` |
| Saving the chats on GitHub (`spara chattar`, `hämta chattar`, the Stop hook) | `chats/chats.js` |
| To Do List and `to do` | `todo/todo.js` |
| Kontroll and `kontroll genomgång` | `kontroll/kontroll.js` |
| Optional extras: `tillval`, `herdr-tillval`, the notice about new ones | `tillval/tillval.js`, `skills/tillval/SKILL.md` (for Claude); the extras themselves on the branch `tillval` |
| Status line, counter, update notice | `statusline/statusline.js` |
| Buttons under the prompt | `mod/` (a Claude Code mod; tests with `claude plugin test mod`) |
| `info`, `uppdatera`, `pause`, `agent`, `time` | `hooks/` |
| The task clock behind `Uppdrag` in the status line | `hooks/clock.js` (started at a prompt, stopped by the Stop hook) |
| herdr's look | `config/herdr-config.toml` |
| The agent boxes in the sidebar (total, GPT limit, one per space) | `agentbox/box.js` (draws and reports them), `agentbox/collect.js` (who is active), `agentbox/usage.js` (the limit, asked for from Codex) |
| A colour per project, and `färg` | `theme/theme.js` (turns herdr to it), `theme/colours.js` (which, and the command) |
| What runs in the background per herdr session | `lib/background.sh` (the boxes and the colours; `start.sh` and `install.sh` start them anew) |
| Copying from a chat to Windows | `clip/powershell.exe` |
| The Codex tab, Codex helpers, Codex's rules | `codex/codex-agent`, `codex/AGENTS.md` (installed as `~/.codex/AGENTS.md`) |
| The bundled skills (other people's, fixed copies that were read first; never fetched anew at install) | `skills/`, sources and changes in `skills/README.md` |
| How a chat leads helpers, and which model does which job | `skills/model-jobs/SKILL.md` (installed for Claude and Codex) |
