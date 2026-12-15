import type { ReactNode } from 'react';
import { useStore } from '../../lib/store';
import { messaging, type ChannelState, type ChatMessage } from '../../lib/messaging';
import { activeProfile, profilesStore, settingsStore } from '../../lib/controller';
import { goHome } from '../../lib/os';
import type { BrandConfig } from '../../lib/storage';
import { BrandArt } from '../os/AppIcons';
import { ChatThread } from './ChatThread';
import { createNav, navPop, navPush, navReset, StackView, useRoute, type Nav } from './nav';
import {
  BackIcon,
  CameraIcon,
  ComposeGlyph,
  SearchGlyph,
  DotsGlyph,
  PlusGlyph,
  ChatsGlyph,
  PeopleGlyph,
  StatusGlyph,
  GearGlyph,
  CallIcon,
  VerifiedBadge,
  Ticks,
  personaHandle,
  formatListTime
} from './common';

type SocialChannel = 'whatsapp' | 'instagram' | 'messenger';
type Page = 'inbox' | 'thread';

const navs: Record<SocialChannel, Nav<Page>> = {
  whatsapp: createNav<Page>('inbox'),
  instagram: createNav<Page>('inbox'),
  messenger: createNav<Page>('inbox')
};

function preview(state: ChannelState): { message: ChatMessage | null; text: string } {
  if (state.agentTyping) return { message: null, text: 'schreibt …' };
  const message = [...state.messages].reverse().find((m) => m.from !== 'system') ?? null;
  if (!message) return { message: null, text: state.status === 'unconfigured' ? 'Kanal nicht eingerichtet' : 'Tippen, um zu chatten' };
  const text = message.text || (message.cards ? '🗂 Karte' : message.attachments ? '📎 Anhang' : '');
  return { message, text };
}

function Row({ channel, brand, state, onOpen }: { channel: SocialChannel; brand: BrandConfig; state: ChannelState; onOpen: () => void }) {
  const { message, text } = preview(state);
  const unread = state.unread > 0;
  const time = message ? formatListTime(message.time) : '';
  const lastBusiness = state.messages.map((m) => m.from).lastIndexOf('business');
  const index = message ? state.messages.indexOf(message) : -1;
  const tick = message?.status === 'sending' ? 'sending' : message?.status === 'failed' ? 'failed' : index < lastBusiness ? 'read' : 'sent';
  const mine = message?.from === 'customer';
  const name = brand.name || 'Service';

  return (
    <button className={`inbox-row${unread ? ' unread' : ''}`} onClick={onOpen}>
      <span className={channel === 'messenger' ? 'chat-avatar-online' : ''}>
        <BrandArt brand={brand} size={channel === 'whatsapp' ? 52 : 56} round />
      </span>
      <span className="inbox-main">
        <span className="inbox-top">
          <b>
            {name} {channel !== 'messenger' && <VerifiedBadge size={14} color={channel === 'whatsapp' ? '#25D366' : '#3897f0'} />}
          </b>
          {channel === 'whatsapp' && <span className="inbox-time">{time}</span>}
        </span>
        <span className="inbox-preview">
          {channel === 'whatsapp' && mine && <Ticks state={tick} />}
          <span className="inbox-text">
            {channel !== 'whatsapp' && mine ? 'Du: ' : ''}
            {text}
          </span>
          {channel !== 'whatsapp' && time && <span className="inbox-time"> · {time}</span>}
        </span>
      </span>
      {channel === 'whatsapp' && unread && <span className="inbox-badge">{state.unread}</span>}
      {channel !== 'whatsapp' && unread && <span className="inbox-dot" />}
      {channel === 'instagram' && !unread && <CameraIcon size={24} className="inbox-cam" />}
    </button>
  );
}

function SearchPill({ text = 'Suchen' }: { text?: string }) {
  return (
    <div className="inbox-search" aria-hidden="true">
      <SearchGlyph size={16} /> {text}
    </div>
  );
}

function TabBar({ items }: { items: { icon: ReactNode; label: string; active?: boolean; badge?: number }[] }) {
  return (
    <nav className="inbox-tabbar" aria-hidden="true">
      {items.map((t) => (
        <span key={t.label} className={t.active ? 'active' : ''}>
          {t.icon}
          {t.label}
          {!!t.badge && <i>{t.badge}</i>}
        </span>
      ))}
    </nav>
  );
}

function Inbox({ channel, onOpen }: { channel: SocialChannel; onOpen: () => void }) {
  useStore(profilesStore);
  useStore(settingsStore);
  const state = useStore(messaging.store)[channel];
  const brand = activeProfile().brand;
  const row = <Row channel={channel} brand={brand} state={state} onOpen={onOpen} />;

  if (channel === 'whatsapp')
    return (
      <div className="inbox">
        <div className="inbox-nav">
          <span className="inbox-round">
            <DotsGlyph size={20} />
          </span>
          <span className="inbox-nav-right">
            <CameraIcon size={24} />
            <span className="inbox-round green">
              <PlusGlyph size={18} />
            </span>
          </span>
        </div>
        <h1 className="inbox-title">Chats</h1>
        <SearchPill text="Meta AI fragen oder suchen" />
        <div className="inbox-chips" aria-hidden="true">
          <span className="active">Alle</span>
          <span>Ungelesen{state.unread ? ` ${state.unread}` : ''}</span>
          <span>Favoriten</span>
          <span>Gruppen</span>
        </div>
        <div className="inbox-list">{row}</div>
        <div className="inbox-foot">🔒 Deine privaten Nachrichten sind Ende-zu-Ende-verschlüsselt (Simulation)</div>
        <TabBar
          items={[
            { icon: <StatusGlyph size={25} />, label: 'Aktuelles' },
            { icon: <CallIcon size={24} />, label: 'Anrufe' },
            { icon: <PeopleGlyph size={25} />, label: 'Communitys' },
            { icon: <ChatsGlyph size={25} />, label: 'Chats', active: true, badge: state.unread },
            { icon: <GearGlyph size={25} />, label: 'Einstellungen' }
          ]}
        />
      </div>
    );

  if (channel === 'instagram')
    return (
      <div className="inbox">
        <div className="inbox-nav">
          <button className="inbox-plain" aria-label="Zurück zum Home-Bildschirm" onClick={() => goHome()}>
            <BackIcon size={26} />
          </button>
          <b className="inbox-handle">{personaHandle()} ⌄</b>
          <ComposeGlyph size={25} />
        </div>
        <SearchPill />
        <div className="inbox-section">
          <b>Nachrichten</b>
          <span>Anfragen</span>
        </div>
        <div className="inbox-list">{row}</div>
      </div>
    );

  return (
    <div className="inbox">
      <div className="inbox-nav">
        <span className="inbox-plain">
          <span className="ms-menu">☰</span>
        </span>
        <span className="inbox-nav-right">
          <span className="inbox-round">
            <ComposeGlyph size={19} />
          </span>
        </span>
      </div>
      <h1 className="inbox-title">Chats</h1>
      <SearchPill text="Meta AI fragen oder suchen" />
      <div className="inbox-list">{row}</div>
      <TabBar
        items={[
          { icon: <ChatsGlyph size={25} />, label: 'Chats', active: true, badge: state.unread },
          { icon: <StatusGlyph size={25} />, label: 'Storys' },
          { icon: <span className="ms-menu">☰</span>, label: 'Menü' }
        ]}
      />
    </div>
  );
}

export function ChatApp({ channel }: { channel: SocialChannel }) {
  const nav = navs[channel];
  useRoute((route) => {
    if (route === 'chat') navReset(nav, ['inbox', 'thread']);
  });
  return (
    <div className={`chat-app skin-${channel}`}>
      <StackView
        nav={nav}
        pageKey={(p) => p}
        render={(page) => (page === 'inbox' ? <Inbox channel={channel} onOpen={() => navPush(nav, 'thread')} /> : <ChatThread channel={channel} skin={channel} onBack={() => navPop(nav)} />)}
      />
    </div>
  );
}
