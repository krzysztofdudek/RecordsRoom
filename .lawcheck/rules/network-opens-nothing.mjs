import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { AT_THE_NETWORK } from './lib/project.mjs';

const DATABASE = 'src/both/database.ts';
const NAMED = /^(?!\s*(?:import|export)\s+type\b).*?(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/gm;
const usedBy = (path) => [...readFileSync(path, 'utf8').matchAll(NAMED)].map(([, name]) => posix.join(posix.dirname(path), name)).filter((one) => existsSync(one));

/** The way from a file to the one that opens databases, or nothing. */
function wayTo(path, seen = new Set()) {
  if (path === DATABASE) return [path];
  if (seen.has(path)) return undefined;
  seen.add(path);
  for (const next of usedBy(path)) { const way = wayTo(next, seen); if (way) return [path, ...way]; }
  return undefined;
}

export async function check({ files: [file] }) {
  if (!AT_THE_NETWORK.test(file.path)) return [];
  const { uses } = await file.uses();
  return (uses ?? []).filter((use) => use.kind === 'file' && existsSync(use.file)).flatMap((use) => {
    const line = file.lines[use.line - 1] ?? '';
    const way = /^\s*(import|export)\s+type\b/.test(line) ? undefined : wayTo(use.file);
    return way ? [{ line: use.line, message: `can open a file of the archive, through ${way.join(' > ')}; ask the writer or a reader over helper-lines` }] : [];
  });
}
