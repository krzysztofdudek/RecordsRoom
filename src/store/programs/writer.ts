import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { cardsIn } from '../../both/areas/adapters/card-files/folder.ts';
import { keyIn } from '../../both/line/adapters/store-line/key.ts';
import { addressAs, addressIn, publicHalf, shownOf, type WriterLine } from '../../both/line/offers.ts';
import { systemChance } from '../../both/time/adapters/chance/system.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { makeWriter } from '../app/writer.ts';
import { linesDoor, tellStore } from '../doors/lines.ts';
import { ordersIn } from '../person/adapters/orders/file.ts';
import { passphraseIn } from '../person/adapters/proof/passphrase.ts';
import { computersIn } from '../state/adapters/computers/file.ts';
import { attachmentsIn } from '../records/adapters/files/folder.ts';
import { placesIn } from '../records/adapters/places/file.ts';
import { recordsIn } from '../records/adapters/records/weeks.ts';
import { registersIn } from '../records/adapters/register/file.ts';
import { filesIn } from '../search/adapters/index/files.ts';
import { wordsInto } from '../search/adapters/index-writing/words.ts';

const [, , folder = ''] = process.argv;
const cards = `${homedir()}/.config/areas`;

await linesDoor(async () => {
  const here = readFileSync(`${cards}/This computer.txt`, 'utf8').trim();
  // The records first: they hold the folder against a second writer.
  const records = recordsIn(folder);
  const orders = ordersIn(folder);
  // This computer needs nobody to join it: whoever starts the store could open the files anyway.
  await orders.give(here, publicHalf(keyIn(`${homedir()}/.local/share/records-room`, systemChance)));
  const address = existsSync(`${folder}/address.txt`) ? addressIn(readFileSync(`${folder}/address.txt`, 'utf8')) : undefined;
  const index = wordsInto((area) => filesIn(`${folder}/areas/${area}`), systemChance);
  const writer = await makeWriter({ clock: systemClock, chance: systemChance, here, ...address ? { at: addressAs(address) } : {}, shown: shownOf(keyIn(folder, systemChance)), cards: cardsIn(cards, here), records, files: attachmentsIn(folder), register: registersIn(folder), places: placesIn(folder), orders, proof: passphraseIn(folder, systemClock, systemChance), computers: computersIn(folder), index, tell: tellStore });
  await writer({ do: 'look' });
  return (line) => writer(line as WriterLine);
});
