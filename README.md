# Genesys Demo Caller

Ein eigenständiges WebRTC-Softphone im Stil der iPhone-Telefon-App, mit dem Solution Consultants **echte ausgehende Anrufe** über eine dedizierte Genesys-Cloud-Organisation (die „Caller-Org“) führen – z. B. auf die Service-Nummer einer Demo- oder Kunden-Organisation. So lassen sich Kundengespräche End-to-End vorführen, ohne ein zweites Telefon zu benötigen.

- Nur ausgehende Anrufe, echte WebRTC-Telefonie über das offizielle [Genesys Cloud WebRTC SDK](https://developer.genesys.cloud/commdigital/client-apps/sdk/webrtcsdk) und das offizielle [Platform API JavaScript SDK](https://developer.genesys.cloud/devapps/sdk/docexplorer/purecloudjavascript/).
- Anmeldung per **OAuth Authorization Code mit PKCE** – kein Client Secret, kein Backend.
- Alle Einstellungen bleiben **lokal im Browser**. Keine Datenbank, keine Telemetrie, kein Tracking.

---

## Inhalt

1. [Funktionen](#funktionen)
2. [Schnellstart für Solution Consultants](#schnellstart-für-solution-consultants)
3. [Genesys Cloud einrichten (Caller-Org)](#genesys-cloud-einrichten-caller-org)
4. [Optionale Agent-Org](#optionale-agent-org)
5. [Customer Mode und Agent Mode](#customer-mode-und-agent-mode)
6. [Audio Injection](#audio-injection)
7. [Deployment: GitHub und Vercel](#deployment-github-und-vercel)
8. [Lokale Entwicklung](#lokale-entwicklung)
9. [Architektur](#architektur)
10. [Sicherheit und Datenschutz](#sicherheit-und-datenschutz)
11. [Browser-Unterstützung und Grenzen](#browser-unterstützung-und-grenzen)
12. [Fehlerbehebung](#fehlerbehebung)

---

## Funktionen

**Telefon**

- Nummernfeld mit Wähltastatur inkl. `*` und `#`, Tastatureingabe, Einfügen aus der Zwischenablage, langes Drücken auf `0` für `+`.
- Passt die Nummer zu einem Favoriten, steht dessen Name groß über der Nummer. Dazu kommt eine lokale Anrufliste („Verlauf“).
- Anrufen und Auflegen, Verbindungsstatus, Gesprächsdauer, Anzeige der eigenen Identität.
- iPhone-ähnliche Gesprächsansicht: Stumm, Tastenfeld (DTMF), Audiogeräte, Halten, Einspielen, Auto-Rolle.
- Auswahl von Mikrofon und Lautsprecher (Ausgabeauswahl, wo der Browser es unterstützt).

**Favoriten**

- Name, Nummer, optionale Beschreibung, Emoji-Icon oder Initialen mit Farbe.
- Hinzufügen, Bearbeiten, Löschen, Sortieren (Ziehen, Pfeiltasten oder alphabetisch), direkt aus der Liste anrufen.

**Einstellungen** (alles lokal gespeichert)

- Mehrere Verbindungsprofile, z. B. pro Kunde oder Region.
- Caller-Org: Profilname, Region, OAuth Client ID, optionale Org-ID-Prüfung, automatisch erzeugte kopierbare Redirect URI, Login/Logout, angemeldeter Benutzer, automatische Erkennung bzw. Auswahl des WebRTC-Telefons, optionale Liste ausgehender Nummern (Caller IDs) mit Bezeichnung und Anrufername.
- „Technischer Test: Access Token manuell“ – für technische Tests mit einem selbst erzeugten User Access Token.
- Optionale Agent-Org (standardmäßig deaktiviert und eingeklappt) mit eigener Region, Client ID und Anmeldung.
- Agent-Mikrofon & Rollenwechsel (Agent-Org, automatischer Rollenwechsel), ausgehende Nummern, Audio, Darstellung (Persona für den Titel „Telefon von …“, Hell/Dunkel/System, schmales Fenster), Datenschutz, Diagnose.

**Weiteres**

- Integrierte Hilfe (Info-Symbol oben rechts) mit allen Konfigurationswerten zum Kopieren.
- Optionaler Diagnosebereich mit OAuth-, HTTP-, SDK- und WebRTC-Ereignissen – Tokens und vollständige Rufnummern werden entfernt.
- Unterstützung aller Genesys-Cloud-Regionen inklusive **AWS European Sovereign Cloud** (`edee1.eusc-pure.cloud`).

---

## Schnellstart für Solution Consultants

Voraussetzung: Die App ist bereits auf Vercel bereitgestellt (siehe [Deployment](#deployment-github-und-vercel)) und Sie haben Admin-Zugriff auf die Caller-Org.

1. App öffnen, oben rechts auf das **Info-Symbol** tippen. Dort stehen die **Redirect URI** und die **Scopes** zum Kopieren bereit.
2. In der Caller-Org einen **OAuth-Client** anlegen ([Anleitung](#1-oauth-client-anlegen)).
3. Für den Caller-Benutzer ein **WebRTC-Telefon** anlegen ([Anleitung](#3-webrtc-telefon-anlegen)).
4. In der App unter **Einstellungen → Caller-Organisation** Region und Client ID eintragen und **Anmelden**.
5. Unter **WebRTC-Telefon** prüfen, dass das Telefon zugeordnet ist (sonst „Verwenden“ tippen).
6. Im Tab **Telefon** eine Nummer im E.164-Format eingeben (z. B. `+4930123456`) und auf den grünen Hörer tippen.

Tipp: **Einstellungen → Darstellung → Als schmales Fenster öffnen** öffnet die App als 390 px breites Fenster, das sich gut neben dem Agent Desktop platzieren lässt.

---

## Genesys Cloud einrichten (Caller-Org)

### 1. OAuth-Client anlegen

**Admin → Integrationen → OAuth → Hinzufügen** (neue Oberfläche: Menü → IT und Integrationen → OAuth).

| Feld | Wert |
| --- | --- |
| App-Name | z. B. `Genesys Demo Caller` |
| Grant Type | **Code Authorization** (die App verwendet damit den PKCE-Flow) |
| Autorisierte Redirect URIs | `https://<ihre-vercel-domain>/oauth/callback` – für lokale Entwicklung zusätzlich `http://localhost:5173/oauth/callback` |
| Scopes | siehe unten |
| Token-Dauer | frei wählbar; nach Ablauf meldet man sich erneut an (auch während eines Gesprächs möglich) |

Die Redirect URI muss **exakt** übereinstimmen (Protokoll, Domain, Pfad, kein abschließender Schrägstrich). Die App zeigt die für die aktuelle Domain gültige URI in den Einstellungen und in der Hilfe an.

**Scopes der Caller-Org**

```
authorization conversations notifications organization:readonly stations:readonly user-basic-info users
```

| Scope | Wofür |
| --- | --- |
| `authorization`, `conversations`, `notifications`, `organization:readonly` | Vom WebRTC SDK benötigt (Signalisierung, Anrufsteuerung, Benachrichtigungen, Org-Informationen) |
| `user-basic-info` | `GET /api/v2/users/me`, Token-Prüfung, Abmelden (`DELETE /api/v2/tokens/me`) |
| `stations:readonly` | WebRTC-Telefone des Benutzers finden (`GET /api/v2/stations`) |
| `users` | Telefon zuordnen (`PUT /api/v2/users/{userId}/station/associatedstation/{stationId}`). Optional, wenn das Telefon in Genesys Cloud ausgewählt wird |

Scopes begrenzen nur, was die App tun darf. Sie geben nie mehr Rechte als die Rollen des angemeldeten Benutzers.

**Client ID und Client Secret**

- Die **Client ID** identifiziert die App beim Login und wird in den Einstellungen eingetragen. Sie ist nicht geheim.
- Ein **Client Secret** wird für PKCE **nicht** benötigt. Genesys Cloud zeigt beim Anlegen zwar eines an – es gehört weder in diese App noch in den Browser. Die Sicherheit entsteht durch den pro Anmeldung neu erzeugten Code Verifier.
- Beim ersten Login muss der OAuth-Client autorisiert werden – vom Benutzer selbst (Berechtigung `oauth:client:authorize`) oder vorab durch einen Administrator.

**Unterstützte Grant Types**

| Grant Type | Status |
| --- | --- |
| Code Authorization + PKCE | **Verwendet.** Login im Pop-up (ein laufendes Gespräch bleibt bestehen) oder per Weiterleitung |
| Manueller User Access Token | Nur für technische Tests. Wird nur im Arbeitsspeicher bzw. im Session Storage gehalten und beim Abmelden nicht widerrufen |
| Token Implicit Grant | Nicht verwendet. Von Genesys abgekündigt; neue Implicit-Clients können nicht mehr angelegt werden |
| Client Credentials | Nicht geeignet: kein Benutzerkontext und damit keine WebRTC-Telefonie. Würde außerdem ein Client Secret auf einem Server erfordern |

### 2. Benutzer und Berechtigungen

Der Caller-Benutzer benötigt:

- **Conversation › Call › Add** – Anrufe tätigen (in der Standardrolle „Communicate – User“ enthalten).
- **Telephony › User's phone associations › View / Edit** und **Telephony › Station › Disassociate Self** – eigenes Telefon auswählen bzw. wechseln.
- Eine Lizenz mit Telefonie und ein zugewiesenes WebRTC-Telefon.

Fehlt die Berechtigung zur Telefon-Zuordnung, wählt man das WebRTC-Telefon einmalig in Genesys Cloud unter **Anrufe → Telefondetails** aus. Die Zuordnung bleibt bestehen.

### 3. WebRTC-Telefon anlegen

1. **Admin → Telefonie → Telefonverwaltung → Basiseinstellungen → Hinzufügen**, Modell **„Genesys Cloud WebRTC Phone“** wählen und speichern.
2. Registerkarte **Telefone → Hinzufügen**: Name, die eben erstellten Basiseinstellungen, die **Site** und als Person den **Caller-Benutzer** wählen.
3. In der App anmelden. Das Telefon wird erkannt und kann unter „WebRTC-Telefon“ mit „Verwenden“ zugeordnet werden.

Die App nimmt ausgehende WebRTC-Sitzungen automatisch an. Ist derselbe Benutzer parallel in der Genesys-Cloud-Oberfläche angemeldet, kann auch diese die Sitzung annehmen. Den Caller-Benutzer daher nicht gleichzeitig in Genesys Cloud verwenden oder dort in den WebRTC-Einstellungen „Placing calls with another app?“ aktivieren. Eine **persistente Verbindung** in den Basiseinstellungen wird unterstützt.

### 4. Outbound-Telefonie

- Die Site des WebRTC-Telefons braucht eine **Outbound Route** zu einem Trunk (Genesys Cloud Voice oder BYOC Cloud/Premises).
- Der **Nummernplan** der Site muss die Zielnummer klassifizieren (z. B. National, Mobil, International), und die Outbound Route muss diese Klassifizierung abdecken.
- Zielnummern im **E.164-Format** wählen, z. B. `+4930123456`. Die App übergibt die Nummer unverändert an `POST /api/v2/conversations/calls`. Eingaben wie `0049…`, `tel:` oder `sip:` werden normalisiert.
- Die angezeigte Rufnummer bestimmt standardmäßig der Trunk (zugewiesene DID des Benutzers, sonst die Nummer des Trunks). Unter **Einstellungen → Ausgehende Nummern** lassen sich pro Profil mehrere Nummern hinterlegen; sobald eine eingetragen ist, erscheint auf dem Tastenfeld links neben der Anruftaste die Auswahl „von …“. Die gewählte Nummer wird als `callerId` übergeben – ohne Änderung an der Org-Konfiguration. Ob sie beim Empfänger erscheint, entscheidet der Trunk bzw. Carrier; zuverlässig sind meist nur Nummern der eigenen Organisation.

### Regionen

Die Region wird im Profil ausgewählt; Login- und API-Hosts werden daraus abgeleitet (`login.<region>`, `api.<region>`). Unterstützt werden alle öffentlichen Genesys-Cloud-Regionen, FedRAMP (`use2.us-gov-pure.cloud`) und die **AWS European Sovereign Cloud** (`edee1.eusc-pure.cloud`). OAuth-Client und Benutzer müssen in einer Organisation der gewählten Region liegen.

---

## Optionale Agent-Org

Damit eine Person beide Rollen spielen kann – Kunde in dieser App, Agent im Agent Desktop der Demo-Org – kann die App das **Mikrofon des Agenten** über die Conversations API stummschalten.

1. In der **Agent-Org** einen eigenen OAuth-Client vom Typ **Code Authorization** mit **derselben Redirect URI** anlegen.
2. Scopes:
   ```
   conversations organization:readonly user-basic-info
   ```
3. In der App unter **Einstellungen → Agent-Mikrofon & Rollenwechsel** „Agent-Mikrofon steuern“ einschalten, Region und Client ID eintragen und mit **demselben Agenten** anmelden, der den Demo-Anruf annimmt.

Die App erkennt die aktive Sprachinteraktion des Agenten über `GET /api/v2/conversations/calls` (alle 3 Sekunden) und setzt `muted` per `PATCH /api/v2/conversations/calls/{conversationId}/participants/{participantId}`. Laut API-Spezifikation benötigt der Agent dafür eine der Berechtigungen `conversation:communication:disconnect`, `conversation:participant:wrapup` oder `conversation:call:record` – in Standard-Agentenrollen enthalten.

Das Agent-Mikrofon wird nur während eines Demo-Anrufs aus dieser App gesteuert und danach wieder freigegeben. Die Stummschaltung erfolgt serverseitig in Genesys Cloud, genau wie der Stumm-Knopf im Agent Desktop.

---

## Customer Mode und Agent Mode

| Modus | Caller-Mikrofon | Caller-Ausgabe | Agent-Mikrofon (falls Agent-Org verbunden) |
| --- | --- | --- | --- |
| Customer Mode | an | an | stumm |
| Agent Mode | stumm | stumm | an |

- **Manuell:** im Gespräch über den Schalter „Kunde / Agent“.
- **Automatisch** (Einstellungen → Agent-Mikrofon & Rollenwechsel oder „Auto-Rolle“ im Gespräch): Erhält das App-Fenster den Fokus, wechselt die App in den Customer Mode; ist ein anderes Fenster aktiv, in den Agent Mode. Am besten die App als schmales Fenster neben dem Agent Desktop öffnen.

**Browsergrenze:** Eine Web-App kann die Audioausgabe anderer Tabs oder Programme nicht steuern. Den Agent Desktop hört man also weiterhin – umgeschaltet werden nur die Mikrofone und die Ausgabe dieser App.

**Sich selbst doppelt hören** (eine Person, ein Headset für beide Rollen) hat zwei Ursachen:

1. Ohne gekoppeltes Agent-Mikrofon nimmt das Agent-Mikrofon im Customer Mode die eigene Stimme mit auf; sie kommt über den Caller zurück. Abhilfe: Agent-Mikrofon koppeln (siehe oben).
2. Der Agent Desktop spielt die Kundenstimme ab. Abhilfe: den Tab des Agent Desktops stummschalten (Rechtsklick auf den Tab → „Website stummschalten“) bzw. in der Desktop-App ein anderes Ausgabegerät wählen. Für die Demo muss der Agent nichts hören außer der eigenen Kundenstimme.

---

## Audio Injection

Im Gespräch öffnet **Einspielen** die persönliche Audio-Bibliothek:

- MP3- und WAV-Dateien importieren (bis 50 MB pro Datei). Sie werden ausschließlich lokal in **IndexedDB** gespeichert.
- Abspielen/Stoppen, Lautstärke, Fortschrittsanzeige, Umbenennen, Anheften für den Schnellzugriff, Löschen.
- **Mikrofon mischen:** Datei und Mikrofon gleichzeitig senden. Ausgeschaltet ist das Mikrofon während der Wiedergabe stumm.
- **Lokal mithören:** die Einspielung zusätzlich über den eigenen Lautsprecher hören.

Die Datei wird über einen WebAudio-Mixer direkt in den **ausgehenden WebRTC-Audiostrom** gemischt. Die Gegenseite hört sie also wie gesprochene Sprache. Es werden keine externen Audiodienste verwendet.

---

## Deployment: GitHub und Vercel

Die App ist eine statische Single-Page-App. Vercel liefert sie über HTTPS aus und leitet alle Pfade (auch `/oauth/callback`) auf `index.html` um, sodass auch direkte Aufrufe der Callback-Route funktionieren. Die Sicherheits-Header (Content Security Policy usw.) stehen in `vercel.json`.

### Repository auf GitHub anlegen

```bash
# im Projektordner
git add -A
git commit -m "Initial commit: Genesys Demo Caller"

# Variante A: GitHub CLI
gh repo create genesys-demo-caller --private --source . --push

# Variante B: leeres Repository auf github.com anlegen, dann
git remote add origin git@github.com:<organisation>/genesys-demo-caller.git
git push -u origin main
```

### Auf Vercel bereitstellen

**Über das Vercel-Dashboard (empfohlen):**

1. [vercel.com/new](https://vercel.com/new) öffnen und das GitHub-Repository importieren.
2. Framework „Vite“ wird automatisch erkannt. Build Command `npm run build`, Output Directory `dist` – beides ist in `vercel.json` hinterlegt.
3. **Deploy.** Umgebungsvariablen sind nicht nötig.
4. Die Produktions-Domain (z. B. `https://genesys-demo-caller.vercel.app`) als Redirect URI `https://…/oauth/callback` im OAuth-Client eintragen.

**Über die Vercel CLI:**

```bash
npm i -g vercel
vercel          # Projekt verknüpfen, Preview-Deployment
vercel --prod   # Produktions-Deployment
```

**Hinweise**

- Verwenden Sie für die Redirect URI eine **stabile Domain** (Produktions-Domain oder eigene Domain). Preview-Deployments haben wechselnde URLs; diese müssten jeweils zusätzlich im OAuth-Client eingetragen werden.
- Ist **Vercel Deployment Protection** aktiv, sehen Benutzer vor der App eine Vercel-Anmeldung. Für die Produktions-Domain ggf. deaktivieren.
- Eine eigene Domain kann unter **Project → Settings → Domains** hinzugefügt werden; danach die Redirect URI anpassen.

---

## Lokale Entwicklung

Voraussetzung: Node.js 20 oder neuer (empfohlen 22, siehe `.nvmrc`).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # Typprüfung + Produktions-Build nach dist/
npm run preview    # Produktions-Build lokal auf http://localhost:4173 (mit denselben Headern wie Vercel)
npm run typecheck  # nur Typprüfung
```

Für lokale Anmeldungen `http://localhost:5173/oauth/callback` (bzw. `:4173` für `preview`) als zusätzliche Redirect URI im OAuth-Client eintragen. Mikrofonzugriff und WebRTC funktionieren auf `localhost` ohne HTTPS.

---

## Architektur

- **React 19 + TypeScript + Vite**, keine weiteren UI-Bibliotheken.
- **`genesys-cloud-webrtc-sdk`** für die Softphone-Sitzung: `startSoftphoneSession`, automatische Annahme der eigenen ausgehenden Sitzung, Stumm/Halten, Gerätewechsel. Das SDK wird mit `optOutOfTelemetry: true` initialisiert, damit keine Logs oder Statistiken an Genesys gesendet werden.
- **`purecloud-platform-client-v2`** für PKCE (`generatePKCECodeVerifier`, `computePKCECodeChallenge`, `authorizePKCEGrant`) und REST-Aufrufe (Benutzer, Stationen, Conversations, DTMF über `POST /api/v2/conversations/{id}/participants/{participantId}/digits`).
- **OAuth:** Der Login öffnet ein Pop-up; die Callback-Seite gibt den Code per `BroadcastChannel`/`postMessage` an das Hauptfenster zurück und schließt sich. So bleibt ein laufendes Gespräch bei einer Neuanmeldung bestehen. Ist das Pop-up blockiert, gibt es eine Weiterleitung im selben Fenster.
- **Audio:** Ein WebAudio-Mixer (Mikrofon + Audio-Clip) erzeugt den ausgehenden Stream, der per `setDefaultAudioStream` an das SDK übergeben wird.
- **Mehrfachinstanz-Schutz:** Nur ein Tab bzw. Fenster der App ist gleichzeitig mit dem WebRTC-Telefon verbunden.

```
src/
├─ main.tsx              Einstieg, OAuth-Callback zuerst, dann App
├─ App.tsx               Rahmen, Tab-Leiste, Gesprächsansicht, Sheets
├─ components/           Telefon, Favoriten, Einstellungen, Gespräch, Audio, Hilfe, Diagnose
├─ lib/
│  ├─ auth.ts            PKCE-Login (Pop-up/Weiterleitung), Callback-Verarbeitung
│  ├─ phone.ts           WebRTC-SDK-Anbindung, Anrufablauf, DTMF, Geräte
│  ├─ agent.ts           Agent-Org: aktive Interaktion erkennen, Mikrofon steuern
│  ├─ controller.ts      App-Zustand, Profile, Favoriten, Verlauf, Rollen
│  ├─ audioEngine.ts     WebAudio-Mixer, Audio Injection
│  ├─ audioLibrary.ts    IndexedDB-Bibliothek
│  ├─ logger.ts          Diagnose-Log mit Schwärzung sensibler Daten
│  ├─ regions.ts         Genesys-Cloud-Regionen
│  └─ storage.ts         localStorage / sessionStorage
└─ styles.css            iOS-Design, Hell- und Dunkelmodus
```

---

## Sicherheit und Datenschutz

| Daten | Speicherort |
| --- | --- |
| Profile, Favoriten, Anrufliste, Einstellungen | `localStorage` (keine Geheimnisse) |
| Audio-Dateien | `IndexedDB` |
| Access Tokens | Arbeitsspeicher; zusätzlich `sessionStorage` des Tabs, solange „Anmeldung im Tab merken“ aktiv ist (Standard), damit ein Neuladen keine erneute Anmeldung erfordert |
| PKCE Code Verifier | Arbeitsspeicher, bei Weiterleitung kurzzeitig `sessionStorage`; nach dem Token-Austausch gelöscht |
| Client Secrets | **nirgends** – PKCE benötigt keines |

- Kein Backend, keine zentrale Datenbank, keine Telemetrie, kein Tracking, keine externen Schriftarten oder CDNs.
- Abmelden widerruft das Token bei Genesys (`DELETE /api/v2/tokens/me`). Manuell eingegebene Tokens werden nur verworfen.
- Die Content Security Policy erlaubt Verbindungen nur zu Genesys-Cloud-Domains.
- Das Diagnose-Log entfernt Tokens, Autorisierungscodes, SDP, OAuth-State und kürzt Rufnummern auf die letzten Ziffern.
- **Einstellungen → Datenschutz & Speicher → Alle lokalen Daten löschen** entfernt Profile, Favoriten, Verlauf und die Audio-Bibliothek und meldet ab.

Ein vertraulicher OAuth-Client (mit Client Secret) wird für keinen Anwendungsfall dieser App benötigt.

---

## Browser-Unterstützung und Grenzen

- Empfohlen: aktuelle Versionen von **Chrome** oder **Edge**. Firefox und Safari funktionieren grundsätzlich; Safari unterstützt keine Auswahl des Ausgabegeräts.
- HTTPS (oder `localhost`) ist für Mikrofonzugriff erforderlich.
- Pop-ups für die App-Domain erlauben (Login, schmales Fenster).
- Die App kann die Audioausgabe anderer Tabs/Programme nicht steuern (siehe Rollenwechsel).
- Nur ausgehende Anrufe; eingehende Anrufe an den Caller-Benutzer werden nicht angenommen.
- Der automatische Rollenwechsel reagiert auf den Tastaturfokus des App-Fensters. Ein Klick in ein anderes Fenster oder Programm wechselt in den Agent Mode; nur die Maus über ein anderes Fenster zu bewegen, nicht.

---

## Fehlerbehebung

| Problem | Lösung |
| --- | --- |
| `invalid_request` / Redirect-Fehler beim Login | Redirect URI im OAuth-Client exakt so eintragen, wie die App sie anzeigt |
| `invalid_client` oder „Token-Austausch abgelehnt“ | Client ID falsch, falsche Region gewählt oder Grant Type nicht „Code Authorization“ |
| `unauthorized_client` | Grant Type des OAuth-Clients ist nicht „Code Authorization“ |
| Pop-up blockiert | Pop-ups erlauben oder „Stattdessen im selben Fenster anmelden“ (nicht während eines Gesprächs) |
| HTTP 401 | Token abgelaufen oder widerrufen – erneut anmelden |
| HTTP 403 beim Anruf | Berechtigung „Conversation › Call › Add“ oder Scope `conversations` fehlt |
| Kein WebRTC-Telefon gefunden | Telefon anlegen und unter „WebRTC-Telefon“ zuordnen |
| Anruf endet sofort | Outbound Route und Nummernplan der Site prüfen, E.164-Format verwenden; Details in der Diagnose |
| Verbunden, aber kein Ton | In der Diagnose PeerConnection/ICE prüfen. `failed` deutet auf Firewall/VPN hin, die WebRTC-Medien (STUN/TURN, UDP) blockiert – siehe [Genesys-Netzwerkanforderungen](https://help.mypurecloud.com/articles/network-requirements/) |
| Ich höre die Gegenseite, sie mich nicht | Im Gespräch erscheint ein Hinweis, wenn das Mikrofon nur Stille liefert. Unter „Audio“ das richtige Mikrofon wählen und dem Browser in macOS/Windows den Mikrofonzugriff erlauben. „Pegel Mikro / Mix“ und „RTP gesendet“ in der Diagnose zeigen, ob Ton gesendet wird |
| Mikrofon blockiert | Mikrofonzugriff über das Schloss-Symbol in der Adressleiste erlauben |
| Anruf wird woanders angenommen | Weitere Tabs/Fenster dieser App oder die Genesys-Cloud-Oberfläche des Caller-Benutzers schließen |
| Agent-Mikrofon reagiert nicht | Mit dem Agenten anmelden, der das Gespräch führt; Scope `conversations` und Berechtigungen prüfen |

Für Support-Fälle: **Einstellungen → Diagnose → Diagnosebereich anzeigen**, Problem reproduzieren und das Log kopieren. Es enthält keine Tokens und keine vollständigen Rufnummern.

---

## Lizenz

MIT – siehe [LICENSE](LICENSE).
