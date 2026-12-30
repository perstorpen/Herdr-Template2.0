# Skills att välja bland

En skill är ett färdigt arbetssätt som Claude kan följa. Här är listan. Du väljer själv vilka du vill ha, och inget hämtas utan att du säger till.

**Så väljer du**, när du har lagt till listan med `tillval skills`:

- "visa skill-listan" visar vad som finns och vad du redan har.
- "hämta skillen pdf" hämtar en. "hämta docx och xlsx" hämtar två.
- "ta bort skillen pdf" tar bort den igen.

**Utan mallen:** klicka på en skill här nere, kopiera adressen och säg till Claude Code: "lägg in den här skillen i `~/.claude/skills/`".

## Att hämta

| Skill | Vad den gör |
|---|---|
| [`pdf`](paket/pdf) | Läser, slår ihop, delar och fyller i PDF-filer |
| [`docx`](paket/docx) | Skapar och ändrar Word-dokument |
| [`xlsx`](paket/xlsx) | Skapar och ändrar Excel-ark, med formler och diagram |
| [`pptx`](paket/pptx) | Skapar och ändrar PowerPoint-presentationer |
| [`skill-creator`](paket/skill-creator) | Hjälper dig att göra egna skills och prova dem |

`pdf`, `docx`, `xlsx` och `pptx` kan behöva hjälpprogram, till exempel LibreOffice. Chatten säger till och frågar innan den installerar något.
Har du loggat in med ett Claude-konto kan du redan ha de här fem därifrån. De heter då `anthropic-skills:pdf` och så vidare.

## Följer redan med mallen

| Skill | Vad den gör |
|---|---|
| [`grill-me`](https://github.com/perstorpen/Herdr-Template2.0/tree/main/skills/grill-me) | Frågar ut dig om en idé tills planen håller |
| [`grilling`](https://github.com/perstorpen/Herdr-Template2.0/tree/main/skills/grilling) | Själva frågorna bakom grill-me |
| [`handoff`](https://github.com/perstorpen/Herdr-Template2.0/tree/main/skills/handoff) | Sammanfattar chatten så att en ny chatt kan ta över |
| [`codebase-design`](https://github.com/perstorpen/Herdr-Template2.0/tree/main/skills/codebase-design) | Delar upp ett system i tydliga delar som är lätta att ändra |
| [`writing-plans`](https://github.com/perstorpen/Herdr-Template2.0/tree/main/skills/writing-plans) | Skriver en plan steg för steg före ett större bygge |
| [`ui-ux-pro-max`](https://github.com/perstorpen/Herdr-Template2.0/tree/main/skills/ui-ux-pro-max) | Hjälper till att välja stil, färger, typsnitt och diagram |
| [`web-design-guidelines`](https://github.com/perstorpen/Herdr-Template2.0/tree/main/skills/web-design-guidelines) | Granskar en sidas design mot en lista med regler |
| [`dispatching-parallel-agents`](https://github.com/perstorpen/Herdr-Template2.0/tree/main/skills/dispatching-parallel-agents) | Delar upp arbete på flera agenter samtidigt |
| [`writing-for-agents`](https://github.com/perstorpen/Herdr-Template2.0/tree/main/skills/writing-for-agents) | Hjälper till att skriva egna skills och CLAUDE.md-filer |
| [`model-jobs`](https://github.com/perstorpen/Herdr-Template2.0/tree/main/skills/model-jobs) | Säger vilka jobb som passar Claude och vilka som passar Codex |

Vill du visa bilder och sidor finns skillen `prev` i ett eget tillval: `tillval prev`.

## Finns redan i Claude Code

De här behöver du inte hämta. Skriv `/` i en chatt för att se dem.

| Skill | Vad den gör |
|---|---|
| `code-review` | Letar fel i det som har ändrats |
| `simplify` | Gör ändrad kod enklare |
| `security-review` | Letar säkerhetshål i det som har ändrats |
| `run` | Startar projektets app för att se att en ändring fungerar |
| `init` | Skriver projektets första CLAUDE.md |
| `loop` | Kör samma uppgift om och om igen |
| `schedule` | Kör en uppgift på en bestämd tid |
| `dataviz` | Gör tydliga diagram |
| `claude-api` | Kan Claudes API, modeller och priser |
| `update-config` | Ändrar inställningar i Claude Code |
| `keybindings-help` | Ändrar kortkommandon |
| `fewer-permission-prompts` | Gör att Claude frågar om lov mer sällan |
| `ship`, `steward` | Följer en pull request på GitHub tills den är klar |
| `claude-approvals`, `eval-builder` | Regler och prov för automatisk granskning på GitHub |
| `workflow-authoring`, `plugin-authoring` | Bygger arbetsflöden och tillägg till Claude Code |

## Kommer med ditt Claude-konto

De här tillhör Anthropic och får inte kopieras hit. Vilka du har beror på ditt konto: `deep-research` (större efterforskningar), `docs` (dokument
att dela), `google-workspace`, `morning` (morgonöversikt), `import-memory`, `built-in-browser`, `chrome-browser` och `computer-use`.

## Varifrån de kommer

De fem att hämta är gjorda av Anthropic och ligger här som fasta kopior från
[anthropics/skills](https://github.com/anthropics/skills), version `719bc4d770751e89b8937629f83a2f87bcdef070`. Inget är ändrat. Licensen är Apache 2.0
och ligger i varje mapp. Mallens egna källor står i [skills/README.md](https://github.com/perstorpen/Herdr-Template2.0/blob/main/skills/README.md).
