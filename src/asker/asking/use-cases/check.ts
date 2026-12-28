import { healthLines, typed, unanswered, type Health, type Ordered } from '../../../both/answers/offers.ts';
import { addressAs, type Joined, type StoreLine } from '../../../both/line/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import { refusedFor, troublesIn } from '../domain/health.ts';
import { why } from '../domain/why.ts';
import type { OwnNote } from '../ports/own-note.ts';
import type { OwnStore } from '../ports/own-store.ts';
import type { OwnTaker } from '../ports/own-taker.ts';
import { joined, whyNot } from './join.ts';

/** `store` is the line to the store, and `here` this computer, which shows `shown` of its key. */
type Ports = { clock: Clock; ownStore: OwnStore; note: OwnNote; taker: OwnTaker; store: Pick<StoreLine, 'order'>; here: string; shown: string; zone: string };
export type Checked = { is: Health['is'] | 'not joined'; lines: string[] };

/** What the store's own computer knows of the archive without a passphrase. */
async function ofArchive({ store, here, zone }: Ports): Promise<Health[]> {
  const heard = await store.order({ order: 'open', zone });
  if (heard.said !== 'answered') return [{ is: 'broken', why: 'refused', lines: unanswered(why(heard, here), zone).lines }];
  const said = heard.answer as Partial<Ordered>;
  if (said.ordered === 'broken') return [{ is: 'broken', why: 'stands still' }];
  if (said.ordered === 'asks for a first one') return [{ is: 'person', why: 'first' }];
  return said.ordered === 'asks for the passphrase' && said.waits ? [{ is: 'person', why: 'state' }] : [];
}

function ofLine(said: string, { here, shown }: Ports, to: Joined): string[] {
  if (said === 'clock-off') return [`The clock on ${here} goes wrong, so ${to.on} takes nothing from it. Set it right.`];
  const line = whyNot(said, to.on, addressAs(to), `records computers add ${typed(here)} ${shown}`);
  return [line, ...said === 'too-old' ? ['Type here: records update'] : said === 'store-too-old' ? ['Type there: records update'] : []];
}

/** How it is on this computer: of its own trouble alone, and never the name of an area. What is broken comes before what waits for the person. */
export async function check(ports: Ports): Promise<Checked> {
  const { clock, ownStore, note, taker, here, zone } = ports;
  const to = await ownStore.read();
  if (!to) return { is: 'not joined', lines: (await joined(ports)).lines };
  const on = 'on' in to ? to.on : here;
  const [now, left, whose] = [clock.now(), await note.read(), await taker.whoseIs([])];
  const refused = left && 'on' in to ? refusedFor(left, now) : undefined;
  const all: Health[] = [
    ...whose === 'away' ? [{ is: 'broken', why: 'silent', ...left ? { since: left.at } : {} } as const]
      : left ? [...refused ? [{ is: 'broken', why: 'refused', lines: ofLine(refused, ports, to as Joined) } as const] : [], ...troublesIn(left, now)]
        : [{ is: 'new', why: 'new' } as const],
    ...'on' in to ? [] : await ofArchive(ports),
  ];
  const told: Health[] = all.length ? (['broken', 'new', 'person'] as const).flatMap((is) => all.filter((one) => one.is === is)) : [{ is: 'works', why: 'works', ...left?.brought === undefined ? {} : { last: left.brought } }];
  return { is: told[0]!.is, lines: told.flatMap((one) => healthLines(one, here, on, now, zone)) };
}
