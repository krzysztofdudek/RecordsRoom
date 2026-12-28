import type { Ordered, State } from '../domain/answer.ts';
import { plain } from './fence.ts';
import { recentIn, timesIn } from './times.ts';

function stateLines({ on, computers, setAnew }: State, now: string, zone: string) {
  const recent = recentIn(now, zone);
  const rows = [['COMPUTERS', 'works for', 'last word'], ...computers.map(({ name, areas, at }) => [`  ${plain(name)}`, areas.map(plain).join(', ') || 'no area', at === undefined ? 'none yet' : recent(at)])];
  const [first, second] = [0, 1].map((n) => Math.max(...rows.map((row) => row[n]!.length)) + 3) as [number, number];
  return [
    `Records Room on ${plain(on)} · ${timesIn(zone).full(now)}`, '',
    ...setAnew === undefined ? [] : [`A new passphrase was set ${recent(setAnew)}.`, ''],
    ...rows.map(([a = '', b = '', c = '']) => `${a.padEnd(first)}${b.padEnd(second)}${c}`),
  ];
}

function linesOf(what: Ordered, now: string, zone: string): string[] {
  switch (what.ordered) {
    case 'asks for a first one': return [...what.isEmpty ? ['This archive is new and empty.'] : [], 'Choose a passphrase. It opens all areas, and it deletes. Only you should know it.'];
    case 'asks for the passphrase': return [];
    case 'begun': return ['It begins now, the latest conversations first.'];
    case 'set anew': return [`Set, today, ${timesIn(zone).time(now)}. The state shows this.`];
    case 'state': return stateLines(what, now, zone);
    case 'wrong': return ['That is not the passphrase.'];
    case 'wait': return [`Five wrong passphrases came from ${plain(what.computer)}. It waits until ${timesIn(zone).time(what.until)}.`];
    case 'nothing typed': return ['A passphrase has at least one sign.'];
    case 'chosen already': return ['Somebody has chosen a passphrase already. A new one is set here with: records passphrase'];
    case 'not here': return [`Only ${plain(what.on)} takes a new passphrase. Type there: records ${what.isFirst ? 'open' : 'passphrase'}`];
  }
}
/** What came of a word of the person, as data and as its lines. */
export const ordered = (what: Ordered, now: string, zone: string) => ({ ...what, lines: linesOf(what, now, zone) });
