import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { ownNoteOn } from '../../../../sim/ports/asker/asking/own-note.ts';
import { ownNoteIn } from '../../../../src/asker/asking/adapters/own-note/file.ts';
import type { OwnNote } from '../../../../src/asker/asking/ports/own-note.ts';
import type { TakersNote } from '../../../../src/both/line/offers.ts';

const AT = '2026-12-15T08:30:00.000Z';
const LEFT = {
  at: AT, heard: 'away', since: '2026-12-02T08:15:00.000Z', waits: 2600, free: 1500, floor: 1000, brought: '2026-12-02T08:14:00.000Z', stuck: '2026-12-02T08:14:30.000Z',
  trouble: { ofNoArea: [{ folder: '~/sketches', conversations: 3 }], claimed: [{ folder: '~/studio/tools', conversations: 2 }], unsure: [], noFolder: 0, missing: [], tooLong: 0, unread: 0, stays: [{ why: 'claimed' as const, conversations: 2 }, { why: 'no-area' as const, conversations: 3 }] },
};
const NOTE: TakersNote = { ...LEFT, alone: 700, cards: 'f3a1', store: '7c20', upTo: { Halden: AT } };

/** `lays`: the taker writes this there. */
function contract(side: string, make: () => { note: OwnNote; lays(text: string): void }) {
  test(`${side} own-note: before the taker wrote anything there is none, and then it says the same as that`, async () => {
    const { note, lays } = make();
    assert.equal(await note.read(), undefined);
    lays(JSON.stringify(NOTE));
    assert.deepEqual(await note.read(), LEFT);
    const { brought: _, stuck: __, ...first } = LEFT;
    lays(JSON.stringify({ ...NOTE, brought: undefined, stuck: undefined, heard: 'heard' }));
    assert.deepEqual(await note.read(), { ...first, heard: 'heard' });
  });
  test(`${side} own-note: one that says too little, or that a full disk cut off, is none`, async () => {
    const { note, lays } = make();
    for (const text of ['', JSON.stringify(NOTE).slice(0, 90), 'null', JSON.stringify({ ...NOTE, trouble: undefined }), ...['at', 'heard', 'since', 'waits', 'free', 'floor'].map((one) => JSON.stringify({ ...NOTE, [one]: undefined }))]) {
      lays(text);
      assert.equal(await note.read(), undefined, text);
    }
  });
}
contract('simulated', () => {
  const file: { text?: string } = {};
  return { note: ownNoteOn(file), lays: (text) => { file.text = text; } };
});
const scratch = mkdtempSync(join(tmpdir(), 'own-note-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
contract('real', () => {
  const folder = mkdtempSync(join(scratch, 'home-'));
  return { note: ownNoteIn(folder), lays: (text) => writeFileSync(join(folder, 'note.json'), text) };
});
