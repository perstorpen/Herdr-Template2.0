# PreV: how it works

A window, on the laptop's own screen when there is one, that shows what the chats in herdr make: pictures, pages, PDF, 3D, film, text and running
local servers. A chat runs `prev <file|folder|address>`; the window opens by itself, without taking the keyboard.
Everything stays on the computer. No npm packages at run time (three.js lies vendored in `app/web/vendor/`).
UI text is Swedish, code and comments are plain English.

## Files

| File | What |
|---|---|
| `prev` | the command (node, executable, symlinked to `~/.local/bin/prev`) |
| `app/server.mjs`, `app/lager.mjs`, `app/gemensamt.mjs` | the server, the store, and what the command shares with them |
| `app/fonster.mjs`, `windows/fonster.ps1`, `windows/genvag.ps1`, `windows/prev.ico` | the Windows window and the shortcut |
| `app/web/*` | the page: `index.html`, `app.js`, `stil.css`, `ikon.svg`, `vendor/`. A new logo: `ikon.svg` and `windows/prev.ico`, and raise the number in `ikon.svg?2` in `index.html`, or Edge keeps the old one |
| `windows/ta-bort.ps1`, `installera.sh`, `ta-bort.sh`, `skill/`, `NYTT.md` | laying out and taking away as an extra in the herdr template |
| `dev/*.test.mjs` | tests (`node --test dev/`) |

## Two origins

- **Page + API** `http://127.0.0.1:4890/` (`PREV_PORT`). Serves `app/web/`.
- **Content** `http://127.0.0.1:4891/` (always page port + 1). GET only, only shown things:
  `/i/<id>/<nr>/<path>`. What a chat shows can run scripts, so it must never share origin with the API.
- Both answer only when the Host header is `127.0.0.1:<port>` or `localhost:<port>`.

## API (page origin)

- `GET /api/status` → `{ app:"prev", version, klienter, innehall:"http://127.0.0.1:4891" }`; `klienter` = open windows.
- `GET /api/lista` → `{ poster: [Post] }`, last changed first.
- `GET /api/handelser` → server-sent events. `event: andrat`, data `{ id, skal }`, skal = `ny|version|last|borta`.
  `event: visa`, data `{ id }`: a chat asked for this to be shown now. Comes after `andrat`.
- `POST /api/last` `{ id }` marks as seen. `POST /api/ta-bort` `{ id }` removes from the list (never the source file).
  Every POST needs the header `X-PreV: 1`, JSON body, and an Origin that is the page's own or missing.
- `POST /api/visa` `{ kalla|adress, titel?, namn?, space?, flik? }` also needs `X-Nyckel` (from the file `nyckel`, mode 600) → `{ post }`.

```
Post = { id, titel, typ, space, flik, skapad, andrad, olast, kalla, adress, levande,
         versioner: [ { nr, tid, url, namn, storlek } ] }   // oldest first; tid = ms since 1970
typ  = bild | sida | pdf | film | ljud | modell3d | text | adress
```
- `url` is a full address on the content origin (for `adress`: the address itself, one version, no history).
- `modell3d`: `namn` ends with .glb .gltf .stl or .obj. `text`: everything readable as text, also .md. Content is sent with
  `Access-Control-Allow-Origin: <page origin>` so that the page can fetch text and models.
- The same source shown again becomes a new version of the same post. While a post is `levande` the server watches the source and
  makes a new version when it has changed (skal `version`).

## The window (`app/fonster.mjs`)

`export async function oppnaFonster(url, { fonsterTitel = 'PreV' } = {})` → `{ ok, nytt, skarm: "laptop"|"annan", fel? }`
- No window: starts Edge as an app window with a profile folder of its own (`%LOCALAPPDATA%\PreV\edge`), on the laptop's built-in
  screen, filling its work area. No built-in screen on: the main screen.
- Window there: left where the user put it; if minimised it is brought back. Never takes the keyboard from what the user is typing in, and never
  touches the user's other Edge or Chrome windows.
- Behind other windows: raised, unless the window the user works in is on the same screen.
- `{ vaxla: true }` (`prev --vaxla`, the button `PreV` under the prompt): a window that is seen is minimised (`minimerat: true`). Minimised,
  closed or covered to about half or more by other windows: it comes forward, also over the window the user works in.
- Edge takes the keyboard by itself when a window the user has used comes back from minimised. The script therefore locks the foreground
  (`LockSetForegroundWindow`) while it works, and gives the keyboard back if it is taken all the same. Windows allows both only to the
  program that had the last input, hence the empty mouse message. `AttachThreadInput` does not work for this (tried 2026-12-30).
- Called by the command `prev`, not by the server (WSL can only start Windows programs from a living session).

`export async function skapaGenvag()` puts "PreV" on the desktop: it runs `prev --oppna` in WSL with no black window.

## Starting and stopping

`prev` starts the server when it is not running, as a systemd user unit `prev-<port>-<pid>` that outlives the chat; the port lets
only one through. When the code (also the page's) has changed, the next `prev` replaces the running server, and an open window loads itself anew. `prev --oppna --vanta` (the
shortcut) stays until the window is closed, since WSL ends shortly after its last session. `POST /api/avsluta` `{ version }` with
`X-Nyckel` stops the server of that version. Log: `journalctl --user -u 'prev-4890-*'`.

## Sources

Read only, copied to a version of their own. A folder: without hidden files, node_modules and links that lead out of it, at most 3000
files and 200 MB. A single html, css, js, svg or gltf: with the files it names beside or below itself. Watched (`levande`): the 15 last
shown, for 12 hours, at most a twentieth of the time. Limits: `GRANS` in `app/lager.mjs`.

## As an extra in the herdr template

This folder is also the option `prev` on the template's branch `tillval`. `installera.sh` lays out the command, the skill
(`skill/SKILL.md`) and the shortcut, `ta-bort.sh` takes them away. So nothing here may be personal, and the texts must hold on any
computer. A new version: a section in `NYTT.md`, then `dev/till_mallen.sh <folder of the branch>`; the template's CLAUDE.md has the rest.

## Data

`~/.local/share/prev/` (`PREV_DATA`): `nyckel`, `poster/<id>/post.json`, `poster/<id>/<nr>/…` (a copy of each version).
