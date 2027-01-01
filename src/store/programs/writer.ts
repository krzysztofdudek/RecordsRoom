import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { cardsIn, nameIn } from '../../both/areas/adapters/card-files/folder.ts';
import { isKeyGone, keyIn } from '../../both/line/adapters/store-line/key.ts';
import { addressAs, addressIn, publicHalf, shownOf, type WriterLine } from '../../both/line/offers.ts';
import { beginSmaller, placesOf, smallerPictures } from '../../both/places.ts';
import { roomAt } from '../../both/room/adapters/disk-room/statfs.ts';
import { FLOOR, olderFloorFrom } from '../../both/room/offers.ts';
import { systemChance } from '../../both/time/adapters/chance/system.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { systemZone } from '../../both/time/adapters/clock/zone.ts';
import { makeStandIn } from '../app/stand-in.ts';
import { makeWriter } from '../app/writer.ts';
import { lineLog, linesDoor, tellStore } from '../doors/lines.ts';
import { copiesIn, dropCutShort, lastOf } from '../copies/adapters/night-copy/folder.ts';
import { goBack, wayBackIn } from '../copies/adapters/way-back/folder.ts';
import { ordersIn } from '../person/adapters/orders/file.ts';
import { passphraseIn } from '../person/adapters/proof/passphrase.ts';
import { computersIn } from '../state/adapters/computers/file.ts';
import { attachmentsIn } from '../records/adapters/files/folder.ts';
import { placesIn } from '../records/adapters/places/file.ts';
import { smallerIn } from '../records/adapters/smaller/start.ts';
import { lookThrough } from '../records/adapters/records/look.ts';
import { recordsIn } from '../records/adapters/records/weeks.ts';
import { registersIn } from '../records/adapters/register/file.ts';
import { filesIn, gatherIndexes } from '../search/adapters/index/files.ts';
import { vectorsIn } from '../search/adapters/vectors/files.ts';
import { wordsIn } from '../search/adapters/index/words.ts';
import { wordsInto } from '../search/adapters/index-writing/words.ts';

const [, , home = ''] = process.argv;
const { isOld, own, archive: folder, named, index: indexes, address: reached, copies: elsewhere, olderFloor: floors, pictures, cards } = placesOf(home);

await linesDoor(async () => {
  const here = await nameIn(cards);
  if (!here) throw new Error('nobody knows the name of this computer');
  // Somebody may name another folder. That one is never made here: when its disk is away, an empty one would lie in its place.
  const place = existsSync(elsewhere) ? readFileSync(elsewhere, 'utf8').trim() : `${folder}/copies`;
  // The disk may have gone away since the store started.
  if (isKeyGone(folder, own, named)) throw new Error('the key of the store is gone');
  dropCutShort(folder, place);
  goBack(folder);
  // This computer needs nobody to join it: whoever starts the store could open the files anyway.
  const key = publicHalf(keyIn(own, systemChance));
  const way = wayBackIn(folder, place);
  const broken = await way.broken();
  if (broken) {
    const from = !broken.files.includes('orders') ? folder : broken.night && way.lent(broken.night);
    const standIn = await makeStandIn({ clock: systemClock, here, key, way, broken, ...from === undefined ? {} : { orders: ordersIn(from), proof: passphraseIn(from, systemClock, systemChance) }, tell: tellStore });
    await standIn({ do: 'look' });
    return (line) => standIn(line as WriterLine);
  }
  // The records first: they hold the folder against a second writer.
  const records = recordsIn(folder);
  const orders = ordersIn(folder);
  await orders.give(here, key);
  const address = existsSync(reached) ? addressIn(readFileSync(reached, 'utf8')) : undefined;
  if (place === `${folder}/copies`) mkdirSync(place, { recursive: true, mode: 0o700 });
  if (!isOld) gatherIndexes(folder, indexes, await records.areas());
  const copy = copiesIn(folder, place, lookThrough);
  const index = wordsInto((area) => filesIn(`${indexes}/${area}`), systemChance, undefined, (await copy.noted()).life);
  const all = new Map<string, ReturnType<typeof vectorsIn>>();
  /** Each keeps what it knows of its files, for nobody else writes them. */
  const vectors = (area: string) => {
    const its = all.get(area) ?? vectorsIn(`${folder}/areas/${area}`, (name) => lastOf(place, `areas/${area}/vectors/${name}`));
    all.set(area, its);
    return its;
  };
  const [register, places] = [registersIn(folder), placesIn(folder)];
  // At a stop of the store every program of it gets this signal, or this one finds its pipe at an end. Both end with 0, and after a fault nothing is closed, so the next start reads these files through.
  process.on('SIGTERM', () => process.exit());
  process.once('exit', (code) => {
    if (code) return;
    register.close();
    places.close();
  });
  const writer = await makeWriter({ clock: systemClock, chance: systemChance, here, ...address ? { at: addressAs(address) } : {}, shown: shownOf(keyIn(folder, systemChance)), unpacked: 2 * 1024 ** 3, cards: cardsIn(cards, here), records, files: attachmentsIn(folder), smaller: smallerIn(folder, systemClock), log: lineLog((text) => { process.stdout.write(text); }), pictures: { on: () => smallerPictures(pictures), begin: () => beginSmaller(pictures) }, register, places, orders, proof: passphraseIn(folder, systemClock, systemChance), computers: computersIn(folder), copy, way, room: roomAt(folder, indexes), there: roomAt(place), floor: FLOOR, olderFloor: () => olderFloorFrom(existsSync(floors) ? readFileSync(floors, 'utf8') : undefined), zone: systemZone(), index, indexOf: (area) => wordsIn(filesIn(`${indexes}/${area}`)), vectors, tell: tellStore });
  await writer({ do: 'look' });
  return (line) => writer(line as WriterLine);
});
