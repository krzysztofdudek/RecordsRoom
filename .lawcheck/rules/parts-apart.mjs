import { partOf } from './lib/project.mjs';

export async function check({ files: [file] }) {
  const { uses } = await file.uses();
  return (uses ?? [])
    .filter((use) => use.kind === 'file' && partOf(use.file) && partOf(use.file) !== partOf(file.path) && !use.file.endsWith('/offers.ts'))
    .map((use) => ({ line: use.line, message: `reaches into another part, ${use.file}; its offers.ts is the way in` }));
}
