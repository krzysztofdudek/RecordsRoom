import { readFileSync } from 'node:fs';
import { cardsIn } from '../../both/areas/adapters/card-files/folder.ts';
import type { WriterLine } from '../../both/line/offers.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { makeWriter } from '../app/writer.ts';
import { linesDoor, tellStore } from '../doors/lines.ts';
import { ordersIn } from '../person/adapters/orders/file.ts';
import { placesIn } from '../records/adapters/places/file.ts';
import { recordsIn } from '../records/adapters/records/weeks.ts';
import { registersIn } from '../records/adapters/register/file.ts';

const [, , folder = ''] = process.argv;

await linesDoor(async () => {
  const here = readFileSync(`${folder}/cards/This computer.txt`, 'utf8').trim();
  // The records first: they hold the folder against a second writer.
  const records = recordsIn(folder);
  const writer = await makeWriter({ clock: systemClock, cards: cardsIn(`${folder}/cards`, here), records, register: registersIn(folder), places: placesIn(folder), orders: ordersIn(folder), tell: tellStore });
  await writer({ do: 'look' });
  return (line) => writer(line as WriterLine);
});
