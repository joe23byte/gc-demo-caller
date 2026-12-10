# GC Demo Caller – Schritt-für-Schritt-Anleitung

Mit dem **GC Demo Caller** rufst du als „Kunde“ aus dem Browser echt in deine Genesys-Cloud-Demo an – über WebRTC, ohne Tischtelefon oder Handy. Im zweiten Browser-Tab nimmst du denselben Anruf als **Agent** entgegen. So spielst du beide Rollen einer Kundeninteraktion allein und live vor.

**App:** <https://gc-demo-caller.vercel.app>

![Überblick: links der Demo Caller, rechts der Genesys Cloud Agent Desktop](bilder/01-ueberblick.png)

> **So liest du die Bilder:** Links ist immer der Demo Caller (echte App), rechts Genesys Cloud. Die Genesys-Cloud-Ansichten sind **Beispiele** und sehen in deiner Org je nach Version und Konfiguration anders aus. Rote Ziffern (①, ②, …) markieren die Stellen, auf die sich der Text bezieht; Buchstaben (Ⓐ, Ⓑ) die Stellen in Genesys Cloud.

---

## Inhalt

- [Das Prinzip in 30 Sekunden](#das-prinzip-in-30-sekunden)
- [Voraussetzungen](#voraussetzungen)
- [Teil A – Einmalige Einrichtung](#teil-a--einmalige-einrichtung) (Schritt 1–7)
- [Teil B – Demo durchführen](#teil-b--demo-durchführen) (Schritt 8–13)
- [Beispiel: 3-Minuten-Demo](#beispiel-3-minuten-demo)
- [Hilfe und Fehlerbehebung](#hilfe-und-fehlerbehebung)

---

## Das Prinzip in 30 Sekunden

| | Caller-Organisation | Demo-/Kunden-Organisation (Agent-Org) |
| --- | --- | --- |
| Wer? | Du als **Kunde** im Demo Caller | Du als **Agent** im Agent Desktop |
| Wo? | Linke Bildschirmhälfte | Rechte Bildschirmhälfte |
| Was passiert? | Die App wählt per WebRTC die Service-Nummer der Demo-Org | Der Anruf läuft durch IVR, Bot und Queue und klingelt beim Agenten |
| Optional | – | Die App schaltet das **Agent-Mikrofon** automatisch stumm, solange du den Kunden sprichst |

Die Caller-Organisation ist eine **eigene, dedizierte Org** nur für ausgehende Demo-Anrufe. Die Agent-Org ist deine normale Demo-Org.

---

## Voraussetzungen

| Was | Wo | Hinweis |
| --- | --- | --- |
| OAuth-Client (Code Authorization / PKCE) | Caller-Org | Redirect URI und Scopes stehen in der App unter ⓘ **Hilfe** zum Kopieren |
| Benutzer mit **WebRTC-Telefon** | Caller-Org | Berechtigung „Conversation › Call › Add“, Telefonie-Lizenz |
| Outbound Route zu einem Trunk | Caller-Org | Muss die Zielnummer (z. B. National) abdecken |
| Zweiter OAuth-Client *(optional)* | Agent-Org | Nur für die automatische Agent-Stummschaltung, Scopes `conversations organization:readonly user-basic-info` |
| Browser | – | Aktueller Chrome oder Edge, Headset empfohlen |

> Die Einrichtung der Caller-Org (OAuth-Client, WebRTC-Telefon, Outbound Route) macht in der Regel einmalig ein Admin. Details stehen in der [README des Projekts](https://github.com/joe23byte/gc-demo-caller#genesys-cloud-einrichten-caller-org).

---

## Teil A – Einmalige Einrichtung

### Schritt 1: Browser vorbereiten – Demo Caller links, Genesys Cloud rechts

1. Öffne <https://gc-demo-caller.vercel.app> in einem Tab.
2. Öffne Genesys Cloud (Agent-Org) in einem zweiten Tab, z. B. `https://apps.mypurecloud.de`.
3. Lege beide nebeneinander:
   - **Geteilte Ansicht im Browser:** Rechtsklick auf den Genesys-Cloud-Tab und den Tab zur geteilten Ansicht hinzufügen (Bezeichnung je nach Chrome- bzw. Edge-Version), dann die Trennlinie so ziehen, dass der Demo Caller etwa 400 px breit ist.
   - **Oder zwei Fenster:** In der App unter **Einstellungen → Darstellung → Als schmales Fenster öffnen**. Das öffnet ein 390 px schmales Fenster, das du links neben das Genesys-Cloud-Fenster schiebst.

> **Tipp:** Wenn du den automatischen Rollenwechsel nutzen willst (Schritt 6), nimm **zwei getrennte Fenster**. Der Wechsel reagiert darauf, welches Browserfenster den Fokus hat. In der geteilten Ansicht hängt das vom Browser ab, dort schaltest du die Rolle sicherheitshalber per Hand um.

### Schritt 2: OAuth-Client in Genesys Cloud anlegen und Profil eintragen

![Profil anlegen (links) und OAuth-Client in Genesys Cloud (rechts)](bilder/02-oauth-client-und-profil.png)

**Rechts in Genesys Cloud (Caller-Org)** unter **Admin → Integrationen → OAuth → Hinzufügen**:

- Ⓐ Grant-Typ **Code Authorization** wählen (die App nutzt damit PKCE, ein Client Secret wird nicht gebraucht).
- Ⓑ Bei **Autorisierte Redirect-URIs** genau `https://gc-demo-caller.vercel.app/oauth/callback` eintragen.
- Scopes: `authorization conversations notifications organization:readonly stations:readonly user-basic-info users`
- Speichern und die **Client ID** kopieren.

**Links im Demo Caller**, Tab **Profile**:

1. ① **Region** der Caller-Org wählen, z. B. *EMEA (Frankfurt)* für `mypurecloud.de`.
2. ② **Client ID** einfügen.
3. ③ Mit dem Kopier-Symbol bekommst du die **Redirect URI**. Sie muss exakt so im OAuth-Client stehen (siehe Ⓑ).
4. ④ **Bei Genesys Cloud anmelden** – es öffnet sich ein Pop-up mit dem Genesys-Login. Mit dem **Caller-Benutzer** anmelden.

**Beispielwerte:**

| Feld | Beispiel |
| --- | --- |
| Profilname | `Demo DACH` |
| Region | EMEA (Frankfurt) – `mypurecloud.de` |
| Client ID | `7c1e9b52-3f4a-4d8e-9a61-2b5f0c8d4e17` *(Beispiel, deine ID sieht anders aus)* |
| Org-ID | leer lassen (optional, prüft, dass du in der richtigen Org landest) |

> Du arbeitest für mehrere Kunden oder Regionen? Unter **Profile → Verbindungsprofil** kannst du weitere Profile anlegen oder duplizieren und oben zwischen ihnen umschalten.

### Schritt 3: Anmeldung und WebRTC-Telefon prüfen

![Angemeldet: Profil und WebRTC-Telefon verbunden](bilder/03-angemeldet.png)

Nach dem Login:

1. ① Oben links wird der Status grün und zeigt den Profilnamen. Damit ist die App bereit zum Telefonieren.
2. ② Der angemeldete Benutzer mit Org, Region und Ablaufzeit des Tokens.
3. ③ Unter **WebRTC-Telefon** steht das zugeordnete Telefon, die Verbindung ist **Verbunden**.

Ist kein Telefon zugeordnet, zeigt die App die WebRTC-Telefone des Benutzers an. Tippe beim passenden Telefon auf **Verwenden**.

> Den Caller-Benutzer **nicht gleichzeitig** in der Genesys-Cloud-Oberfläche verwenden. Sonst nimmt womöglich diese die WebRTC-Sitzung an statt der App.

### Schritt 4 (optional): Agent-Organisation koppeln – Agent-Mikrofon automatisch stummschalten

![Agent-Organisation gekoppelt](bilder/04-agent-organisation.png)

Wenn du mit **einem Headset** beide Rollen sprichst, hört das Agent-Mikrofon deine Kundenstimme mit – du hörst dich doppelt. Die App kann das Agent-Mikrofon deshalb über die Genesys-Cloud-API stummschalten.

1. ① **Profile → Agent-Organisation → Agent-Mikrofon steuern** einschalten, Region und Client ID des OAuth-Clients der **Agent-Org** eintragen und anmelden.
2. ② Der Status zeigt **Bereit · wartet auf Interaktion**. Während eines Demo-Anrufs wechselt er auf **Gekoppelt · Mikrofon stumm/aktiv**.
3. ③ Wichtig: Mit **demselben Agenten** anmelden, der rechts im Agent Desktop den Anruf annimmt.

### Schritt 5: Ausgehende Nummern hinterlegen (welche Nummer sieht der Agent?)

![Ausgehende Nummern in den Einstellungen und Auswahl „Telefon von …“](bilder/05-ausgehende-nummern.png)

Standardmäßig ruft die App mit der Nummer an, die der Trunk der Caller-Org vorgibt. Für eine Demo ist es oft schöner, wenn ein **bekannter Kunde** anruft – z. B. damit der Agent Desktop den Kunden erkennt.

1. **Einstellungen → Ausgehende Nummern**: ③ **Neue Nummer** im Format `+49…` und einen **Namen** eingeben, dann **Nummer hinzufügen**.
2. ② Den angezeigten Namen kannst du jederzeit direkt in der Liste ändern.
3. ① Oben in der App steht jetzt **„Telefon von Toni Bauer“**. Ein Klick darauf öffnet die Auswahl, mit welcher Nummer du anrufst – oder „Standardnummer der Organisation“.

**Beispiele:**

| Nummer | Angezeigter Name | Wofür |
| --- | --- | --- |
| `+49 69 1234 5678` | Toni Bauer | Bekannter Kunde, wird im CRM bzw. per Data Action erkannt |
| `+49 69 1234 5600` | Hotline Demo GmbH | Geschäftskunde, z. B. für VIP-Routing |

> Die Nummern gelten **für alle Profile**. Ob sie beim Empfänger wirklich erscheinen, entscheiden Trunk und Carrier – zuverlässig klappt das meist nur mit Nummern, die der Caller-Org gehören.

### Schritt 6: Rollenwechsel einstellen und Echo vermeiden

![Rollenwechsel und Echo-Tipp in den Einstellungen](bilder/06-rollenwechsel.png)

Die App kennt zwei Rollen:

| Rolle | Kunden-Mikrofon (Demo Caller) | Ton im Demo Caller | Agent-Mikrofon (falls gekoppelt) |
| --- | --- | --- | --- |
| **Kunde** (Customer Mode) | an | an | stumm |
| **Agent** (Agent Mode) | stumm | stumm | an |

1. ① **Automatisch per Fensterfokus**: Klickst du in den Demo Caller, bist du Kunde. Klickst du in Genesys Cloud, bist du Agent. Ohne diese Option schaltest du im Gespräch per Hand um (Schritt 10/11).
2. ② **Tipp gegen Echo:** Der Agent Desktop spielt deine Kundenstimme ebenfalls ab. Schalte deshalb den **Genesys-Cloud-Tab stumm** (Rechtsklick auf den Tab → „Website stummschalten“). Dir fehlt dadurch nichts: Der Kunde bist du selbst, und Bot und IVR hörst du im Demo Caller. Stumm sind nur die Töne des Agent Desktops, z. B. das Klingeln – den eingehenden Anruf siehst du trotzdem.

### Schritt 7: Favoriten für die Demo-Nummern anlegen

![Favoriten](bilder/07-favoriten.png)

1. ① Tab **Favoriten → +**: Name, Nummer, Beschreibung und ein Emoji oder Kürzel eingeben.
2. ② Ein Tipp auf einen Favoriten **ruft sofort an**. Über ⓘ bearbeitest du den Eintrag; mit **Bearbeiten** sortierst oder löschst du.

**Beispiele:**

| Name | Nummer | Beschreibung |
| --- | --- | --- |
| 🏦 Bank Service | `+49 30 123456` | IVR mit Bot, Queue Premium |
| Stadtwerke | `+49 89 765432` | Störungshotline |
| 🛡️ Versicherung | `+49 40 555777` | Schadenmeldung |

> Favoriten, Profile, Nummern und Audiodateien werden **nur lokal in deinem Browser** gespeichert – nichts landet auf einem Server.

---

## Teil B – Demo durchführen

Vorher kurz prüfen: Status oben links ist **grün**, rechts ist der Agent **Auf Warteschlange**, das Headset ist ausgewählt (Tastenfeld → **Audio**).

### Schritt 8: Nummer wählen

![Nummer wählen](bilder/08-nummer-waehlen.png)

1. ① Oben prüfen, **mit welcher Nummer** du anrufst („Telefon von …“).
2. ② Nummer im Format `+49…` eintippen oder mit **Einfügen** aus der Zwischenablage übernehmen. Ist die Nummer ein Favorit, erscheint der Name darüber. Eingaben wie `0049…` oder `tel:` werden automatisch umgewandelt.
3. ③ Auf den **grünen Hörer** tippen – oder direkt einen Favoriten antippen.

### Schritt 9: Der Anruf klingelt beim Agenten

![Anruf klingelt im Agent Desktop](bilder/09-anruf-klingelt.png)

1. ① Der Demo Caller zeigt das Ziel und darunter, mit welcher Nummer du anrufst („von Toni Bauer“).
2. ② Rechts erscheint der Anruf im Agent Desktop – nach IVR, Bot und Queue, genau wie bei einem echten Kunden. Dort auf **Annehmen** klicken.

### Schritt 10: Als Kunde sprechen (Customer Mode)

![Customer Mode: Kunde spricht, Agent-Mikrofon stumm](bilder/10-customer-mode.png)

1. ① Die Rolle steht auf **Kunde**. Darunter zeigt die App, ob das Agent-Mikrofon stumm ist.
2. ② Im Agent Desktop ist das Mikrofon des Agenten **stumm geschaltet**. Das hat die App automatisch erledigt, wenn die Agent-Org gekoppelt ist (Schritt 4).

Jetzt sprichst du als Kunde: „Hallo, ich wollte nach dem Status meiner Bestellung fragen …“

### Schritt 11: Als Agent antworten (Agent Mode)

![Agent Mode: Agent spricht, Kunde stumm](bilder/11-agent-mode.png)

1. ① Auf **Agent** tippen – oder bei automatischem Rollenwechsel einfach in das Genesys-Cloud-Fenster klicken.
2. ② Das Agent-Mikrofon ist wieder **aktiv**, das Kunden-Mikrofon im Demo Caller ist stumm und der Ton des Demo Callers ebenfalls.

So wechselst du im Gespräch beliebig oft zwischen den Rollen. Mit **Auto-Rolle** schaltest du den automatischen Wechsel direkt im Gespräch ein oder aus.

### Schritt 12: Audio einspielen (optional)

![Audio einspielen](bilder/12-audio-einspielen.png)

Statt selbst zu sprechen, kannst du vorbereitete Aufnahmen abspielen, z. B. eine Kundenstimme mit Akzent oder Hintergrundlärm.

1. Im Gespräch auf **Einspielen** tippen und mit **MP3 / WAV importieren** Dateien hinzufügen.
2. ① Mit ▶ abspielen. Die Aufnahme geht direkt in den Anruf.
   - **Mikrofon mischen:** Dein Mikrofon bleibt währenddessen offen.
   - **Lokal mithören:** Du hörst die Aufnahme selbst mit.
   - Mit dem Pin-Symbol legst du eine Aufnahme in den **Schnellzugriff**.

**Beispiel-Clips:** „Begrüßung Kunde“, „Kunde verärgert“, „Bestellnummer 4711 nennen“.

### Schritt 13: Auflegen, Verlauf und Nachbearbeitung

![Verlauf im Demo Caller und Nachbearbeitung im Agent Desktop](bilder/13-verlauf-und-nachbearbeitung.png)

1. Mit dem **roten Hörer** im Demo Caller auflegen oder rechts im Agent Desktop **Trennen**.
2. ① Unter **Telefon → Verlauf** steht der Anruf mit Dauer und Profil. Ein Tipp ruft erneut an.
3. ② Rechts schließt der Agent die **Nachbearbeitung** mit einem Abschlusscode ab.

Nach dem Gespräch gibt die App das Agent-Mikrofon automatisch wieder frei.

---

## Beispiel: 3-Minuten-Demo

Ein möglicher Ablauf – was rechts passiert, hängt davon ab, was in deiner Demo-Org konfiguriert ist.

| Zeit | Du tust | Links (Demo Caller) | Rechts (Genesys Cloud) |
| --- | --- | --- | --- |
| 0:00 | Favorit „🏦 Bank Service“ antippen | Anruf als „Toni Bauer“ | – |
| 0:10 | Bot-Dialog als Kunde führen | Rolle **Kunde** | Bot erkennt das Anliegen, Kunde wird erkannt |
| 0:45 | Weiterleitung abwarten | – | Anruf klingelt, **Annehmen** |
| 0:50 | In Genesys Cloud klicken | Rolle wechselt auf **Agent** | Agent begrüßt den Kunden, Kundendaten sind sichtbar |
| 1:10 | In den Demo Caller klicken | Rolle **Kunde**, Clip „Kunde verärgert“ einspielen | Agent-Mikrofon stumm, Stimmungsanalyse und Agent Assist reagieren |
| 2:30 | Auflegen | Verlauf | Nachbearbeitung mit Zusammenfassung |

---

## Hilfe und Fehlerbehebung

![Integrierte Hilfe](bilder/14-hilfe.png)

Oben rechts über ⓘ öffnest du die **integrierte Hilfe**. Dort stehen alle Konfigurationswerte (Redirect URI, Scopes) zum Kopieren sowie Anleitungen zu OAuth-Client, WebRTC-Telefon, Outbound und Agent-Org.

| Problem | Lösung |
| --- | --- |
| Status bleibt grau „Nicht angemeldet“ | Unter **Profile** anmelden. Pop-up-Blocker für die App deaktivieren. |
| „Kein WebRTC-Telefon“ | Unter **Profile → WebRTC-Telefon** bei einem Telefon auf **Verwenden** tippen oder es einmalig in Genesys Cloud unter **Anrufe → Telefondetails** auswählen. |
| Anruf kommt nicht zustande | Nummer im Format `+49…`? Outbound Route der Caller-Org deckt die Nummer ab? Details in **Einstellungen → Diagnose**. |
| Ich höre mich doppelt | Agent-Org koppeln (Schritt 4) **und** den Genesys-Cloud-Tab stummschalten (Schritt 6). |
| Agent-Mikrofon reagiert nicht | Mit demselben Agenten anmelden, der den Anruf angenommen hat. Status unter **Profile → Agent-Organisation** prüfen. |
| Falsche Nummer beim Agenten | Auswahl oben „Telefon von …“ prüfen. Trunk oder Carrier ersetzen fremde Nummern ggf. durch die Standardnummer. |
| Anruf wird woanders angenommen | Andere Tabs dieser App oder die Genesys-Cloud-Oberfläche des **Caller-Benutzers** schließen. |

Für Support-Fälle: **Einstellungen → Diagnose → Diagnosebereich anzeigen**, das Problem nachstellen und das Log kopieren. Es enthält keine Tokens und keine vollständigen Rufnummern.
