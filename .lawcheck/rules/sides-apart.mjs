import { sideOf } from './lib/project.mjs';

export async function check({ files: [file] }) {
  const { uses } = await file.uses();
  return (uses ?? [])
    .filter((use) => use.kind === 'file' && sideOf(use.file) && ![sideOf(file.path), 'both'].includes(sideOf(use.file)))
    .map((use) => ({ line: use.line, message: `takes ${use.file} from another side; the sides meet in the messages of src/both/line/, and what both need stands in src/both/` }));
}
