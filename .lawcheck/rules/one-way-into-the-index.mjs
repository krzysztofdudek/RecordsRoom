import { child, takenFrom, textIn, walk } from './lib/tree.mjs';

const DOOR = 'src/store/search/ports/index-writing.ts';
const REAL = 'src/store/search/adapters/index-writing/';
/** The follower, what drops a deleted entry, and what makes the index again: all of them stand together. */
const INSIDE = /^src\/store\/search\/(use-cases|adapters\/index-writing)\//;

export async function check({ files: [file] }) {
  if (INSIDE.test(file.path)) return [];
  const { uses } = await file.uses();
  const past = (uses ?? []).filter((use) => use.kind === 'file' && use.file === DOOR)
    .map((use) => ({ line: use.line, message: 'writes into the index past the search; add it to the records, and the follower brings it into the index' }));
  // A program hands the real side to its composition. It never calls it.
  const names = new Set(await takenFrom(file, (path) => path.startsWith(REAL)));
  const { root } = await file.tree();
  const text = textIn(file);
  const calls = [...walk(root)].filter(({ node }) => node.type === 'member_expression' && names.has(text(child(child(node, 'object') ?? node, 'function'))));
  return [...past, ...calls.map(({ node }) => ({ line: node.line, message: 'writes into the index itself; hand it to the composition, and the follower fills it' }))];
}
