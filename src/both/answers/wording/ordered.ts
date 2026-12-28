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

/** A name as it is typed behind a command. */
export const typed = (name: string) => /^[\w.-]+$/.test(name) ? name : `'${plain(name).replaceAll("'", "'\\''")}'`;
/** What an agent passes on, for the passphrase is asked there. */
const personTypes = ({ name, key }: { name: string; key: string }) => `Only the person can say so, in a terminal of their own: records computers add ${typed(name)} ${key} --anew`;
const listed = (areas: string[]) => areas.map(plain).join(', ') || 'nothing';

function addedLines({ name, on, at, key, brings, reads }: Extract<Ordered, { ordered: 'added' }>) {
  const isNamed = brings.length > 0 || reads.length > 0;
  return [
    `${plain(name)} has a key to the archive on ${plain(on)} now, and no right with it. That comes from the cards here: it brings into ${listed(brings)}, and reads ${listed(reads)}.`,
    ...isNamed ? [] : [`So name ${plain(name)} on the card of its area, under agents_on, here and on ${plain(name)}.`],
    ...at === undefined
      ? [`${plain(on)} listens to nobody but itself yet, so ${plain(name)} cannot come. Type here first, with an address of ${plain(on)} that ${plain(name)} reaches: sh ~/.local/lib/records-room/current/install --address <address>`, 'Then type this once more.']
      : [`On ${plain(name)} type: records join ${typed(on)} ${at} ${key}`],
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
    case 'added': return addedLines(what);
    case 'no whole key': return ['That is no whole key. Copy the whole line once more.'];
    case 'this computer': return [`${plain(what.on)} keeps the archive itself and has its key already. Give the name and the key of the other computer.`];
    case 'another key': return [`${plain(what.name)} has another key here, so nothing was changed. If ${plain(what.name)} was set up anew, that key has to end, and it never counts again. ${personTypes(what)}`];
    case 'another name': return [`This key belongs to ${plain(what.before)} here, so nothing was changed. If that computer is called ${plain(what.name)} now, it has the areas of ${plain(what.name)} from then on. ${personTypes(what)}`];
    case 'key ended': return [`This key was taken back on ${timesIn(zone).full(what.ended)}, and never counts again.`];
    case 'add there': return [`Only ${plain(what.on)} lets a computer in. Type it there.`];
    case 'not here': return [`Only ${plain(what.on)} takes a new passphrase. Type there: records ${what.isFirst ? 'open' : 'passphrase'}`];
  }
}
/** What came of a word of the person, as data and as its lines. */
export const ordered = (what: Ordered, now: string, zone: string) => ({ ...what, lines: linesOf(what, now, zone) });
