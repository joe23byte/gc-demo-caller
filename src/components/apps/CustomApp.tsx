import type { ReactNode } from 'react';
import { useStore } from '../../lib/store';
import { messaging } from '../../lib/messaging';
import { activeProfile, profilesStore, settingsStore, showToast } from '../../lib/controller';
import { openApp } from '../../lib/os';
import { BrandArt } from '../os/AppIcons';
import { ChatThread } from './ChatThread';
import { createNav, navPop, navPush, navReset, StackView, useRoute } from './nav';
import { CallIcon, ChatsGlyph, DocGlyph, HomeGlyph, MailGlyph, PeopleGlyph, ChevronGlyph, callService } from './common';

type Page = 'home' | 'chat';
const nav = createNav<Page>('home');

function greeting() {
  const h = new Date().getHours();
  return h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend';
}

function Tile({ icon, title, sub, onClick, badge, primary }: { icon: ReactNode; title: string; sub: string; onClick: () => void; badge?: number; primary?: boolean }) {
  return (
    <button className={`ca-tile${primary ? ' primary' : ''}`} onClick={onClick}>
      <span className="ca-tile-icon">{icon}</span>
      <span className="ca-tile-text">
        <b>{title}</b>
        <small>{sub}</small>
      </span>
      {!!badge && <span className="ca-badge">{badge}</span>}
      <ChevronGlyph size={16} className="ca-chev" />
    </button>
  );
}

function Home({ onChat }: { onChat: () => void }) {
  useStore(profilesStore);
  const { persona } = useStore(settingsStore);
  const chat = useStore(messaging.store).app;
  const profile = activeProfile();
  const brand = profile.brand;
  const soon = () => showToast('Nur Dekoration in der Demo.');

  return (
    <div className="ca-home">
      <header className="ca-hero">
        <div className="ca-brand">
          <BrandArt brand={{ ...brand, color: '#ffffff26' }} size={44} />
          <span>
            <b>{brand.name || 'Service'}</b>
            <small>{brand.tagline}</small>
          </span>
        </div>
        <div className="ca-greeting">
          {greeting()}
          {persona.firstName ? `, ${persona.firstName}` : ''}!
        </div>
        <div className="ca-sub">{persona.customerId ? `Kundennummer ${persona.customerId}` : 'Wie können wir Ihnen helfen?'}</div>
      </header>

      <div className="ca-body">
        <div className="ca-section">Kontakt</div>
        <Tile primary icon={<ChatsGlyph size={22} />} title="Chat mit uns" sub={chat.agentTyping ? 'schreibt …' : 'Digitaler Assistent · rund um die Uhr'} badge={chat.unread} onClick={onChat} />
        <Tile icon={<CallIcon size={21} />} title="Anrufen" sub={brand.servicePhone.trim() || 'Service-Nummer in den Einstellungen hinterlegen'} onClick={() => callService(brand)} />
        {profile.email.enabled && <Tile icon={<MailGlyph size={22} />} title="Nachricht schreiben" sub={profile.email.toAddress.trim() || 'per E-Mail'} onClick={() => openApp('mail', 'compose')} />}

        <div className="ca-section">Mein Bereich</div>
        <div className="ca-grid">
          <button onClick={soon}>
            <DocGlyph size={24} />
            Dokumente
          </button>
          <button onClick={soon}>
            <PeopleGlyph size={24} />
            Meine Daten
          </button>
          <button onClick={soon}>
            <HomeGlyph size={24} />
            Leistungen
          </button>
          <button onClick={soon}>
            <MailGlyph size={24} />
            Postfach
          </button>
        </div>
      </div>

      <nav className="ca-tabbar" aria-hidden="true">
        <span className="active">
          <HomeGlyph size={24} />
          Start
        </span>
        <span>
          <MailGlyph size={24} />
          Postfach
        </span>
        <span>
          <ChatsGlyph size={24} />
          Service
        </span>
        <span>
          <PeopleGlyph size={24} />
          Profil
        </span>
      </nav>
    </div>
  );
}

export function CustomApp() {
  useStore(profilesStore);
  useRoute((route) => {
    if (route === 'chat') navReset(nav, ['home', 'chat']);
  });
  const brand = activeProfile().brand;
  return (
    <div className="custom-app" style={{ ['--brand' as string]: brand.color }}>
      <StackView nav={nav} pageKey={(p) => p} render={(page) => (page === 'home' ? <Home onChat={() => navPush(nav, 'chat')} /> : <ChatThread channel="app" skin="app" onBack={() => navPop(nav)} />)} />
    </div>
  );
}
