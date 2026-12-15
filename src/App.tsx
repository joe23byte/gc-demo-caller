import { useEffect } from 'react';
import { Device } from './components/os/Device';
import { activeProfile, isCompactWindow, profilesStore, settingsStore } from './lib/controller';
import { messaging } from './lib/messaging';
import { mailbox } from './lib/email';
import { osStore, showBanner } from './lib/os';

/** Keeps chat sessions and the mailbox in line with the active profile and routes new messages to banners. */
function useBackgroundServices() {
  useEffect(() => {
    const sync = () => {
      const profile = activeProfile();
      messaging.sync({ profile, persona: settingsStore.get().persona });
      mailbox.load(settingsStore.get().mailAccount.address);
    };
    sync();
    const unsubscribe = [profilesStore.subscribe(sync), settingsStore.subscribe(sync)];

    messaging.onIncoming = (channel, message) => {
      if (!settingsStore.get().notifications) return;
      const brand = activeProfile().brand;
      showBanner({
        app: channel,
        title: message.sender?.name && channel === 'app' ? message.sender.name : brand.name || 'Service',
        body: message.text || (message.cards ? 'Hat eine Karte gesendet' : 'Hat einen Anhang gesendet'),
        route: 'chat'
      });
    };
    mailbox.onIncoming = (item) => {
      if (!settingsStore.get().notifications || osStore.get().foreground === 'mail') return;
      showBanner({ app: 'mail', title: item.fromName || item.fromAddress, body: `${item.subject}\n${item.text.replace(/\s+/g, ' ').slice(0, 120)}`, route: `mail:${item.id}` });
    };

    return () => {
      unsubscribe.forEach((u) => u());
      messaging.onIncoming = null;
      mailbox.onIncoming = null;
    };
  }, []);
}

export function App() {
  useBackgroundServices();
  return (
    <div className={`app-shell${isCompactWindow ? ' compact' : ''}`}>
      <Device />
    </div>
  );
}
