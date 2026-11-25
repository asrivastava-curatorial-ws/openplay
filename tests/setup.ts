import fs from 'node:fs';
import path from 'node:path';
// word games read public/data through fetch in the app; in tests read the files directly
(globalThis as any).__openplayData = async (name: string) => fs.readFileSync(path.join(__dirname, '..', 'public', 'data', name), 'utf8');
