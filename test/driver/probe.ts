// Stands in the place of the program for one picture, and does what that one may not: it tries to open a file outside the
// release, to write one, to start a program and a thread. It ends with 0 only when all four are refused.
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Worker } from 'node:worker_threads';

const isRefused = (work: () => unknown) => {
  try {
    work();
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ERR_ACCESS_DENIED';
  }
};
const refused = [
  () => readdirSync(resolve(import.meta.dirname, '../../..')),
  () => writeFileSync(join(import.meta.dirname, 'written'), ''),
  () => execFileSync(process.execPath, ['--version']),
  () => new Worker('', { eval: true }),
].map(isRefused);
process.exitCode = refused.every(Boolean) ? 0 : 1;
