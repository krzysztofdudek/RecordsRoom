// Has the shipped programs keep a small archive and a taker's folder in which something still waits, and copies their files into a folder.
// Once for each release that writes another form, and no file is written a second time. No key, no note and no certificate comes along.
//   node test/sizes/save-files.ts test/saved-worlds/<number>
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openPair } from '../driver/joined.ts';

const to = process.argv[2]!;
const folder = mkdtempSync(join(tmpdir(), 'files-'));
const pair = openPair(folder);
try {
  pair.t3(12);
  await pair.looksAlone();
  await pair.brings();
  await pair.tidies(2);
  pair.t3(14);
  await pair.looksAlone();
  for (const path of pair.files()) {
    // What stands beside a database goes into it when nobody has it open any more.
    const file = new DatabaseSync(join(folder, path));
    file.exec('pragma wal_checkpoint(truncate)');
    file.close();
    cpSync(join(folder, path), join(to, path), { recursive: true });
  }
  console.log(`${pair.files().length} files in ${to}`);
} finally {
  await pair.kill();
  rmSync(folder, { recursive: true, force: true });
}
