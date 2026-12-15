import { lookup, resolveMx } from 'node:dns/promises';
import { isIP } from 'node:net';
import nodemailer from 'nodemailer';
import { ImapFlow, type FetchMessageObject } from 'imapflow';
import { simpleParser, type AddressObject } from 'mailparser';

/**
 * Mail relay for the simulated customer mailbox. The browser cannot open SMTP/IMAP connections, so the
 * app posts the account settings with every request; nothing is stored on the server.
 */

export type Security = 'ssl' | 'starttls';

export interface MailAccount {
  address: string;
  username: string;
  password: string;
  imapHost: string;
  imapPort: number;
  imapSecurity: Security;
  smtpHost: string;
  smtpPort: number;
  smtpSecurity: Security;
}

export interface RemoteMail {
  key: string;
  folder: 'inbox' | 'junk';
  messageId: string;
  inReplyTo: string;
  references: string[];
  fromName: string;
  fromAddress: string;
  toName: string;
  toAddress: string;
  subject: string;
  text: string;
  time: number;
  seen: boolean;
}

export interface DiscoveredServers {
  source: 'ispdb' | 'domain' | 'mx' | 'guess';
  username: string;
  imapHost: string;
  imapPort: number;
  imapSecurity: Security;
  smtpHost: string;
  smtpPort: number;
  smtpSecurity: Security;
}

interface Result {
  status: number;
  body: unknown;
}

const IMAP_PORTS = [143, 993];
const SMTP_PORTS = [25, 465, 587, 2525];
const TIMEOUT_MS = 15_000;
const INBOX_LIMIT = 25;
const JUNK_LIMIT = 10;
const MAX_SOURCE = 1_500_000;
const MAX_TEXT = 100_000;

class UserError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
  }
}

const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function isPrivateAddress(ip: string): boolean {
  if (ip.startsWith('::ffff:')) return isPrivateAddress(ip.slice(7));
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number) as [number, number];
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  return v6 === '::' || v6 === '::1' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe8') || v6.startsWith('fe9') || v6.startsWith('fea') || v6.startsWith('feb');
}

/** Only public mail servers: the relay must not become a way to reach internal hosts. */
async function assertPublicHost(host: string) {
  if (!/^[a-z0-9.-]+$/i.test(host) && !isIP(host)) throw new UserError(`Ungültiger Servername „${host}“.`);
  let addresses: string[];
  try {
    addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  } catch {
    throw new UserError(`Server „${host}“ wurde nicht gefunden.`);
  }
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) throw new UserError(`Server „${host}“ ist keine öffentliche Adresse.`);
}

function parseAccount(raw: unknown): MailAccount {
  const a = (raw ?? {}) as Record<string, unknown>;
  const security = (v: unknown): Security => (v === 'starttls' ? 'starttls' : 'ssl');
  const account: MailAccount = {
    address: str(a.address, 254),
    username: str(a.username, 254) || str(a.address, 254),
    password: typeof a.password === 'string' ? a.password.slice(0, 500) : '',
    imapHost: str(a.imapHost, 253).toLowerCase(),
    imapPort: Number(a.imapPort) || 993,
    imapSecurity: security(a.imapSecurity),
    smtpHost: str(a.smtpHost, 253).toLowerCase(),
    smtpPort: Number(a.smtpPort) || 465,
    smtpSecurity: security(a.smtpSecurity)
  };
  if (!/^[^@\s]+@[^@\s]+$/.test(account.address)) throw new UserError('E-Mail-Adresse des Postfachs fehlt oder ist ungültig.');
  if (!account.password) throw new UserError('Passwort fehlt.');
  if (!IMAP_PORTS.includes(account.imapPort)) throw new UserError(`IMAP-Port ${account.imapPort} ist nicht erlaubt (${IMAP_PORTS.join(', ')}).`);
  if (!SMTP_PORTS.includes(account.smtpPort)) throw new UserError(`SMTP-Port ${account.smtpPort} ist nicht erlaubt (${SMTP_PORTS.join(', ')}).`);
  return account;
}

function describe(error: unknown, protocol: 'IMAP' | 'SMTP'): string {
  const e = error as { code?: string; authenticationFailed?: boolean; responseText?: string; response?: string; message?: string };
  if (error instanceof UserError) return error.message;
  if (e.authenticationFailed || e.code === 'EAUTH') return `${protocol}: Anmeldung abgelehnt – Benutzername/Passwort prüfen (bei Gmail ein App-Passwort verwenden, bei GMX/Web.de IMAP/SMTP im Postfach freischalten).`;
  if (e.code === 'ENOTFOUND' || e.code === 'EDNS') return `${protocol}: Server nicht gefunden.`;
  if (e.code === 'ECONNREFUSED') return `${protocol}: Verbindung abgelehnt – Port prüfen.`;
  if (e.code === 'ETIMEDOUT' || e.code === 'ETIMEOUT' || e.code === 'CONNECT_TIMEOUT' || e.code === 'GREETING_TIMEOUT') return `${protocol}: Zeitüberschreitung – Server, Port und Verschlüsselung prüfen.`;
  if (e.code === 'EENVELOPE') return `${protocol}: Empfänger abgelehnt – ${e.response ?? e.message}`;
  if (/certificate|self.signed|CERT_/i.test(`${e.code} ${e.message}`)) return `${protocol}: Zertifikat des Servers ungültig.`;
  if (/wrong version number|ssl3_get_record|packet length/i.test(e.message ?? '')) return `${protocol}: Verschlüsselung passt nicht zum Port (SSL/TLS vs. STARTTLS).`;
  return `${protocol}: ${e.responseText || e.response || e.message || 'Unbekannter Fehler'}`;
}

function smtpTransport(account: MailAccount) {
  return nodemailer.createTransport({
    host: account.smtpHost,
    port: account.smtpPort,
    secure: account.smtpSecurity === 'ssl',
    requireTLS: account.smtpSecurity === 'starttls',
    auth: { user: account.username, pass: account.password },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS * 2
  });
}

function imapClient(account: MailAccount) {
  return new ImapFlow({
    host: account.imapHost,
    port: account.imapPort,
    secure: account.imapSecurity === 'ssl',
    doSTARTTLS: account.imapSecurity === 'starttls' ? true : undefined,
    auth: { user: account.username, pass: account.password },
    logger: false,
    disableAutoIdle: true,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS * 2,
    clientInfo: { name: 'Genesys Demo Phone' }
  });
}

async function withImap<T>(account: MailAccount, run: (client: ImapFlow) => Promise<T>): Promise<T> {
  await assertPublicHost(account.imapHost);
  const client = imapClient(account);
  client.on('error', () => undefined);
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.logout().catch(() => client.close());
  }
}

const firstAddress = (a: AddressObject | AddressObject[] | undefined) => (Array.isArray(a) ? a[0] : a)?.value[0];

function stripHtml(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function toRemote(msg: FetchMessageObject, folder: RemoteMail['folder'], key: string): Promise<RemoteMail> {
  const parsed = msg.source ? await simpleParser(msg.source, { skipImageLinks: true, skipTextToHtml: true }) : null;
  const from = firstAddress(parsed?.from) ?? msg.envelope?.from?.[0];
  const to = firstAddress(parsed?.to) ?? msg.envelope?.to?.[0];
  const references = parsed?.references;
  const text = parsed?.text?.trim() || (typeof parsed?.html === 'string' ? stripHtml(parsed.html) : '');
  return {
    key,
    folder,
    messageId: parsed?.messageId ?? msg.envelope?.messageId ?? '',
    inReplyTo: parsed?.inReplyTo ?? msg.envelope?.inReplyTo ?? '',
    references: Array.isArray(references) ? references : references ? [references] : [],
    fromName: from?.name ?? '',
    fromAddress: from?.address ?? '',
    toName: to?.name ?? '',
    toAddress: to?.address ?? '',
    subject: parsed?.subject ?? msg.envelope?.subject ?? '(Kein Betreff)',
    text: text.slice(0, MAX_TEXT),
    time: new Date(parsed?.date ?? msg.envelope?.date ?? msg.internalDate ?? Date.now()).getTime() || Date.now(),
    seen: msg.flags?.has('\\Seen') ?? false
  };
}

async function fetchFolder(client: ImapFlow, path: string, folder: RemoteMail['folder'], limit: number, known: Set<string>, out: RemoteMail[], present: string[]) {
  const lock = await client.getMailboxLock(path, { readOnly: true });
  try {
    const box = client.mailbox;
    if (!box || box.exists === 0) return;
    const range = `${Math.max(1, box.exists - limit + 1)}:*`;
    const heads = await client.fetchAll(range, { uid: true, flags: true });
    const fresh: number[] = [];
    for (const h of heads) {
      const key = `${folder}|${box.uidValidity}|${h.uid}`;
      present.push(key);
      if (!known.has(key)) fresh.push(h.uid);
    }
    if (fresh.length === 0) return;
    for await (const msg of client.fetch(fresh.join(','), { uid: true, flags: true, envelope: true, internalDate: true, source: { maxLength: MAX_SOURCE } }, { uid: true })) {
      out.push(await toRemote(msg, folder, `${folder}|${box.uidValidity}|${msg.uid}`));
    }
  } finally {
    lock.release();
  }
}

async function inbox(account: MailAccount, knownKeys: string[]) {
  const known = new Set(knownKeys);
  return withImap(account, async (client) => {
    const messages: RemoteMail[] = [];
    const present: string[] = [];
    await fetchFolder(client, 'INBOX', 'inbox', INBOX_LIMIT, known, messages, present);
    const junk = (await client.list()).find((f) => f.specialUse === '\\Junk');
    if (junk) await fetchFolder(client, junk.path, 'junk', JUNK_LIMIT, known, messages, present);
    return { messages: messages.sort((a, b) => b.time - a.time), present };
  });
}

async function send(account: MailAccount, body: Record<string, unknown>) {
  const to = str(body.to, 254);
  if (!/^[^@\s]+@[^@\s]+$/.test(to)) throw new UserError('Empfängeradresse fehlt oder ist ungültig.');
  await assertPublicHost(account.smtpHost);
  const references = Array.isArray(body.references) ? body.references.filter((r): r is string => typeof r === 'string').slice(-20) : [];
  const info = await smtpTransport(account).sendMail({
    from: { name: str(body.fromName, 120), address: account.address },
    to: { name: str(body.toName, 120), address: to },
    subject: str(body.subject, 500) || '(Kein Betreff)',
    text: typeof body.text === 'string' ? body.text.slice(0, MAX_TEXT) : '',
    inReplyTo: str(body.inReplyTo, 1000) || undefined,
    references: references.length ? references : undefined
  });
  return { messageId: info.messageId };
}

async function test(account: MailAccount) {
  const smtp = assertPublicHost(account.smtpHost)
    .then(() => smtpTransport(account).verify())
    .then(
      () => null,
      (e: unknown) => describe(e, 'SMTP')
    );
  const imap = withImap(account, async (client) => {
    const status = await client.status('INBOX', { messages: true });
    return status ? (status.messages ?? 0) : 0;
  }).then(
    (count) => ({ error: null, count }),
    (e: unknown) => ({ error: describe(e, 'IMAP'), count: 0 })
  );
  const [smtpError, imapResult] = await Promise.all([smtp, imap]);
  return { smtp: smtpError, imap: imapResult.error, inboxCount: imapResult.count };
}

const xmlValue = (block: string, tag: string) => block.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1]?.trim() ?? '';

function parseAutoconfig(xml: string, address: string): Omit<DiscoveredServers, 'source'> | null {
  const [local = '', domain = ''] = address.split('@');
  const fill = (v: string) => v.replace(/%EMAILADDRESS%/g, address).replace(/%EMAILLOCALPART%/g, local).replace(/%EMAILDOMAIN%/g, domain);
  const server = (kind: 'incomingServer' | 'outgoingServer', type: string) => {
    const blocks = xml.match(new RegExp(`<${kind}[^>]*type="${type}"[^>]*>[\\s\\S]*?</${kind}>`, 'g')) ?? [];
    const pick = blocks.find((b) => xmlValue(b, 'socketType') === 'SSL') ?? blocks.find((b) => xmlValue(b, 'socketType') === 'STARTTLS');
    if (!pick) return null;
    return { host: fill(xmlValue(pick, 'hostname')), port: Number(xmlValue(pick, 'port')), security: (xmlValue(pick, 'socketType') === 'SSL' ? 'ssl' : 'starttls') as Security, username: fill(xmlValue(pick, 'username')) };
  };
  const imap = server('incomingServer', 'imap');
  const smtp = server('outgoingServer', 'smtp');
  if (!imap || !smtp) return null;
  return { username: imap.username || address, imapHost: imap.host, imapPort: imap.port, imapSecurity: imap.security, smtpHost: smtp.host, smtpPort: smtp.port, smtpSecurity: smtp.security };
}

async function fetchXml(url: string): Promise<string | null> {
  try {
    await assertPublicHost(new URL(url).hostname);
    const res = await fetch(url, { signal: AbortSignal.timeout(6000), redirect: 'follow' });
    return res.ok ? (await res.text()).slice(0, 200_000) : null;
  } catch {
    return null;
  }
}

/** Hosters that are missing in the Thunderbird database but common for own domains. */
const HOSTERS: { mx: RegExp; servers: (mx: string) => { imap: string; smtp: string } }[] = [
  { mx: /(^|\.)(ionos\.(de|com)|1and1\.(com|de)|kundenserver\.de)$/, servers: () => ({ imap: 'imap.ionos.de', smtp: 'smtp.ionos.de' }) },
  { mx: /\.kasserver\.com$/, servers: (mx) => ({ imap: mx, smtp: mx }) }
];

async function discoverByMx(domain: string, address: string): Promise<DiscoveredServers | null> {
  const records = await resolveMx(domain).catch(() => []);
  const mx = records.sort((a, b) => a.priority - b.priority)[0]?.exchange.toLowerCase().replace(/\.$/, '');
  if (!mx) return null;
  if (/\.outlook\.com$/.test(mx)) throw new UserError('Die Domain liegt bei Microsoft 365 bzw. Outlook – dort ist die Anmeldung per Passwort (IMAP/SMTP) abgeschaltet. Bitte ein Postfach bei einem anderen Anbieter verwenden.');
  const hoster = HOSTERS.find((h) => h.mx.test(mx));
  if (hoster) {
    const { imap, smtp } = hoster.servers(mx);
    return { source: 'mx', username: address, imapHost: imap, imapPort: 993, imapSecurity: 'ssl', smtpHost: smtp, smtpPort: 465, smtpSecurity: 'ssl' };
  }
  const base = mx.split('.').slice(-2).join('.');
  if (base === domain) return null;
  const xml = await fetchXml(`https://autoconfig.thunderbird.net/v1.1/${base}`);
  const config = xml ? parseAutoconfig(xml, address) : null;
  return config ? { source: 'mx', ...config } : null;
}

async function discover(address: string): Promise<DiscoveredServers> {
  const domain = address.split('@')[1]?.toLowerCase() ?? '';
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) throw new UserError('Bitte zuerst eine gültige E-Mail-Adresse eintragen.');
  if (/^(outlook|hotmail|live|msn)\.[a-z.]+$/.test(domain)) throw new UserError('Outlook.com erlaubt keine Anmeldung per Passwort (IMAP/SMTP) mehr. Bitte ein Postfach bei einem anderen Anbieter verwenden.');
  const sources: [DiscoveredServers['source'], string][] = [
    ['ispdb', `https://autoconfig.thunderbird.net/v1.1/${domain}`],
    ['domain', `https://autoconfig.${domain}/mail/config-v1.1.xml?emailaddress=${encodeURIComponent(address)}`],
    ['domain', `https://${domain}/.well-known/autoconfig/mail/config-v1.1.xml?emailaddress=${encodeURIComponent(address)}`]
  ];
  for (const [source, url] of sources) {
    const xml = await fetchXml(url);
    const config = xml ? parseAutoconfig(xml, address) : null;
    if (config) return { source, ...config };
  }
  const byMx = await discoverByMx(domain, address);
  if (byMx) return byMx;
  return { source: 'guess', username: address, imapHost: `imap.${domain}`, imapPort: 993, imapSecurity: 'ssl', smtpHost: `smtp.${domain}`, smtpPort: 465, smtpSecurity: 'ssl' };
}

export async function handleMail(raw: unknown): Promise<Result> {
  const body = (raw ?? {}) as Record<string, unknown>;
  try {
    switch (body.action) {
      case 'discover':
        return { status: 200, body: await discover(str(body.address, 254)) };
      case 'test':
        return { status: 200, body: await test(parseAccount(body.account)) };
      case 'send': {
        const account = parseAccount(body.account);
        try {
          return { status: 200, body: await send(account, body) };
        } catch (e) {
          throw new UserError(describe(e, 'SMTP'), 502);
        }
      }
      case 'inbox': {
        const account = parseAccount(body.account);
        const known = Array.isArray(body.known) ? body.known.filter((k): k is string => typeof k === 'string').slice(0, 500) : [];
        try {
          return { status: 200, body: await inbox(account, known) };
        } catch (e) {
          throw new UserError(describe(e, 'IMAP'), 502);
        }
      }
      default:
        return { status: 400, body: { error: 'Unbekannte Aktion' } };
    }
  } catch (e) {
    if (e instanceof UserError) return { status: e.status, body: { error: e.message } };
    return { status: 500, body: { error: (e as Error).message || 'Serverfehler' } };
  }
}
