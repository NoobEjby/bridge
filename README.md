# Bridge Pointregnskab

Et komplet, selvstændigt værktøj til pointregnskab i bridge – pakket i én HTML-fil (`bridge-pointregnskab.html`).

## Funktioner

- **Par & spillere** – opret, rediger og slet par.
- **Spillesessioner** – runder med løbende totaler, tilføj/slet runder.
- **Samlet overblik** – alle sessioner med live-opdaterede totaler.
- **Excel-eksport** – ægte `.xlsx` (SpreadsheetML pakket i ZIP med CRC32), uden eksterne biblioteker.
- **Automatisk lagring** – IndexedDB (med localStorage som fallback).
- **Valgfri Google-login** – skysynkronisering via Firebase (Firestore).
- **Sikkerhedskopi** – eksport/import af hele databasen som `.json`.

## Brug

Åbn `bridge-pointregnskab.html` direkte i en browser, eller host den på GitHub Pages.

## GitHub Pages

Aktivér Pages fra `main`-grenen (rodmappe). `index.html` videresender automatisk til appen, så siden kan åbnes på:

```
https://<brugernavn>.github.io/bridge/
```

## Google-login (valgfrit)

For at aktivere skysynkronisering skal du udfylde `FIREBASE_CONFIG` i `bridge-pointregnskab.html` og i Firebase-konsollen:

1. Aktivér **Authentication → Google**.
2. Opret **Firestore Database**.
3. Sæt sikkerhedsreglen, så hver bruger kun kan læse/skrive sit eget dokument.
4. Tilføj GitHub Pages-domænet under **Authentication → Authorized domains**.
