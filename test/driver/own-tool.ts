import { chmodSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

/** A copy of the tool of the tests in this folder, which nobody else may write, whatever rights the files of this checkout have. */
export function ownTool(folder: string) {
  const path = join(folder, 'tool.ts');
  copyFileSync('test/driver/tool.ts', path);
  chmodSync(path, 0o644);
  return path;
}
