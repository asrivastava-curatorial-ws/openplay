/** Game packs: games anyone can write in plain JavaScript against the OpenPlay pack API
 *  (docs/GAME-PACKS.md) and share as a .zip with an openplay.json manifest. A pack is checked as it
 *  is installed, kept on this device (IndexedDB) and run in a sandboxed frame that has no network,
 *  no access to the app, its storage or the device — only the small message API in PackRunner. */
import { unzipSync } from 'fflate';
import { store } from './store';
import type { Category, GameMeta, OptionDef } from './types';

export const PACK_API = 1;
export const PACK_LIMITS = { bytes: 30 * 1024 * 1024, files: 400, icon: 200 * 1024 };
export const PACK_CATS: Category[] = ['cards', 'solitaire', 'casino', 'board', 'traditional', 'strategy', 'dice', 'puzzle', 'word', 'arcade'];

export interface PackManifest {
  /** the pack API version the game was written for (1) */
  openplay: number;
  id: string;
  name: string;
  version: string;
  blurb: string;
  author?: string;
  description?: string;
  category: Category;
  players: [number, number];
  /** the script that starts the game */
  entry: string;
  /** more classic scripts to run first, in order (libraries, levels) */
  scripts?: string[];
  /** run the entry as an ES module */
  module?: boolean;
  icon?: string;
  /** how to play, in Markdown — or the name of a .md file in the pack */
  rules?: string;
  options?: OptionDef[];
  /** the game can play seats itself, so the setup screen offers Computer as well as Human */
  computer?: boolean;
  license?: string;
  homepage?: string;
}
export interface PackInfo { m: PackManifest; size: number; files: number; added: number; icon?: string; rules: string }
export type PackFiles = Record<string, Uint8Array>;

/** what is installed (the files themselves live in IndexedDB) */
export const gamePacks = store<PackInfo[]>('gamepacks', []);
export const packGameId = (id: string) => 'pack-' + id;

const MIME: Record<string, string> = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const ext = (p: string) => (p.split('.').pop() || '').toLowerCase();
const text = (b: Uint8Array) => new TextDecoder().decode(b);

class PackError extends Error {}
const fail = (m: string): never => { throw new PackError(m); };

function cleanOptions(raw: unknown): OptionDef[] | undefined {
  if (raw == null) return undefined;
  if (!Array.isArray(raw) || raw.length > 12) fail('"options" must be a list of at most 12 options.');
  return (raw as any[]).map((o, i): OptionDef => {
    const where = `Option ${i + 1}`;
    if (!o || typeof o !== 'object') fail(`${where} must be an object.`);
    if (typeof o.key !== 'string' || !/^[A-Za-z][\w-]{0,30}$/.test(o.key)) fail(`${where} needs a "key" made of letters and digits.`);
    if (typeof o.label !== 'string' || !o.label.trim()) fail(`${where} needs a "label".`);
    if (!['select', 'toggle', 'number'].includes(o.type)) fail(`${where}: "type" must be select, toggle or number.`);
    const d: OptionDef = { key: o.key, label: String(o.label).slice(0, 40), type: o.type, default: o.default };
    if (o.type === 'toggle') d.default = !!o.default;
    if (o.type === 'number') {
      const mn = Number(o.min ?? 0), mx = Number(o.max ?? 100), df = Number(o.default ?? mn);
      if (![mn, mx, df].every(Number.isFinite) || mn > mx) fail(`${where}: "min", "max" and "default" must be numbers.`);
      Object.assign(d, { min: mn, max: mx, default: Math.max(mn, Math.min(mx, df)) });
    }
    if (o.type === 'select') {
      if (!Array.isArray(o.choices) || !o.choices.length || o.choices.length > 20) fail(`${where}: a select needs 1 to 20 "choices".`);
      d.choices = o.choices.map((c: any) => (c && typeof c === 'object' ? { value: c.value, label: String(c.label ?? c.value).slice(0, 30) } : { value: c, label: String(c).slice(0, 30) }));
      if (d.choices!.some((c) => !['string', 'number', 'boolean'].includes(typeof c.value))) fail(`${where}: choice values must be text, numbers or true/false.`);
      if (!d.choices!.some((c) => c.value === o.default)) d.default = d.choices![0].value;
    }
    return d;
  });
}

/** unzip and check a pack; throws a readable message when something is wrong */
export function readPack(zip: Uint8Array): { m: PackManifest; files: PackFiles } {
  if (zip.length > PACK_LIMITS.bytes) fail('That pack is too big (30 MB at most).');
  let raw: PackFiles;
  try { raw = unzipSync(zip); } catch { return fail('That is not a .zip file (or it is damaged).'); }
  return checkFiles(raw);
}

/** check a pack's files (from a zip or a folder) */
export function checkFiles(raw: PackFiles): { m: PackManifest; files: PackFiles } {
  let paths = Object.keys(raw).filter((p) => !p.endsWith('/') && !/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/.test(p));
  // a zipped folder: drop the folder name in front of every file
  if (!paths.includes('openplay.json')) {
    const top = paths.find((p) => /^[^/]+\/openplay\.json$/.test(p));
    if (!top) fail('No openplay.json found — every pack needs one at its top level.');
    const pre = top!.slice(0, top!.indexOf('/') + 1);
    paths = paths.filter((p) => p.startsWith(pre));
    raw = Object.fromEntries(paths.map((p) => [p.slice(pre.length), raw[p]]));
    paths = Object.keys(raw);
  }
  if (paths.length > PACK_LIMITS.files) fail(`Too many files in the pack (${PACK_LIMITS.files} at most).`);
  let size = 0;
  for (const p of paths) {
    if (p.startsWith('/') || p.split('/').some((s) => s === '..' || s === '') || /[\\:*?"<>|\x00-\x1f]/.test(p)) fail(`Bad file name in the pack: ${p}`);
    size += raw[p].length;
  }
  if (size > PACK_LIMITS.bytes) fail('The files in that pack add up to more than 30 MB.');
  let j: any;
  try { j = JSON.parse(text(raw['openplay.json'])); } catch (e) { return fail(`openplay.json is not valid JSON: ${(e as Error).message}`); }
  if (!j || typeof j !== 'object') fail('openplay.json must hold an object.');
  if (j.openplay !== PACK_API) fail(j.openplay > PACK_API ? 'This pack needs a newer version of OpenPlay.' : 'openplay.json must say "openplay": 1.');
  if (typeof j.id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,39}$/.test(j.id)) fail('"id" must be 2–40 lower-case letters, digits or dashes, like "star-catcher".');
  if (typeof j.name !== 'string' || !j.name.trim() || j.name.length > 40) fail('"name" must be 1–40 characters.');
  if (typeof j.entry !== 'string' || !raw[j.entry] || !/\.m?js$/.test(j.entry)) fail('"entry" must name a .js file in the pack.');
  const scripts: string[] = j.scripts == null ? [] : Array.isArray(j.scripts) ? j.scripts : fail('"scripts" must be a list of .js files.');
  for (const s of scripts) if (typeof s !== 'string' || !raw[s] || !/\.js$/.test(s)) fail(`"scripts" names a missing file: ${s}`);
  const players = j.players == null ? [1, 1] : j.players;
  if (!Array.isArray(players) || players.length !== 2 || !players.every((n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 8) || players[0] > players[1]) fail('"players" must look like [1, 2]: the fewest and the most players, 1 to 8.');
  const category: Category = j.category == null ? 'arcade' : PACK_CATS.includes(j.category) ? j.category : fail(`"category" must be one of: ${PACK_CATS.join(', ')}.`);
  if (j.icon != null && (typeof j.icon !== 'string' || !raw[j.icon] || !MIME[ext(j.icon)])) fail('"icon" must name an .svg, .png, .jpg or .webp file in the pack.');
  if (j.icon && raw[j.icon].length > PACK_LIMITS.icon) fail('The icon is too big (200 KB at most).');
  const desc = typeof j.description === 'string' ? j.description.trim() : '';
  const blurb = (typeof j.blurb === 'string' && j.blurb.trim() ? j.blurb.trim() : desc.split(/(?<=[.!?])\s/)[0] || `A game pack by ${j.author || 'someone'}.`).slice(0, 120);
  let rules = typeof j.rules === 'string' ? j.rules : '';
  if (/^[\w./-]+\.md$/.test(rules)) rules = raw[rules] ? text(raw[rules]) : fail(`"rules" names a missing file: ${rules}`);
  const m: PackManifest = {
    openplay: PACK_API, id: j.id, name: j.name.trim(), version: String(j.version ?? '1.0.0').slice(0, 20), blurb, author: typeof j.author === 'string' ? j.author.slice(0, 60) : undefined,
    description: desc.slice(0, 600) || undefined, category, players: [players[0], players[1]], entry: j.entry, scripts, module: !!j.module, icon: j.icon, rules: rules.slice(0, 20000),
    options: cleanOptions(j.options), computer: !!j.computer, license: typeof j.license === 'string' ? j.license.slice(0, 40) : undefined, homepage: typeof j.homepage === 'string' && /^https?:\/\//.test(j.homepage) ? j.homepage : undefined,
  };
  return { m, files: raw };
}

// ------------------------------------------------------------------ storage
const DB = 'openplay-gamepacks', OS = 'files';
let dbp: Promise<IDBDatabase> | null = null;
const memory = new Map<string, PackFiles>();
function db(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('no IndexedDB'));
  return (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(OS);
    r.onsuccess = () => res(r.result);
    r.onerror = () => { dbp = null; rej(r.error); };
  }));
}
const req = <T,>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function putFiles(id: string, files: PackFiles) {
  try { const d = await db(); await req(d.transaction(OS, 'readwrite').objectStore(OS).put(files, id)); }
  catch { memory.set(id, files); } // storage is off: keep it for this session only
}
export async function packFiles(id: string): Promise<PackFiles | null> {
  if (memory.has(id)) return memory.get(id)!;
  try { const d = await db(); return ((await req(d.transaction(OS, 'readonly').objectStore(OS).get(id))) as PackFiles) ?? null; } catch { return null; }
}
async function delFiles(id: string) { memory.delete(id); try { const d = await db(); await req(d.transaction(OS, 'readwrite').objectStore(OS).delete(id)); } catch { /* nothing stored */ } }

function iconUrl(m: PackManifest, files: PackFiles) {
  if (!m.icon) return undefined;
  const b = files[m.icon];
  if (ext(m.icon) === 'svg') return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(text(b))));
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:${MIME[ext(m.icon)]};base64,${btoa(s)}`;
}

/** install (or update) a checked pack */
export async function addGamePack(m: PackManifest, files: PackFiles): Promise<PackInfo> {
  const size = Object.values(files).reduce((n, b) => n + b.length, 0);
  await putFiles(m.id, files);
  const info: PackInfo = { m, size, files: Object.keys(files).length, added: Date.now(), icon: iconUrl(m, files), rules: m.rules || '' };
  gamePacks.set((all) => [...all.filter((p) => p.m.id !== m.id), info].sort((a, b) => a.m.name.localeCompare(b.m.name)));
  metaCache.delete(m.id);
  return info;
}
export async function installGamePack(zip: Uint8Array) { const { m, files } = readPack(zip); return addGamePack(m, files); }
export async function removeGamePack(id: string) { await delFiles(id); gamePacks.set((all) => all.filter((p) => p.m.id !== id)); metaCache.delete(id); try { localStorage.removeItem('openplay:packdata:' + id); } catch { /* storage off */ } }

// ------------------------------------------------------------------ in the launcher
const metaCache = new Map<string, { p: PackInfo; meta: GameMeta }>();
export function packMeta(p: PackInfo): GameMeta {
  const hit = metaCache.get(p.m.id);
  if (hit && hit.p === p) return hit.meta;
  const meta: GameMeta = {
    id: packGameId(p.m.id), name: p.m.name, cat: p.m.category, blurb: p.m.blurb, players: p.m.players, ai: !!p.m.computer,
    icon: { m: 'pack', t: p.m.name.trim()[0]?.toUpperCase() || '?', img: p.icon }, tags: ['pack', 'game pack', 'my games', ...(p.m.author ? [p.m.author.toLowerCase()] : [])],
    load: async () => {
      const [mod, files] = await Promise.all([import('../app/PackRunner'), packFiles(p.m.id)]);
      if (!files) throw new Error('its files are missing on this device — install the pack again');
      return { default: mod.packGame(p, files) };
    },
  };
  metaCache.set(p.m.id, { p, meta });
  return meta;
}
export const isPackId = (id: string) => id.startsWith('pack-');
