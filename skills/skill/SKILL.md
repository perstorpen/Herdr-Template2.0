---
name: valj-skills
description: Shows the list of skills the person can choose from in Herdr-Template2.0, and fetches or removes the ones they name. Use it when they ask which skills there are to get ("vilka skills finns?", "visa skill-listan"), or ask for one ("hämta skillen pdf", "jag vill ha docx och xlsx", "ta bort skillen pptx").
---

# Choose skills

```bash
herdr-skills lista                  # what there is, and what they already have
herdr-skills hamta <name> [<name>]
herdr-skills ta-bort <name> [<name>]
```

- Asked what there is: run `lista` and show all of it, in the person's own language. Let them choose; fetch only what they name.
- Asked for one: run `hamta` at once and pass on what it says. It is put in `~/.claude/skills/`, for all projects.
- "Du har redan en egen skill": leave theirs alone, and say so.
- `docx`, `pptx`, `xlsx` and `pdf` were written for a computer that already has their helper programs (LibreOffice, Python and npm packages).
  When one is missing here, say which and what it is for, and ask before installing it.
