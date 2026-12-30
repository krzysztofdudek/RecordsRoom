import { healthLines, typed, unanswered, type Health, type Ordered } from '../../../both/answers/offers.ts';
import { addressAs, type Joined, type Left, type StoreLine } from '../../../both/line/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import { refusedFor, troublesIn, worksBy } from '../domain/health.ts';
import { why } from '../domain/why.ts';
import type { Caller } from '../ports/caller.ts';
import type { OwnNote } from '../ports/own-note.ts';
import type { OwnStore } from '../ports/own-store.ts';
import type { OwnTaker } from '../ports/own-taker.ts';
import type { Terminal } from '../ports/terminal.ts';
import { joined } from './join.ts';

/** `caller` is who types it in this `terminal`, `store` is the line to the store, and `here` this computer, which shows `shown` of its key. `cardsAt` gives the folders in which its cards lie. */
type Ports = { caller: Caller; terminal: Pick<Terminal, 'isThere'>; clock: Clock; ownStore: OwnStore; note: OwnNote; taker: Pick<OwnTaker, 'whoseIs'>; store: Pick<StoreLine, 'order'>; here: string; shown: string; zone: string; cardsAt(): Promise<string[]> };
export type Checked = { is: Health['is'] | 'not joined'; lines: string[] };

/** What the store's own computer knows of the archive without a passphrase. */
async function ofArchive({ store, ownStore, here, zone }: Ports): Promise<Health[]> {
  const heard = await store.order({ order: 'open', zone });
  if (heard.said === 'away') {
    const folder = await ownStore.gone();
    return [folder === undefined ? { is: 'broken', why: 'not there' } : { is: 'broken', why: 'archive gone', folder }];
  }
  if (heard.said !== 'answered') return [{ is: 'broken', why: 'unanswered', lines: unanswered(why(heard, here), zone).lines }];
  const said = heard.answer as Partial<Ordered>;
  if (said.ordered === 'broken') return [{ is: 'broken', why: 'stands still' }];
  if (said.ordered === 'asks for a first one') return [{ is: 'person', why: 'first' }];
  if (said.ordered !== 'asks for the passphrase') return [];
  return [...said.waits ? [{ is: 'person', why: 'state' } as const] : [], ...said.elsewhere ? [{ is: 'works', why: 'elsewhere', there: said.elsewhere } as const] : []];
}

/** What keeps the store from taking anything in. `to` is the one on another computer. */
function ofLine(left: Left, now: string, { here, shown }: Ports, to: Joined | undefined): Health[] {
  const why = refusedFor(left, now);
  const { late } = left.trouble;
  if (!why) return late && left.heard === 'heard' ? [{ is: 'broken', why: 'late', ...late, ...to ? {} : { isOwn: true } }] : [];
  if (typeof why === 'object') return [{ is: 'broken', why: 'takes nothing', since: why.nothing, ...to ? {} : { isOwn: true } }];
  const adds = `records computers add ${typed(here)} ${shown}`;
  if (!to) return [];
  return [why === 'no-key' ? { is: 'broken', why, adds } : why === 'stranger' ? { is: 'broken', why, at: addressAs(to), adds } : { is: 'broken', why }];
}

/** How it is on this computer: of its own trouble alone, and never the name of an area. What is broken comes before what waits for the person. */
export async function check(ports: Ports): Promise<Checked> {
  const { caller, terminal, clock, ownStore, note, taker, here, zone } = ports;
  const to = await ownStore.read();
  if (!to) return { is: 'not joined', lines: (await joined(ports)).lines };
  const there = 'on' in to ? to : undefined;
  const [now, left, whose, isPerson] = [clock.now(), await note.read(), await taker.whoseIs([]), terminal.isThere() && await caller.who() === "nobody's"];
  const all: Health[] = [
    ...whose === 'away' ? [{ is: 'broken', why: 'silent', ...left ? { since: left.at } : {} } as const]
      // The archive of this very computer is asked itself, also what waits there for a yes.
      : left ? [...ofLine(left, now, ports, there), ...troublesIn(left, now, isPerson).filter(({ why }) => there || why !== 'away' && why !== 'not let')]
        : [{ is: 'new', why: 'new' } as const],
    ...there ? [] : await ofArchive(ports),
  ];
  const wrong = (['broken', 'new', 'person'] as const).flatMap((is) => all.filter((one) => one.is === is));
  const works: Health = left ? worksBy(left, now) : { is: 'works', why: 'works' };
  const cards = await ports.cardsAt();
  const told = [...wrong.length ? wrong : [works], ...all.filter(({ is }) => is === 'works')];
  return { is: told[0]!.is, lines: told.flatMap((one) => healthLines(one, here, there?.on ?? here, now, zone, cards)) };
}
