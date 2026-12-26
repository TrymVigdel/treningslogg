# Treningslogg

Nettapp for styrketrening på iPhone. Ren HTML, CSS og JavaScript. All data lagres bare på telefonen.

## Publisere på GitHub Pages

Gratis GitHub Pages krever et **offentlig** repository. Koden blir synlig for alle, men treningsdataene dine blir det ikke. De ligger bare på telefonen.

1. Logg inn på [github.com](https://github.com) (lag en konto hvis du ikke har en).
2. Trykk **+** øverst til høyre → **New repository**. Gi det navnet `treningslogg`, velg **Public**, og trykk **Create repository**.
3. Trykk **uploading an existing file** på siden som kommer opp.
4. Kjør `python verktoy/lag_publisering.py`, åpne mappen `publiser`, merk alt inni (Ctrl+A) og dra det inn i nettleseren. Mappestrukturen blir med.
5. Trykk **Commit changes**.
6. Gå til **Settings** → **Pages**. Under **Build and deployment** velger du **Deploy from a branch**, grenen **main** og mappen **/ (root)**. Trykk **Save**.
7. Vent et par minutter og last siden på nytt. Adressen blir `https://<brukernavnet-ditt>.github.io/treningslogg/`.

## Legge appen på Hjem-skjermen

1. Åpne adressen i **Safari** på iPhonen.
2. Trykk **Del**-knappen (firkant med pil opp).
3. Velg **Legg til på Hjem-skjerm**. Hvis du ser valget **Åpne som nettapp**, lar du det stå på.
4. Trykk **Legg til**.
5. Åpne appen fra Hjem-skjermen én gang mens du har nett. Etter det virker den uten.

Logg alltid i appen fra Hjem-skjermen, ikke i Safari. De to har hver sin lagring.

## Oppdatere appen

1. Gjør endringene.
2. Øk `VERSION` i `sw.js` og `APP_VERSION` i `js/app.js`. Uten det får telefonen ikke den nye versjonen.
3. Last opp de endrede filene til repositoryet.

Når appen åpnes med nett, henter den den nye versjonen og viser «Ny versjon er klar». Lagrede data røres ikke.

Flytter du appen til en ny adresse (nytt repository-navn eller eget domene), følger ikke dataene med. Eksporter først, og importer i den nye.

## Muskelnivå

Nivået (Nybegynner til Elite) regnes ut fra det beste settet ditt: beregnet maks (Epley, høyst 12 reps teller) delt på kroppsvekten. Muskelgruppen får nivået til den beste øvelsen i gruppen. Grensene ligger i `js/levels.js` og er omtrentlige anslag, ikke en offisiell standard. Endre dem gjerne. Egne øvelser og mage får ikke nivå.

## Mål

Løftemål (vekt × reps) og repsmål med kroppsvekt, med valgfri frist. Et mål er nådd når et fullført sett faktisk oppfyller det. Prosenten sammenligner beregnet maks med målet.

## Figuren

`img/figur.png` og `js/figure.js` er laget av figurbildet du la ved.

## Sikkerhetskopi

**Mer → Eksporter** åpner delingsmenyen. Velg **Arkiver i Filer**. **Mer → Importer** leser filen tilbake, og spør før den erstatter noe.

## For utvikling

    node --test tester/logikk.test.js    # beregninger, lagring og sikkerhetskopi
    python verktoy/server.py             # http://localhost:8765/treningslogg/
    python verktoy/lag_ikoner.py         # lag ikonene på nytt
