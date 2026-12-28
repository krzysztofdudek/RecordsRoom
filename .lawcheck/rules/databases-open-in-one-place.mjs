import { TYPES } from './lib/project.mjs';
import { child, sourcesOf, textIn, walk } from './lib/tree.mjs';

const SETTINGS = { journal_mode: 'wal', synchronous: 'full', secure_delete: 'on', temp_store: 'memory' };

/** The one file that opens databases says each setting, and never another value. */
function settingsOf(file) {
  const said = [...file.text.matchAll(/pragma\s+(\w+)\s*=\s*(\w+)/gi)].map(([, name, value]) => [name.toLowerCase(), value.toLowerCase()]);
  return Object.entries(SETTINGS).filter(([name, value]) => !said.some(([one]) => one === name) || said.some(([one, two]) => one === name && two !== value))
    .map(([name, value]) => ({ message: `does not set ${name} = ${value} for every database it opens` }));
}

/** What opens a file only to read says so to SQLite, for a source opens the living database of another program with it. */
async function writesAllTheSame(file) {
  const { root } = await file.tree();
  const text = textIn(file);
  return [...walk(root)].filter(({ node }) => /^(function_declaration|variable_declarator)$/.test(node.type) && text(child(node, 'name')) === 'openToRead' && !/\breadOnly:\s*true\b/.test(text(node)))
    .map(({ node }) => ({ line: node.line, message: 'openToRead opens the file to write; give SQLite readOnly: true, for a source opens the living database of another program with it' }));
}

export async function check({ files: [file] }) {
  if (file.type === TYPES.database) return [...settingsOf(file), ...await writesAllTheSame(file)];
  const opens = (await sourcesOf(file)).filter(({ name }) => /^(node:sqlite|better-sqlite3|sqlite3?)$/.test(name ?? ''))
    .map(({ line, name }) => ({ line, message: `imports ${name}; open the file with src/both/database.ts, which sets what every database of the archive needs` }));
  // The word search keeps a deleted word until its own setting says otherwise.
  const words = /using\s+fts5/i.test(file.text) && !/'secure-delete'\s*,\s*1/.test(file.text);
  return words ? [...opens, { message: "makes a word index without its setting 'secure-delete', so a deleted word stays in the file" }] : opens;
}
