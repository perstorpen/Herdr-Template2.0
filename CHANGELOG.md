# Nytt i mallen

Den nyaste versionen står först. Skriv `uppdatera` i en chatt för att hämta den.

## 2.14.0 – 2026-12-30

- **En knapp för PreV:** har du lagt till tillvalet PreV finns nu knappen `PreV` till vänster om `månad` under skrivrutan. Ett klick minimerar fönstret, och nästa klick tar fram det igen.
- Knappen behöver PreV 1.1.0. Den versionen hämtas av samma `uppdatera`. Syns knappen inte efteråt, skriv `uppdatera` en gång till.

## 2.13.0 – 2026-12-30

- **Tillval:** nu finns det saker du kan lägga till i mallen om du vill ha dem. Inget av dem kommer med av sig självt. Skriv `tillval` i en chatt för att se vad som finns.
- **Lägg till och ta bort:** skriv till exempel `tillval prev`, eller säg bara till chatten att du vill ha det. `tillval ta bort prev` tar bort det igen.
- **Nytt tillval:** statusraden säger till när det finns ett du inte har sett.
- **Uppdatera:** `uppdatera` hämtar också nya versioner av de tillval du har, men lägger aldrig till några nya.
- **Nio skills följer med:** färdiga arbetssätt för att bygga system, designa och leda agenter. Skriv `/grill-me` så frågar chatten ut dig om en idé tills planen håller, och `/handoff` för att låta en ny chatt ta över. De andra använder chatten själv när de passar: dela upp ett system, skriva en plan, välja stil och färger, granska en sidas design, dela arbete på flera agenter och skriva egna skills.
- Har du redan en egen skill med samma namn byts den ut, och din gamla sparas i `~/.herdr-template-backups/`.

## 2.12.0 – 2026-12-29

- **En agentruta per projekt:** under varje projekts namn i sidopanelen finns nu en egen ruta med chattarna som arbetar där och deras hjälpare.
- **Agenter totalt överst:** ovanför alla projekt står hur många agenter som arbetar i allt, och hur många av dem som är Opus och Astra. GPT-gränsen ligger i samma ruta.
- **Säkrare GPT-gräns:** siffrorna hämtas nu från Codex själv en gång i minuten, så det du använder på andra datorer räknas också. En gammal siffra säger när den är från.
- **En färg per projekt:** herdr byter färg när du går till projektet. Ett nytt projekt får en egen färg, de du redan har är blå tills du skriver till exempel `färg grön` i en chatt där.
- **En To Do List per projekt:** listan du har i dag finns kvar med allt på, och följer med till det projekt du startar mallen på nästa gång (`herdr-template <mapp>`). De andra projekten börjar med en tom lista.
- **Kopiera till Windows:** text du markerar i en chatt hamnar i Windows urklipp även när ett annat program är i vägen.

## 2.10.2 – 2026-12-22

- **Opus 5.6:** mallen känner nu till den nya modellen. Räknaren visar vad den kostar, även för det du redan har använt, och skillen `model-jobs` säger Opus 5.6.

## 2.10.1 – 2026-12-22

- **Codex-fliken startar alltid:** om du aldrig hade skrivit något i Codex-fönstret stannade fliken med ett felmeddelande nästa gång mallen startades. Nu börjar Codex ett nytt samtal när det inte finns något att fortsätta.

## 2.10.0 – 2026-12-22

- **Agenter totalt:** överst i agentrutan står nu en siffra med alla agenter som arbetar just nu, chattar och hjälpare tillsammans. Listan över chattar under blir två rader kortare; finns det fler chattar än som ryms står det "+N till".

## 2.9.6 – 2026-12-21

- **GPT-gränsen spärrar:** när mindre än 10 % av ChatGPT-kontots 5-timmarsgräns är kvar vägrar `codex-agent` att starta en Codex-agent eller ge den ett nytt uppdrag, och säger när gränsen nollställs. Opus tar då delen. Regeln står också i skillen `model-jobs` och i texten som följer med varje uppdrag.

## 2.9.5 – 2026-12-21

- **Alltid svenska:** varje meddelande till en chatt påminner nu om att svara på svenska hela vägen, aldrig norska eller danska. En lång rapport hade glidit över till norska.

## 2.9.4 – 2026-12-21

- **GPT-gräns:** en ny ruta under agentrutan visar hur mycket av ChatGPT-kontots 5-timmars- och veckogräns för Codex som är använt, och när båda nollställs.

## 2.9.3 – 2026-12-21

- **Agenter i en tabell:** när en chatt har startat sina hjälpare visar den en tabell med en rad per agent (Astra 1, Opus 1 …) och vad var och en gör. Står i skillen `model-jobs` och i regeln som följer med varje uppdrag.

## 2.9.2 – 2026-12-21

- **Agentrutan** visar nu en chatt även efter att den avslutat sin tur, så länge dess kommandon körs i bakgrunden.

## 2.9.1 – 2026-12-18

- **Kontext** i statusraden visar nu bara tokens mot 400k, till exempel `113k/400k`. Procenten är borta: den räknades mot en annan gräns och stämde inte med siffrorna bredvid. Stapeln fylls mot 400k och färgen går som förut från grönt till helt rött vid 400k.

## 2.9.0 – 2026-12-18

- **Agentrutan**: en ruta med blå ram i sidopanelen, precis ovanför new och menu. Den visar hela tiden hur många chattar, Opus-hjälpare och Astra-hjälpare som arbetar, och vilken chatt var och en hör till. Den uppdateras varannan sekund och visar aldrig en gissning: kan något inte läsas står det så.
- Sidopanelen är lite bredare så att rutan får plats.
- Astra-hjälpare som startas från nu sparar vilken chatt som startade dem, så att rutan kan visa dem under rätt chatt. Äldre hjälpare visas som `okänd chatt`.
- Kör `uppdatera` och starta sedan mallen igen med `herdr-template`, så startar rutan.

## 2.8.1 – 2026-12-18

- Tidsräkningen startar inte längre om när en hjälpare lämnar sin slutrapport. Rapporten räknades förut som ett nytt meddelande från dig.

## 2.8.0 – 2026-12-18

- **herdr har fått ett nytt utseende**: mörkt marinblått med blå markeringar, inspirerat av bilden till tillägget Asks for Herdr.
  - Varje agent i sidopanelen visas som ett litet kort: fliken i fetstil och vad den gör i färg. Rött betyder att den väntar på dig, blått att den arbetar och grönt att den är klar.
  - Claude står i orange.
  - Det blir mer luft mellan raderna, och klockan syns längst till höger i flikraden.
  - Delade rutor visar namnet på agenten som körs i dem.
- **Terminalrutorna får samma marinblå bakgrund.** Installationen ställer in den i Ubuntu-profilen i Windows Terminal, tillsammans med teckensnittet.
- Din gamla herdr-inställning sparas som säkerhetskopia, och herdr byter utseende direkt utan omstart.
- Kör `uppdatera` för att få ändringarna.

## 2.7.1 – 2026-12-18

- **Tiden i raden med Opus och Astra räknas nu från ditt meddelande som gav uppdraget tills allt är färdigt**, även alla agenter. Förut räknade chatten ibland bara från den sista lilla delen. En avisering om att en agent är klar, ett svar på en fråga eller en kommentar medan chatten arbetar startar inte om tiden.
- Tiden för dina meddelanden sparas per chatt, så chatten vet när uppdraget började även efter att samtalet har komprimerats.
- Uppdragsklockan i statusraden nollställs inte av aviseringar längre.
- Kör `uppdatera` för att få ändringarna.

## 2.7.0 – 2026-12-18

- **Chatten leder uppdrag med hjälpare på ett nytt sätt**, byggt på vad andra har kommit fram till om att låta Opus leda Astra:
  - Den planerar först: delarna, vem som äger vilken fil och vad delarna ska ha gemensamt.
  - Varje hjälpare får veta vad som räknas som färdigt och vilket test som visar det.
  - Chatten tar in varje del när den blir färdig i stället för att vänta på alla.
  - Den andra modellen granskar: Astra tittar på det Opus byggde, och chatten kontrollerar det Astra byggde.
- **`codex-agent run`** ger en Codex-hjälpare sin uppgift i dess ruta i fliken Codex. Svaret kommer tillbaka som en kort rapport i stället för en hel skärm text, och en ny uppgift till samma hjälpare fortsätter där den var. Med `--with-changes` får hjälparen också med det du inte har sparat i git än.
- Skillen `model-jobs` och Codex regler är skrivna om efter samma research. Astra gör fortfarande ungefär hälften av jobbet.
- `agent 0` betyder nu verkligen inga hjälpare, inte heller Codex. `agent 2` räknar Codex-hjälpare och Claude-agenter tillsammans.
- Kör `uppdatera` för att få ändringarna.

## 2.6.2 – 2026-12-18

- **Astra gör ungefär hälften av jobbet** i varje uppdrag som är mer än en snabb fråga eller en liten rättning.
- När ett uppdrag har tagit 3 minuter eller mer slutar svaret med en grön rad som visar ungefär hur många procent av jobbet Opus och Astra gjorde var.
- Kör `uppdatera` för att få ändringarna.

## 2.6.1 – 2026-12-18

- **Astra bygger först.** När ett uppdrag går att dela upp får Codex-hjälparna (GPT-6.3-Astra) bygga delarna. Claude leder, förklarar uppgiften, sätter ihop delarna, testar och tittar på sidorna i webbläsaren.
- Claude-hjälpare används bara till det Codex inte kan: det som kräver webbläsaren, nätet eller en server, och säkerhetsgranskning.
- Högst 5 Codex-hjälpare samtidigt, så att ChatGPT-gränsen räcker. Första raden i svaret säger hur många som är Astra och hur många som är Opus.
- Skillen `model-jobs` säger samma sak. Kör `uppdatera` för att få det.

## 2.6.0 – 2026-12-18

- **Projekt med ett ord**: skriv `nytt projekt <namn>` i en chatt. Ett nytt projekt startar i mappen `~/projekt/<namn>`, i en egen space i herdr med alla flikar och chattarna igång. Byt mellan projekten i listan över spaces.
- `öppna projekt <namn>` öppnar ett projekt du redan har, och `projekt` visar alla.
- **Chattarna sparas på GitHub** av sig själva, i ditt eget privata repo `claude-chattar`. Under Releases där har varje projekt en egen rad.
- `spara chattar` sparar direkt och säger hur det gick. `hämta chattar` hämtar tillbaka allt, till exempel på en ny dator.
- Kör `uppdatera`, och sedan en gång `! gh auth login` i en chatt för att logga in på GitHub. Utan det fungerar allt annat som förut.

## 2.5.0 – 2026-12-17

- En ny flik, **Codex**: ditt eget Codex-fönster (OpenAI) i samma mapp som chattarna. Du skriver där som i en chatt, och det startar egna hjälpagenter när ett uppdrag går att dela upp.
- Rutan överst i fliken visar om Codex jobbar eller väntar, och vilka Codex-hjälpare Claude-chattarna har igång.
- Claude-chattarna kan lämna delar av ett uppdrag till Codex. Skillen `model-jobs` säger vem som passar för vad: Claude bygger, Codex letar buggar och dubbelkollar.
- `to do` och `do list` fungerar i Codex-fönstret också.
- Kör `uppdatera`, och sedan en gång `codex login` i Ubuntu med ditt ChatGPT-konto. Öppna mallen igen så kommer fliken.

## 2.4.0 – 2026-11-12

- Statusraden visar `Uppdrag` och tiden chatten har jobbat med det du senast skrev, i stället för hur länge hela chatten har pågått.
- Tiden stannar när chatten är färdig och står kvar tills du skriver något nytt. Då börjar den om från noll.
- Kommandon som `info`, `to do` och `pause` räknas inte som ett nytt uppdrag, så tiden står kvar.
- En chatt som redan är öppen kan behöva startas om innan den visar den nya tiden.

## 2.3.0 – 2026-11-12

- En röd punkt i Kontroll blir gul när en chatt börjar rätta den, som i To Do List. Då ser du vad som håller på att rättas.
- Slutar chatten utan att ha rättat den blir punkten röd igen. När den är rättad blir den blå, som förut.

## 2.2.0 – 2026-11-12

- Staplarna i statusraden byter färg gradvis från grönt via gult till rött i stället för i tre hopp.
- Session och Vecka börjar gulna efter 50 % och är nästan helt röda vid 80 %.
- Kontext börjar gulna efter 250k tokens och är helt röd från 400k. Då är det dags för `/compact`.

## 2.1.0 – 2026-11-12

- Chattarna säger tydligt om de är färdiga eller inte. Medan agenter eller tester arbetar börjar meddelandet med en röd rad `PÅGÅENDE` och vad som körs.
- Först när allt är färdigt och inget arbete pågår börjar rapporten med en grön rad `100 % KLART`.
- En chatt avslutar inte sitt svar medan dess agenter arbetar, så den ser inte färdig ut i herdr innan den är det.

## 2.0.0 – 2026-11-12

- Fyra chattar i herdr: Main Building, Interface, Questions och Side Quests, plus flikarna To Do List och Kontroll.
- To do-listan: `to do`, `do list`, `gör punkt N`, färgerna och klicken.
- Fliken Kontroll: chattarna lägger upp en punkt för varje sak du kan kolla i det du bygger, och du svarar Bra eller Fel. `kontroll genomgång` lägger upp punkter för hela systemet.
- Statusraden räknar tokens och dollar för chatten, månaden och totalt, och visar hur mycket av abonnemanget som är kvar.
- Knapparna under skrivrutan: `/compact`, effort för Opus och `månad`.
- Pausen vid 95 % av sessionen, och kommandona `agent`, `time` och `info`.
- Kommandot `uppdatera` hämtar nya versioner, och statusraden säger till när det finns en.
