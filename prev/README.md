# PreV

Ett eget fönster som visar det chattarna i herdr gör: bilder, sidor, PDF, 3D, film, text och appar som körs på datorn.
Fönstret öppnas av sig självt när en chatt vill visa något, och det tar inte över tangentbordet. Har datorn en egen skärm (laptop) hamnar det där,
annars på huvudskärmen. Allt stannar på din dator.

- **Till vänster** ligger allt som visats, med en lista per space. Under varje titel står det vem som visade det, till exempel Codex.
- **Välj direkt:** när en chatt visar flera förslag klickar du på det du vill ha, skriver en kommentar om du vill och trycker på **Skicka**.
  Valet kommer som ett meddelande i chatten som frågade. Inget skickas förrän du trycker på Skicka.
- **Historik:** varje ändring blir en version. Du kan bläddra mellan dem och jämföra två.
- **Knappen PreV** under skrivrutan i en Claude-chatt minimerar fönstret när det syns och tar annars fram det.
- **Genvägen PreV** på skrivbordet öppnar fönstret när du själv vill titta.
- Tar du bort något ur listan försvinner bara PreV:s kopia, aldrig själva filen.
- PreV sparar de senaste 200 sakerna med högst 30 versioner var, sammanlagt högst 4 GB. Det äldsta städas bort.

För chattarna: kommandot `prev` (`prev --hjalp`), och skillen `prev`. Hur allt fungerar står i `docs/teknik.md`.
