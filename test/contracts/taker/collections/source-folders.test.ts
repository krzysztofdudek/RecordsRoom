import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { foldersOf, type FoldersThere } from '../../../../sim/ports/taker/collections/source-folders.ts';
import { foldersOnDisk } from '../../../../src/taker/collections/adapters/source-folders/disk.ts';
import type { SourceFolders } from '../../../../src/taker/collections/ports/source-folders.ts';

type Files = Record<string, { text: string; left?: true }>;
const FILES: Files = { 'plan.md': { text: 'May.' }, '.env': { text: 'A=1' }, '.git-notes/a.md': { text: 'a' }, 'node_modules/b.js': { text: 'b' }, 'sub/c.txt': { text: 'c' }, 'draft.md': { text: 'd', left: true } };
type Made = { folders: SourceFolders; folder: string };

function contract(side: string, make: (files: Files) => Made) {
  const paths = async ({ folders, folder }: Made, all: boolean) => (await folders.list(folder, all))?.map(({ path }) => path).toSorted();
  test(`${side} source-folders: all files but those of hidden folders and packages, and without what Git leaves out`, async () => {
    const made = make(FILES);
    assert.deepEqual(await paths(made, false), ['.env', 'plan.md', 'sub/c.txt']);
    assert.deepEqual(await paths(made, true), ['.env', 'draft.md', 'plan.md', 'sub/c.txt']);
  });
  test(`${side} source-folders: a folder that is not there gives nothing`, async () => {
    const { folders, folder } = make(FILES);
    assert.equal(await folders.list(`${folder}-gone`, false), undefined);
  });
  test(`${side} source-folders: a file has its checksum, and its bytes only when they are no more than asked`, async () => {
    const { folders, folder } = make(FILES);
    const [whole, long] = [await folders.read(folder, 'plan.md', 100), await folders.read(folder, 'plan.md', 1)];
    assert.equal(Buffer.from(whole!.bytes!).toString(), 'May.');
    assert.deepEqual([long!.sum, long!.bytes], [whole!.sum, undefined]);
    assert.equal(await folders.read(folder, 'none.md', 100), undefined);
  });
}

contract('simulated', (files) => {
  const there: FoldersThere = new Map(Object.entries(files).map(([path, one]) => [`/home/alice/notes/${path}`, { ...one, changed: '2026-12-15T08:00:00.000Z' }]));
  return { folders: foldersOf(there), folder: '/home/alice/notes' };
});

const scratch: string[] = [];
after(() => { for (const folder of scratch) rmSync(folder, { recursive: true, force: true }); });

contract('real', (files) => {
  const folder = mkdtempSync(join(tmpdir(), 'folders-'));
  scratch.push(folder);
  for (const [path, { text }] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
  symlinkSync(join(folder, 'plan.md'), join(folder, 'link.md'));
  execFileSync('git', ['-C', folder, 'init', '-q']);
  writeFileSync(join(folder, '.git', 'info', 'exclude'), Object.entries(files).filter(([, { left }]) => left).map(([path]) => path).join('\n'));
  return { folders: foldersOnDisk(), folder };
});
