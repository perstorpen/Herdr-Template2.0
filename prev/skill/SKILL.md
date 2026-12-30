---
name: prev
description: Shows the user a picture, page, prototype, artifact, chart, PDF, 3D model, film or running local app in PreV, a window of its own beside herdr, because herdr can only show text. Use it whenever you have made or found something that is meant to be looked at (a design, a sketch, a screenshot, a web page, a report as HTML, a render), when the user says "visa", "får jag se", "förhandsvisa", "prev", "preview" or "hur ser det ut", and when they are to choose between looks.
---

# Show it in PreV

```bash
prev <file | folder with index.html | http address> [--titel "Kort svensk titel"] [--namn <fixed name>] [--tyst]
```

The window opens by itself (on the laptop's own screen when there is one) and does not take the keyboard. Then say in the reply, in
Swedish, what is shown and what to look at. Never take it for granted that the user has seen it.

- **Show it when it is worth a look:** a finished draft, a choice, a before and after. Not every half step, not test pictures.
  Look at it yourself first.
- **Changes come by themselves.** Show a file or folder once; when you change it, a new version appears and the two can be compared. Do not run
  `prev` again after each edit.
- **Several files:** a page that fetches files while it runs, or a built app: show the folder (`dist/`), not the html file. For a
  single html file the pictures, styles and scripts it names beside or below itself come along.
- **A running app** (a dev server): show its address, `prev http://localhost:5173`. It has no history, and is empty when the server stops.
- **`--namn`** when each round makes a new file name: `prev ut-1412.png --namn startsidan` keeps it as versions of one thing.
- **Several looks to choose between:** one page with all of them, numbered, or one `prev` each with clear titles.
- Never show secrets (.env, keys): a copy is kept in the history.
- A failure prints the reason and gives exit code 1. Say so, and give the file's path instead.
- It does not reach a phone. For that: an artifact on claude.ai, which puts it on the net (private link), or a file to fetch.

More: `prev --hjalp`. How it works: `docs/teknik.md` in the folder that `readlink -f ~/.local/bin/prev` lies in.
