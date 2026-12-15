import { useEffect, useState } from 'react';
import { useStore } from '../../lib/store';
import { mailbox, mailBlocker, mailRecipient, mailFromAddress, type MailItem } from '../../lib/email';
import { profilesStore, settingsStore, personaName } from '../../lib/controller';
import { openApp } from '../../lib/os';
import { initials } from '../ui';
import { createNav, navPop, navPush, navReset, StackView, useRoute } from './nav';
import { BackIcon, ComposeGlyph, SearchGlyph, ChevronGlyph, ArrowUpGlyph, formatListTime, formatClock } from './common';
import { TrashIcon } from '../Icons';

type Box = 'inbox' | 'junk' | 'sent';
type Page = 'boxes' | `box:${Box}` | `msg:${string}`;

const BOX_TITLES: Record<Box, string> = { inbox: 'Eingang', junk: 'Werbung', sent: 'Gesendet' };
const inBox = (m: MailItem, box: Box) => (box === 'sent' ? m.box === 'sent' : m.box === 'inbox' && !!m.junk === (box === 'junk'));
const boxOf = (m: MailItem): Box => (m.box === 'sent' ? 'sent' : m.junk ? 'junk' : 'inbox');
const nav = createNav<Page>('boxes');
navPush(nav, 'box:inbox');

interface Draft {
  subject: string;
  text: string;
  replyTo?: MailItem;
}

const composeStore = { open: null as null | ((d: Draft) => void) };

function MailboxList() {
  const { items } = useStore(mailbox.store);
  const unread = items.filter((m) => inBox(m, 'inbox') && !m.read).length;
  const junk = items.filter((m) => inBox(m, 'junk') && !m.read).length;
  const sent = items.filter((m) => m.box === 'sent').length;
  return (
    <div className="mail-page">
      <div className="mail-nav">
        <span />
        <span className="mail-nav-btn">Bearbeiten</span>
      </div>
      <h1 className="large-title">Postfächer</h1>
      <div className="group">
        <button className="row tappable mail-box-row" onClick={() => navPush(nav, 'box:inbox')}>
          <span className="mail-box-icon">📥</span>
          <span className="row-main">Eingang</span>
          <span className="trailing">{unread || ''}</span>
          <ChevronGlyph size={14} className="chev" />
        </button>
        <button className="row tappable mail-box-row" onClick={() => navPush(nav, 'box:junk')}>
          <span className="mail-box-icon">🚫</span>
          <span className="row-main">Werbung</span>
          <span className="trailing">{junk || ''}</span>
          <ChevronGlyph size={14} className="chev" />
        </button>
        <button className="row tappable mail-box-row" onClick={() => navPush(nav, 'box:sent')}>
          <span className="mail-box-icon">📤</span>
          <span className="row-main">Gesendet</span>
          <span className="trailing">{sent || ''}</span>
          <ChevronGlyph size={14} className="chev" />
        </button>
      </div>
      <div className="group-footer">{mailFromAddress()}</div>
    </div>
  );
}

function MessageList({ box }: { box: Box }) {
  const { items, syncing, lastSync, syncError } = useStore(mailbox.store);
  const list = items.filter((m) => inBox(m, box));
  const sending = items.some((m) => m.status === 'sending');
  const status = sending ? 'Senden …' : syncing ? 'Suche nach E-Mails …' : syncError ? 'Abruf fehlgeschlagen' : lastSync ? `Aktualisiert um ${formatClock(lastSync)}` : 'Tippen zum Abrufen';
  return (
    <div className="mail-page with-toolbar">
      <div className="mail-nav">
        <button className="mail-back" onClick={() => navPop(nav)}>
          <BackIcon size={22} /> Postfächer
        </button>
        <span className="mail-nav-btn">Bearbeiten</span>
      </div>
      <h1 className="large-title">{BOX_TITLES[box]}</h1>
      <div className="mail-search" aria-hidden="true">
        <SearchGlyph size={15} /> Suchen
      </div>
      {syncError && box !== 'sent' && (
        <div className="notice error" style={{ margin: '0 16px 10px' }}>
          {syncError}
          <div className="notice-actions">
            <button onClick={() => openApp('settings', 'mail')}>Einstellungen öffnen</button>
          </div>
        </div>
      )}
      {list.length === 0 ? (
        <div className="empty">
          <div className="empty-title">{box === 'sent' ? 'Nichts gesendet' : 'Keine E-Mails'}</div>
          {box === 'inbox'
            ? 'Antworten aus dem Agent Desktop kommen als normale E-Mail in dieses Postfach; die App ruft es regelmäßig ab.'
            : box === 'junk'
              ? 'Landet eine Antwort aus Genesys Cloud im Spam-Ordner des Postfachs, erscheint sie hier.'
              : 'Neue E-Mail über das Symbol unten rechts schreiben.'}
        </div>
      ) : (
        <ul className="mail-list">
          {list.map((m) => (
            <li key={m.id}>
              <button
                className={`mail-row${m.read ? '' : ' unread'}`}
                onClick={() => {
                  if (!m.read) mailbox.markRead(m.id);
                  navPush(nav, `msg:${m.id}`);
                }}
              >
                <span className="mail-dot" />
                <span className="mail-row-main">
                  <span className="mail-row-top">
                    <b>{box === 'sent' ? m.toName || m.toAddress : m.fromName || m.fromAddress}</b>
                    <span className="mail-time">
                      {m.status === 'sending' ? 'Sendet …' : m.status === 'failed' ? <span style={{ color: 'var(--red)' }}>Fehler</span> : formatListTime(m.time)}
                      <ChevronGlyph size={12} />
                    </span>
                  </span>
                  <span className="mail-subject">{m.subject}</span>
                  <span className="mail-preview">{m.text.replace(/\s+/g, ' ').slice(0, 160)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mail-toolbar">
        <span />
        <button className="mail-toolbar-status" onClick={() => mailbox.refresh()} style={syncError && !syncing ? { color: 'var(--red)' } : undefined}>
          {status}
        </button>
        <button className="mail-tool" onClick={() => composeStore.open?.({ subject: '', text: '' })} aria-label="Neue E-Mail">
          <ComposeGlyph size={23} />
        </button>
      </div>
    </div>
  );
}

function MessageView({ id }: { id: string }) {
  const { items } = useStore(mailbox.store);
  const m = items.find((i) => i.id === id);
  if (!m)
    return (
      <div className="mail-page">
        <div className="mail-nav">
          <button className="mail-back" onClick={() => navPop(nav)}>
            <BackIcon size={22} /> Zurück
          </button>
        </div>
        <div className="empty">E-Mail wurde gelöscht.</div>
      </div>
    );
  const fromName = m.fromName || m.fromAddress;
  const reply = () => {
    const quoted = m.text
      .split('\n')
      .map((l) => `> ${l}`)
      .join('\n');
    composeStore.open?.({
      subject: /^(aw|re):/i.test(m.subject) ? m.subject : `AW: ${m.subject}`,
      text: `\n\nAm ${new Date(m.time).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })} schrieb ${fromName}:\n${quoted}`,
      replyTo: m
    });
  };
  return (
    <div className="mail-page with-toolbar">
      <div className="mail-nav">
        <button className="mail-back" onClick={() => navPop(nav)}>
          <BackIcon size={22} /> {BOX_TITLES[boxOf(m)]}
        </button>
      </div>
      <div className="mail-head">
        <span className="mail-avatar">{initials(fromName)}</span>
        <span className="mail-head-main">
          <span className="mail-row-top">
            <b>{fromName}</b>
            <span className="mail-time">{formatListTime(m.time)}</span>
          </span>
          <span className="mail-to">An: {m.toName || m.toAddress}</span>
        </span>
      </div>
      <h2 className="mail-title">{m.subject}</h2>
      <div className="mail-meta">
        {new Date(m.time).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })} um {formatClock(m.time)}
        {m.junk && <> · im Spam-Ordner</>}
      </div>
      {m.status === 'failed' && <div className="notice error">{m.error || 'Nicht gesendet'}</div>}
      <div className="mail-body">{m.text}</div>
      <div className="mail-toolbar">
        <button
          className="mail-tool"
          aria-label="Löschen"
          onClick={() => {
            mailbox.remove(m.id);
            navPop(nav);
          }}
        >
          <TrashIcon size={22} />
        </button>
        {m.box === 'inbox' ? (
          <button className="mail-tool" onClick={reply} aria-label="Antworten">
            <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 6L4 12l6 6M4.5 12H14a6 6 0 0 1 6 6v1" />
            </svg>
          </button>
        ) : (
          <span />
        )}
        <button className="mail-tool" onClick={() => composeStore.open?.({ subject: '', text: '' })} aria-label="Neue E-Mail">
          <ComposeGlyph size={23} />
        </button>
      </div>
    </div>
  );
}

function Compose({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  useStore(profilesStore);
  const { persona } = useStore(settingsStore);
  const [subject, setSubject] = useState(draft.subject);
  const [text, setText] = useState(draft.text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const blocker = mailBlocker();
  const to = mailRecipient();

  const close = () => {
    setClosing(true);
    window.setTimeout(onClose, 260);
  };
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await mailbox.send(subject, text, draft.replyTo);
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`compose-layer${closing ? ' closing' : ''}`}>
      <div className="compose-sheet" role="dialog" aria-label="Neue E-Mail">
        <div className="compose-head">
          <button className="text-button" onClick={close}>
            Abbrechen
          </button>
          <b>{subject.trim() || 'Neue E-Mail'}</b>
          <button className="compose-send" onClick={() => void send()} disabled={busy || !!blocker || (!subject.trim() && !text.trim())} aria-label="Senden">
            {busy ? <span className="spinner" /> : <ArrowUpGlyph size={18} />}
          </button>
        </div>
        {blocker && (
          <div className="notice warn" style={{ margin: '8px 16px' }}>
            {blocker}
            <div className="notice-actions">
              <button onClick={() => openApp('settings', 'mail')}>Einstellungen öffnen</button>
            </div>
          </div>
        )}
        {error && (
          <div className="notice error" style={{ margin: '8px 16px' }}>
            {error}
          </div>
        )}
        <div className="compose-field">
          <span>An:</span>
          <span className="compose-chip" title={to.address}>
            {to.address ? to.name || to.address : 'Keine Adresse'}
          </span>
        </div>
        <div className="compose-field">
          <span>Kopie/Blindkopie, Von:</span>
          <span className="compose-from">{mailFromAddress()}</span>
        </div>
        <div className="compose-field">
          <span>Betreff:</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Betreff" autoFocus={!draft.replyTo} />
        </div>
        <textarea
          className="compose-body"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Nachricht"
          autoFocus={!!draft.replyTo}
          onFocus={(e) => draft.replyTo && e.currentTarget.setSelectionRange(0, 0)}
          placeholder={draft.replyTo ? '' : `\n\nViele Grüße\n${personaName(persona)}`}
        />
        <div className="compose-foot">
          Wird per SMTP von {mailFromAddress()} gesendet{to.address ? ` an ${to.address}` : ''}{draft.replyTo ? ' – als Antwort, damit Genesys Cloud sie der bestehenden Unterhaltung zuordnet' : ''}.
        </div>
      </div>
    </div>
  );
}

export function MailApp() {
  const [draft, setDraft] = useState<Draft | null>(null);
  composeStore.open = setDraft;
  useEffect(() => {
    mailbox.setActive(true);
    return () => mailbox.setActive(false);
  }, []);
  useRoute((route) => {
    if (route === 'compose') setDraft({ subject: '', text: '' });
    else if (route.startsWith('mail:')) {
      const id = route.slice(5);
      const item = mailbox.store.get().items.find((m) => m.id === id);
      queueMicrotask(() => mailbox.markRead(id));
      navReset(nav, ['boxes', `box:${item ? boxOf(item) : 'inbox'}`, `msg:${id}`]);
    }
  });
  return (
    <div className="mail-app">
      <StackView
        nav={nav}
        pageKey={(p) => p}
        render={(page) =>
          page === 'boxes' ? <MailboxList /> : page.startsWith('box:') ? <MessageList box={page.slice(4) as Box} /> : <MessageView id={page.slice(4)} />
        }
      />
      {draft && <Compose draft={draft} onClose={() => setDraft(null)} />}
    </div>
  );
}
