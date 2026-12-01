/** Game packs: the example packs pass the checks, bad packs are turned away with a clear reason,
 *  installed packs show up as games, and the sandbox page carries its no-network policy. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { addGamePack, checkFiles, gamePacks, packMeta, readPack, removeGamePack, type PackFiles } from '../src/core/gamepacks';
import { findGame, allGames } from '../src/games/catalog';

const folder = (name: string): PackFiles => {
  const dir = join(__dirname, '../packs/games', name), out: PackFiles = {};
  for (const f of readdirSync(dir)) out[f] = new Uint8Array(readFileSync(join(dir, f)));
  return out;
};
const withManifest = (files: PackFiles, change: (j: any) => void): PackFiles => {
  const j = JSON.parse(new TextDecoder().decode(files['openplay.json'])); change(j);
  return { ...files, 'openplay.json': strToU8(JSON.stringify(j)) };
};

describe('game packs', () => {
  it('the example packs pass every check', () => {
    for (const name of ['star-catcher', 'lights-out']) {
      const { m, files } = readPack(zipSync(folder(name)));
      expect(m.id).toBe(name);
      expect(files[m.entry]).toBeTruthy();
      expect(m.rules).toMatch(/## Goal/);
      expect(m.options!.length).toBe(2);
    }
    const { m } = readPack(zipSync(folder('star-catcher')));
    expect(m.category).toBe('arcade');
    expect(m.options![1]).toMatchObject({ key: 'lives', type: 'number', min: 1, max: 9, default: 3 });
  });
  it('a pack zipped inside its folder is fine too', () => {
    const f = folder('lights-out'), nested: PackFiles = {};
    for (const [k, v] of Object.entries(f)) nested['lights-out/' + k] = v;
    expect(readPack(zipSync(nested)).m.name).toBe('Lights Out');
  });
  it('bad packs are refused with a reason', () => {
    const f = folder('star-catcher');
    const bad: [PackFiles | Uint8Array, RegExp][] = [
      [strToU8('not a zip'), /not a \.zip/],
      [{ 'game.js': f['game.js'] }, /No openplay\.json/],
      [withManifest(f, (j) => { j.id = 'Bad Id'; }), /"id"/],
      [withManifest(f, (j) => { j.entry = 'missing.js'; }), /"entry"/],
      [withManifest(f, (j) => { j.openplay = 2; }), /newer version/],
      [withManifest(f, (j) => { j.players = [3, 1]; }), /"players"/],
      [withManifest(f, (j) => { j.category = 'sports'; }), /"category"/],
      [withManifest(f, (j) => { j.options = [{ key: 'x', label: 'X', type: 'select', choices: [] }]; }), /choices/],
      [{ ...f, '../evil.js': f['game.js'] }, /Bad file name/],
    ];
    for (const [input, why] of bad) expect(() => (input instanceof Uint8Array ? readPack(input) : checkFiles(input as PackFiles))).toThrow(why);
  });
  it('an installed pack is listed as a game and can be removed', async () => {
    const { m, files } = checkFiles(folder('star-catcher'));
    await addGamePack(m, files);
    const meta = findGame('pack-star-catcher')!;
    expect(meta).toBeTruthy();
    expect(meta.cat).toBe('arcade');
    expect(meta.icon.img).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(allGames().length).toBeGreaterThan(143);
    expect(packMeta(gamePacks.get()[0])).toBe(meta);
    await removeGamePack('star-catcher');
    expect(findGame('pack-star-catcher')).toBeUndefined();
  });
  it('the sandbox page forbids the network and keeps the runtime intact', async () => {
    const { PACK_DOC } = await import('../src/app/PackRunner');
    expect(PACK_DOC).toContain("default-src 'none'");
    expect(PACK_DOC).toContain('connect-src blob: data:');
    expect(PACK_DOC.match(/<\/script>/g)!.length).toBe(1);
    expect(PACK_DOC).toContain("defineProperty(window, 'OpenPlay'");
  });
});
