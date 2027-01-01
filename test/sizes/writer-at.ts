// The writer on real files with the time that each line brings, so that weeks pass and files are packed while it is killed.
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { cardsIn } from '../../src/both/areas/adapters/card-files/folder.ts';
import { roomAt } from '../../src/both/room/adapters/disk-room/statfs.ts';
import type { WriterLine } from '../../src/both/line/offers.ts';
import { makeWriter } from '../../src/store/app/writer.ts';
import { copiesIn, dropCutShort } from '../../src/store/copies/adapters/night-copy/folder.ts';
import { wayBackIn } from '../../src/store/copies/adapters/way-back/folder.ts';
import { ordersIn } from '../../src/store/person/adapters/orders/file.ts';
import type { Proof } from '../../src/store/person/offers.ts';
import { attachmentsIn } from '../../src/store/records/adapters/files/folder.ts';
import { smallerIn } from '../../src/store/records/adapters/smaller/start.ts';
import { placesIn } from '../../src/store/records/adapters/places/file.ts';
import { lookThrough } from '../../src/store/records/adapters/records/look.ts';
import { recordsIn } from '../../src/store/records/adapters/records/weeks.ts';
import { registersIn } from '../../src/store/records/adapters/register/file.ts';
import { filesIn } from '../../src/store/search/adapters/index/files.ts';
import { wordsIn } from '../../src/store/search/adapters/index/words.ts';
import { vectorsIn } from '../../src/store/search/adapters/vectors/files.ts';
import { wordsInto } from '../../src/store/search/adapters/index-writing/words.ts';

/** `floor`: so many bytes stay free beside the copies. Without it nobody measures. */
const [, , folder = '', full = '', floor] = process.argv;
const endless = { free: async () => Infinity };
dropCutShort(folder, `${folder}/copies`);
let now = '2026-09-01T00:00:00.000Z';
const writer = await makeWriter({
  // The same secret in each archive, so that the same things have the same keys and two archives can be compared.
  clock: { now: () => now, later: () => () => {} }, chance: { bytes: (length) => new Uint8Array(length) }, unpacked: 2 * 1024 ** 3, shown: '', here: 'kestrel', cards: cardsIn([`${folder}/.oma/areas`, `${folder}/.config/areas`], 'kestrel'),
  records: recordsIn(folder, full ? Number(full) : undefined), files: attachmentsIn(folder), smaller: smallerIn(folder, { now: () => now, later: () => () => {} }), log: { say: () => {} }, pictures: { on: () => true, begin: () => {} }, register: registersIn(folder), places: placesIn(folder), orders: ordersIn(folder), tell: () => {},
  proof: { chosen: async () => ({ at: now, isAnew: false }) } as Proof, computers: { all: async () => ({}), note: async () => {} },
  copy: copiesIn(folder, `${folder}/copies`, lookThrough), way: wayBackIn(folder, `${folder}/copies`), room: endless, there: floor === undefined ? endless : roomAt(folder), olderFloor: () => 0, floor: Number(floor ?? 0), zone: 'UTC',
  indexOf: (area) => wordsIn(filesIn(`${folder}/areas/${area}`)), vectors: (area) => vectorsIn(`${folder}/areas/${area}`),
  index: wordsInto((area) => filesIn(`${folder}/areas/${area}`), { bytes: randomBytes }),
});
for await (const text of createInterface({ input: process.stdin })) {
  const { at, line } = JSON.parse(text) as { at: string; line: WriterLine };
  now = at;
  const said = await writer(line);
  process.stdout.write(`${typeof said !== 'object' ? said : Array.isArray(said) ? said.map((one) => one.said).join(' ') : 'said' in said ? said.said : 'ordered' in said ? said.ordered : 'texts'}\n`);
}
