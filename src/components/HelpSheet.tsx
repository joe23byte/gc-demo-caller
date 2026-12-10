import { useRef } from 'react';
import { Sheet, CopyLine } from './ui';
import { redirectUri } from '../lib/auth';
import { REGIONS, loginHost } from '../lib/regions';

export const CALLER_SCOPES = ['authorization', 'conversations', 'notifications', 'organization:readonly', 'stations:readonly', 'user-basic-info', 'users'];
export const AGENT_SCOPES = ['conversations', 'organization:readonly', 'user-basic-info'];

const SECTIONS = [
  ['start', 'Schnellstart'],
  ['oauth', 'OAuth-Client'],
  ['perms', 'Berechtigungen'],
  ['phone', 'WebRTC-Telefon'],
  ['outbound', 'Outbound'],
  ['agent', 'Agent-Org'],
  ['roles', 'Rollenwechsel'],
  ['grants', 'Grant Types'],
  ['regions', 'Regionen'],
  ['trouble', 'Fehlerbehebung']
] as const;

export function HelpSheet({ onClose }: { onClose: () => void }) {
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const jump = (id: string) => refs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const section = (id: string) => (el: HTMLElement | null) => {
    refs.current[id] = el;
  };

  return (
    <Sheet title="Hilfe & Einrichtung" onClose={onClose} full>
      <div className="help">
        <div className="toc">
          {SECTIONS.map(([id, label]) => (
            <button key={id} className="chip" onClick={() => jump(id)}>
              {label}
            </button>
          ))}
        </div>

        <h3 ref={section('start')}>Überblick</h3>
        <div className="card">
          <p>
            Der Demo Caller ist ein WebRTC-Softphone, das sich als Benutzer einer <b>dedizierten Caller-Organisation</b> anmeldet und von dort echte ausgehende Anrufe führt – z. B. auf die
            Service-Nummer einer <b>Kunden-/Demo-Organisation</b>. So lassen sich Kundengespräche End-to-End simulieren.
          </p>
          <p>
            <span className="tag req">Pflicht</span>
            <b>Caller-Organisation</b>: OAuth-Client, Benutzer mit WebRTC-Telefon, Outbound-Telefonie.
          </p>
          <p>
            <span className="tag opt">Optional</span>
            <b>Agent-Organisation</b>: zweiter OAuth-Client, damit die App beim Rollenwechsel das Mikrofon des Agenten über die API stummschalten kann.
          </p>
          <h4>Checkliste</h4>
          <ol>
            <li>In der Caller-Org ein WebRTC-Telefon für den Caller-Benutzer anlegen.</li>
            <li>OAuth-Client vom Typ „Code Authorization“ mit unten stehender Redirect URI und Scopes anlegen.</li>
            <li>In der App unter Einstellungen Region und Client ID eintragen, anmelden.</li>
            <li>Prüfen, dass unter „WebRTC-Telefon“ das Telefon zugeordnet ist.</li>
            <li>Zielrufnummer wählen (E.164, z. B. +4930…) und anrufen.</li>
          </ol>
        </div>

        <h3 ref={section('oauth')}>OAuth-Client der Caller-Organisation</h3>
        <div className="card">
          <p>
            Genesys Cloud: <b>Admin → Integrationen → OAuth → Hinzufügen</b> (bzw. Menü → IT und Integrationen → OAuth).
          </p>
          <table>
            <tbody>
              <tr>
                <td>App-Name</td>
                <td>z. B. „Genesys Demo Caller“</td>
              </tr>
              <tr>
                <td>Grant Type</td>
                <td>
                  <b>Code Authorization</b> – die App nutzt damit den PKCE-Flow (Proof Key for Code Exchange).
                </td>
              </tr>
              <tr>
                <td>Token-Dauer</td>
                <td>Frei wählbar. Nach Ablauf erneut anmelden; das geht auch während eines Gesprächs (Pop-up).</td>
              </tr>
            </tbody>
          </table>
          <h4>Autorisierte Redirect URI</h4>
          <CopyLine value={redirectUri()} label="Redirect URI kopiert" />
          <p className="muted">
            Muss exakt übereinstimmen (Protokoll, Domain, Pfad, ohne abschließenden Schrägstrich). Für lokale Entwicklung zusätzlich <code>http://localhost:5173/oauth/callback</code>{' '}
            eintragen.
          </p>
          <h4>Scopes</h4>
          <CopyLine value={CALLER_SCOPES.join(' ')} label="Scopes kopiert" />
          <table>
            <tbody>
              <tr>
                <td>authorization, conversations, notifications, organization:readonly</td>
                <td>laut Dokumentation des WebRTC SDK erforderlich (Signalisierung, Anrufsteuerung, Benachrichtigungen, Org-Infos)</td>
              </tr>
              <tr>
                <td>user-basic-info</td>
                <td>
                  <code>GET /api/v2/users/me</code>, Token-Prüfung
                </td>
              </tr>
              <tr>
                <td>stations:readonly</td>
                <td>
                  WebRTC-Telefone des Benutzers finden (<code>GET /api/v2/stations</code>)
                </td>
              </tr>
              <tr>
                <td>users</td>
                <td>
                  Telefon zuordnen (<code>PUT /api/v2/users/&#123;id&#125;/station/associatedstation/&#123;stationId&#125;</code>) – optional, wenn das Telefon immer in Genesys Cloud
                  gewählt wird
                </td>
              </tr>
            </tbody>
          </table>
          <p className="muted">Scopes begrenzen nur, was die App darf – sie gewähren nie mehr als die Rollen des angemeldeten Benutzers.</p>
          <h4>Client ID und Client Secret</h4>
          <p>
            Die <b>Client ID</b> identifiziert die App beim Login und wird hier eingetragen. Ein <b>Client Secret</b> wird für PKCE <b>nicht</b> benötigt: Genesys Cloud zeigt beim Anlegen zwar
            eines an, es gehört aber nicht in diese App und wird nirgends gespeichert. Die Sicherheit entsteht durch den einmaligen Code Verifier pro Anmeldung.
          </p>
          <p className="muted">
            Beim ersten Login muss der OAuth-Client autorisiert werden – durch den Benutzer (Berechtigung <code>oauth:client:authorize</code>) oder vorab durch einen Administrator.
          </p>
        </div>

        <h3 ref={section('perms')}>Benutzer & Berechtigungen (Caller)</h3>
        <div className="card">
          <ul>
            <li>
              <b>Conversation › Call › Add</b> – Anrufe tätigen (in der Rolle „Communicate – User“ enthalten).
            </li>
            <li>
              <b>Telephony › User’s phone associations › View / Edit</b> und <b>Telephony › Station › Disassociate Self</b> – eigenes Telefon auswählen bzw. wechseln.
            </li>
            <li>Eine Lizenz mit Telefonie sowie ein zugewiesenes WebRTC-Telefon.</li>
          </ul>
          <p className="muted">
            Fehlt die Berechtigung für die Telefon-Zuordnung, das WebRTC-Telefon einmalig in Genesys Cloud unter <b>Anrufe → Telefondetails</b> auswählen; die Zuordnung bleibt bestehen.
          </p>
        </div>

        <h3 ref={section('phone')}>WebRTC-Telefon einrichten</h3>
        <div className="card">
          <ol>
            <li>
              <b>Admin → Telefonie → Telefonverwaltung → Basiseinstellungen → Hinzufügen</b>, Modell <b>„Genesys Cloud WebRTC Phone“</b> wählen und speichern.
            </li>
            <li>
              Registerkarte <b>Telefone → Hinzufügen</b>: Name, die Basiseinstellungen, die <b>Site</b> und als Person den <b>Caller-Benutzer</b> wählen.
            </li>
            <li>In dieser App anmelden – das Telefon wird erkannt und kann unter „WebRTC-Telefon“ mit „Verwenden“ zugeordnet werden.</li>
          </ol>
          <p className="muted">
            Die App nimmt ausgehende WebRTC-Sitzungen automatisch an. Ist derselbe Benutzer parallel in der Genesys-Cloud-Oberfläche angemeldet, kann diese die Sitzung ebenfalls annehmen. Den
            Caller-Benutzer daher nicht gleichzeitig in Genesys Cloud verwenden oder dort in den WebRTC-Einstellungen „Placing calls with another app?“ aktivieren. „Persistente Verbindung“ in
            den Basiseinstellungen wird unterstützt.
          </p>
        </div>

        <h3 ref={section('outbound')}>Voraussetzungen für Outbound-Telefonie</h3>
        <div className="card">
          <ul>
            <li>Die Site des WebRTC-Telefons hat eine <b>Outbound Route</b> zu einem Trunk (Genesys Cloud Voice oder BYOC Cloud/Premises).</li>
            <li>Der Nummernplan der Site klassifiziert die Zielnummer (z. B. National, Mobil, International) und die Outbound Route deckt diese Klassifizierung ab.</li>
            <li>
              Zielnummern im <b>E.164-Format</b> wählen, z. B. <code>+4930123456</code>. Die App übergibt die Nummer unverändert an <code>POST /api/v2/conversations/calls</code>.
            </li>
            <li>
              Die angezeigte Rufnummer (Caller ID) bestimmt standardmäßig der Trunk. Unter <b>Einstellungen → Ausgehende Nummern</b> können mehrere Nummern hinterlegt und auf dem Tastenfeld links neben der Anruftaste
              („von …“) gewählt werden. Ob sie beim Empfänger erscheint, entscheiden Trunk und Carrier.
            </li>
          </ul>
        </div>

        <h3 ref={section('agent')}>Optionale Agent-Organisation</h3>
        <div className="card">
          <p>
            Damit eine Person beide Rollen spielen kann (Kunde in dieser App, Agent im Genesys Cloud Agent Desktop der Kunden-Org), kann die App das <b>Mikrofon des Agenten</b> steuern.
          </p>
          <ol>
            <li>
              In der <b>Agent-Organisation</b> einen eigenen OAuth-Client vom Typ <b>Code Authorization</b> mit derselben Redirect URI anlegen.
            </li>
            <li>Scopes:</li>
          </ol>
          <CopyLine value={AGENT_SCOPES.join(' ')} label="Scopes kopiert" />
          <ol start={3}>
            <li>
              Unter <b>Einstellungen → Agent-Mikrofon & Rollenwechsel</b> „Agent-Mikrofon steuern“ einschalten, Region und Client ID eintragen und als <b>derselbe Agent</b> anmelden, der den
              Demo-Anruf annimmt.
            </li>
          </ol>
          <p>
            Die App erkennt die aktive Sprachinteraktion über <code>GET /api/v2/conversations/calls</code> (alle 3 s) und setzt <code>muted</code> per{' '}
            <code>PATCH /api/v2/conversations/calls/&#123;id&#125;/participants/&#123;participantId&#125;</code>. Laut API-Spezifikation benötigt der Agent dafür eine der Berechtigungen{' '}
            <code>conversation:communication:disconnect</code>, <code>conversation:participant:wrapup</code> oder <code>conversation:call:record</code> – in Standard-Agentenrollen enthalten.
          </p>
          <p className="muted">
            Das Agent-Mikrofon wird nur während eines Demo-Anrufs aus dieser App gesteuert und nach dem Gespräch wieder freigegeben. Die Stummschaltung erfolgt serverseitig in Genesys Cloud – wie
            der Stumm-Knopf im Agent Desktop.
          </p>
        </div>

        <h3 ref={section('roles')}>Customer Mode & Agent Mode</h3>
        <div className="card">
          <table>
            <tbody>
              <tr>
                <td>Customer Mode</td>
                <td>Caller-Mikrofon an, Caller-Ausgabe an, Agent-Mikrofon stumm (falls Agent-Org verbunden).</td>
              </tr>
              <tr>
                <td>Agent Mode</td>
                <td>Caller-Mikrofon stumm, Caller-Ausgabe stumm, Agent-Mikrofon an (falls Agent-Org verbunden).</td>
              </tr>
            </tbody>
          </table>
          <p>
            Mit <b>„Automatisch per Fensterfokus“</b> wechselt die App in den Customer Mode, sobald ihr Fenster den Fokus erhält, und in den Agent Mode, sobald ein anderes Fenster aktiv ist. Am
            besten die App über „Als schmales Fenster öffnen“ neben dem Agent Desktop platzieren. Manuell lässt sich die Rolle im Gespräch jederzeit umschalten.
          </p>
          <p className="muted">
            Browsergrenze: Eine Web-App kann die Audioausgabe anderer Tabs oder Programme nicht steuern. Den Agent Desktop hört man also weiterhin – nur Mikrofone werden umgeschaltet.
          </p>
        </div>

        <h3 ref={section('grants')}>Unterstützte Grant Types</h3>
        <div className="card">
          <table>
            <tbody>
              <tr>
                <td>Code Authorization + PKCE</td>
                <td>
                  <b>Verwendet.</b> Login im Pop-up (ein laufendes Gespräch bleibt bestehen) oder per Weiterleitung. Kein Client Secret, kein Backend.
                </td>
              </tr>
              <tr>
                <td>Manueller Access Token</td>
                <td>Nur für technische Tests (Einstellungen → „Technischer Test“). Wird nur im Arbeitsspeicher gehalten und beim Abmelden nicht widerrufen.</td>
              </tr>
              <tr>
                <td>Token Implicit Grant</td>
                <td>Nicht verwendet – von Genesys abgekündigt, neue Implicit-Clients können nicht mehr angelegt werden.</td>
              </tr>
              <tr>
                <td>Client Credentials</td>
                <td>Nicht geeignet: kein Benutzerkontext, daher keine WebRTC-Telefonie; würde zudem ein Client Secret auf einem Server erfordern.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <h3 ref={section('regions')}>Regionen</h3>
        <div className="card">
          <table>
            <tbody>
              {REGIONS.map((r) => (
                <tr key={r.host}>
                  <td>{r.label}</td>
                  <td className="mono">{loginHost(r.host).replace('https://', '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">
            Die AWS European Sovereign Cloud (<code>edee1.eusc-pure.cloud</code>) wird wie jede andere Region ausgewählt; OAuth-Client und Benutzer müssen in einer Organisation dieser Region
            liegen.
          </p>
        </div>

        <h3 ref={section('trouble')}>Fehlerbehebung</h3>
        <div className="card">
          <table>
            <tbody>
              <tr>
                <td>invalid_request / Redirect-Fehler</td>
                <td>Redirect URI im OAuth-Client exakt wie oben eintragen.</td>
              </tr>
              <tr>
                <td>invalid_client</td>
                <td>Client ID falsch oder falsche Region gewählt.</td>
              </tr>
              <tr>
                <td>unauthorized_client</td>
                <td>Grant Type des OAuth-Clients ist nicht „Code Authorization“.</td>
              </tr>
              <tr>
                <td>Pop-up blockiert</td>
                <td>Pop-ups für diese Seite erlauben oder „Stattdessen im selben Fenster anmelden“ (nicht während eines Gesprächs).</td>
              </tr>
              <tr>
                <td>HTTP 401</td>
                <td>Token abgelaufen oder widerrufen – erneut anmelden.</td>
              </tr>
              <tr>
                <td>HTTP 403 beim Anruf</td>
                <td>Berechtigung „Conversation › Call › Add“ oder Scope „conversations“ fehlt.</td>
              </tr>
              <tr>
                <td>Kein WebRTC-Telefon</td>
                <td>Telefon anlegen (siehe oben) und unter „WebRTC-Telefon“ zuordnen.</td>
              </tr>
              <tr>
                <td>Anruf endet sofort</td>
                <td>Outbound Route/Nummernplan prüfen, Nummer im E.164-Format wählen. Die Fehlermeldung von Genesys steht in der Diagnose.</td>
              </tr>
              <tr>
                <td>Verbunden, aber kein Ton</td>
                <td>
                  PeerConnection/ICE in der Diagnose prüfen. <code>failed</code> deutet auf Firewall/VPN hin, die WebRTC-Medien (STUN/TURN, UDP) blockiert – siehe Genesys-Netzwerkanforderungen.
                </td>
              </tr>
              <tr>
                <td>Ich höre die Gegenseite, sie mich nicht</td>
                <td>
                  Im Gespräch erscheint ein Hinweis, wenn das Mikrofon nur Stille liefert. Unter „Audio“ das richtige Mikrofon wählen und in macOS (Systemeinstellungen → Datenschutz &
                  Sicherheit → Mikrofon) bzw. Windows den Browser freigeben. In der Diagnose zeigen „Pegel Mikro / Mix“ und „RTP gesendet“, ob Ton gesendet wird.
                </td>
              </tr>
              <tr>
                <td>Mikrofon blockiert</td>
                <td>Mikrofonzugriff über das Schloss-Symbol der Adressleiste erlauben. Die App muss per HTTPS (oder localhost) laufen.</td>
              </tr>
              <tr>
                <td>Anruf wird woanders angenommen</td>
                <td>Weitere Tabs/Fenster dieser App oder die Genesys-Cloud-Oberfläche des Caller-Benutzers schließen.</td>
              </tr>
              <tr>
                <td>Ausgabegerät nicht wählbar</td>
                <td>Safari unterstützt die Auswahl nicht; Chrome, Edge oder Firefox verwenden.</td>
              </tr>
              <tr>
                <td>Agent-Mikrofon reagiert nicht</td>
                <td>Mit dem Agenten anmelden, der das Gespräch führt; Scope „conversations“ und Berechtigungen prüfen. Status unter Einstellungen → Agent-Mikrofon & Rollenwechsel.</td>
              </tr>
              <tr>
                <td>Ich höre mich doppelt</td>
                <td>
                  Zwei Wege bei gemeinsamem Headset: (1) Das offene Agent-Mikrofon nimmt die Kundenstimme mit auf – Agent-Mikrofon in den Einstellungen koppeln. (2) Der Agent Desktop spielt die
                  Kundenstimme ab – dessen Tab stummschalten (Rechtsklick auf den Tab → „Website stummschalten“).
                </td>
              </tr>
            </tbody>
          </table>
          <p className="muted">Unter Einstellungen → Diagnose stehen OAuth-, HTTP-, SDK- und WebRTC-Ereignisse – ohne Tokens oder vollständige Rufnummern – und lassen sich kopieren.</p>
        </div>
      </div>
    </Sheet>
  );
}
