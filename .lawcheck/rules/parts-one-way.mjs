import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { partOf } from './lib/project.mjs';

const INSIDE = ['domain', 'port', 'use-case', 'wording', 'fence', 'adapter', 'adapter-of-records', 'adapter-of-a-source', 'offers'];
const NAMED = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;
const reaches = (path, part) => [...readFileSync(path, 'utf8').matchAll(NAMED)].some(([, name]) => partOf(posix.join(posix.dirname(path), name)) === part);

export async function check({ files: [file], repo }) {
  const mine = partOf(file.path);
  const { uses } = await file.uses();
  const all = INSIDE.flatMap((type) => repo.filesOf(type));
  return (uses ?? []).filter((use) => use.kind === 'file' && partOf(use.file) && partOf(use.file) !== mine).flatMap((use) => {
    const back = all.find((path) => partOf(path) === partOf(use.file) && reaches(path, mine));
    return back ? [{ line: use.line, message: `uses ${partOf(use.file)}, and ${back} uses ${mine}; let one of the two hand the other what it needs` }] : [];
  });
}
