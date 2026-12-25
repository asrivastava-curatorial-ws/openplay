import { render } from 'preact';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/jetbrains-mono/800.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/700.css';
import './styles.css';
import { App } from './app/App';
import { WEB, keepOffline } from './app/offline';

render(<App />, document.getElementById('app')!);
if (WEB) keepOffline();

// warm up the bundled symbol/CJK fonts (used by icons, chess, shogi, xiangqi and mahjong)
if ((document as any).fonts?.load) {
  for (const f of ["700 20px 'OpenPlay Symbols'", "700 20px 'OpenPlay CJK'", "700 20px 'JetBrains Mono'", "400 20px 'Noto Sans Devanagari'"]) (document as any).fonts.load(f, f.includes('CJK') ? '王' : f.includes('Symbols') ? '♞' : f.includes('Deva') ? 'क' : 'A').catch(() => {});
}
