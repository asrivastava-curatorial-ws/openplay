import { useMemo, useState } from 'preact/hooks';
import { allGames } from '../games/catalog';
import { gamePacks } from '../core/gamepacks';
import type { Category, GameMeta } from '../core/types';
import { favourites, recents, saves, toggleFav, useStore, disk } from '../core/store';
import { GameIcon, Logo } from './GameIcon';
import { go } from './nav';
import { isTauri } from '../core/util';

export const CATS: { id: Category | 'all' | 'fav' | 'wifi' | 'packs'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'fav', label: '★ Favourites' },
  { id: 'wifi', label: 'WiFi multiplayer' },
  { id: 'cards', label: 'Cards' },
  { id: 'solitaire', label: 'Solitaire' },
  { id: 'casino', label: 'Casino' },
  { id: 'board', label: 'Board' },
  { id: 'traditional', label: 'Traditional' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'dice', label: 'Dice & party' },
  { id: 'puzzle', label: 'Puzzles' },
  { id: 'word', label: 'Words' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'packs', label: 'Game packs' },
];

const CAT_TITLE: Record<string, string> = Object.fromEntries(CATS.map((c) => [c.id, c.label]));

function Tile({ g, fav }: { g: GameMeta; fav: boolean }) {
  const p = g.players[0] === g.players[1] ? `${g.players[0]}P` : `${g.players[0]}–${g.players[1]}P`;
  return (
    <div class="tile" role="button" tabIndex={0} onClick={() => go('/play/' + g.id)} onKeyDown={(e) => e.key === 'Enter' && go('/play/' + g.id)}>
      <button class={'fav' + (fav ? ' on' : '')} title={fav ? 'Remove from favourites' : 'Add to favourites'} onClick={(e) => { e.stopPropagation(); toggleFav(g.id); }}>{fav ? '★' : '☆'}</button>
      <GameIcon icon={g.icon} />
      <div class="nm">{g.name}</div>
      <div class="bl">{g.blurb}</div>
      <div class="tags">
        <span class="tag">{p}</span>
        {g.lan && <span class="tag wifi">WiFi</span>}
        {g.ai && g.players[1] > 1 && <span class="tag">vs CPU</span>}
        {g.id.startsWith('pack-') && <span class="tag pack">Pack</span>}
      </div>
    </div>
  );
}

export function Launcher() {
  const favs = useStore(favourites);
  const rec = useStore(recents);
  const packs = useStore(gamePacks);
  const GAMES = useMemo(() => allGames(packs), [packs]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>(() => disk.get('cat', 'all'));
  const pick = (c: string) => { setCat(c); disk.set('cat', c); };

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return GAMES.filter((g) => {
      if (s && !(g.name.toLowerCase().includes(s) || g.blurb.toLowerCase().includes(s) || (g.tags || []).some((t) => t.includes(s)))) return false;
      if (cat === 'all') return true;
      if (cat === 'fav') return favs.includes(g.id);
      if (cat === 'wifi') return !!g.lan;
      if (cat === 'packs') return g.id.startsWith('pack-');
      return g.cat === cat;
    });
  }, [q, cat, favs, GAMES]);

  const saved = useMemo(() => GAMES.filter((g) => saves.get(g.id)), [rec]);
  const recent = rec.map((id) => GAMES.find((g) => g.id === id)).filter(Boolean) as GameMeta[];
  const grouped = cat === 'all' && !q.trim();

  return (
    <div>
      <div class="top">
        <div class="bar">
          <div class="logo"><Logo /> OpenPlay</div>
          <div class="search"><input type="text" placeholder={`Search ${GAMES.length} games…`} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Search games" /></div>
          {isTauri() && <button class="btn" onClick={() => go('/join')}>Join WiFi game</button>}
          <button class="btn icon" onClick={() => go('/settings')} title="Settings" aria-label="Settings">⚙</button>
          <button class="btn icon" onClick={() => go('/about')} title="About" aria-label="About">ⓘ</button>
        </div>
        <div class="chips">
          {CATS.filter((c) => c.id !== 'packs' || packs.length).map((c) => <button key={c.id} class={'chip' + (cat === c.id ? ' on' : '')} onClick={() => pick(c.id)}>{c.label}</button>)}
        </div>
      </div>
      <div class="wrap">
        {grouped && saved.length > 0 && (
          <>
            <div class="sect"><h2>Continue</h2><span class="muted">saved games</span></div>
            <div class="grid">{saved.slice(0, 6).map((g) => <Tile key={g.id} g={g} fav={favs.includes(g.id)} />)}</div>
          </>
        )}
        {grouped && recent.length > 0 && (
          <>
            <div class="sect"><h2>Recently played</h2></div>
            <div class="grid">{recent.slice(0, 6).map((g) => <Tile key={g.id} g={g} fav={favs.includes(g.id)} />)}</div>
          </>
        )}
        {grouped ? (
          CATS.slice(3).filter((c) => c.id !== 'packs').map((c) => {
            const gs = list.filter((g) => g.cat === c.id);
            if (!gs.length) return null;
            return (
              <div key={c.id}>
                <div class="sect"><h2>{c.label}</h2><span class="muted">{gs.length}</span></div>
                <div class="grid">{gs.map((g) => <Tile key={g.id} g={g} fav={favs.includes(g.id)} />)}</div>
              </div>
            );
          })
        ) : (
          <>
            <div class="sect"><h2>{q.trim() ? 'Search results' : CAT_TITLE[cat]}</h2><span class="muted">{list.length}</span></div>
            {list.length ? <div class="grid">{list.map((g) => <Tile key={g.id} g={g} fav={favs.includes(g.id)} />)}</div> : <div class="empty">{cat === 'fav' ? 'Tap ☆ on any game to add it here.' : cat === 'packs' ? 'Install game packs in Settings.' : 'No games match.'}</div>}
          </>
        )}
      </div>
    </div>
  );
}
