# Tagwerk

Mein persönlicher Trainings-Begleiter als Web-App für iPhone und Android – Kraft mit Tracking, Laufen und Mobility, jeden Tag das, was dran ist. Bis Version 1.0 hieß die App „KB Tracker“; Repo, Adresse, Speicherschlüssel und der Name der Sync-Datei (`kb-tracker-sync.json`) bleiben bewusst gleich, damit installierte Apps, Daten und Sync weiterlaufen.

## Bereiche

- **Kraft** (mit Timer und Verlauf)
  - ★ Highlight-Plan (nur wenn ein Jahreshighlight ansteht, heißt wie das Rennen): alle wichtigen Laufmuskeln – einbeinige Kraft, Rudern, Wade, Soleus, Hip Drop (Gesäß seitlich), Schienbein, Rumpf und Hüftbeuger; kürzer dazu Swing-Finisher; Trail mit seitlichen Ausfallschritten und Einbeinstand, im Dunkeln Einbeinstand; Aufwärmen als Mobility komplett im Stehen (6 Min.), Cooldown Dehnen plus Mobility (8 Min.)
  - Ganzkörper (Zirkel), Tabata (komplett automatisch, mit Kettlebell, Band oder Körpergewicht), Läufer (Sätze mit Progression, eigener Waden-Block mit 3 Sätzen bis 25 Wdh.; keine Gesamtzeit, stattdessen Satzpause nach jedem eingetragenen Satz: Kraft 90 Sek., sonst 45 Sek., mit Ton und 3-2-1), Oberkörper (z. B. nach dem Longrun), Core (EMOM im Knien), Finisher (EMOM im Grätschsitz) und Stand-Core (EMOM im Stehen), alle drei fest mit Kettlebell, Miniband (Beine fürs Laufen, nur mit Miniband im Profil), Büro (Haltung & Rücken)
  - Geräte je Plan (z. B. Ganzkörper: Kettlebell + Körpergewicht, Tabata: Kettlebell, Läufer: Band), darunter „Du brauchst“ (Gewichte, Bänder, Matte …); Urlaub von–bis im Profil: nur Körpergewicht. Kettlebell, Bänder und Körpergewicht wählen – je Übung wird automatisch die wirksamste Variante aus der Auswahl genommen (Rangfolge mit Begründung in `data.js`, `BEST`; mit Kugel und Band gemischt: Band zuerst bei Holzhacker, Rudern, Trizeps, Bizepscurls im Oberkörper-Plan, Tabata-Rudern und im Highlight-Plan bei Rudern und Schienbeinheben – die Kugel bei Swing, Goblet, Split Squat, Wade und Halo). Ohne Auswahl gilt Körpergewicht. Die Auswahl wird gemerkt.
  - Gewicht je Übung (vorbelegt 12 kg) und Bandstärke unter „Übungen, Geräte & Gewichte“
  - Ton-Countdown und Sprachansagen (nächste Übung, Seitenwechsel, Rundenende), automatische Aufwärm-/Cooldown-Abläufe (Cooldown mit Mobility, überall 1 Min. tiefe Hocke), Zeitübungen, Swing-EMOM
  - Bestwerte vergleichen nur Einheiten mit gleichem Aufbau; nach dem Speichern Zusammenfassung mit neuem Bestwert
  - Progressionshinweise: Läufer-Plan bei allen Sätzen an der Obergrenze (nächste Stufe, Gewicht, Band; mit der schwersten eigenen Kugel: schwer im Gym oder eine schwerere Kugel), Tabata nach drei kompletten Einheiten (8 Runden, dann 60 Sek. Pause), Core nach drei kompletten Einheiten eine Runde mehr
  - Gefühlte Anstrengung (1–10) und Notiz je Einheit, nachträglich im Verlauf änderbar
- **Start („Heute“)**: erscheint bei jedem Öffnen (außer ein Training läuft), mit der unteren Leiste („Start“ markiert): offene Einträge, was heute dran ist (Kraft mit Start, Läufe aus dem Plan, Longrun anpassbar, Lauf-Einstieg; „Nicht geschafft“ schiebt Lauf oder Kraft auf den nächsten passenden Tag der Woche, sonst entfällt die Einheit; Mobility und Sauna fallen damit heute aus), die Woche (Kraft gegen Krafttage, km gegen Plan, Mobility, Jahresziel als Zeile), „Rennbereit?“ (je Rennen schaffen und Zielzeit, Erfolge je Strecke eingeklappt) und „Mehr“ als Zeile am Ende
- **Laufen** – eine Reiterzeile: Woche · Rennen (mit Bestzeiten) · Läufe · Wissen (Warm-up, Lauf-ABC, Tempo & Tipps)
  - Bestzeiten (unter Rennen, aufklappbar): Ergebnisse je Distanz (auch eigene km, aus Rennen übernehmbar; ab dem Tag nach einem Rennen fragt die Startseite nach der Zeit), neue Bestzeiten automatisch erkannt, Verlauf als Grafik, Prognose für andere Distanzen (Riegel)
  - Woche/Rennen: Rennen als AA (Jahreshighlight: nur eines je Jahr, A-Rennen in seinem Block plant die App wie B), A (Hauptziel), B (Zwischenziel: eigener Block, wenn Platz ist, sonst im A-Block mit kürzerer Woche davor und lockerer Woche danach) oder C (Trainingslauf) mit Datum, Distanz (5 km bis Marathon, eigene km), Straße oder Trail (mit Höhenmetern), hell oder im Dunkeln (realistische Zeit dann als Bereich: 100 Hm = 1 km, bis zu 10 % für den Untergrund, im Dunkeln auf dem Trail 10–20 %, auf der Straße bis zu 5 %; Rennplan auf dem Trail nach Puls; Trail-Ergebnisse als eigene Gruppe, nicht für die Tempos) und optional Zielzeit – oder als Wings for Life World Run mit Ziel in km (Zielzeit und Mindest-Pace aus dem Tempo des Catcher Cars, dazu wie weit die Form reicht) bzw. Pace Race mit Ziel-Level (Zeitlimit der Zielrunde, 1-km-Wiederholungen mit 60 Sek. Pause im Plan). Die A-Rennen werden nach Datum abgearbeitet: je ein Block aus Grundlage, Aufbau, spezifischer Phase und Tapering (im Schnitt 40–60 % weniger Umfang bei gleichem Tempo; in der Rennwoche zählt das Rennen zu den Wochen-km), danach Erholung und Basis bis zum nächsten Block. C-Rennen laufen ohne eigenen Block mit und ersetzen die Qualität (deutlich kürzer als das A-Rennen: Tempoeinheit) bzw. ab Halbmarathon den Longrun. Longrun und Wochen-km kommen aus dem Umfang (höchstens +10 % pro Woche, nach drei Aufbauwochen Entlastung – gezählt aus den eingetragenen Wochen: eine Woche mit höchstens 80 % der km der vier Wochen davor zählt als Entlastung; in der Entlastungswoche ca. 25 % weniger km, ein Drittel weniger Wiederholungen bei gleichem Tempo, Kraft je Übung 1 Satz weniger); Warnung, wenn A-Rennen zu dicht liegen oder das Longrun-Ziel nicht erreichbar ist. Harte Einheiten (Qualität, Testlauf, Rennen) haben in „Heute dran“ „▶ Warm-up“ (geführter Ablauf: Intervall, bei 200–400-m-Stücken Speed, bei Rennen der Renntag-Ablauf der Strecke), nach dem Eintragen „▶ Cooldown“. Ab Beginn des Taperings (C-Rennen: 7 Tage vorher) zeigt die Startseite einen Rennplan zum Eintragen in die Uhr: Abschnitte mit Tempo-Bereich (aus der aktuellen Form, ruhiger Start, Mitte gleicht aus, Schluss frei) und Pulsgrenze als Anteil der Herzfrequenzreserve; dazu Verpflegung aus Distanz und geplanter Zeit (Vortag mit Kohlenhydrat-Menge – g/kg mit höchstens 80 kg gerechnet –, Frühstück, unterwegs Gel-Kilometer: ab 75 Min. alle 25 Min., ab 150 Min. alle 20 Min., Koffein bei etwa 60 % der Zeit; kürzer: unterwegs nichts), Longruns ab 75 Min. mit „Verpflegung üben“ (Aufbau 10 Min. seltener als im Rennen, ab spezifisch wie im Rennen; Marathon schon in der Grundlage, 20 Min. seltener); C-Rennen im Tapering/in der Erholung locker in Zone 2. Dazu Renntempo-Rechner, Pacing, Tapering, Verpflegung und Checkliste für die Rennwoche
  - ⌚ Für die Uhr (iPhone, nicht Android): in „Heute dran“ bei Intervallen, Longrun und lockeren Läufen die Schritte für ein eigenes Training der Fitness-App (Aufwärmen/Cool-down offen, Wiederholungen mit Zeit oder Strecke, Tempo-Ziel ±5 s bei einem Wert, Stücke bis 60 s/200 m ohne Ziel, Erholung – ohne genannte Pause offen; Tempolauf am Stück mit Strecke und Tempo; Longrun mit schnellem Ende in zwei Schritten oder ohne Puls-Ziel; lockere Läufe mit Puls-Zone); die Anleitung dazu einmal unter Mehr → Apple Watch
  - Lauf-Einstieg für Laufanfänger (Profil → Trainingswoche → Laufniveau „Einsteiger“, oder die Frage unter Laufen → Woche): 9 Wochen mit je 3 Einheiten aus Laufen und Gehen bis 30 Minuten am Stück, geführt mit Ansagen (Bildschirm bleibt an), nach 3 Einheiten weiter oder Woche wiederholen; kein Testlauf, keine Tempos. Ist ein A-Rennen geplant, zeigt die App, ob nach dem Einstieg genug Zeit für den Rennblock bleibt. Danach geht es als Läufer mit dem Saisonplan weiter
  - Schlüssel-Longruns vor HM und Marathon: jeder zweite Longrun locker, dazwischen Wechsel-km, Sandwich und als letzter vor dem Tapering die Generalprobe – die km im Renntempo richten sich nach dem Longrun der Woche (Trainingsstand)
  - Testläufe (5 km alle 8 Wochen ohne Ergebnis) nur, wenn 5 km machbar sind: längster Lauf der letzten 30 Tage bzw. geplanter Longrun mindestens 5 km
  - Wissen: Warm-up und Cooldown für den Renntag (5 km bis Marathon) und fürs Training (Intervall, Speed, Longrun), Lauf-ABC, Renntempo-Rechner, Pacing, Tapering
  - Läufe: Eintragen oben (Datum, km, optional Zeit, Puls, Art; bei Intervall/Tempo je Intervall Strecke, Zeit und Max-Puls, vorbelegt aus dem Plan), die neuesten 5 Läufe (antippen = bearbeiten oder löschen, „Alle“ zeigt 30 Tage), „Fortschritt“ mit VO2max-Verlauf und Ø-Tempo/Max-Puls je Intervall-Aufbau (Vergleich mit der letzten gleichen Einheit nach dem Eintragen), CSV-Import mit Vorlage oder Wochensummen; nächster langer Lauf höchstens 10 % über dem längsten der letzten 30 Tage (Sprünge werden markiert), Zielbereich für die laufende Woche (Erhalt 0,8–1,0 × Schnitt der letzten 4 Wochen, Aufbau bis 1,3 ×), Verlauf über 8 Wochen; Rennergebnisse füllen Tage ohne Lauf (ab dem ersten eingetragenen Lauf); Läufe von der Startseite optional mit Zeit und Ø-Puls, ausgewertet gegen Zone 2 bzw. das lockere Tempo
  - „Geführt“: Ablauf Schritt für Schritt mit Countdown und Ansage; Strecken und Wiederholungen werden abgehakt
- **Profil**
  - Trainingswoche: Tage für Qualität, Longrun, Laufgruppe, Kraft und bis zu vier weitere Einheiten (lockerer Lauf, zweite Qualität, Anderes) – Plan und Kalender-Export nutzen sie, optional Schmerz-Check nach Läufen (am Morgen danach Schmerz nach dem Lauf und morgens, je 0–10: grün weiter, gelb Umfang halten, rot kein Tempo – angelehnt an das Schmerz-Monitoring-Modell); „Krank oder verletzt“ unten in „Heute dran“: krank nach der Hals-Regel (nur Schnupfen/Halskratzen: locker und kurz, kein Tempo, keine Sauna, Kraft leicht; Fieber, Gliederschmerzen, Husten, Magen-Darm: Pause, Läufe „krank – entfällt“), danach lockerer Wiedereinstieg (nach Fieber so viele Tage wie krank, 2–7; nach Erkältung halb so viele, 1–3) ohne Tempo, Longrun etwa zwei Drittel, Plan steigert nicht; verletzt an Bein/Fuß/Hüfte: Laufen und Beintraining pausieren, „Ausdauer ohne Laufen“ (Rad, Crosstrainer, Aquajogging), Kraft ohne Beine, Kriterien zum Wiederlaufen, danach 3–14 lockere Tage mit Schmerz-Check; verletzt an Schulter/Arm/Rücken: Laufen bleibt, Kraft mit Miniband, danach 1–7 Tage leichte Kraft; Hinweis bei harten Tagen hintereinander, bei mehr als 3 harten Einheiten pro Woche (Qualität, harte Kurse, Tabata, AMRAP), ohne Ruhetag, bei Beintraining zu Hause direkt neben einem Kurs und bei zwei Kursen hintereinander (einer hart); Kurse mit Namen wie Hyrox, Blaze, Cyclone oder HIIT sind gleich als „hart“ markiert (abwählbar), nach einem harten Kurs wird die Qualität am Folgetag locker und der Longrun „bewusst locker“; je Krafttag optional ein fester Kraft-Plan (sonst der zuletzt genutzte) oder „wechselnd“ (im Block des Jahreshighlights gezielt nach Phase – Grundlage aufbauen, Aufbau Läufer-Kraft zuerst, spezifisch halten, Tapering/Rennwoche ohne Beine –, sonst immer der Plan, der am längsten her ist – alle der Reihe nach, feste Pläne anderer Tage ausgenommen, vor und an Qualität, am Longrun-Tag und am Tag davor sowie direkt neben einem Kurs nur ohne schwere Beinarbeit); Kraft und Lauf dürfen am selben Tag liegen (Hinweis „danach“), feste Krafttage bekommen beim Nachholen keinen Lauf dazu
  - Herzfrequenz-Zonen: nach Karvonen aus maximaler und Ruhe-HF oder direkt von der Uhr; der Plan zeigt die bpm
  - Geräte & Gewichte: eigene Kettlebells und Bänder, Standardgewicht; der Kraft-Bereich wählt nur daraus
  - Körpermaße: Gewicht und Bauchumfang in einem Formular und Protokoll, Diagramm umschaltbar, Ø pro Woche (Gewicht, 4 Wochen), Erinnerung, CSV
  - Ton & Ansagen
- **Mobility** (ohne Tracking), in Reitern wie Laufen
  - Läufer: Nach dem Lauf, Hüfte, Sprunggelenk, Füße & Achillessehne
  - Alltag: Morgens, Nach dem Sitzen, Tiefe Hocke (in drei Stufen: mit Halt, mit Kugel, frei)
  - Übungen nach Körperbereich: Hüfte, Rücken, Schultern, Beine & Fuß
  - Recovery: Sauna eintragen (Datum, optional Gänge), Verlauf und Anleitung; feste Sauna-Tage (Profil → Trainingswoche) stehen in „Heute dran“ mit Hinweis passend zum Training (Rennen heute/morgen → lieber nicht, harter Lauf → erst laufen, morgen hart → mild)
  - Kurzprogramme mit geführtem Timer inkl. Seitenwechsel und Ansage
- **Mehr** (Zeile am Ende der Startseite): Neuigkeiten, Anleitung (inkl. Hinweise), Geräte-Sync, Datensicherung, Zurücksetzen
- **Im Handy-Browser** (iPhone/Android, nicht als App geöffnet) steht in jedem Bereich ganz oben der Hinweis „Als App installieren“ mit Link zur Anleitung – nicht wegklickbar, während eines Trainings ausgeblendet

## Neuigkeiten (Patch Notes)

`CHANGELOG` in `data.js`, neueste zuerst. Jeder Punkt ist `[Thema, Text, Art]` mit Art `'neu'` (Standard), `'ux'` (Usability) oder `'bug'`; das Fenster gruppiert danach unter „Neu“, „Usability“ und „Bugs“. Als Thema den betroffenen Bereich nehmen, nicht „Übersichtlicher“ oder „Behoben“; der älteste (letzte) Eintrag ist der Grundstand mit allen Funktionen. Neulinge sehen beim ersten Start die 3 neuesten Updates plus den Grundstand. Ein neuer Eintrag mit neuer `id` erscheint beim nächsten Start einmal als Fenster (abschaltbar unter **Mehr → Nach Updates anzeigen**) und steht danach unter **Mehr → Was ist neu?**. Bei jedem Update mit sichtbaren Änderungen: Eintrag oben ergänzen und in `sw.js` `VERSION` erhöhen.

## Versionsnummer

`APP_VERSION` in `data.js`, angezeigt unten unter **Mehr** (in der Testversion mit „Testversion“) und beim zugehörigen Neuigkeiten-Eintrag (`version`). Jeder Tag mit Veröffentlichung ist eine neue Nebenversion: 1.1, 1.2, 1.3 … Größere Umbauten (z. B. ein neues Datenformat) bekommen eine neue Hauptversion (2.0). Unabhängig davon steht in `sw.js` die Cache-Version, die bei jeder Änderung an den Dateien steigt.

## Testversion und Veröffentlichung

- **Seit 13.11.2026 direkt live:** Änderungen gehen ohne Wochen-Release direkt auf `main`; `.github/workflows/deploy.yml` veröffentlicht bei jedem Push auf `main`. Vorher lokal alle Tests (`npx playwright test`) und die Datenprüfung gegen die Live-Version (`node tools/upgrade-check.js --base origin/main --head HEAD`), nur als Fast-Forward, nie force-push.
- **Branch `dev`** wird auf demselben Stand mitgeführt (Testversion unter **…/Kettlebell-Trackrr/dev/**, Titel mit „Test“-Markierung), `hotfix` ebenso.
- **Getrennte Daten**: Beide Versionen liegen unter derselben Adresse. Die Testversion nutzt deshalb eigene Speicherschlüssel (`dev:` vorn, `KEY_NS` in `platform.js`), einen eigenen Cache (`dev-kbt-…` in `sw.js`), eine eigene Sync-Datei (`kb-tracker-test-sync.json`) und ein eigenes Manifest (`manifest-test.webmanifest`). Sie kann die Daten der echten App nicht verändern.
- GitHub → Settings → Pages: Quelle „GitHub Actions“.

## Sprache (Deutsch / Englisch)

Automatisch nach Gerätesprache: Deutsch bei deutscher Gerätesprache (`de`, `de-AT`, `de-CH` …), sonst Englisch. Unter **Mehr → Sprache** lässt sich Deutsch oder Englisch fest einstellen (je Gerät, wird nicht synchronisiert; „Einstellungen zurücksetzen“ stellt wieder auf Automatisch).

So ist es gebaut (`i18n.js`):

- Die Daten bleiben intern deutsch. Übungsnamen sind Schlüssel (Anleitungen, Skizzen, gespeicherte Einträge), Angaben wie „45 Sek. je Seite“ werden für Timer und Seitenwechsel ausgewertet. Übersetzt wird nur, was angezeigt oder angesagt wird.
- `T('deutsch', 'english')` für Texte im Code, `tr(text)` für Inhalte aus `data.js` (Wörterbuch `EN_TEXT` in `lang-en.js`), Kurzangaben wie „10 je Seite“ regelbasiert.
- `localizeContent()` übersetzt reine Anzeige-Texte in `data.js` beim Start, `localizeHtml()` die festen Texte in `index.html` (Wörterbuch `EN_HTML`).
- Pflege: Neue oder geänderte deutsche Texte brauchen einen Eintrag in `lang-en.js` (Schlüssel = deutscher Text, exakt). Fehlt einer, bleibt der Text deutsch und landet in `i18nMissing`; der Test `tests/englisch.spec.js` schlägt dann fehl.

## Zurücksetzen

Unter **Mehr → Daten & Datenschutz**:
- **Einstellungen zurücksetzen**: Profil, Übungs-Varianten und Gewichte, Stufen, „Entfällt“, Ton und Ansichten auf Ausgangszustand; alle Daten bleiben.
- **Werkseinstellung**: löscht alle Daten auf diesem Gerät (Backup-Angebot, Bestätigung mit „LÖSCHEN“). Auch der Sync-Stand des Geräts wird zurückgesetzt, damit keine Löschung auf andere Geräte übertragen wird; die Sync-Datei in der Cloud bleibt unberührt.

## Mehrere Geräte (Sync-Datei)

Unter **Mehr → Geräte-Sync** schreibt **Sync speichern** den kompletten Stand in `kb-tracker-sync.json`, **Sync laden** gleicht ihn ab. Die Datei liegt in einem Cloud-Ordner, den alle Geräte sehen (iCloud Drive, Google Drive, OneDrive, Dropbox) – die App selbst verbindet sich mit keinem Server.

- Abgleich je Eintrag mit Änderungszeitpunkt und Löschmarken: neu, geändert und gelöscht kommen an, der neuere Stand gewinnt. Vorhandene Daten zählen beim ersten Sync als „alt“ (Zeitstempel 0), damit sie fremde Änderungen nicht überstimmen.
- Abgeglichen: Trainings, Läufe, Wochensummen, Rennen, Gewicht, Bauchumfang, Übungs-Einstellungen, Stufen, Profil, „Entfällt“. Die Geräte je Plan gehören zu den Übungs-Einstellungen; je Gerät bleiben Ton und Stimme.
- Chrome/Edge am Mac/PC: **Sync-Datei festlegen** merkt sich die Datei (File System Access API, Handle in IndexedDB); Speichern gleicht vorher mit der Datei ab.
- iPhone/iPad: Speichern über „Teilen“ → In Dateien sichern → Ersetzen, Laden über die Dateiauswahl. Web-Apps können dort keinen Pfad selbst öffnen; der Speicherort lässt sich als Erinnerung je Gerät eintragen.


Jede Übung hat eine Anleitung mit Skizze (Start → Bewegung).

## Design

Orientiert sich an Apples Gestaltungsrichtlinien: große Titel, gruppierte Listen, Tab-Leiste, Fortschrittsring. Hell- und Dunkelmodus folgen automatisch der Systemeinstellung. Auf Android werden Navigationsleiste, Schalter und Bedienelemente an das Material-Erscheinungsbild angepasst (`platform.js`).

## Datenschutz: alles bleibt lokal

- Trainings, Messungen und Einstellungen liegen ausschließlich im Speicher des Geräts (`localStorage`).
- Eine **Content-Security-Policy** verbietet der App jede Verbindung zu anderen Servern (`connect-src 'self'`) und lädt nur eigene Dateien. Es gibt keine Analyse, keine externen Schriften oder Skripte.
- Daten verlassen das Gerät nur, wenn du selbst **„In Datei sichern“** wählst: auf dem iPhone über „Teilen → In Dateien sichern“, auf anderen Geräten über einen Dateidialog oder als Download.
- Sprachansagen nutzen nur Stimmen, die auf dem Gerät laufen (`localService`). Online-Stimmen, z. B. in Chrome am Desktop, werden bewusst nicht verwendet, weil sie den Text an fremde Server schicken würden. Ohne deutsche Gerätestimme gibt es nur Tonsignale.
- Hinweis: Alle GitHub-Pages-Projekte unter `calibarn.github.io` teilen sich denselben Browser-Speicherbereich.

## Einrichtung

1. Repository → **Settings → Pages** → Quelle **„GitHub Actions“** (veröffentlicht wird über `.github/workflows/deploy.yml`: main als Live-Version, dev unter `/dev/`).
2. Nach ein bis zwei Minuten `https://calibarn.github.io/Kettlebell-Trackrr/` öffnen.
3. **iPhone:** in Safari „Teilen“ → „Zum Home-Bildschirm“. **Android:** in Chrome Menü → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.
4. Danach nur noch über das App-Symbol öffnen. Browser und installierte App haben getrennte Speicher; die installierte App ist zuverlässiger vor dem automatischen Löschen geschützt.

### Daten aus einer alten Version übernehmen

Alte Version öffnen → „Backup exportieren“, in der neuen App unter **Mehr → Aus Datei wiederherstellen** einlesen. Doppelte Einträge werden übersprungen. Auf derselben Adresse übernimmt die neue Version vorhandene Daten automatisch.

## Updates und deine Daten

Updates ersetzen nur die App-Dateien (HTML, CSS, JavaScript). Die Daten liegen getrennt im Speicher des Geräts und bleiben erhalten. Zusätzlich gilt:

- Einträge, die eine App-Version nicht kennt (z. B. aus einer neueren Version), werden nie verworfen, sondern unverändert mitgespeichert.
- Unlesbare Daten werden vor dem Überschreiben unter einem eigenen Schlüssel aufbewahrt, die App weist darauf hin.
- Bei einer Änderung des Datenformats (`SCHEMA` in `app.js`) legt die App vorher automatisch eine Sicherung an; sie ist unter **Mehr → Sicherung vor dem letzten Update** als Datei abrufbar.

Daten gehen nur verloren, wenn die Adresse (Domain) wechselt, das App-Symbol vom Home-Bildschirm gelöscht wird oder die Website-Daten im Browser gelöscht werden. Dagegen hilft nur eine Sicherung in eine Datei.

## Aktualisieren

Bei Änderungen an Dateien in `sw.js` die Konstante `VERSION` erhöhen (z. B. `kbt-v21`). Online lädt die App immer die neueste Version, offline den Cache.

## Ton auf dem iPhone

Safari spielt Web-Töne normalerweise nicht, wenn der Stummschalter an ist. Unter **Profil → Ton trotz Stummschalter** stellt die App die Audio-Sitzung auf „playback“ (Audio Session API; die Option erscheint nur, wenn das iPhone sie unterstützt). Nachteil: Laufende Musik kann dabei pausieren. Bei gesperrtem Bildschirm pausiert iOS Web-Apps grundsätzlich; die App hält den Bildschirm deshalb während des Trainings an.

## Tests

### Englische Texte

Alle englischen Texte stehen in `lang-en.js` (Schlüssel = deutscher Originaltext). Neue oder geänderte Texte: eine JSON-Datei `{ "text": { "Deutsch": "English" }, "html": { … }, "remove": [ … ] }` anlegen und `node tools/i18n.js set datei.json` aufrufen – `text` für Texte aus `data.js`/`app.js`, `html` für Texte aus `index.html`. Was noch fehlt, melden die Englisch-Tests (`tests/englisch.spec.js`). Texte direkt im Code mit `T('Deutsch', 'English')` brauchen keinen Eintrag.

Automatische Tests mit Playwright (Chromium) prüfen Zirkel, Tabata, Core-EMOM, Sätze, Geräte-Auswahl, Ansagen, geführte Routinen, Import/Export, Update-Sicherheit, Saisonplan und Rennen, Profil, Content-Security-Policy und dass jede Übung Anleitung und Skizze hat. Sie laufen bei jedem Push über GitHub Actions (`.github/workflows/test.yml`). Auf dev, hotfix und in Pull Requests läuft zusätzlich die Datenprüfung (`tools/upgrade-check.js`, Live → Test, Sicherungen, Sync); die Testversion wird nur veröffentlicht, wenn beides grün ist. Der Bericht liegt als Artefakt „upgrade-bericht“ am Lauf. Nicht abgedeckt sind Safari/WebKit und echtes Teilen/Herunterladen auf iPhone und Android – das bleibt ein Handtest vor dem Release.

**Datenprüfung vor dem Release:** `node tools/upgrade-check.js [--base origin/main] [--head origin/dev] [--report bericht.md]` legt mit der Live-Version echte Daten an und prüft vier Wege: Update an Ort und Stelle (neue Version liest den Speicher der alten), Sicherung Live → Testversion, Sicherung Testversion → Testversion und Sync-Datei Live → Testversion. Exit-Code 0 = nichts verloren oder verändert.

Lokal (Node 22 und Python 3 nötig):

```
npm ci
npx playwright install chromium
npm test
```

Die App selbst braucht kein Node – `package.json` dient nur den Tests.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `index.html` | Seitenstruktur, Content-Security-Policy |
| `platform.js` | Erkennt iOS/Android für die passende Darstellung |
| `i18n.js`, `lang-en.js` | Sprache: Auswahl, Übersetzungshelfer, englisches Wörterbuch |
| `styles.css` | Gestaltung (hell/dunkel, iOS/Android) |
| `data.js` | Pläne, Übungsvarianten, Lauf-, Saisonplan- und Mobility-Inhalte, Anleitungstexte |
| `figures.js` | Bewegungsskizzen |
| `app.js` | Timer, Ansagen, Erfassung, Verlauf, Fortschritt, Wochenübersicht, Saisonplan, geführte Routinen, Datensicherung, Navigation |
| `sw.js`, `manifest.webmanifest`, Icons | Offline-Betrieb und Installation |
| `tests/`, `playwright.config.js`, `package.json` | Automatische Tests (nicht Teil der App) |
