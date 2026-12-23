import { TYPES } from './lib/project.mjs';
import { sourcesOf } from './lib/tree.mjs';

const SETTINGS = { journal_mode: 'wal', synchronous: 'full', secure_delete: 'on', temp_store: 'memory' };

/** The one file that opens databases says each setting, and never another value. */
function settingsOf(file) {
  const said = [...file.text.matchAll(/pragma\s+(\w+)\s*=\s*(\w+)/gi)].map(([, name, value]) => [name.toLowerCase(), value.toLowerCase()]);
  return Object.entries(SETTINGS).filter(([name, value]) => !said.some(([one]) => one === name) || said.some(([one, two]) => one === name && two !== value))
    .map(([name, value]) => ({ message: `does not set ${name} = ${value} for every database it opens` }));
}

export async function check({ files: [file] }) {
  if (file.type === TYPES.database) return settingsOf(file);
  const opens = (await sourcesOf(file)).filter(({ name }) => /^(node:sqlite|better-sqlite3|sqlite3?)$/.test(name ?? ''))
    .map(({ line, name }) => ({ line, message: `imports ${name}; open the file with src/both/database.ts, which sets what every database of the archive needs` }));
  // The word search keeps a deleted word until its own setting says otherwise.
  const words = /using\s+fts5/i.test(file.text) && !/'secure-delete'\s*,\s*1/.test(file.text);
  return words ? [...opens, { message: "makes a word index without its setting 'secure-delete', so a deleted word stays in the file" }] : opens;
}
