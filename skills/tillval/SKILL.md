---
name: tillval
description: Adds, lists, updates or removes the optional extras ("tillval") of Herdr-Template2.0, such as PreV. Use it when the person asks for one by name ("jag vill ha PreV", "lägg till PreV", "ta bort PreV"), asks what more there is for the template ("finns det något nytt tillval?", "vad kan jag lägga till?"), or when an extra does not work.
---

# Extras for the template

The template comes without extras. A person adds the ones they want; never add one they have not asked for.

```bash
herdr-tillval lista                 # what there is, what is new, what they have, what cannot be used here
herdr-tillval installera <name>     # also: put it in again when it does not work
herdr-tillval ta-bort <name>
herdr-tillval uppdatera             # newer versions of the ones they have
```

- Asked what there is: run `lista` and tell it in the person's own language, with a word on what each would do for them.
- Asked for one: run `installera` with its name at once, and pass on what it says to do next. A skill that comes with it is
  known in chats started after that; in this chat, read its file if you need it.
- If it says `kräver Windows`, it cannot be used on this computer. Say so, and do not work around it.
- If it fails, what was there before is kept. Say what the message says. Never edit files in `~/.claude/herdr-template/tillval/`: the
  next version replaces them.
- The person can also type `tillval`, `tillval <namn>` and `tillval ta bort <namn>` as a message of its own, which costs no tokens.
