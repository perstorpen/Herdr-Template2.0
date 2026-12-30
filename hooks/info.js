#!/usr/bin/env node
'use strict';
// The "info" command. A UserPromptSubmit hook: when a message is only "info", the chat answers at once with what
// the template is and every command it has, without going to Claude, so it costs no tokens.
const fs = require('fs');

const INFO = `HERDR-TEMPLATE 2.0

En mall för herdr och Claude Code: fyra chattar som jobbar i samma mapp, en To do-lista, en kontrollista för det du
bygger, en räknare för tokens och dollar, och knappar under skrivrutan. Starta den med  herdr-template <mapp>  i Ubuntu.

FLIKARNA
  Main Building, Interface, Questions, Side Quests   Fyra chattar med Claude Code i mappen. Ge dem olika sorters uppdrag.
  To Do List                                         Listan. Klicka på en punkt för att se förklaringen och välja färg.
  Kontroll                                           Punkter att kolla i det du bygger. Du klickar Bra eller Fel.
  Codex                                              Ditt eget Codex-fönster (OpenAI) i samma mapp: skriv där som i en
                                                     chatt. Rutan överst visar vad det och Claudes Codex-hjälpare gör.
                                                     Logga in en gång med  codex login  i Ubuntu.

AGENTRUTORNA
  Överst i sidopanelen står Agenter totalt: alla chattar och hjälpare i alla projekt som arbetar just nu, hur många av dem
  som är Opus och Astra (Codex), och hur mycket av ChatGPT-kontots gräns för Codex som är använt.
  Under varje projekts namn finns en egen ruta med chattarna som arbetar där och vilka hjälpare var och en har.

TO DO LIST
  Varje projekt har sin egen lista.
  Färgerna   Vit: inte påbörjad.  Lila: görs vid nästa "do list".  Gul: en chatt jobbar på den.
             Blå: chatten är klar och väntar på att du kollar.  Grön: du har godkänt den (bara du sätter grönt).
  Tangenter  Pil upp och ner väljer, mellanslag eller Enter öppnar, pil vänster och höger byter färg, Esc stänger.
             Ctrl+Z ångrar. "Rensa klara" tar bort de gröna. Mushjulet skrollar.

SKRIV I EN CHATT
  info                     Visar den här texten. Kostar inga tokens.
  uppdatera                Hämtar den nyaste versionen av mallen och visar vad som är nytt. Statusraden säger till
                           (⬆ Ny version) när det finns en. Tar också nya versioner av dina tillval. Kostar inga tokens.
  tillval                  Visar vad du kan lägga till i mallen om du vill, och vad du redan har. Inget av det kommer med av
                           sig självt. Statusraden säger till när det finns något nytt. Kostar inga tokens.
  tillval <namn>           Lägger till det, till exempel  tillval prev .  tillval ta bort <namn>  tar bort det igen.
  to do <vad som ska göras>
                           Lägger det på To do-listan i stället för att skicka det till chatten. Flera saker i samma
                           meddelande blir flera punkter.
  do list                  Chatten gör alla punkter du har gjort lila på listan.
  gör punkt 3              Chatten gör punkt 3 på listan (vilket nummer som helst).
  nytt projekt <namn>      Startar ett nytt projekt i mappen ~/projekt/<namn>, i en egen space i herdr med alla flikar.
                           Byt mellan projekten i listan över spaces. Kostar inga tokens.
  öppna projekt <namn>     Öppnar ett projekt du redan har.  projekt  visar alla dina projekt.
  färg grön                Ger projektet chatten hör till en egen färg i herdr, så du ser var du är. Ett nytt projekt får
                           en av sig själv, de andra är blå.  färg  visar vilka som finns. Kostar inga tokens.
  spara chattar            Sparar alla chattar i ditt privata GitHub-repo claude-chattar, ett projekt per rad under
                           Releases. Det sker också av sig självt, högst var 20:e minut, när en chatt har svarat.
                           Logga in på GitHub en gång med  ! gh auth login  i en chatt. Kostar inga tokens.
  hämta chattar            Hämtar alla sparade chattar till den här datorn, till exempel en ny dator. Öppna dem med
                           /resume i projektets chattar.
  agent 2 <uppgift>        Uppgiften körs med 2 extra agenter. agent 0 betyder inga, agent rec låter chatten välja.
                           Utan kommandot väljer chatten själv och skriver först en rad som "Agenter: +1 – ...".
                           Medan agenter eller tester arbetar börjar chattens meddelande med en röd rad PÅGÅENDE.
                           När allt är färdigt och inget pågår börjar rapporten med en grön rad 100 % KLART.
  time                     Chatten uppskattar hur länge de andra chattarna som jobbar har kvar.
  pause                    Visar pausen: chattarna stannar när 95 % av sessionens tokens är använda.
  pause 90                 Flyttar gränsen till 90 % (vilket tal som helst). pause off stänger av, pause on sätter 95 igen.
  fortsätt                 I en chatt som pausats: den jobbar vidare till sessionen fylls på. Vad som helst du skriver
                           i en pausad chatt gör samma sak.

KONTROLL
  Varje gång en chatt ändrar något du kan se eller göra i det du bygger, lägger den upp en punkt per sak att kolla:
  var du klickar och vad du ska se. Du går igenom dem i fliken Kontroll.
  Färgerna   Vit: inte kollad.  Grön: du har sagt Bra.  Röd: du har sagt Fel, med vad som var fel.
             Gul: en chatt håller på att rätta det.  Blå: en chatt har rättat det du sa var fel, kolla igen.
  I fliken   Klicka på en grupp för att öppna den och på en punkt för att svara Bra, Fel eller Inte kollad. Fel ber dig
             skriva vad som var fel. Pilar och Enter fungerar också, Esc stänger, Ctrl+Z ångrar.
  Chattarna rättar de röda punkterna först, innan de bygger något nytt i samma del.
  kontroll genomgång       Skriv det i en chatt första gången: den går igenom hela systemet och lägger upp punkter för
                           allt som finns, grupperade efter systemets egna delar. Kan ta en stund i ett stort system.
  K3 är fel, <varför>      Du kan också svara i en chatt. Chatten markerar bara det du själv säger.

SKILLS
  Färdiga arbetssätt som följer med mallen. Två startar du själv, de andra använder chatten när de passar.
  /grill-me                Chatten frågar ut dig om en idé tills planen håller.
  /handoff                 Sammanfattar chatten så att en ny chatt kan ta över.
  Av sig själva            Dela upp ett system i delar, skriva en plan före ett större bygge, välja stil och färger,
                           granska en sidas design, dela arbete på flera agenter och skriva egna skills.

KNAPPARNA UNDER SKRIVRUTAN
  /compact                 Gör chattens historik kortare, så att den får plats och kostar mindre.
  low medium high xhigh max
                           Hur mycket Opus tänker, bara i den här chatten. Syns bara när chatten kör Opus.
  PreV                     Minimerar fönstret PreV eller tar fram det. Syns när du har tillvalet PreV 1.1.0 eller nyare.
  månad                    Fäller ut tokens och dollar för varje månad. Tryck igen för att stänga.

STATUSRADEN
  Rad 1   Modellen, mappen, git-grenen, Uppdrag och raderna som ändrats.
          Uppdrag är tiden chatten jobbat med det du senast skrev. Den stannar när chatten är färdig
          och står kvar tills du skriver något nytt.
  Rad 2   Kontext: chattens tokens mot 400k.  Månad: tokens och dollar den här månaden.
  Rad 3   Session (5 timmar) och Vecka: hur mycket av ditt Claude-abonnemang som är använt, och när det fylls på.
  Färgen går från grönt via gult till rött: Session och Vecka från 50 %, Kontext från 250k tokens (helt röd från 400k).
  Rad 4   Totalt: alla tokens sedan mallen installerades, i dollar och kylvatten.  Chatt: bara den här chatten.
          Dollarn är ett värde till API-listpris, inte vad abonnemanget kostar.

Mer finns i README.md i mallens mapp.`;

const isInfo = prompt => /^\s*info\s*[.!?]?\s*$/i.test(prompt);

function main() {
  let prompt = '';
  try { prompt = JSON.parse(fs.readFileSync(0, 'utf8')).prompt ?? ''; } catch { return; }
  if (isInfo(prompt)) process.stdout.write(JSON.stringify({ continue: false, stopReason: INFO }));
}

if (require.main === module) main();

module.exports = { INFO, isInfo };
