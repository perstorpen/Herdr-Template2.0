# Herdr-Template2.0

En färdig arbetsmiljö för Claude Code i terminalen. Den bygger på [herdr](https://herdr.dev), som håller flera
chattar med Claude igång bredvid varandra, och lägger till det som gör dem lätta att jobba med:

- **Fyra chattar** i samma mapp: `Main Building`, `Interface`, `Questions` och `Side Quests`. Ge varje chatt sin sorts
  uppdrag, så slipper de trampa på varandra.
- **To Do List**, en egen flik med en lista som både du och chattarna kan använda. Skriv `to do ...` i en chatt så hamnar
  det på listan, och färga punkter lila för att låta en chatt göra dem.
- **Kontroll**, en flik med punkter att kolla i det du bygger. Varje gång en chatt ändrar något lägger den upp var du
  ska klicka och vad du ska se, och du svarar Bra eller Fel. Det du säger är fel rättas först.
- **Codex**, en flik med ditt eget Codex-fönster (OpenAI, GPT-6.3-Astra) i samma mapp. Du skriver där som i en chatt, och
  Claude-chattarna kan också lämna delar av ett uppdrag till Codex-hjälpare som syns i samma flik. Skillen `model-jobs`
  säger hur en chatt leder ett uppdrag och vem som passar för vad: Codex (Astra) gör ungefär hälften av jobbet, och
  Claude planerar, leder, sätter ihop, testar och tittar på sidorna.
- **En räknare för tokens och dollar** i statusraden: hur mycket den här chatten, den här månaden och allt sedan
  installationen har använt, plus hur mycket av ditt Claude-abonnemang som är kvar.
- **Knappar under skrivrutan**: `/compact`, hur mycket Opus ska tänka (`low` till `max`) och `månad`, som visar
  tokens och dollar för varje månad.
- **Paus vid 95 %**: när nästan hela sessionen (5-timmarsfönstret) är använd stannar chattarna, så att det sista räcker
  till småsaker. Du väljer själv vilken chatt som får fortsätta.
- **Projekt med ett ord**: `nytt projekt kundportal` i en chatt startar ett projekt i en egen mapp och en egen space i
  herdr, med alla flikar, en egen To Do List och en egen färg. Du byter mellan projekten i listan över spaces.
- **Agentrutor** i sidopanelen: hur många agenter som arbetar totalt, vad varje projekts chattar gör, och hur mycket av
  ChatGPT-kontots gräns för Codex som är använt.
- **Chattarna sparas på GitHub** av sig själva, i ditt eget privata repo `claude-chattar`, ett projekt per rad. Går
  datorn sönder hämtar `hämta chattar` tillbaka allt på en ny dator.
- **Skills för att bygga och designa**: nio färdiga arbetssätt som följer med. `/grill-me` frågar ut dig om en idé tills
  planen håller, och chatten använder själv de andra när den planerar, designar eller delar upp ett arbete.
- **Tillval**: saker du kan lägga till om du vill, till exempel ett fönster som visar bilder och sidor. Inget av dem kommer med
  av sig självt. Skriv `tillval` för att se vilka som finns.
- **Uppdateringar med ett ord**: statusraden säger till när det finns en ny version, och `uppdatera` hämtar den.
- **Kommandona** `info`, `uppdatera`, `tillval`, `nytt projekt`, `färg`, `spara chattar`, `kontroll genomgång`, `to do`, `do list`, `gör punkt N`, `agent`, `time` och `pause`. Skriv `info` i en chatt för att
  se alla.

Allt börjar tomt: listan, räknaren och månaderna fylls när du använder mallen.

---

## Det här behöver du

- En dator med **Windows 10 eller 11** (eller Linux).
- Ett **Claude-konto** med Claude Code: Pro, Max, Team eller Enterprise.
- För fliken Codex: ett **ChatGPT-konto** (Plus, Pro eller Business). Utan det fungerar allt annat som vanligt.
- Ungefär **15 minuter**.

---

## Installera

Du gör tre korta steg själv och klistrar sedan in en mening till Claude, som installerar resten åt dig.

Allt i rutorna nedan kopierar du och klistrar in. I Ubuntu klistrar du in med **högerklick**, och kör med **Enter**.

### 1. Skaffa Ubuntu

Mallen körs i Ubuntu, som körs inuti Windows.

1. Tryck på **Start**, skriv `PowerShell`, högerklicka och välj **Kör som administratör**.
2. Klistra in:
   ```powershell
   wsl --install -d Ubuntu
   ```
3. **Starta om datorn** när den ber om det.
4. Ubuntu öppnas efter omstarten (annars: Start → `Ubuntu`). Välj ett **användarnamn** (små bokstäver) och ett
   **lösenord**. Lösenordet syns inte när du skriver, det är normalt. Skriv upp det.

Har du inte **Windows Terminal**, hämta den gratis i Microsoft Store. Där öppnar du Ubuntu med pilen **˅** bredvid
flikarna. På Linux hoppar du över hela steg 1.

### 2. Lägg in Claude

Klistra in i Ubuntu. Den frågar efter lösenordet från steg 1:

```bash
sudo apt update && sudo apt install -y git curl xz-utils python3 libatomic1
```

När du kan skriva igen, klistra in:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

**Stäng Ubuntu och öppna den igen.**

### 3. Logga in på Claude

```bash
claude
```

Claude visar en länk. Öppna den, logga in med ditt Claude-konto och klistra in koden du får tillbaka. Svara **ja** när
den frågar om du litar på mappen.

### 4. Be Claude installera mallen

Klistra in den här meningen i Claude:

```
Installera Herdr-Template2.0 åt mig. Följ instruktionerna i https://raw.githubusercontent.com/perstorpen/Herdr-Template2.0/main/lib/claude-install.md
```

Claude installerar allt och berättar vad den gör. Svara **ja** när den frågar om den får köra något. När den är klar
säger den åt dig att gå vidare till steg 5.

### 5. Starta mallen

Stäng Windows Terminal **helt**, öppna Ubuntu igen och skriv:

```bash
herdr-template ~/mitt-projekt
```

`mitt-projekt` är mappen chattarna jobbar i. Välj vilket namn du vill; den skapas om den inte finns.

herdr öppnas med flikarna **Main Building · Interface · Questions · Side Quests · To Do List · Kontroll · Codex**. Svara **ja** när en
chatt frågar om du litar på mappen, och skriv **`info`** för att se alla kommandon.

Nästa gång skriver du samma rad igen, och allt öppnas som du lämnade det.

**Codex, en gång:** skriv `codex login` i Ubuntu och logga in med ditt ChatGPT-konto. Första gången Codex-fönstret
startar frågar det om du litar på mappen och på herdrs krok: svara ja på båda.

**GitHub, en gång:** skriv `! gh auth login` i en chatt (eller `gh auth login` i Ubuntu), välj GitHub.com och logga in
i webbläsaren. Sedan sparas chattarna av sig själva. Utan det fungerar allt annat, men chattarna finns bara på datorn.

---

## Använda mallen

### Flikarna

| Flik | Vad den är till |
|---|---|
| Main Building | Huvudarbetet: det du bygger. |
| Interface | Utseende och gränssnitt. |
| Questions | Frågor och förklaringar, utan att störa de andra. |
| Side Quests | Det som kommer upp på vägen och inte ska blanda sig med huvudarbetet. |
| To Do List | Listan. Klicka på en punkt för att se förklaringen och välja färg. |
| Kontroll | Punkter att kolla i det du bygger. Klicka Bra eller Fel. |
| Codex | Ditt Codex-fönster: skriv där som i en chatt. Rutan överst visar om det jobbar och vilka Codex-hjälpare Claude-chattarna har igång. Codex egna hjälpagenter syns inne i fönstret (pil vänster). |

Alla fyra är vanliga Claude Code-chattar. Namnen är bara ett förslag på hur du delar upp arbetet. Byt flik med musen
eller **Tab**.

### Agentrutorna

I sidopanelen till vänster visar rutorna hela tiden vilka agenter som arbetar. De uppdateras varannan sekund.

**Agenter totalt** ligger överst, ovanför alla projekt. Siffran längst till vänster är alla chattar och alla hjälpare i alla
projekt tillsammans, och bredvid står hur många av dem som är Opus (alla Claude-chattar och Claude-hjälpare) och hur många som är Astra (Codex). Kommandon som körs
i bakgrunden räknas inte.

I samma ruta ligger **GPT-gränsen**: hur mycket av ChatGPT-kontots gränser för Codex som är använt, 5-timmarsgränsen (`5 h`)
och veckogränsen (`Vecka`), och när var och en nollställs, till exempel `5 h    86 %   18:35` och `Vecka  45 %   sön 17:18`.
Mallen frågar Codex själv en gång i minuten, så det du använder på andra datorer räknas också. Går det inte att fråga används
Codex egna loggar här på datorn. Är siffran äldre än tio minuter står klockslaget den är från i rutans rubrik. När en gräns
har passerat sin tid står det `0 %   ny period`. Under 10 % kvar av 5-timmarsgränsen vägrar `codex-agent` att starta
Codex-agenter, och Opus tar delen i stället. Har Codex aldrig använts syns ingen gräns.

**Aktiva agenter** är en egen ruta under varje projekts namn, med en rad per chatt och dess hjälpare (`Main Building Opus 1
Astra 1`, `arbetar` eller `väntar på dig`). En chatt räknas när herdr ser den arbeta eller vänta på dig. Om kommandon
fortfarande körs i bakgrunden efter att chatten avslutat sin tur syns chatten kvar med antalet jobb, till exempel `Jobb 2`.
En Opus-hjälpare räknas tills Claude Code har skrivit att den är klar och en Astra-hjälpare medan Codex körs i dess ruta.
Står det `Läget går inte att läsa` har något inte gått att läsa, och då visas ingen gissning.

Får rutorna inte plats blir de lägre, och chattar som inte ryms står som `+2 till`. Dra då raden med **new** och **menu**
nedåt med musen.

### En färg per projekt

Varje projekt kan ha en egen färg, så att du direkt ser vilket du är i: herdr byter färg när du går till projektet. Ett nytt
projekt får en färg som inget annat har, så länge det finns en ledig. Alla andra är blå tills du väljer något annat: skriv `färg grön` i en av projektets
chattar. Färgerna är blå, röd, grön, lila, orange, turkos, rosa och gul. Färgen följer projektets namn i listan över spaces,
så byter du namn på en space väljer du färgen igen.

### Kommandon

Skriv dem som ett eget meddelande i en chatt.

| Skriv | Vad som händer |
|---|---|
| `info` | Visar vad mallen är och alla kommandon. Kostar inga tokens. |
| `uppdatera` | Hämtar den nyaste versionen av mallen och visar vad som är nytt. Kostar inga tokens. |
| `tillval` | Visar vad du kan lägga till i mallen och vad du redan har. Kostar inga tokens. |
| `tillval <namn>` | Lägger till ett tillval, till exempel `tillval prev`. `tillval ta bort <namn>` tar bort det igen. Du kan också bara säga till chatten: "jag vill ha PreV". |
| `kontroll genomgång` | Chatten går igenom hela systemet du bygger och lägger upp punkter i Kontroll för allt som finns. Gör det en gång, när du börjar använda Kontroll. |
| `to do <vad som ska göras>` | Lägger det på To Do List i stället för att skicka det till chatten. Flera saker i samma meddelande blir flera punkter. Claude Haiku skriver en kort titel och en förklaring till varje punkt. |
| `do list` | Chatten gör alla punkter du har färgat lila. Finns inga lila händer inget. |
| `gör punkt 3` | Chatten gör punkt 3 (vilket nummer som helst). |
| `nytt projekt <namn>` | Startar ett projekt i mappen `~/projekt/<namn>` och öppnar det i en egen space i herdr, med alla flikar. Byt mellan projekten i listan över spaces. |
| `öppna projekt <namn>` | Öppnar ett projekt du redan har, eller visar dess space om den är öppen. `projekt` visar alla dina projekt. |
| `färg <namn>` | Ger projektet chatten hör till en egen färg i herdr, till exempel `färg grön`. `färg` visar vilka som finns. |
| `spara chattar` | Sparar alla chattar på GitHub nu och säger hur det gick. Annars sker det av sig självt, högst var 20:e minut, när en chatt har svarat. |
| `hämta chattar` | Hämtar alla sparade chattar till den här datorn, till exempel en ny. Öppna en med `/resume` i projektets chattar. |
| `agent 2 <uppgift>` | Uppgiften körs med 2 extra agenter som jobbar samtidigt. `agent 0` betyder inga, `agent rec` låter chatten välja. |
| `time` | Chatten uppskattar hur länge de andra chattarna som jobbar har kvar. |
| `pause` | Visar pausen och hur mycket av sessionen som är använd. |
| `pause 90` | Chattarna pausar vid 90 % i stället för 95 % (vilket tal som helst). `pause off` stänger av, `pause on` sätter 95 igen. |
| `fortsätt` | I en pausad chatt: den jobbar vidare tills sessionen fylls på. Vad som helst du skriver i en pausad chatt gör samma sak. |

Utan `agent`-kommandot väljer chatten själv om ett uppdrag ska få extra agenter, och den första raden i svaret visar
valet, till exempel `Agenter: +1 – två delar som inte rör samma filer`. Frågor och korta svar får inga extra agenter.
Varje agent drar av din användning.

Så leder chatten ett uppdrag med hjälpare, efter det som andra har kommit fram till fungerar bäst:
1. Den planerar först: vilka delar som finns, vem som äger vilken fil och vad delarna ska ha gemensamt.
2. Varje hjälpare får veta vad som räknas som färdigt och vilket test som visar det.
3. Chatten tar in varje del när den blir färdig, läser den och testar den, i stället för att vänta på alla.
4. Den andra modellen granskar: Astra tittar på det Opus byggde, och chatten kontrollerar det Astra byggde.

En chatt säger alltid tydligt hur långt den har kommit. Så länge agenter eller tester arbetar börjar dess meddelande med
en röd rad `PÅGÅENDE` och vad som fortfarande körs. Först när allt är färdigt och inget arbete pågår börjar rapporten med
en grön rad `100 % KLART`. Chatten avslutar inte sitt svar medan dess agenter arbetar.

### Skills

En skill är ett färdigt arbetssätt som Claude kan följa. De här följer med mallen och fungerar i alla projekt:

| Skill | Vad den gör | Hur den startar |
|---|---|---|
| `grill-me` | Frågar ut dig om en idé tills planen håller (använder `grilling`) | Du skriver `/grill-me` |
| `handoff` | Sammanfattar chatten så att en ny chatt kan ta över | Du skriver `/handoff` |
| `codebase-design` | Delar upp ett system i tydliga delar som är lätta att ändra | Av sig själv |
| `writing-plans` | Skriver en plan steg för steg före ett större bygge | Av sig själv |
| `ui-ux-pro-max` | Hjälper till att välja stil, färger, typsnitt och diagram | Av sig själv |
| `web-design-guidelines` | Granskar en sidas design mot en lista med regler | Av sig själv |
| `dispatching-parallel-agents` | Delar upp arbete på flera agenter samtidigt | Av sig själv |
| `writing-for-agents` | Hjälper till att skriva egna skills och CLAUDE.md-filer | Av sig själv |

De är gjorda av andra och fritt licensierade. `skills/README.md` säger vem som gjort vad.

### Tillval

Ett tillval är något som inte alla behöver. Därför följer det inte med när mallen installeras, utan du lägger till det själv.

1. Skriv `tillval` i en chatt. Du ser vad som finns, vad som är nytt och vad du redan har. Listan finns också på GitHub, i
   [branchen `tillval`](https://github.com/perstorpen/Herdr-Template2.0/tree/tillval).
2. Skriv `tillval` och namnet, till exempel `tillval prev`, eller säg till chatten att du vill ha det.
3. `tillval ta bort prev` tar bort det igen.

Statusraden visar **Nytt tillval** när det har kommit ett som du inte har sett. `uppdatera` hämtar nya versioner av de
tillval du har och lägger aldrig till några andra. En del tillval kräver Windows; det står i listan.

### Projekt och sparade chattar

Varje projekt är en mapp i `~/projekt/` och en egen space i herdr. `nytt projekt kundportal` gör mappen, öppnar spacen
med alla flikar och startar chattarna där. Allt i ett projekts chattar jobbar i dess mapp, och Kontroll är projektets
egen. To Do List är också projektets egen.

Chattarna sparas i ditt privata GitHub-repo `claude-chattar` (det skapas första gången, alltid privat, och inget skickas
till ett repo som inte är privat). Under **Releases** där har varje projekt en egen rad med sin mapp som namn, och varje
chatt ligger som en packad fil, ersatt av den nyaste vid varje sparning. En chatt som innehåller något som ser ut som en
nyckel eller ett lösenord skickas inte; `spara chattar` säger vilken. På en ny dator: installera mallen, logga in med
`gh auth login` och skriv `hämta chattar`.

### To Do List

Varje projekt har sin egen lista. Hade du mallen före version 2.12.0 fanns det en enda lista: den följer med till det projekt du
startar mallen på nästa gång (`herdr-template <mapp>`), med allt som stod på den, och de andra projekten börjar med en tom.

| Färg | Betyder |
|---|---|
| Vit | Inte påbörjad. |
| Lila | Görs vid nästa `do list`. Bara du sätter lila. |
| Gul | En chatt jobbar på den. |
| Blå | Chatten säger att den är klar, och den väntar på att du kollar. |
| Grön | Du har kollat och godkänt den. Bara du sätter grönt. |

Chattarna sätter gult och blått själva. I fliken: pil upp och ner väljer, mellanslag eller Enter öppnar en punkt, pil
vänster och höger byter färg och Esc stänger. **Ctrl+Z** ångrar, **Rensa klara** tar bort de gröna, och mushjulet
skrollar.

### Kontroll

Kontroll är till för att du ska veta att det chattarna bygger faktiskt fungerar, utan att läsa koden.

1. **Första gången:** skriv `kontroll genomgång` i en chatt. Den läser igenom systemet och lägger upp en punkt för varje
   sak du kan kolla, grupperade efter systemets egna delar (flikar, sidor, menyer). I ett stort system tar det en stund.
2. **Sedan av sig själv:** varje gång en chatt ändrar något du kan se eller göra, lägger den upp nya punkter och räknar
   upp dem i slutet av sitt svar.
3. **Du går igenom dem** i fliken Kontroll: klicka på en grupp för att öppna den, och på en punkt för att svara.
   Varje punkt säger vad som ändrades, var du ska klicka och vad du ska se.

| Färg | Betyder |
|---|---|
| Vit | Inte kollad än. |
| Grön | Du har sagt **Bra**. |
| Röd | Du har sagt **Fel** och skrivit vad som var fel. Chattarna rättar röda punkter innan de bygger något nytt i samma del. |
| Gul | En chatt håller på att rätta det du sa var fel. |
| Blå | En chatt har rättat det du sa var fel. Kolla igen. |

Bara du sätter grönt och rött. En chatt kan också prova en punkt själv och skriva vad den såg, som en anteckning bredvid
punkten. Det är inget svar. Du kan även svara i en chatt, till exempel `K3 är fel, knappen syns inte`.

Listan sparas i projektmappen som `kontroll.jsonl`. Ligger projektet i git följer den med, så alla som jobbar med
projektet ser samma punkter. Punkterna skrivs på samma språk som systemets egna sidor och knappar.

### Knapparna under skrivrutan

| Knapp | Vad den gör |
|---|---|
| `/compact` | Gör chattens historik kortare, så att den får plats och kostar mindre. |
| `low` `medium` `high` `xhigh` `max` | Hur mycket Opus tänker, bara i den här chatten och också efter en omstart. Syns bara när chatten kör Opus. |
| `PreV` | Minimerar fönstret PreV när det syns, och tar annars fram det. Syns bara när du har lagt till tillvalet PreV, version 1.1.0 eller senare. |
| `månad` | Fäller ut tokens och dollar för varje månad, den nyaste först. Tryck igen för att stänga. |

Mallen färgar också dina egna meddelanden gröna och skriver **✔ KLAR** när en chatt är helt färdig med sitt svar.

### Statusraden

```
 Claude │ mitt-projekt main │ Uppdrag 12m │ +40 −3
 Kontext ██░░░░░░░░ 21% 210k/1.0M │ Månad nov 41.2M ≈ $18.40
 Session ███████░░░ 70% 14:20 │ Vecka ███░░░░░░░ 31% fre 09:00 · prognos 72%
 Totalt 41.2M ≈ $18.40 288 L (↑2.1M ↓0.4M cache 38.7M) │ Chatt 3.4M ≈ $1.90 24 L │ 6 chattar
```

| Rad | Visar |
|---|---|
| 1 | Modellen och effort, mappen och git-grenen, **Uppdrag**, och rader som lagts till och tagits bort. Uppdrag är tiden chatten har jobbat med det du senast skrev: den stannar när chatten är färdig och står kvar tills du skriver något nytt. |
| 2 | **Kontext**: hur många tokens chatten har, mot 400k (till exempel `113k/400k`). Närmar den sig 400k, tryck `/compact`. **Månad**: tokens och dollar den här kalendermånaden. |
| 3 | **Session** (5 timmar) och **Vecka**: hur mycket av abonnemanget som är använt och när det fylls på. `prognos` är var veckan landar i nuvarande takt. |
| 4 | **Totalt**: alla tokens sedan installationen, i dollar och i kylvatten för datahallen. **Chatt**: bara den här chatten. |

Staplarna byter färg gradvis från grönt via gult till rött. Session och Vecka är gröna upp till 50 % och nästan helt röda
vid 80 %. Kontext är grön upp till 250k tokens och helt röd från 400k: då är det dags för `/compact`.

**Dollarn är en uppskattning till API-listpris.** Den visar vad samma användning skulle kosta med en API-nyckel, inte
vad ditt abonnemang kostar. Räknaren läser chattarnas egna loggar på den här datorn; den skickar inget någonstans.

---

## Uppdatera

När det finns en ny version visar statusraden **⬆ Ny version: skriv uppdatera**. Skriv då i en chatt:

```
uppdatera
```

Mallen hämtar den nya versionen, installerar den och visar vad som är nytt. Stäng sedan Windows Terminal och starta
mallen igen. Dina tillval uppdateras samtidigt. Din lista, Kontroll och räknaren påverkas inte. Allt som har ändrats står i [CHANGELOG.md](CHANGELOG.md).

## Ta bort

Starta `claude` i Ubuntu och klistra in:

```
Ta bort Herdr-Template2.0 åt mig. Följ instruktionerna i https://raw.githubusercontent.com/perstorpen/Herdr-Template2.0/main/lib/claude-install.md
```

---

## Om något inte fungerar

| Problem | Gör så här |
|---|---|
| Ikonerna i statusraden är rutor eller frågetecken | Teckensnittet saknas. Be Claude installera mallen igen (meningen i steg 4), starta om Windows Terminal, och kontrollera under Inställningar → Ubuntu → Utseende att teckensnittet är *CaskaydiaMono NF*. På Linux: installera en [Nerd Font](https://www.nerdfonts.com) och välj den i terminalen. |
| `herdr-template: command not found` | Starta om terminalen. Hjälper det inte: `source ~/.bashrc`. |
| Statusraden visar `väntar på data` vid Session och Vecka | Det visas tills chatten har fått sitt första svar. Med en API-nyckel i stället för ett abonnemang kommer de raderna aldrig. |
| Knapparna under skrivrutan syns inte | Starta en ny chatt (`/exit` och sedan `claude`, eller starta om mallen). Kontrollera att `CLAUDE_CODE_PLUGIN_DIRS` i `~/.claude/settings.json` pekar på `~/Herdr-Template2.0/mod`. |
| Text du kopierar i en chatt kommer inte med till Windows | Starta om chatten efter en uppdatering. Mallen kopierar på ett sätt som fungerar även när ett annat program håller i Windows urklipp. |
| `to do` lägger inget på listan | Det tar några sekunder, eftersom Claude Haiku skriver punkterna. Fliken To Do List öppnas av sig själv om den saknas. |
| En chatt säger att den är pausad | Över 95 % av sessionen är använd. Skriv `fortsätt` för att låta den jobba ändå, eller `pause off` för att stänga av pausen. |
| `Could not resolve host: github.com` | Ubuntu har tappat nätverket, vanligt i en nyinstallerad WSL. Skriv `wsl --shutdown` i PowerShell, öppna Ubuntu igen och prova på nytt. |
| `claude: command not found` | Stäng Ubuntu och öppna den igen. |
| Något annat | Be Claude installera mallen igen (meningen i steg 4). Det rättar det som saknas och rör inte dina listor eller räknaren. |

## Var allt ligger

| Vad | Var |
|---|---|
| Mallen själv | `~/Herdr-Template2.0` |
| Räknaren, månaderna, pausens inställning, effort per chatt | `~/.claude/herdr-template/` |
| Tillvalen du har lagt till | `~/.claude/herdr-template/tillval/` |
| Kontroll | `kontroll.jsonl` i projektmappen |
| Projekten | `~/projekt/` |
| Chattarna | `~/.claude/projects/`, och sparade i ditt privata GitHub-repo `claude-chattar` |
| To Do-listorna | en fil per projekt i `~/.claude/herdr-template/todo/`; listan från före 2.12.0 är `~/.claude/herdr-template/todo-list.json` |
| Projektens färger | `~/.claude/herdr-template/colours.json` |
| Agentrutorna och färgbytet | `agentbox/` och `theme/` i mallen; de startas med `herdr-template` |
| Kopieringen från chattarna till Windows | `~/.local/bin/powershell.exe`, en länk till `clip/` i mallen |
| Codex regler, inställningar och inloggning | `~/.codex/` (`AGENTS.md`, `config.toml`); hjälparnas arbetskopior i `~/codex-worktrees/` |
| Skillen model-jobs | `~/.claude/skills/model-jobs/` och `~/.codex/skills/model-jobs/` |
| De andra skills som följer med | `~/.claude/skills/` |
| Claude Codes inställningar, som mallen lagt till i | `~/.claude/settings.json` |
| herdrs utseende | `~/.config/herdr/config.toml` |
| Säkerhetskopior från installationen | `~/.herdr-template-backups/` |

Mallen kan hämtas och användas av vem som helst. Ändringar i själva repot på GitHub görs bara av ägaren, men du kan
ändra din egen kopia på datorn hur du vill. `git pull` säger till om en uppdatering krockar med något du ändrat.

## För den som vill ändra i mallen

| Del | Fil |
|---|---|
| Installationen | `install.sh` (kan också köras för hand), `lib/claude-install.md` (det Claude följer i steg 4), `lib/merge-settings.js`, `config/settings.template.json` |
| Flikarna, och en space per projekt | `start.sh` (`--space`), `hooks/project.js` |
| Chattarna på GitHub | `chats/chats.js` |
| To Do List och kommandot `to do` | `todo/todo.js` |
| Statusraden och räknaren | `statusline/statusline.js` |
| Knapparna under skrivrutan | `mod/` (en mod för Claude Code) |
| Kontroll och `kontroll genomgång` | `kontroll/kontroll.js` |
| Fliken Codex och Codex-hjälparna | `codex/codex-agent`, `codex/AGENTS.md`, `skills/model-jobs/SKILL.md` |
| `info`, `uppdatera`, `pause`, `agent`, `time`, `projekt`, klockan bakom Uppdrag | `hooks/` |
| Tillval | `tillval/tillval.js`; själva tillvalen ligger i branchen `tillval` |
| Skills som följer med | `skills/`, källorna i `skills/README.md` |
| Versionen och vad som är nytt | `version.txt`, `CHANGELOG.md` |
| herdrs utseende | `config/herdr-config.toml` |
| Agentrutorna och GPT-gränsen | `agentbox/` |
| En färg per projekt och kommandot `färg` | `theme/` |
| Kopieringen till Windows | `clip/powershell.exe` |

Testerna: `./test.sh`.
