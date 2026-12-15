import { useState } from 'react';
import { useStore } from '../../lib/store';
import { mailbox, mailBlocker, mailRecipient, mailFromAddress } from '../../lib/email';
import { authStore, profilesStore, settingsStore, personaName } from '../../lib/controller';
import { openApp } from '../../lib/os';
import { initials } from '../ui';
import { createNav, navPop, navPush, navReset, StackView, useRoute } from './nav';
import { BackIcon, ComposeGlyph, SearchGlyph, ChevronGlyph, ArrowUpGlyph, formatListTime, formatClock } from './common';
import { TrashIcon } from '../Icons';

type Page = 'boxes' | 'box:inbox' | 'box:sent' | `msg:${string}`;
const nav = createNav<Page>('boxes');
navPush(nav, 'box:inbox');

interface Draft {
  subject: string;
  text: string;
  reply?: boolean;
}

const composeStore = { open: null as null | ((d: Draft) => void) };

function MailboxList() {
  const { items } = useStore(mailbox.store);
  const unread = items.filter((m) => m.box === 'inbox' && !m.read).length;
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

function MessageList({ box }: { box: 'inbox' | 'sent' }) {
  const { items, waiting } = useStore(mailbox.store);
  const list = items.filter((m) => m.box === box);
  const sending = list.some((m) => m.status === 'sending');
  return (
    <div className="mail-page with-toolbar">
      <div className="mail-nav">
        <button className="mail-back" onClick={() => navPop(nav)}>
          <BackIcon size={22} /> Postfächer
        </button>
        <span className="mail-nav-btn">Bearbeiten</span>
      </div>
      <h1 className="large-title">{box === 'inbox' ? 'Eingang' : 'Gesendet'}</h1>
      <div className="mail-search" aria-hidden="true">
        <SearchGlyph size={15} /> Suchen
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <div className="empty-title">{box === 'inbox' ? 'Keine E-Mails' : 'Nichts gesendet'}</div>
          {box === 'inbox' ? 'Antworten aus dem Agent Desktop erscheinen hier, sobald der Agent die E-Mail beantwortet hat.' : 'Neue E-Mail über das Symbol unten rechts schreiben.'}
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
        <span className="mail-toolbar-status">{sending ? 'Senden …' : waiting > 0 ? `Warte auf Antworten (${waiting})` : 'Gerade aktualisiert'}</span>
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
      reply: true
    });
  };
  return (
    <div className="mail-page with-toolbar">
      <div className="mail-nav">
        <button className="mail-back" onClick={() => navPop(nav)}>
          <BackIcon size={22} /> {m.box === 'inbox' ? 'Eingang' : 'Gesendet'}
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
        {m.conversationId && <> · Interaktion {m.conversationId.slice(0, 8)}</>}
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
  useStore(authStore);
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
      await mailbox.send(subject, text);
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
            {to.name || to.address}
          </span>
        </div>
        <div className="compose-field">
          <span>Kopie/Blindkopie, Von:</span>
          <span className="compose-from">{mailFromAddress()}</span>
        </div>
        <div className="compose-field">
          <span>Betreff:</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Betreff" autoFocus={!draft.reply} />
        </div>
        <textarea
          className="compose-body"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Nachricht"
          autoFocus={draft.reply}
          onFocus={(e) => draft.reply && e.currentTarget.setSelectionRange(0, 0)}
          placeholder={draft.reply ? '' : `\n\nViele Grüße\n${personaName(persona)}`}
        />
        <div className="compose-foot">
          Wird als eingehende E-Mail-Interaktion in Genesys Cloud angelegt{draft.reply ? ' (Antworten erzeugen eine neue Interaktion)' : ''}.
        </div>
      </div>
    </div>
  );
}

export function MailApp() {
  const [draft, setDraft] = useState<Draft | null>(null);
  composeStore.open = setDraft;
  useRoute((route) => {
    if (route === 'compose') setDraft({ subject: '', text: '' });
    else if (route.startsWith('mail:')) {
      const id = route.slice(5);
      queueMicrotask(() => mailbox.markRead(id));
      navReset(nav, ['boxes', 'box:inbox', `msg:${id}`]);
    }
  });
  return (
    <div className="mail-app">
      <StackView
        nav={nav}
        pageKey={(p) => p}
        render={(page) =>
          page === 'boxes' ? <MailboxList /> : page === 'box:inbox' ? <MessageList box="inbox" /> : page === 'box:sent' ? <MessageList box="sent" /> : <MessageView id={page.slice(4)} />
        }
      />
      {draft && <Compose draft={draft} onClose={() => setDraft(null)} />}
    </div>
  );
}
