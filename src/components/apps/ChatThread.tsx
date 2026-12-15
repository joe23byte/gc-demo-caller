import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../../lib/store';
import { messaging, type ChatMessage, type ChatCard, type ChannelState } from '../../lib/messaging';
import { activeProfile, profilesStore } from '../../lib/controller';
import { openApp } from '../../lib/os';
import type { ChannelId } from '../../lib/storage';
import { BrandArt } from '../os/AppIcons';
import {
  ActionSheet,
  BackIcon,
  CallIcon,
  VideoIcon,
  CameraIcon,
  MicGlyph,
  PlusGlyph,
  ImageGlyph,
  StickerGlyph,
  SendGlyph,
  ArrowUpGlyph,
  ThumbGlyph,
  InfoGlyph,
  VerifiedBadge,
  Ticks,
  brandHandle,
  callService,
  formatClock,
  formatDayLabel
} from './common';

export type ChatSkin = ChannelId;

/* ---------------- Rich text (bot messages may contain Markdown) ---------------- */

const TOKEN = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])|\*\*([^*]+)\*\*|\*([^*\n]+)\*|_([^_\n]+)_/g;

function renderLine(line: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of line.matchAll(TOKEN)) {
    const index = m.index ?? 0;
    if (index > last) out.push(line.slice(last, index));
    const key = `${keyBase}-${i++}`;
    if (m[1] && m[2])
      out.push(
        <a key={key} href={m[2]} target="_blank" rel="noreferrer noopener">
          {m[1]}
        </a>
      );
    else if (m[3])
      out.push(
        <a key={key} href={m[3]} target="_blank" rel="noreferrer noopener">
          {m[3]}
        </a>
      );
    else if (m[4]) out.push(<b key={key}>{m[4]}</b>);
    else out.push(<i key={key}>{m[5] ?? m[6]}</i>);
    last = index + m[0].length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

export function RichText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {renderLine(line, String(i))}
        </Fragment>
      ))}
    </>
  );
}

/* ---------------- Pieces ---------------- */

function Cards({ channel, cards }: { channel: ChannelId; cards: ChatCard[] }) {
  return (
    <div className={`chat-cards${cards.length > 1 ? ' carousel' : ''}`}>
      {cards.map((card, i) => (
        <div className="chat-card" key={i}>
          {card.image && <img src={card.image} alt="" loading="lazy" />}
          <div className="chat-card-body">
            <b>{card.title}</b>
            {card.description && <span>{card.description}</span>}
          </div>
          {card.actions.map((a, j) => (
            <button
              key={j}
              className="chat-card-action"
              onClick={() => {
                if (a.type === 'Link' && a.url) window.open(a.url, '_blank', 'noopener');
                else messaging.sendPostback(channel, a);
              }}
            >
              {a.text}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function Attachments({ items }: { items: NonNullable<ChatMessage['attachments']> }) {
  return (
    <>
      {items.map((a, i) =>
        a.mediaType.startsWith('image') || /\.(png|jpe?g|gif|webp)$/i.test(a.filename ?? '') ? (
          <a key={i} href={a.url} target="_blank" rel="noreferrer noopener" className="bubble-image">
            <img src={a.url} alt={a.filename ?? ''} loading="lazy" />
          </a>
        ) : (
          <a key={i} href={a.url} target="_blank" rel="noreferrer noopener" className="bubble-file">
            📎 {a.filename || 'Anhang'}
          </a>
        )
      )}
    </>
  );
}

function ConnectionNotice({ channel, state }: { channel: ChannelId; state: ChannelState }) {
  if (state.status === 'connected') return null;
  if (state.status === 'unconfigured')
    return (
      <div className="chat-setup">
        <b>Kanal nicht eingerichtet</b>
        <span>Für diesen Chat fehlt die Deployment-ID eines Genesys Cloud Messenger-Deployments.</span>
        <button onClick={() => openApp('settings', 'messaging')}>Einstellungen öffnen</button>
      </div>
    );
  return (
    <div className={`chat-conn ${state.status}`}>
      {state.status === 'connecting' && (
        <>
          <span className="spinner" /> Verbinde …
        </>
      )}
      {(state.status === 'offline' || state.status === 'error') && (
        <>
          {state.error || 'Nicht verbunden'}
          <button onClick={() => messaging.reconnect(channel)}>Erneut verbinden</button>
        </>
      )}
    </div>
  );
}

/* ---------------- Header per skin ---------------- */

function ThreadHeader({ skin, typing, onBack, onInfo }: { skin: ChatSkin; typing: boolean; onBack: () => void; onInfo: () => void }) {
  useStore(profilesStore);
  const brand = activeProfile().brand;
  const name = brand.name || 'Service';
  const call = () => callService(brand);

  if (skin === 'whatsapp')
    return (
      <header className="chat-head">
        <button className="chat-back" onClick={onBack} aria-label="Zurück">
          <BackIcon size={24} />
        </button>
        <button className="chat-who" onClick={onInfo}>
          <BrandArt brand={brand} size={36} round />
          <span className="chat-who-text">
            <b>
              {name} <VerifiedBadge size={14} />
            </b>
            <small>{typing ? 'schreibt …' : 'Business-Account'}</small>
          </span>
        </button>
        <button className="chat-icon" aria-label="Videoanruf" onClick={call}>
          <VideoIcon size={25} />
        </button>
        <button className="chat-icon" aria-label="Anrufen" onClick={call}>
          <CallIcon size={22} />
        </button>
      </header>
    );

  if (skin === 'instagram')
    return (
      <header className="chat-head">
        <button className="chat-back" onClick={onBack} aria-label="Zurück">
          <BackIcon size={24} />
        </button>
        <button className="chat-who" onClick={onInfo}>
          <BrandArt brand={brand} size={30} round />
          <span className="chat-who-text">
            <b>
              {name} <VerifiedBadge size={13} color="#3897f0" />
            </b>
            <small>{typing ? 'schreibt …' : brandHandle(brand)}</small>
          </span>
        </button>
        <button className="chat-icon" aria-label="Anrufen" onClick={call}>
          <CallIcon size={23} />
        </button>
        <button className="chat-icon" aria-label="Videoanruf" onClick={call}>
          <VideoIcon size={26} />
        </button>
      </header>
    );

  if (skin === 'messenger')
    return (
      <header className="chat-head">
        <button className="chat-back" onClick={onBack} aria-label="Zurück">
          <BackIcon size={24} />
        </button>
        <button className="chat-who" onClick={onInfo}>
          <span className="chat-avatar-online">
            <BrandArt brand={brand} size={36} round />
          </span>
          <span className="chat-who-text">
            <b>{name}</b>
            <small>{typing ? 'schreibt …' : 'Aktiv'}</small>
          </span>
        </button>
        <button className="chat-icon" aria-label="Anrufen" onClick={call}>
          <CallIcon size={22} />
        </button>
        <button className="chat-icon" aria-label="Videoanruf" onClick={call}>
          <VideoIcon size={25} />
        </button>
        <button className="chat-icon" aria-label="Info" onClick={onInfo}>
          <InfoGlyph size={22} />
        </button>
      </header>
    );

  return (
    <header className="chat-head">
      <button className="chat-back" onClick={onBack} aria-label="Zurück">
        <BackIcon size={24} />
      </button>
      <button className="chat-who" onClick={onInfo}>
        <BrandArt brand={{ ...brand, color: '#ffffff33' }} size={36} round />
        <span className="chat-who-text">
          <b>{brand.appName || name}</b>
          <small>{typing ? 'schreibt …' : 'Kundenservice · online'}</small>
        </span>
      </button>
      <button className="chat-icon" aria-label="Service anrufen" onClick={call}>
        <CallIcon size={22} />
      </button>
    </header>
  );
}

function ThreadIntro({ skin }: { skin: ChatSkin }) {
  const brand = activeProfile().brand;
  const name = brand.name || 'Service';
  if (skin === 'whatsapp')
    return (
      <>
        <div className="wa-notice">🔒 Simulation: Dieser Chat läuft über Genesys Cloud Web Messaging und wird wie ein WhatsApp-Business-Chat dargestellt.</div>
        <div className="wa-notice business">Dieses Unternehmen verwendet einen sicheren Dienst, um Unterhaltungen zu verwalten.</div>
      </>
    );
  if (skin === 'app')
    return (
      <div className="app-chat-intro">
        <b>{brand.tagline || 'Wie können wir helfen?'}</b>
        <span>Unser digitaler Assistent hilft sofort – bei Bedarf übernimmt ein Mitarbeiter.</span>
      </div>
    );
  return (
    <div className="ig-intro">
      <BrandArt brand={brand} size={88} round />
      <b>
        {name} <VerifiedBadge size={15} color="#3897f0" />
      </b>
      <span>{skin === 'instagram' ? `${brandHandle(brand)} · Instagram` : 'Messenger · Unternehmen'}</span>
      <span className="ig-intro-sub">{brand.tagline}</span>
      <button className="ig-intro-btn">Profil ansehen</button>
    </div>
  );
}

function Composer({ skin, channel, disabled }: { skin: ChatSkin; channel: ChannelId; disabled: boolean }) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 110)}px`;
  }, [text]);

  const send = () => {
    if (!text.trim() || disabled) return;
    messaging.sendText(channel, text);
    setText('');
    ref.current?.focus();
  };
  const has = !!text.trim();
  const placeholder = skin === 'messenger' ? 'Aa' : skin === 'instagram' ? 'Nachricht …' : skin === 'app' ? 'Ihre Nachricht' : '';

  const input = (
    <textarea
      ref={ref}
      rows={1}
      value={text}
      placeholder={placeholder}
      disabled={disabled}
      aria-label="Nachricht"
      onChange={(e) => {
        setText(e.target.value);
        if (e.target.value.trim()) messaging.typing(channel);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          send();
        }
      }}
    />
  );

  if (skin === 'whatsapp')
    return (
      <div className="composer">
        <button className="composer-icon" aria-label="Anhang" tabIndex={-1}>
          <PlusGlyph size={26} />
        </button>
        <div className="composer-field">
          {input}
          <StickerGlyph size={22} className="composer-inner-icon" />
        </div>
        {has ? (
          <button className="composer-send" onClick={send} aria-label="Senden">
            <SendGlyph size={19} />
          </button>
        ) : (
          <>
            <button className="composer-icon" aria-label="Kamera" tabIndex={-1}>
              <CameraIcon size={25} />
            </button>
            <button className="composer-icon" aria-label="Sprachnachricht" tabIndex={-1}>
              <MicGlyph size={24} />
            </button>
          </>
        )}
      </div>
    );

  if (skin === 'instagram')
    return (
      <div className="composer">
        <div className="composer-field">
          <span className="ig-cam">
            <CameraIcon size={19} />
          </span>
          {input}
          {has ? (
            <button className="ig-send" onClick={send}>
              Senden
            </button>
          ) : (
            <span className="ig-tools">
              <MicGlyph size={22} />
              <ImageGlyph size={22} />
              <StickerGlyph size={22} />
            </span>
          )}
        </div>
      </div>
    );

  if (skin === 'messenger')
    return (
      <div className="composer">
        {!has && (
          <span className="ms-tools">
            <PlusGlyph size={24} />
            <CameraIcon size={24} />
            <ImageGlyph size={24} />
            <MicGlyph size={24} />
          </span>
        )}
        <div className="composer-field">{input}</div>
        {has ? (
          <button className="composer-send" onClick={send} aria-label="Senden">
            <SendGlyph size={22} />
          </button>
        ) : (
          <button className="composer-send" onClick={() => messaging.sendText(channel, '👍')} aria-label="Gefällt mir senden" disabled={disabled}>
            <ThumbGlyph size={24} />
          </button>
        )}
      </div>
    );

  return (
    <div className="composer">
      <div className="composer-field">{input}</div>
      <button className="composer-send" onClick={send} disabled={!has || disabled} aria-label="Senden">
        <ArrowUpGlyph size={20} />
      </button>
    </div>
  );
}

/* ---------------- Thread ---------------- */

const GROUP_GAP_MS = 5 * 60_000;
const dayOf = (ts: number) => new Date(ts).toDateString();

export function ChatThread({ channel, skin, onBack }: { channel: ChannelId; skin: ChatSkin; onBack: () => void }) {
  const all = useStore(messaging.store);
  const state = all[channel];
  const listRef = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState(false);
  const brand = activeProfile().brand;

  useEffect(() => {
    messaging.setVisible(channel);
    messaging.openedChat(channel);
    return () => messaging.setVisible(null);
  }, [channel]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.messages.length, state.agentTyping]);

  const messages = state.messages;
  const lastBusinessIndex = messages.map((m) => m.from).lastIndexOf('business');
  const lastCustomerIndex = messages.map((m) => m.from).lastIndexOf('customer');
  const lastReal = [...messages].reverse().find((m) => m.from !== 'system');
  const quickReplies = lastReal?.from === 'business' ? lastReal.quickReplies : undefined;
  const disabled = state.status === 'unconfigured';

  return (
    <div className={`chat-thread skin-${skin}`} style={{ ['--brand' as string]: brand.color }}>
      <ThreadHeader skin={skin} typing={state.agentTyping} onBack={onBack} onInfo={() => setInfo(true)} />
      <div className="chat-scroll" ref={listRef}>
        <ThreadIntro skin={skin} />
        <ConnectionNotice channel={channel} state={state} />
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const next = messages[i + 1];
          const newDay = !prev || dayOf(prev.time) !== dayOf(m.time);
          if (m.from === 'system')
            return (
              <Fragment key={m.id}>
                {newDay && <div className="chat-day">{formatDayLabel(m.time)}</div>}
                <div className="chat-system">{m.text}</div>
              </Fragment>
            );
          const first = newDay || !prev || prev.from !== m.from || m.time - prev.time > GROUP_GAP_MS;
          const last = !next || next.from !== m.from || next.time - m.time > GROUP_GAP_MS || dayOf(next.time) !== dayOf(m.time);
          const tick = m.status === 'sending' ? 'sending' : m.status === 'failed' ? 'failed' : i < lastBusinessIndex ? 'read' : 'sent';
          const hasBubble = !!m.text || !!m.attachments?.length;
          return (
            <Fragment key={m.id}>
              {newDay && <div className="chat-day">{formatDayLabel(m.time)}</div>}
              {first && skin !== 'whatsapp' && <div className="chat-time">{formatClock(m.time)}</div>}
              <div className={`msg ${m.from}${first ? ' first' : ''}${last ? ' last' : ''}`}>
                {m.from === 'business' && skin !== 'whatsapp' && (
                  <span className="msg-avatar">{last && (m.sender?.image ? <img src={m.sender.image} alt="" /> : <BrandArt brand={brand} size={28} round />)}</span>
                )}
                <div className="msg-col">
                  {first && m.from === 'business' && m.sender?.name && skin === 'app' && <span className="msg-sender">{m.sender.name}</span>}
                  {hasBubble && (
                    <div className="bubble">
                      {m.attachments && <Attachments items={m.attachments} />}
                      {m.text && (
                        <span className="bubble-text">
                          <RichText text={m.text} />
                        </span>
                      )}
                      {skin === 'whatsapp' && (
                        <span className="bubble-meta">
                          {formatClock(m.time)}
                          {m.from === 'customer' && <Ticks state={tick} />}
                        </span>
                      )}
                    </div>
                  )}
                  {m.cards && <Cards channel={channel} cards={m.cards} />}
                </div>
              </div>
              {m.status === 'failed' && (
                <button className="msg-retry" onClick={() => messaging.retry(channel, m.id)}>
                  {m.error || 'Nicht zugestellt'} · Erneut senden
                </button>
              )}
              {skin !== 'whatsapp' && i === lastCustomerIndex && m.status !== 'failed' && (
                <div className="msg-status">{m.status === 'sending' ? 'Wird gesendet …' : i < lastBusinessIndex ? 'Gesehen' : 'Zugestellt'}</div>
              )}
            </Fragment>
          );
        })}
        {state.agentTyping && (
          <div className="msg business first last typing">
            {skin !== 'whatsapp' && (
              <span className="msg-avatar">
                <BrandArt brand={brand} size={28} round />
              </span>
            )}
            <div className="bubble">
              <span className="typing-dots">
                <i />
                <i />
                <i />
              </span>
            </div>
          </div>
        )}
      </div>
      {quickReplies && quickReplies.length > 0 && (
        <div className="quick-replies">
          {quickReplies.map((q) => (
            <button key={q.payload + q.text} onClick={() => messaging.sendQuickReply(channel, q)}>
              {q.text}
            </button>
          ))}
        </div>
      )}
      <Composer skin={skin} channel={channel} disabled={disabled} />
      {info && (
        <ActionSheet
          title={brand.name || 'Service'}
          message="Simulierter Kanal über Genesys Cloud Web Messaging"
          onClose={() => setInfo(false)}
          actions={[
            ...(brand.servicePhone.trim() ? [{ label: `Anrufen (${brand.servicePhone.trim()})`, onSelect: () => callService(brand) }] : []),
            { label: 'Erneut verbinden', onSelect: () => messaging.reconnect(channel) },
            { label: 'Kanal-Einstellungen', onSelect: () => openApp('settings', 'messaging') },
            {
              label: 'Neue Unterhaltung starten',
              destructive: true,
              onSelect: () => messaging.reset(channel)
            }
          ]}
        />
      )}
    </div>
  );
}
