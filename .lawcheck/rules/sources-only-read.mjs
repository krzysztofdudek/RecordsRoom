import { child, namesFromOutside, takenFrom, textIn, walk } from './lib/tree.mjs';

const WRITES = /^(write|writev|writeFile|appendFile|createWriteStream|rm|rmdir|unlink|rename|truncate|ftruncate|mkdir|mkdtemp|copyFile|cp|chmod|chown|utimes|lutimes|futimes|link|symlink|openToWrite)(Sync)?$/;
/** Of the file that opens our own databases. All else in it writes, or puts an empty file in the place of a damaged one. */
const DATABASE = 'src/both/database.ts';
const ONLY_READS = /^(openToRead|is[A-Z]\w*)$/;
const OPENS = /(^|\.)open(Sync)?$/;
/** To read, and nothing else. A file that somebody else named is opened without waiting for a pipe and without following a link. 0x20000000 is O_NOFOLLOW_ANY of macOS, for which Node has no name. */
const TO_READ = /^(['"`]rs?['"`]|constants\.O_RDONLY \| constants\.O_NONBLOCK \| (constants\.O_NOFOLLOW|0x20000000))$/;
/** What Git may be asked for in a folder that somebody works in. `status` would write its index. */
const ASKS = /^(cat-file|diff-tree|log|ls-files|ls-tree|rev-list|rev-parse|show)$/;

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const out = new Map((await namesFromOutside(file)).filter(({ module, name }) => /^(node:)?fs(\/promises)?$/.test(module) && WRITES.test(name)).map(({ line, name }) => [line, name]));
  for (const name of await takenFrom(file, (path) => path === DATABASE)) if (!ONLY_READS.test(name)) out.set(file.lines.findIndex((line) => line.includes(name)) + 1, name);
  for (const { node } of walk(root)) {
    if (node.type !== 'call_expression') continue;
    const called = child(node, 'function');
    const name = text(called?.type === 'member_expression' ? child(called, 'property') : called);
    if (WRITES.test(name)) out.set(node.line, name);
    const given = child(node, 'arguments')?.children.filter((one) => one.named) ?? [];
    if (OPENS.test(text(called)) && given[1] && !TO_READ.test(text(given[1]))) out.set(node.line, `open with ${text(given[1])}`);
    if (/^(exec|execFile|spawn)(Sync)?$/.test(name) && /^['"`](\S*\/)?git\b/.test(text(given[0]))) {
      const words = given[1]?.type === 'array' ? given[1].children.filter((one) => one.named).map((one) => text(one).replace(/^['"`]|['"`]$/g, '')) : text(given[0]).slice(1, -1).split(/\s+/).slice(1);
      const asked = words.find((word, at) => !word.startsWith('-') && !/^-[Cc]$/.test(words[at - 1] ?? ''));
      if (!ASKS.test(asked ?? '')) out.set(node.line, `git ${asked ?? 'with words of its own'}`);
    }
  }
  return [...out].map(([line, what]) => ({ line, message: `uses ${what}; a source belongs to another program, so only read it: open a file with 'r' or with constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW, on macOS with 0x20000000 as the last, and a database with openToRead of src/both/database.ts` }));
}
