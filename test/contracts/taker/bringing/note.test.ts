import assert from 'node:assert/strict';
import fs, { closeSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { noteOn, type NoteFile } from '../../../../sim/ports/taker/bringing/note.ts';
import type { TakersNote } from '../../../../src/both/line/offers.ts';
import { noteIn } from '../../../../src/taker/bringing/adapters/note/file.ts';
import type { Note } from '../../../../src/taker/bringing/ports/note.ts';

const AT = '2026-12-15T08:30:00.000Z';
const SAYS: TakersNote = { at: AT, heard: 'away', since: '2026-12-02T08:15:00.000Z', brought: '2026-12-02T08:14:00.000Z', stuck: '2026-12-02T08:14:30.000Z', waits: 2600, alone: 700, upTo: { Halden: '2026-12-15T08:29:00.000Z' }, free: 1500, floor: 1000, cards: 'f3a1', store: '7c20', trouble: { ofNoArea: [{ folder: '~/garden', conversations: 2 }], unsure: [], noFolder: 0, missing: [], tooLong: 1, unread: 0, lostFrom: '2026-12-19' } };

/** `text` is what `records` reads there, and `put` writes something else into its place. On a `full` disk there is room for no other file. */
type Side = { note: Note; text(): string; put(text: string): void; full(is: boolean): void };
function contract(side: string, make: () => Side) {
  test(`${side} note: before the first one there is none`, async () => {
    assert.equal(await make().note.read(), undefined);
  });
  test(`${side} note: the last one stands there whole, and the taker finds since when the store is away`, async () => {
    const { note, text } = make();
    await note.write({ ...SAYS, heard: 'a much longer word than the one that comes after it' });
    await note.write(SAYS);
    const before = { heard: SAYS.heard, since: SAYS.since, brought: SAYS.brought, cards: SAYS.cards, store: SAYS.store, upTo: SAYS.upTo };
    assert.deepEqual([JSON.parse(text()), await note.read()], [SAYS, before]);
    // What a client's card named outlives the card.
    const clients = [{ name: 'Studio', shows: { workspace: [], folders: ['/work/easels'], repositories: ['git.studio.example/*'], words: ['oak'], computers: [] } }];
    await note.write({ ...SAYS, clients });
    assert.deepEqual(await note.read(), { ...before, clients });
  });
  test(`${side} note: how far each tool is stands there, with what waits of it, and one that cannot be read is asked from its beginning`, async () => {
    const { note, text, put } = make();
    const tools = { mail: { series: 'one', here: 41, later: [{ at: 7, area: 'Halden' }, { at: 9 }] }, chat: { series: 'b', here: 0, later: [] }, cabinet: { series: 'c', here: 9, unread: [4, 7], older: true as const, marks: ['3f9c'], later: [], gone: [{ at: 3, id: 'file/3', version: 7, no: AT }] } };
    await note.write({ ...SAYS, tools });
    assert.deepEqual((await note.read())?.tools, tools);
    put(text().replace('"here":41', '"here":"41"'));
    assert.deepEqual((await note.read())?.tools, { chat: tools.chat, cabinet: tools.cabinet });
  });
  test(`${side} note: one that somebody else wrote over is as good as none, and gives way to the next`, async () => {
    const { note, text, put } = make();
    for (const other of ['', '{ "at":', 'null', '{ "heard": 7, "since": [] }']) {
      put(other);
      assert.equal(await note.read(), undefined);
    }
    await note.write(SAYS);
    assert.deepEqual(JSON.parse(text()), SAYS);
  });
  test(`${side} note: on a full disk it stands in the place of the one before, whole, be it shorter or longer`, async () => {
    const { note, text, full } = make();
    await note.write(SAYS);
    full(true);
    for (const heard of ['away', 'a much longer word than the one that came before it', 'heard']) {
      await note.write({ ...SAYS, heard });
      assert.deepEqual([JSON.parse(text()), (await note.read())?.heard], [{ ...SAYS, heard }, heard]);
    }
    full(false);
    await note.write(SAYS);
    assert.deepEqual(JSON.parse(text()), SAYS);
  });
  test(`${side} note: a full disk on which there was none has none, and that ends nothing`, async () => {
    const { note, full } = make();
    full(true);
    await note.write(SAYS);
    full(false);
    assert.equal(await note.read(), undefined);
  });
}
contract('simulated', () => {
  const file: NoteFile = {};
  return { note: noteOn(file), text: () => file.text ?? '', put: (text) => { file.text = text; }, full: (is) => { file.full = is; } };
});

const scratch = mkdtempSync(join(tmpdir(), 'note-'));
after(() => {
  full(false);
  rmSync(scratch, { recursive: true, force: true });
});
const { openSync: opens } = fs;
/** No test can fill the disk, so opening a file that is not there yet says what a full one says. */
function full(is: boolean) {
  fs.openSync = is ? (path, flags, mode) => {
    if (flags === 'w' && !fs.existsSync(path)) throw Object.assign(new Error('full'), { code: 'ENOSPC' });
    return opens(path, flags, mode);
  } : opens;
  syncBuiltinESMExports();
}
const real = () => {
  const folder = mkdtempSync(join(scratch, 'taker-'));
  const path = join(folder, 'note.json');
  return { folder, note: noteIn(folder), text: () => readFileSync(path, 'utf8'), put: (text: string) => writeFileSync(path, text), full };
};
contract('real', real);

test('real note: only its owner reads it, and nothing is left beside it', async () => {
  const { folder, note } = real();
  await note.write(SAYS);
  assert.equal(statSync(join(folder, 'note.json')).mode & 0o777, 0o600);
  // A taker that was killed while it wrote left this.
  writeFileSync(join(folder, 'note.json.new'), 'half of one', { mode: 0o600 });
  await note.write(SAYS);
  assert.deepEqual([readdirSync(folder), statSync(join(folder, 'note.json')).mode & 0o777], [['note.json'], 0o600]);
});
test('real note: whoever reads it meanwhile has the one before, whole', async () => {
  const { folder, note } = real();
  await note.write(SAYS);
  const reading = openSync(join(folder, 'note.json'), 'r');
  await note.write({ ...SAYS, heard: 'heard' });
  assert.deepEqual(JSON.parse(readFileSync(reading, 'utf8')), SAYS);
  closeSync(reading);
});
test('real note: a folder in its place is a fault, and not a missing note', async () => {
  const { folder, note } = real();
  mkdirSync(join(folder, 'note.json'));
  await assert.rejects(note.read(), { code: 'EISDIR' });
});
