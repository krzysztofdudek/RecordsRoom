import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { cardsIn } from '../../both/areas/adapters/card-files/folder.ts';
import { keyIn } from '../../both/line/adapters/store-line/key.ts';
import { addressAs, addressIn, publicHalf, shownOf, type WriterLine } from '../../both/line/offers.ts';
import { roomAt } from '../../both/room/adapters/disk-room/statfs.ts';
import { systemChance } from '../../both/time/adapters/chance/system.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { systemZone } from '../../both/time/adapters/clock/zone.ts';
import { makeWriter } from '../app/writer.ts';
import { linesDoor, tellStore } from '../doors/lines.ts';
import { copiesIn } from '../copies/adapters/night-copy/folder.ts';
import { goBack, wayBackIn } from '../copies/adapters/way-back/folder.ts';
import { ordersIn } from '../person/adapters/orders/file.ts';
import { passphraseIn } from '../person/adapters/proof/passphrase.ts';
import { computersIn } from '../state/adapters/computers/file.ts';
import { attachmentsIn } from '../records/adapters/files/folder.ts';
import { placesIn } from '../records/adapters/places/file.ts';
import { lookThrough } from '../records/adapters/records/look.ts';
import { recordsIn } from '../records/adapters/records/weeks.ts';
import { registersIn } from '../records/adapters/register/file.ts';
import { filesIn } from '../search/adapters/index/files.ts';
import { wordsInto } from '../search/adapters/index-writing/words.ts';

const [, , folder = ''] = process.argv;
const cards = `${homedir()}/.config/areas`;

await linesDoor(async () => {
  const here = readFileSync(`${cards}/This computer.txt`, 'utf8').trim();
  goBack(folder);
  // The records first: they hold the folder against a second writer.
  const records = recordsIn(folder);
  const orders = ordersIn(folder);
  // This computer needs nobody to join it: whoever starts the store could open the files anyway.
  await orders.give(here, publicHalf(keyIn(`${homedir()}/.local/share/records-room`, systemChance)));
  const address = existsSync(`${folder}/address.txt`) ? addressIn(readFileSync(`${folder}/address.txt`, 'utf8')) : undefined;
  // Somebody may name another folder. That one is never made here: when its disk is away, an empty one would lie in its place.
  const place = existsSync(`${folder}/copies.txt`) ? readFileSync(`${folder}/copies.txt`, 'utf8').trim() : `${folder}/copies`;
  if (place === `${folder}/copies`) mkdirSync(place, { recursive: true, mode: 0o700 });
  const index = wordsInto((area) => filesIn(`${folder}/areas/${area}`), systemChance);
  const writer = await makeWriter({ clock: systemClock, chance: systemChance, here, ...address ? { at: addressAs(address) } : {}, shown: shownOf(keyIn(folder, systemChance)), cards: cardsIn(cards, here), records, files: attachmentsIn(folder), register: registersIn(folder), places: placesIn(folder), orders, proof: passphraseIn(folder, systemClock, systemChance), computers: computersIn(folder), copy: copiesIn(folder, place, lookThrough), way: wayBackIn(folder, place), room: roomAt(folder), zone: systemZone(), index, tell: tellStore });
  await writer({ do: 'look' });
  return (line) => writer(line as WriterLine);
});
