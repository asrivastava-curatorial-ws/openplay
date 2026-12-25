import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAMES } from '../src/games/registry';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

describe('documents', () => {
  const n = GAMES.length, version = JSON.parse(read('package.json')).version as string;
  it('list every game once', () => {
    const ids = [...read('docs/GAMES.md').matchAll(/^\| [^|]+ \| ([a-z0-9-]+) \|.*✅ \|$/gm)].map((m) => m[1]);
    expect([...ids].sort()).toEqual(GAMES.map((g) => g.id).sort());
  });
  it('agree on how many games there are', () => {
    expect(read('README.md')).toContain(`**${n} games**`);
    for (const f of ['package.json', 'src-tauri/tauri.conf.json']) expect(read(f)).toContain(String(n));
  });
  it('agree on the version', () => {
    expect(JSON.parse(read('src-tauri/tauri.conf.json')).version).toBe(version);
    expect(read('src-tauri/Cargo.toml')).toContain(`\nversion = "${version}"`);
    expect(read('CHANGELOG.md')).toContain(`\n## ${version} — `);
    expect(read('README.md')).toContain(`OpenPlay_${version}_amd64.deb`);
  });
});
