import { useEffect } from 'preact/hooks';
import { settings, useStore } from '../core/store';
import { useRoute } from './nav';
import { Launcher } from './Launcher';
import { GameScreen } from './GameScreen';
import { SettingsPage } from './SettingsPage';
import { About } from './About';
import { JoinPage } from '../net/JoinPage';
import { RemoteClient } from '../net/RemoteClient';
import { isTauri } from '../core/util';

export function App() {
  const r = useRoute();
  const st = useStore(settings);
  useEffect(() => {
    document.documentElement.dataset.theme = st.theme;
  }, [st.theme]);
  // a phone that opened the host's address in its browser lands straight in the join screen
  const servedByHost = !isTauri() && typeof location !== 'undefined' && (/^478[0-4]0$/.test(location.port) || new URLSearchParams(location.search).has('remote'));
  if (r.startsWith('/remote') || (servedByHost && !r.startsWith('/play'))) return <RemoteClient />;
  if (r.startsWith('/play/')) return <GameScreen key={r} id={r.slice(6).split('?')[0]} />;
  if (r === '/settings') return <SettingsPage />;
  if (r === '/about') return <About />;
  if (r.startsWith('/join')) return <JoinPage />;
  return <Launcher />;
}
