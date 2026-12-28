import { readFileSync } from 'node:fs';
import { cardsIn } from '../../both/areas/adapters/card-files/folder.ts';
import type { WriterLine } from '../../both/line/offers.ts';
import { systemChance } from '../../both/time/adapters/chance/system.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { makeWriter } from '../app/writer.ts';
import { linesDoor, tellStore } from '../doors/lines.ts';
import { ordersIn } from '../person/adapters/orders/file.ts';
import { attachmentsIn } from '../records/adapters/files/folder.ts';
import { placesIn } from '../records/adapters/places/file.ts';
import { recordsIn } from '../records/adapters/records/weeks.ts';
import { registersIn } from '../records/adapters/register/file.ts';
import { filesIn } from '../search/adapters/index/files.ts';
import { wordsInto } from '../search/adapters/index-writing/words.ts';

const [, , folder = ''] = process.argv;

await linesDoor(async () => {
  const here = readFileSync(`${folder}/cards/This computer.txt`, 'utf8').trim();
  // The records first: they hold the folder against a second writer.
  const records = recordsIn(folder);
  const index = wordsInto((area) => filesIn(`${folder}/areas/${area}`), systemChance);
  const writer = await makeWriter({ clock: systemClock, chance: systemChance, here, cards: cardsIn(`${folder}/cards`, here), records, files: attachmentsIn(folder), register: registersIn(folder), places: placesIn(folder), orders: ordersIn(folder), index, tell: tellStore });
  await writer({ do: 'look' });
  return (line) => writer(line as WriterLine);
});
