# Bridge Pointregnskab

Et værktøj til pointregnskab i bridge – hostet som en statisk side (GitHub Pages).

## Projektstruktur

- `index.html` – appens HTML-skal (markup).
- `styles.css` – al CSS.
- `js/main.js` – indgangspunkt; samler modulerne og starter appen.
- `js/ui.js` – rendering og event-håndtering.
- `js/state.js` – tilstand (single source of truth) og domæneberegninger.
- `js/storage.js` – lokal lagring (IndexedDB + localStorage).
- `js/firebase.js` – valgfri Google-login og skysynkronisering.
- `js/xlsx.js` – Excel-eksport (.xlsx) og JSON-sikkerhedskopi.
- `js/utils.js` – små hjælpefunktioner.

## Funktioner

- Par & spillere (opret, rediger, slet)
- Turneringer, der samler spillesessioner og par (f.eks. en hel sæson med 12 månedlige spillesessioner)
- Spillesessioner med runder og automatiske totaler
- Slettede par bevares i de spillesessioner, de har deltaget i
- Samlet overblik med live-opdatering (pr. turnering)
- Eksport til ægte `.xlsx` (SpreadsheetML i ZIP, uden eksterne biblioteker)
- Automatisk lokal lagring (IndexedDB) + valgfri Google-login/skysynkronisering (Firebase)
- Sikkerhedskopi og gendannelse via `.json`

## Kør lokalt

Appen bruger ES-moduler, så den skal køre over http(s). Start f.eks.:

```
python3 -m http.server
```

og åbn http://localhost:8000.

## GitHub Pages

Aktivér Pages fra `main`-grenen (rodmappe). Siden bliver tilgængelig på:

```
https://<brugernavn>.github.io/bridge/
```

## Google-login (valgfrit)

For at aktivere skysynkronisering skal du udfylde `FIREBASE_CONFIG` i `js/firebase.js` og i Firebase-konsollen:

1. Aktivér **Authentication → Google**.
2. Opret **Firestore Database**.
3. Sæt sikkerhedsreglen, så hver bruger kun kan læse/skrive sit eget dokument.
4. Tilføj GitHub Pages-domænet under **Authentication → Authorized domains**.
