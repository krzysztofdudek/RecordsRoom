import { REASONS, type Right, type Staying } from '../../areas/offers.ts';
import type { Copies, Elsewhere, Missing, NoCopy, Ordered, Own, Searched, State } from '../domain/answer.ts';
import { inColumns } from './columns.ts';
import { countsLines, elsewhereLine, noOllamaLine } from './elsewhere.ts';
import { plain } from './fence.ts';
import { counted, dayOf, recentIn, timesIn } from './times.ts';

/** A longer reason would push all else out of the state. */
const LONG = 200;

/** What each computer may in each area, once for both. `does` names the area by `first`, and then as `it`. */
function given(rights: Right[]) {
  const each = Map.groupBy(rights, ({ area, computer }) => JSON.stringify([computer, area]));
  return [...each.values()].map((all) => {
    const { area, computer } = all[0]!;
    const kinds = all.flatMap(({ kind }) => kind === undefined ? [] : [plain(kind)]);
    const parts = [
      ...all.some(({ may }) => may === 'read') ? [(where: string) => `read ${where}`] : [],
      ...all.some(({ may, kind }) => may === 'bring' && kind === undefined) ? [(where: string) => `bring into ${where}`] : [],
      ...kinds.length ? [(where: string) => `bring ${kinds.join(', ')} into ${where}`] : [],
    ];
    const why = all.find(({ because }) => because !== undefined);
    return { area: plain(area), computer: plain(computer), why, does: (first: string) => parts.map((part, n) => part(n ? 'it' : first)).join(' and ') };
  });
}

/** The words of a card for a computer that reads and does not work for the area, in one line whatever stands in them. */
function whyLine({ because = '', since = '' }: Right, now: string, zone: string) {
  const day = dayOf(since).replace(timesIn(zone).day(now).slice(-5), '');
  return [...because].length > LONG ? `Since ${day}. The reason is long: read it on the card.` : `Since ${day}, because: "${plain(because).replace(/\s*\n\s*/g, ' ')}"`;
}

const WHY: Record<NoCopy, (on: string) => string> = { full: (on) => `the disk of ${on} is full`, failed: (on) => `a disk of ${on} could not be read or written`, away: () => 'the folder that copies.txt names is not there' };
const things = (n: number) => `${counted(n)} ${n === 1 ? 'thing' : 'things'}`;

/** The files that the archive cannot go on without. Of both, the state comes first. */
const NAMED: Record<string, string> = { state: 'What the archive notes for itself', orders: 'What you ordered', 'state orders': 'What the archive notes for itself, and what you ordered,' } satisfies Record<Own | 'state orders', string>;

/** A copy by its night. */
function copyWords(now: string, zone: string) {
  const recent = recentIn(now, zone);
  const [day, time] = [(at: string) => timesIn(zone).day(at).replace(timesIn(zone).day(now).slice(-5), ''), (at: string) => timesIn(zone).time(at)];
  const isToday = (at: string) => recent(at).startsWith('today');
  return { recent, day, dated: (at: string) => `${day(at)}, ${time(at)}`, named: (at: string) => isToday(at) ? "Today's copy" : `The copy of ${day(at)}`, time };
}

/** What is wrong with the copies, as it stands above the lists of the state. */
function copyTroubles({ at, failed, lacks, back, unread, lost }: Copies, on: string, now: string, zone: string) {
  const { recent, day, dated, named, time } = copyWords(now, zone);
  const goes = ({ to, at, how, only }: NonNullable<Copies['back']>) => only ? `${NAMED[only.join(' ')]} went back to the copy of ${recent(to)}. That was done ${recent(at)}. What could not be read stays beside it for a day.`
    : how === 'asked' ? `The archive goes back to the copy of ${recent(to)}. Until that is done it stays as it is.`
    : how === 'done' ? `The archive went back to the copy of ${recent(to)}. That was done ${recent(at)}. The one that was replaced stays beside it for a day.`
      : `The archive did not go back to the copy of ${recent(to)}: ${how === 'damaged' ? 'a file of the copy is damaged' : WHY[how](on)}. Nothing was changed.`;
  return [
    ...back ? [goes(back)] : [],
    ...failed ? [`${named(failed.at)}, ${time(failed.at)}, failed: ${WHY[failed.why](on)}. ${at === undefined ? 'There is no other one.' : `The one of ${dated(at)}, stands.`}`] : [],
    ...lacks ? [`${named(lacks.at)} lacks ${things(lacks.things)} that the one of ${day(lacks.before)} has, and nobody deleted or shortened them.`, '  The older copies stay. See what is missing: records open copies accept'] : [],
    ...unread.map((week) => `Part of the week of ${dayOf(week)} cannot be read. The copy on ${on} has it whole.`),
    ...unread.length && at !== undefined ? [`  To go back to that copy: records open restore "${recent(at)}"`] : [],
    ...(lost?.weeks ?? []).map((week) => `Part of the week of ${dayOf(week)} cannot be read, and no copy on ${on} has it.`),
    ...lost?.others ? [`${counted(lost.others)} other ${lost.others === 1 ? 'file' : 'files'} of the archive cannot be read, and no copy on ${on} has ${lost.others === 1 ? 'it' : 'them'}.`] : [],
  ];
}

function missingLines({ on, at, before, missing }: Extract<Ordered, { ordered: 'lacks' }>, now: string, zone: string) {
  const { recent, named, time } = copyWords(now, zone);
  const nameOf = ({ area, apart }: Missing) => `${area === undefined ? `an area without a card on ${plain(on)}` : plain(area)}${apart ? ', kept apart' : ''}`;
  const rows = missing.map((one) => [`  ${nameOf(one)}`, one.computer === undefined ? 'attached files' : plain(one.computer), one.month === undefined ? '' : dayOf(`${one.month}-01`).slice(2), things(one.things)]);
  return [
    `${named(at)}, ${time(at)}, lacks what the one of ${recent(before)}, has:`, ...inColumns(rows), '',
    `To bring it back into the archive: records open restore "${recent(before)}"`,
    'If you say yes, the older copy goes, and what is missing goes with it.',
  ];
}

function brokenLines({ on, files, at }: Extract<Ordered, { ordered: 'broken' }>, now: string, zone: string) {
  const isOrders = files.includes('orders');
  const copy = at === undefined ? '' : recentIn(now, zone)(at);
  return [
    `Records Room on ${plain(on)} · ${timesIn(zone).full(now)}`, '',
    `The archive stands still. ${files.length > 1 ? `${NAMED.state} cannot be read, and neither can what you ordered` : `${NAMED[files.join()]} cannot be read`}${isOrders ? ': your passphrase, the keys of your computers and what each may' : ''}.`,
    'What was said lies in other files. Until this is mended nothing comes in and nobody gets an answer, and the computers keep what they have.',
    ...copy ? [`  Bring it back from the copy of ${copy}: records open restore "${copy}"`, ...isOrders ? ['  The passphrase is the one that you had then.'] : []] : [`  No copy on ${plain(on)} has it. If the copies lie on a disk that is away, connect it: the archive sees it within an hour.`],
  ];
}

/** Why conversations stay on their computer. Nothing here is a fault, and the first asks nothing of the person. */
const STAYS: Record<Staying['why'], (isOne: boolean) => string> = {
  elsewhere: () => 'of areas that do not come here, as the cards say',
  claimed: (isOne) => `two cards claim ${isOne ? 'its' : 'their'} folder`,
  unsure: (isOne) => `a card there may claim ${isOne ? 'it' : 'them'}, and nobody can tell`,
  gone: (isOne) => `${isOne ? 'its folder is' : 'their folders are'} gone, so nobody can tell whose ${isOne ? 'it is' : 'they are'}`,
  'no-area': (isOne) => `no card names ${isOne ? 'its' : 'their'} folder`,
  moved: () => 'went from one area to another, and nobody can tell what was said in which',
  'no-folder': (isOne) => `without a folder, so nobody knows whose ${isOne ? 'it is' : 'they are'}`,
  'for-good': () => 'for good, by your word',
};
function stayLines(computers: State['computers']) {
  const each = computers.map(({ name, stays = [] }) => ({ on: plain(name), stays: REASONS.flatMap((why) => stays.filter((one) => one.why === why)) }));
  const all = each.flatMap(({ on, stays }) => stays.map((one, n) => ({ ...one, on: n ? '' : on })));
  const wide = Math.max(...all.map(({ conversations }) => counted(conversations).length));
  return all.length ? [
    '', 'STAYS THERE', ...inColumns(all.map(({ why, conversations: n, on }) => [`  ${on}`, `${counted(n).padStart(wide)} conversation${n === 1 ? '' : 's'}`, STAYS[why](n === 1)])),
    ...each.filter(({ stays }) => stays.some(({ why }) => why !== 'elsewhere')).map(({ on, stays }) => `  Which folders these are, ${on} says itself${stays[0]!.why === 'elsewhere' ? ', for all but the first line' : ''}. Type there: records ${stays.some(({ why }) => why !== 'elsewhere' && why !== 'moved') ? 'open waiting' : 'check'}`),
  ] : [];
}

const NOT_BY_MEANING = { off: 'switched off', none: 'nothing yet', broken: 'does not answer' };
function searchLines({ words, meaning }: Searched, elsewhere: Elsewhere | undefined, now: string, zone: string) {
  const recent = recentIn(now, zone);
  const byMeaning = meaning === undefined ? [] : [typeof meaning === 'string' ? `by meaning: ${NOT_BY_MEANING[meaning]}` : `by meaning up to ${recent(meaning.upTo)}`];
  return [
    '', 'SEARCH',
    `  ${[words === undefined ? 'by words: nothing yet' : `by words up to ${recent(words)}`, ...byMeaning].join(' · ')}`,
    ...typeof meaning === 'object' && meaning.from !== undefined ? [`  What was said before ${recent(meaning.from)}, still waits to be counted by meaning.`] : [],
    ...elsewhere ? [`  ${elsewhereLine(elsewhere, now, zone)}`] : [],
  ];
}

function stateLines({ on, computers, waits = [], setAnew, copies, noRoom, noModel, search, elsewhere }: State, now: string, zone: string) {
  const recent = recentIn(now, zone);
  const rows = [['COMPUTERS', 'works for', 'last word'], ...computers.map(({ name, areas, at }) => [`  ${plain(name)}`, areas.map(plain).join(', ') || 'no area', at === undefined ? 'none yet' : recent(at)])];
  const troubles = copies ? copyTroubles(copies, plain(on), now, zone) : [];
  return [
    `Records Room on ${plain(on)} · ${timesIn(zone).full(now)}`, '',
    ...setAnew === undefined ? [] : [`A new passphrase was set ${recent(setAnew)}.`, ''],
    ...waits.length ? ['WAITS FOR YOU', ...given(waits).flatMap(({ area, computer, does, why }, n) => [`  ${n + 1}  The card of ${area} on ${plain(on)} now lets ${computer} ${does('it')}. That waits for your yes.`, ...why ? [`     ${whyLine(why, now, zone)}`] : []]), ''] : [],
    ...noRoom ? [`There is no room on ${plain(on)} for the index, so what comes in is not searched. Make room there, and it goes on by itself.`, ''] : [],
    ...noModel === undefined ? [] : [`The model for the search by meaning has not come from Hugging Face since ${recent(noModel)}. ${plain(on)} tries again each hour. With a file of your own: records open meaning on <file>`, ''],
    ...troubles.length ? [...troubles, ''] : [],
    ...inColumns(rows),
    ...stayLines(computers),
    ...search ? searchLines(search, elsewhere, now, zone) : [],
    ...copies ? ['', 'COPIES', ...inColumns([[`  on ${plain(on)}`, ...copies.at === undefined ? ['none yet', ''] : [recent(copies.at), 'read back, can be restored']]])] : [],
  ];
}

/** A name as it is typed behind a command. */
export const typed = (name: string) => /^[\w.-]+$/.test(name) ? name : `'${plain(name).replaceAll("'", "'\\''")}'`;
/** What an agent passes on, for the passphrase is asked there. */
const personTypes = ({ name, key }: { name: string; key: string }) => `Only the person can say so, in a terminal of their own: records computers add ${typed(name)} ${key} --anew`;
const listed = (areas: string[]) => areas.map(plain).join(', ') || 'nothing';

function addedLines({ name, on, at, key, brings, reads, waits }: Extract<Ordered, { ordered: 'added' }>) {
  const hasRights = brings.length > 0 || reads.length > 0;
  return [
    `${plain(name)} has a key to the archive on ${plain(on)} now, ${hasRights ? 'and with it the rights that the cards here give it' : 'and no right with it. That comes from the cards here'}: it brings into ${listed(brings)}, and reads ${listed(reads)}.`,
    ...given(waits).map(({ area, computer, does }) => `The card of ${area} here now lets ${computer} ${does('it')}. The person says yes to that in a terminal of their own: records open`),
    ...hasRights || waits.length ? [] : [`So name ${plain(name)} on the card of its area, under agents_on, here and on ${plain(name)}.`],
    ...at === undefined
      ? [`${plain(on)} listens to nobody but itself yet, so ${plain(name)} cannot come. Type here first, with an address of ${plain(on)} that ${plain(name)} reaches: sh ~/.oma/records-room/program/current/install --address <address>`, 'Then type this once more.']
      : [`On ${plain(name)} type: records join ${typed(on)} ${at} ${key}`],
  ];
}

/** What a word about the search by meaning will do, before the yes to it. */
function meansLines({ on, means, file, fetches }: Extract<Ordered, { ordered: 'may mean' }>) {
  if (means === 'off') return ['The search by meaning ends, and gives back its memory, about 1.5 GB.', '  Stays           what was counted, and the model. It goes on from there with: records open meaning on', '  From then on    each question is searched by words alone, and the answer says so.'];
  const when = means === 'on' ? 'at any hour' : `from ${means.from} to ${means.to}`;
  return [
    `${plain(on)} searches by meaning at any hour. For that it counts each text once, ${when}, behind all other work.`,
    ...file === undefined ? [] : [`  Copied          the model, 1.2 GB, from ${plain(file)}`],
    ...fetches ? [`  Fetched         the model, 1.2 GB, once, from Hugging Face. Nothing of yours goes there, but it sees the address of ${plain(on)}.`, '                  With a file of your own instead: records open meaning on <file>'] : [],
  ];
}

function linesOf(what: Ordered, now: string, zone: string): string[] {
  switch (what.ordered) {
    case 'asks for a first one': return [...what.isEmpty ? ['This archive is new and empty.'] : [], 'Choose a passphrase. It opens all areas, and it deletes. Only you should know it.'];
    case 'asks for the passphrase': return [];
    case 'begun': return ['It begins now, the latest conversations first.', ...what.fetches ? ['Once all of it is found by words, the search by meaning fetches its model from Hugging Face, 1.2 GB, once.', `Nothing of yours goes there, but it sees the address of ${plain(what.on)}. Without it: records open meaning off`] : []];
    case 'set anew': return [`Set, today, ${timesIn(zone).time(now)}. The state shows this.`];
    case 'state': return stateLines(what, now, zone);
    case 'wrong': return ['That is not the passphrase.'];
    case 'wait': return [`Five wrong passphrases came from ${plain(what.computer)}. It waits until ${timesIn(zone).time(what.until)}.`];
    case 'nothing typed': return ['A passphrase has at least one sign.'];
    case 'chosen already': return ['Somebody has chosen a passphrase already. A new one is set here with: records passphrase'];
    case 'added': return addedLines(what);
    case 'allowed': return what.rights.length ? given(what.rights).map(({ area, computer, does }) => `${computer} may ${does(area)} now.`) : [`The cards on ${plain(what.on)} have changed meanwhile, and nothing was allowed. Look once more: records open`];
    case 'lacks': return missingLines(what, now, zone);
    case 'whose': return ['Noted.'];
    case 'not whose': return [`No card of ${plain(what.area)} on ${plain(what.on)} has ${plain(what.computer)} bring what an older archive has, and nothing was noted.`];
    case 'accepted': return [`The copy of ${recentIn(now, zone)(what.at)}, counts now. The older one is gone.`];
    case 'not accepted': return [`Nothing was changed: ${WHY[what.why](plain(what.on))}.`];
    case 'broken': return brokenLines(what, now, zone);
    case 'may go back': return what.only ? [`The copy on ${plain(what.on)} is of ${recentIn(now, zone)(what.at)}. Only what cannot be read goes back to that.`, '  Stays           everything that came in.', ...what.only.includes('orders') ? ['  Goes back       your passphrase, the keys of your computers and what each may.', '  Do once more    what you changed of these since then. A key that ended since then counts again.'] : [], 'What cannot be read stays beside it for a day.'] : [`The copy on ${plain(what.on)} is of ${recentIn(now, zone)(what.at)}. The archive goes back to that.`, ...what.brings.length ? [`  Comes again     what ${what.brings.map(plain).join(' and ')} brought later, as far as they still have it.`] : [], '  Stays           your passphrase, the keys of your computers and what each may, as they are now.', 'The archive that is replaced stays beside it for a day.'];
    case 'goes back': return [`${what.only ? 'What cannot be read' : 'The archive'} goes back to the copy of ${recentIn(now, zone)(what.at)}. The state says when it is done: records open`];
    case 'no such copy': return [...what.at === undefined ? [`There is no copy on ${plain(what.on)} yet.`] : [`The copy on ${plain(what.on)} is of ${recentIn(now, zone)(what.at)}. To go back to it type: records open restore "${recentIn(now, zone)(what.at)}"`]];
    case 'no copy waits': return ['No copy waits for your yes.'];
    case 'no whole key': return ['That is no whole key. Copy the whole line once more.'];
    case 'this computer': return [`${plain(what.on)} keeps the archive itself and has its key already. Give the name and the key of the other computer.`];
    case 'another key': return [`${plain(what.name)} has another key here, so nothing was changed. If ${plain(what.name)} was set up anew, that key has to end, and it never counts again. ${personTypes(what)}`];
    case 'another name': return [`This key belongs to ${plain(what.before)} here, so nothing was changed. If that computer is called ${plain(what.name)} now, it has the areas of ${plain(what.name)} from then on. ${personTypes(what)}`];
    case 'key ended': return [`This key was taken back on ${timesIn(zone).full(what.ended)}, and never counts again.`];
    case 'may mean': return meansLines(what);
    case 'means': return [what.means === 'off' ? 'The search by meaning is switched off.' : what.means === 'on' ? 'The search by meaning is switched on.' : `${plain(what.on)} counts from ${what.means.from} to ${what.means.to} from now on.`];
    case 'may count': return countsLines(what);
    case 'counts': return [what.there ? `New texts are counted at ${plain(what.there.address)} from now on. How that goes, says: records check` : `${plain(what.on)} counts new texts itself from now on.`];
    case 'no ollama': return [noOllamaLine(what)];
    case 'another model': return [`${plain(what.file)} is not the file that this release needs, and nothing was changed. It needs ${what.needs.name}, with the checksum ${what.needs.sum}`];
    case 'no model': return [what.why === 'full' ? `There is no room on ${plain(what.on)} for a copy of ${plain(what.file)}, and nothing was changed.` : `${plain(what.file)} cannot be read on ${plain(what.on)}, and nothing was changed.`];
    case 'model there': return [`Only ${plain(what.on)} takes a file for the search by meaning. Type it there.`];
    case 'no meaning': return [`The release on ${plain(what.on)} has no search by meaning, and nothing was changed.`];
    case 'model may come':
    case 'lists may begin':
    case 'lists under way': return [];
    case 'other lists under way': return ['Other lists are being written just now. Type it once more when they are done.'];
    case 'lists there': return [`Only ${plain(what.on)} writes these lists. Type it there.`];
    case 'lists': return what.lines;
    case 'add there': return [`Only ${plain(what.on)} lets a computer in. Type it there.`];
    case 'not here': return [`Only ${plain(what.on)} takes a new passphrase. Type there: records ${what.isFirst ? 'open' : 'passphrase'}`];
  }
}
/** What came of a word of the person, as data and as its lines. */
export const ordered = (what: Ordered, now: string, zone: string) => ({ ...what, lines: linesOf(what, now, zone) });
