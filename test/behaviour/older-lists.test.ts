import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { apartOf, olderOf } from '../../src/store/records/domain/apart.ts';
import { signOf } from '../../src/both/areas/offers.ts';
import { sumOf } from '../../src/taker/bringing/offers.ts';
import saved from '../saved-messages/older-week.json' with { type: 'json' };

/** By each thing that hangs on one which waited for the person's word, and by that itself, which one it is. */
const ASKED = new Map(Object.entries(saved.afterTheWord).flatMap(([asked, inside]) => [asked, ...inside.map(({ id }) => id)].map((id) => [id, asked] as const)));
/** The older archive names it in the place of an area, and it did not yet when this week was saved. */
const waiting = <T extends { things: string[] }>(lists: T) => ({ ...lists, things: lists.things.map((line) => { const its = line.split('\t'); return its[3] === '' ? its.with(3, `waits:${ASKED.get(its[1]!.split('/file/')[0]!)}`).join('\t') : line; }) });
const week = { ...waiting(saved), week: waiting(saved.week) };

const MINUTE = 60;
const YES = 'the passphrase';
const ONLY_THE_PERSON = 'What is kept apart, if there is any, and whether a file is gone from the disk, only the person can compare: records open older lists <folder>';
const ASKS = 'Passphrase for kestrel:';
const THEIRS = 'Now let the older archive write its own: things.tsv, writers.tsv, forgotten.tsv, places.tsv and lists.tsv. Then compare them.';
type Item = Record<string, unknown>;
type Shown = { code: number; shown: string[] };
type Lists = { things: string[]; writers: string[] };
const sum = (text: string) => sumOf(Buffer.from(text));
const byBytes = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));
/** The line of a file that hangs on the thing of this line. */
const fileLine = (line: string, name: string, bytes: string) => {
  const [kind, id, ...its] = line.split('\t');
  return [kind, `${id}/file/${sum(name)}`, ...its.slice(0, 4), `${Buffer.byteLength(bytes)}`, `sha256:${sum(bytes)}`, '', ''].join('\t');
};
/** The checksum of all that has no field of its own, by the words of the document alone. */
const restOf = ({ at: _, area: __, was: ___, words: ____, original: _____, files: ______, version, ...rest }: Item) =>
  sum(JSON.stringify(rest.kind === 'conversation' || rest.kind === 'reason' ? rest : { ...rest, version }, (_name, held) => typeof held === 'object' && held !== null && !Array.isArray(held) ? Object.fromEntries(Object.keys(held as Item).sort().map((key) => [key, (held as Item)[key]])) : held as unknown));
const card = (name: string) => ({ area: 1, name, agents_on: ['this computer'], sources: [{ kind: 'older', on: 'kestrel' }] });
/** Whose the four things are of which the older archive did not know that, once the person has said it. What stands in these conversations comes after that word. */
const WHOSE = 'Garden';
const all: Item[] = [...week.offers.map((one) => 'area' in one ? one : { ...one, area: WHOSE }), ...Object.values(week.afterTheWord).flat().map((one) => ({ ...one, area: WHOSE }))];
const WAITS = new Set(week.offers.filter((one) => !('area' in one)).map(({ id }) => id));
const BEHIND = new Set(Object.values(week.afterTheWord).flat().map(({ at }) => at as unknown));
/** A place in the order of the older archive that no saved thing has, before the ones that waited for the person. */
const SPARE = 100;
const files = Object.fromEntries(Object.entries(week.files).map(([name, bytes]) => [name, Buffer.from(bytes, 'base64')]));
const PLACES = ['cabinet.db, table lines\t4118204\toffered\t', 'tmp\t12\tleft behind\thalf-written files'];

/** Kestrel, once it took in these things of an older archive, and the lists that one wrote beside them. `words`: what the person said of a thing that waited, where that is not the one area, and null for one that stays behind. */
async function open(items = all, theirs: Lists = week, hanging: Record<string, string> = {}, words: Record<string, string | null> = {}) {
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { keys: ['kestrel'], cards: { 'Garden.json': card('Garden'), 'Harbour.json': card('Harbour') } } } });
  const kestrel = world.on('kestrel');
  await kestrel.taker('start');
  await world.pass(MINUTE);
  await kestrel.taker('kill');
  const waits = items.filter(({ id }) => WAITS.has(id as string));
  await kestrel.taker('tool', 'cabinet', { items: items.filter(({ at }) => !BEHIND.has(at)).map(({ area, ...one }) => WAITS.has(one.id as string) ? one : { ...one, area }), files: { ...files, ...hanging }, older: true });
  await kestrel.taker('start');
  await world.pass(2 * MINUTE);
  if (waits.length) {
    await kestrel.lays('areas.jsonl', waits.map(({ id }) => { const area = words[id as string]; return JSON.stringify(area === null ? { id, leave: true } : { id, area: area ?? WHOSE }); }).join('\n'));
    await kestrel.types('an agent', 'older', 'whose', 'propose', 'areas.jsonl');
    assert.equal(((await kestrel.opens('open older whose yes', [YES, YES])).said as Shown).code, 0);
    await kestrel.taker('tool', 'cabinet', { items: items.filter(({ id }) => words[id as string] !== null) });
    await world.pass(2 * MINUTE);
  }
  assert.deepEqual(kestrel.takers.note().tools?.cabinet?.later, []);
  /** An agent types this behind `records`, or the person in a window of their own once there are passphrases. */
  const types = async (typed: string, passphrases?: string[]): Promise<Shown> => {
    if (passphrases) return (await kestrel.opens(typed, passphrases)).said as Shown;
    const { code, text } = (await kestrel.types('an agent', ...typed.split(' '))).said as { code: number; text: string };
    return { code, shown: text.split('\n') };
  };
  const said = new Map<string, string[]>();
  kestrel.lists.set('theirs', said);
  /** As the older archive writes them, and last of all what says that they are whole. */
  const says = ({ things, writers }: Lists, forgotten: string[] = []) => {
    const all = Object.entries({ things, writers, forgotten, places: PLACES });
    for (const [name, lines] of all) said.set(`${name}.tsv`, lines);
    said.set('lists.tsv', all.map(([name, lines]) => `${name}.tsv\t${lines.length}\tsha256:${sum(lines.map((line) => `${line}\n`).join(''))}`).toSorted());
  };
  says(theirs);
  const of = (name: string) => kestrel.lists.get('ours')!.get(`${name}.tsv`)!;
  const { areas } = kestrel.saves().disk;
  const partsOf = (area: string, isApart = false) => { const own = olderOf(signOf(area)); return areas.get(isApart ? apartOf(own) : own)!; };
  return {
    world, kestrel, of, says, said, partsOf,
    /** What lies on the disk of this thing, for a test that spoils it. */
    lies: (area: string, kind: string, id: string) => partsOf(area).map(({ pieces }) => ({ pieces, at: pieces.findIndex((one) => one.id === `${kind}/${id}`) })).find(({ at }) => at >= 0)!,
    types,
    writes: (more = '') => types(`older lists ours ${more}`.trim()),
    /** The person writes the lists, or an agent. They are compared, and it gives what differs without the areas that the person named. */
    compares: async (more = '', isPersons = true) => {
      await types(`${isPersons ? 'open ' : ''}older lists ours ${more}`.trim(), isPersons ? [YES] : undefined);
      return { ...kestrel.compares('ours', 'theirs'), differs: of('differences').filter((line) => !line.startsWith('area by the person\t')) };
    },
  };
}
/** Without what the person said of an area. */
const noted = (lines: string[]) => lines.filter((line) => line.split('\t')[2] !== 'area');
/** The lists with this line put in the place of the one that begins so, or without that. */
const with_ = (lines: string[], begins: string, change: (line: string) => string[]) => {
  assert.equal(lines.filter((line) => line.startsWith(begins)).length, 1, begins);
  return lines.flatMap((line) => line.startsWith(begins) ? change(line) : [line]);
};

test('the lists of an invented week say what those of the older archive say, and the comparison finds no fault', async () => {
  const { of, types, kestrel } = await open();
  assert.deepEqual(await types('open older lists ours', [YES]), { code: 0, shown: [
    ASKS,
    'Read anew on 15 December 2026, 09:35. The last thing came from the older archive on 15 December 2026, 09:34.',
    '  things.tsv              65 lines, one for each text of each thing that came, and for each file beside one',
    '  writers.tsv             24 lines, who wrote each message',
    '  otherwise.tsv            0 lines, what is read otherwise here, or was damaged before it came',
    'Kept apart are 3 of these things: Garden 3', THEIRS,
  ] });
  assert.deepEqual(kestrel.compares('ours', 'theirs'), { code: 0, lines: [
    'The same in both: 48 things.',
    'What differs for a known reason. Check each number:',
    "         11  in an area here and in none there, by the person's word: Garden 11",
    'Each stands in differences.tsv.',
    'Nobody could check who wrote 5 messages, because nothing here says it: Claude Code 4, Copilot 1.',
    "Tables and folders there: 1 offered, 1 left behind. What is left behind needs the person's yes.",
    'Nothing else differs.',
    'These lists name what is kept apart. Delete both folders once the numbers are noted.',
  ] });
  // Theirs names no area where the person had to say it, and the older keys not at each text of a thing.
  const bare = (line: string) => line.split('\t').with(3, '').with(8, '').join('\t');
  assert.deepEqual(of('things').map(bare), week.things.map(bare));
  assert.deepEqual(of('writers'), week.writers);
});

test('of a week stand the days from the first to the last in the lists, and not the day behind them', async () => {
  const { of, compares, says } = await open();
  says(week.week);
  const { code, lines, differs } = await compares('--from 2026-09-07 --to 2026-09-14');
  assert.deepEqual([code, lines[0], differs], [0, 'Only the days from 2026-09-07 to 2026-09-14, without the last.', []]);
  assert.deepEqual([of('things').length, of('writers')], [week.week.things.length, week.week.writers]);
  // What has no time of its own stands on the day on which the older archive saw it.
  assert.deepEqual((await compares('--from 2026-09-12 --to 2026-09-13'), of('things').map((line) => line.split('\t')[1])), ['Laptop/t3/attachments without a thread', 'Tower/codex/55555555-5555-4555-8555-555555555555', 'source/1/line/894']);
});

test('one thing that is missing, doubled, another by one byte, in another area or by another writer shows by its name', async () => {
  const { lies, compares, partsOf, of } = await open();
  const ID = 'source/1/line/318';
  const { pieces, at } = lies('Harbour', 'line', ID);
  const was = structuredClone(pieces);
  const thing = JSON.parse(pieces[at]!.text) as Item & { words: string };
  const back = () => { pieces.splice(0, pieces.length, ...structuredClone(was)); };
  const its = week.things.find((line) => line.startsWith(`line\t${ID}\t`))!.split('\t').slice(6, 8).join(' ');
  const said = (what: string, id: string, theirs: string, ours: string, why = '') => [what, 'line', id, theirs, ours, why].join('\t');

  pieces.splice(at, 1);
  let now = await compares();
  assert.deepEqual([now.code, now.differs, now.lines.includes('          1  missing here')], [1, [said('missing', ID, its, '')], true]);
  back();

  pieces.unshift({ ...structuredClone(was[at]!), number: 0.5 });
  now = await compares();
  assert.deepEqual([now.code, now.differs], [1, [said('doubled', ID, '', its), said('writer', ID, 'an agent', 'an agent', 'not as often in both lists')]]);
  back();

  pieces[at]!.text = JSON.stringify({ ...thing, words: thing.words.replace('helper', 'helqer') });
  now = await compares();
  const [size, sum] = of('things').find((line) => line.startsWith(`line\t${ID}\t`))!.split('\t').slice(6, 8);
  assert.deepEqual([now.code, now.differs, `${size} ${sum}` === its, size === its.split(' ')[0]], [1, [said('bytes', ID, its, `${size} ${sum}`)], false, true]);
  back();

  const [garden] = partsOf('Garden');
  garden!.pieces.unshift(...pieces.splice(at, 1).map((one) => ({ ...one, number: 0.5 })));
  now = await compares();
  assert.deepEqual([now.code, now.differs], [1, [said('area', ID, 'Harbour', 'Garden')]]);
  garden!.pieces.shift();
  back();

  const message = lies('Harbour', 'message', 'teams/quay/3');
  const { person, ...other } = JSON.parse(message.pieces[message.at]!.text) as Item;
  message.pieces[message.at]!.text = JSON.stringify({ ...other, self: true });
  now = await compares();
  assert.deepEqual([now.code, now.differs], [1, [`rest\tmessage\tteams/quay/3\t${restOf({ ...other, person })}\t${restOf({ ...other, self: true })}\t`, 'writer\tmessage\tteams/quay/3\tanother person\ttyped\tit says so itself']]);
  message.pieces[message.at]!.text = JSON.stringify({ ...other, person });
  assert.deepEqual((await compares()).differs, []);
});

test('a message of the person that somebody else has here stands apart from the others, with the reason', async () => {
  const { says, compares, lies, of } = await open();
  const ID = 'source/1/line/318';
  const typed = (lines: string[]) => with_(lines, `line\t${ID}\t`, () => [`line\t${ID}\ttyped`]);
  says({ ...week, writers: typed(week.writers) });
  const said = (why: string) => `no longer the person's\tline\t${ID}\ttyped\tan agent\t${why}`;
  let now = await compares();
  assert.deepEqual([now.code, now.differs, now.lines.includes("          1  the person's there and not here. Each needs the person's yes")], [1, [said('no reason stands in otherwise.tsv')], true]);
  // As it comes over when the older archive took it for the person's.
  const { pieces, at } = lies('Harbour', 'line', ID);
  const itself = { ...JSON.parse(pieces[at]!.text) as Item, who: 'typed' };
  pieces[at]!.text = JSON.stringify(itself);
  says({ things: with_(week.things, `line\t${ID}\t`, (line) => [line.split('\t').with(9, restOf(itself)).join('\t')]), writers: typed(week.writers) });
  now = await compares();
  assert.deepEqual([now.code, now.differs, noted(of('otherwise'))], [1, [said('it says so itself')], [`line\t${ID}\twriter\ttyped\tan agent\tit says so itself`]]);
  // The other way round it is a difference as well.
  says({ ...week, writers: with_(week.writers, 'message\tteams/quay/2\t', () => ['message\tteams/quay/2\ta program']) });
  assert.ok((await compares()).differs.includes('writer\tmessage\tteams/quay/2\ta program\ttyped\tno reason stands in otherwise.tsv'));
});

test('an agent hears the same of what is kept apart whether there is any or not, and none of it stands in the lists', async () => {
  const some = await open();
  const none = await open(all.filter(({ apart }) => !apart));
  for (const { writes, compares, kestrel, says } of [some, none]) {
    if (kestrel === none.kestrel) says({ ...week, things: week.things.filter((line) => line.split('\t')[5] === '') });
    assert.deepEqual([(await writes()).shown.slice(-2), (await writes()).code], [[THEIRS, ONLY_THE_PERSON], 0]);
    const { code, lines, differs } = await compares('', false);
    assert.deepEqual([code, lines.at(-1), differs, lines.some((line) => line.startsWith('Nothing else differs'))], [3, ONLY_THE_PERSON, [], false]);
  }
  assert.deepEqual([...some.kestrel.lists.get('ours')!], [...none.kestrel.lists.get('ours')!]);
});

test('with the passphrase what is kept apart stands in the lists too, and without the right one nothing is written', async () => {
  const { of, types, kestrel } = await open();
  const opens = (...passphrases: string[]) => types('open older lists ours', passphrases);
  assert.deepEqual([await opens('not the passphrase'), kestrel.lists.has('ours')], [{ code: 1, shown: [ASKS, 'That is not the passphrase.', ASKS] }, false]);
  const { code, shown } = await types('open older lists ours');
  assert.deepEqual([code, shown[0]?.startsWith("This terminal belongs to an agent's program"), kestrel.lists.has('ours')], [4, true, false]);
  await opens('not the passphrase', YES);
  assert.deepEqual(of('things').filter((line) => line.split('\t')[5] === 'apart').map((line) => line.split('\t')[1]), ['import/15', 'private/import/1', 'private/import/2']);
});

test('after five wrong passphrases it says until when nobody can try', async () => {
  const { types } = await open();
  const { code, shown } = await types('open older lists ours', ['1', '2', '3', '4', '5', YES]);
  assert.deepEqual([code, shown.at(-1)], [1, 'Five wrong passphrases came from kestrel. It waits until 09:50.']);
});

test('the lists are written on the computer of the store alone', async () => {
  const world = await openWorld(LAPTOP);
  const kestrel = world.on('kestrel');
  await kestrel.joins('mill');
  for (const word of ['older lists ours', 'open older lists ours']) {
    const { said } = await kestrel.opens(word, [YES], { from: 'mill' });
    assert.deepEqual([said, kestrel.lists.has('ours')], [{ code: 1, shown: ['Only kestrel writes these lists. Type it there.'] }, false]);
  }
});

test('one set of lists is written at a time, whoever asks for the same hears when it is done, and what comes in later is not in it', async () => {
  const { kestrel, writes, world, of } = await open();
  kestrel.hold('lists');
  const first = await kestrel.types('an agent', 'older', 'lists', 'ours');
  await world.pass(MINUTE);
  const second = await kestrel.types('an agent', 'older', 'lists', 'ours', '--from', '2026-09-07');
  await world.pass(1);
  assert.deepEqual(second.said, { code: 1, text: 'Other lists are being written just now. Type it once more when they are done.' });
  await kestrel.taker('tool', 'cabinet', { items: [...all, { ...all.find(({ id }) => id === 'teams/quay/1')!, id: 'teams/quay/99', at: 99_999_999 }], files, older: true });
  await world.pass(61 * MINUTE);
  assert.ok(kestrel.older('Harbour').held.some(({ id }) => id === 'message/teams/quay/99'));
  kestrel.release('lists');
  await world.pass(1);
  assert.deepEqual([(first.said as Shown).code, of('things').some((line) => line.includes('quay/99'))], [0, false]);
  await writes();
  assert.equal(of('things').some((line) => line.includes('quay/99')), true);
});

test('lists that cannot be made whole leave those from before, and say why', async () => {
  const { kestrel, writes } = await open();
  await writes();
  const before = structuredClone(kestrel.lists.get('ours'));
  kestrel.listsHave(20);
  const FULL = 'Nothing was written, because fewer than 45 GiB are free on the disk with that folder. Lists from before stand as they were.';
  assert.deepEqual([await writes('--to 2026-09-10'), kestrel.lists.get('ours')], [{ code: 1, shown: [FULL] }, before]);
  kestrel.listsHave(0);
  assert.deepEqual([kestrel.compares('ours', 'theirs'), kestrel.lists.get('ours')], [{ code: 2, lines: [FULL] }, before]);
  kestrel.listsHave();
  kestrel.kill('lists', 'before');
  assert.deepEqual([(await writes('--to 2026-09-10')).code, kestrel.lists.get('ours')], [1, before]);
  assert.equal((await writes('--to 2026-09-10')).code, 0);
});

test('what this archive keeps apart by itself has a kind of its own, and what is kept apart there alone, or was emptied there, is a fault', async () => {
  const note = { from: 'cabinet', kind: 'file', id: 'import/99', version: 1, at: SPARE, area: 'Harbour', said: '2026-09-09T12:00:00Z', collection: 'Notes', words: 'PESEL 44051401359' };
  const line = ['file', note.id, 'newest', 'Harbour', note.said, '', `${note.words.length}`, `sha256:${sum(note.words)}`, '', restOf(note)].join('\t');
  const things = [...week.things, line].toSorted(byBytes);
  const { says, compares } = await open([...all, note].toSorted((a, b) => Number(a.at) - Number(b.at)), { ...week, things });
  const changed = (begins: string, field: number, to: string) => ({ ...week, things: with_(things, begins, (one) => [one.split('\t').with(field, to).join('\t')]) });
  let now = await compares();
  assert.deepEqual([now.code, now.differs, now.lines.includes('          1  kept apart here and not there: an ID number stands in them')], [0, ['apart here alone\tfile\timport/99\t\tapart\t'], true]);
  // Without the passphrase it looks like anything else that is missing.
  now = await compares('', false);
  assert.deepEqual([now.code, now.differs.map((one) => one.split('\t').slice(0, 3)), now.lines.includes('          1  missing here, or only the person can compare them')], [1, [['missing', 'file', 'import/99']], true]);
  const mine = 'apart here alone\tfile\timport/99\t\tapart\t';
  for (const [begins, field, said] of [['file\timport/15\t', 5, 'apart here without a reason\tfile\timport/15\t\tapart\t'], ['file\tfile/3\t', 3, 'area\tfile\tfile/3\t\tHarbour\t']] as const) {
    says(changed(begins, field, ''));
    now = await compares();
    assert.deepEqual([now.code, now.differs], [1, [said, mine].toSorted(byBytes)]);
  }
  says(changed('mail\tmail/<m1@harbour.example>\t', 5, 'apart'));
  assert.deepEqual((await compares()).differs, [mine, 'apart there alone\tmail\tmail/<m1@harbour.example>\tapart\t\t']);
  now = await compares('', false);
  assert.deepEqual([now.code, now.differs.length], [1, 2]);
});

test('a meeting whose transcript is kept apart looks like any other to an agent, and with the passphrase it is read anew', async () => {
  const talk = (n: number, original: string) => {
    const { offered, bytes } = hangs(`meeting/${n}`, 1, { original });
    return { one: { from: 'cabinet', kind: 'meeting', id: `meeting/${n}`, version: 1, at: n, area: 'Harbour', begins: '2026-09-09T12:00:00Z', ends: '2026-09-09T12:30:00Z', lines: [{ said: '2026-09-09T12:00:00Z', person: 'Ann Quay', words: 'Yes.', who: 'another person' }], files: offered } as Item, bytes };
  };
  const [some, none] = [talk(1, 'My number is PESEL 44051401359.'), talk(2, 'Yes.')];
  const { of, writes, types, kestrel } = await open([some.one, none.one], week, { ...some.bytes, ...none.bytes });
  const { files } = kestrel.saves().disk;
  const where = [...files.keys()].find((name) => name.endsWith(sum('My number is PESEL 44051401359.')))!;
  assert.ok(where.startsWith(apartOf(olderOf(signOf('Harbour')))), where);
  const wanted = ['My number is PESEL 44051401359.', 'Yes.'].map((text) => [`${text.length}`, `sha256:${sum(text)}`, '']);
  const seen = () => of('things').map((line) => line.split('\t')).map((its) => [its[6], its[7], its[5]]);
  await writes();
  assert.deepEqual(seen(), wanted);
  await types('open older lists ours', [YES]);
  assert.deepEqual(seen(), wanted);
  files.get(where)!.bytes = Buffer.from('spoilt');
  await types('open older lists ours', [YES]);
  assert.deepEqual(seen()[0], ['6', `sha256:${sum('spoilt')}`, '']);
  // An agent hears nothing of that.
  await writes('--from 2026-09-09');
  assert.deepEqual(seen(), wanted);
});

test('what they do not have, another time, another key and which text is the newest show too', async () => {
  const { says, compares } = await open();
  const cases: [string, (fields: string[]) => string[] | undefined, string][] = [
    ['reason\t', () => undefined, 'only here'],
    ['message\tteams/quay/1\t', (all) => all.with(4, '2026-09-08T10:00:01Z'), 'time'],
    ['message\tteams/quay/1\t', (all) => all.with(8, 'another'), 'older keys'],
    ['message\tteams/quay/1\t', (all) => all.with(2, 'earlier'), 'newest or earlier'],
  ];
  for (const [begins, change, what] of cases) {
    says({ ...week, things: with_(week.things, begins, (line) => { const its = change(line.split('\t')); return its ? [its.join('\t')] : []; }) });
    const { code, differs } = await compares();
    assert.deepEqual([code, differs.map((line) => line.split('\t')[0])], [1, [what]]);
  }
});

const ODDS = 'Laptop/claude/33333333-3333-4333-8333-333333333333';
const kinds = (differs: string[]) => differs.map((line) => line.split('\t').slice(0, 3).join(' '));
test('what the person left behind is missing for a known reason, with all that hangs on it, and is a fault when it lies here', async () => {
  const inside = week.afterTheWord[ODDS].map(({ id }) => id);
  const { compares } = await open(all.filter(({ id }) => !inside.includes(id as string)), week, {}, { [ODDS]: null });
  const { code, lines, differs } = await compares();
  assert.deepEqual([code, kinds(differs), lines.slice(1, 5)], [0, [`left behind conversation ${ODDS}`, `left behind file ${inside[2]}`, ...inside.slice(0, 2).map((id) => `left behind line ${id}`)], [
    'What differs for a known reason. Check each number:', "          7  in an area here and in none there, by the person's word: Garden 7", "          4  left behind there, by the person's word", 'Each stands in differences.tsv.']]);
  assert.equal(lines.at(-2), 'Nothing else differs.');
  const brought = await open(all, week, {}, { [ODDS]: null });
  const now = await brought.compares();
  assert.deepEqual([now.code, kinds(now.differs)], [1, [...inside.slice(2).map((id) => `here although left behind file ${id}`), ...inside.slice(0, 2).map((id) => `here although left behind line ${id}`), `left behind conversation ${ODDS}`]]);
});

test('what still waits for a word is missing because of that, and what got one lies in that area alone', async () => {
  const { says, compares, of } = await open();
  const asks = (id: string, to: string) => says({ ...week, things: with_(week.things, id, (line) => [line.split('\t').with(3, to).join('\t')]) });
  // Another archive's word is no word on this.
  asks('file\tfile/12\t', 'waits:session/930');
  let now = await compares();
  assert.deepEqual([now.code, now.differs], [1, ['area\tfile\tfile/12\twaits:session/930\tGarden\t']]);
  asks('file\tfile/12\t', '');
  now = await compares();
  assert.deepEqual([now.code, now.differs], [1, ['area\tfile\tfile/12\t\tGarden\t']]);
  assert.ok(of('about').includes(`given\t${ODDS}\tGarden`));

  const without = await open(all.filter(({ id }) => id !== 'file/12'));
  now = await without.compares();
  assert.deepEqual([now.code, kinds(now.differs)], [1, ['missing file file/12']]);
  without.says({ ...week, things: with_(week.things, 'file\tfile/12\t', (line) => [line.split('\t').with(3, 'waits:session/930').join('\t')]) });
  now = await without.compares();
  assert.deepEqual([now.code, kinds(now.differs), now.lines[2]], [1, ['waits file file/12'], '          1  missing here, because nobody has said yet whose they are']);
});

test('what was forgotten there and lies here is named, by its name or by its bytes', async () => {
  const { says, compares } = await open();
  const sum = week.things.find((line) => line.startsWith('file\tfile/3\t'))!.split('\t')[7]!;
  says(week, ['message\tteams/quay/1\t', `file\tfile/99\t${sum}`, 'mail\tmail/<gone@harbour.example>\t']);
  const { code, differs } = await compares();
  assert.deepEqual([code, differs.map((line) => line.split('\t').slice(0, 4))], [1, [['came back', 'file', 'file/3', 'forgotten'], ['came back', 'message', 'teams/quay/1', 'forgotten']]]);
});

const CANNOT = '1 thing or file of the archive here cannot be read, and what was in it stands in no list.';
test('a line or a file that cannot be read is said, and then nobody says that all is the same', async () => {
  for (const how of ['a line', 'whole'] as const) {
    const { partsOf, writes, compares } = await open();
    partsOf('Harbour').at(-1)!.damaged = how;
    const { code, shown } = await writes();
    assert.deepEqual([code, shown.at(-3)], [1, CANNOT]);
    const now = await compares();
    assert.deepEqual([now.code, now.lines.includes(CANNOT), now.differs.length > 0], [1, true, true]);
  }
});

test('a thing that does not fit the checksum the older archive noted is named', async () => {
  const { lies, writes, of } = await open();
  const { pieces, at } = lies('Harbour', 'file', 'file/3');
  const { sum, ...thing } = JSON.parse(pieces[at]!.text) as Item & { sum: string };
  pieces[at]!.text = JSON.stringify({ ...thing, sum: 'sha256:another' });
  await writes();
  assert.deepEqual(noted(of('otherwise')), [`file\tfile/3\tdamaged\tsha256:another\t${sum}\tit does not fit the checksum that the older archive noted`]);
});

const MAIL = { from: 'cabinet', kind: 'mail', area: 'Harbour', said: '2026-09-09T12:00:00Z', in: 'thread/9', person: 'Ann Quay', who: 'another person', who_by: 'line' };
const PLAN = 'plan of the quay.png';
/** The files as they are offered, and as they are asked for. */
const hangs = (id: string, version: number, named: Record<string, string>) => ({
  offered: Object.entries(named).map(([name, bytes]) => ({ name, bytes: Buffer.byteLength(bytes), sum: sum(bytes) })),
  bytes: Object.fromEntries(Object.entries(named).map(([name, bytes]) => [`${id} ${version} ${name}`, bytes])),
});

test('each file that hangs on a thing has a line of its own, and one that is missing, changed or named otherwise shows', async () => {
  const [ONE, OTHER, ROW] = ['mail/<m7@harbour.example>', 'mail/<m7@harbour.example>-2', 'row/9'];
  const first = hangs(ONE, 1, { [PLAN]: 'a drawing', 'list.txt': 'twelve lamps' });
  const second = hangs(ONE, 2, { [PLAN]: 'a better drawing' });
  const row = hangs(ROW, 1, { 'photo.png': 'a lamp', words: '{"text":"See the photo."}' });
  const items = [
    { ...MAIL, id: ONE, version: 1, at: 1, original: 'the first', files: first.offered }, { ...MAIL, id: ONE, version: 2, at: 2, original: 'the second', files: second.offered },
    // It sorts between the mail and its files.
    { ...MAIL, id: OTHER, version: 1, at: 3, original: 'another' },
    { ...MAIL, kind: 'row', id: ROW, version: 1, at: 4, thread: 'thread/9', files: row.offered },
    // With a further key it comes in once more, and its files are the same.
    { ...MAIL, kind: 'row', id: ROW, version: 1, at: 5, thread: 'thread/9', files: row.offered, was: ['c-9'] },
  ];
  const lineOf = (at: number, text: string, keys = '', newest = 'newest') => {
    const one = items.find((item) => item.at === at)!;
    return [one.kind, one.id, newest, 'Harbour', '2026-09-09T12:00:00Z', '', `${text.length}`, `sha256:${sum(text)}`, keys, restOf(one)].join('\t');
  };
  const [was, now, its] = [lineOf(1, 'the first', '', 'earlier'), lineOf(2, 'the second'), lineOf(4, '{"text":"See the photo."}', 'c-9')];
  const things = [was, now, lineOf(3, 'another'), its, fileLine(was, PLAN, 'a drawing'), fileLine(was, 'list.txt', 'twelve lamps'), fileLine(now, PLAN, 'a better drawing'), fileLine(its, 'photo.png', 'a lamp')].toSorted(byBytes);
  const { of, says, compares } = await open(items, { things, writers: [] }, { ...first.bytes, ...second.bytes, ...row.bytes });
  await compares();
  assert.deepEqual(of('things'), things);
  const writers = of('writers');
  const named = `${ROW}/file/${sum('photo.png')}`;
  const bytes = (text: string) => `${text.length} sha256:${sum(text)}`;
  const cases: [string[], string[]][] = [
    [[], []],
    [[fileLine(its, 'photo.png', 'a lamb')], [`bytes\trow\t${named}\t${bytes('a lamb')}\t${bytes('a lamp')}\t`]],
    [[fileLine(its, 'photo.png', 'a lamp'), fileLine(its, 'more.png', 'more')], [`missing\trow\t${ROW}/file/${sum('more.png')}\t${bytes('more')}\t\t`]],
    [[fileLine(its, 'lamp.png', 'a lamp')], [`missing\trow\t${ROW}/file/${sum('lamp.png')}\t${bytes('a lamp')}\t\t`, `only here\trow\t${named}\t\t${bytes('a lamp')}\t`]],
  ];
  for (const [change, differ] of cases) {
    says({ things: change.length ? things.filter((line) => !line.includes(named)).concat(change) : things, writers });
    const { code, differs } = await compares();
    assert.deepEqual([code, differs], [differ.length ? 1 : 0, differ]);
  }
});

test('a file that was spoilt on the disk shows, and so does one that is gone from it', async () => {
  const ID = 'mail/8';
  const { offered, bytes } = hangs(ID, 1, { [PLAN]: 'a drawing' });
  const { kestrel, of, says, compares } = await open([{ ...MAIL, id: ID, version: 1, at: 1, original: 'the mail', files: offered }], week, bytes);
  await compares();
  says({ things: of('things'), writers: of('writers') });
  const lying = kestrel.saves().disk.files.get(`${olderOf(signOf('Harbour'))} ${sum('a drawing')}`)!;
  const said = (ours: string) => [`bytes\tmail\t${ID}/file/${sum(PLAN)}\t9 sha256:${sum('a drawing')}\t${ours}\t`];
  lying.bytes = Buffer.from('a drawin_');
  assert.deepEqual((await compares()).differs, said(`9 sha256:${sum('a drawin_')}`));
  lying.whole = false;
  assert.deepEqual((await compares()).differs, [`missing\tmail\t${ID}/file/${sum(PLAN)}\t9 sha256:${sum('a drawing')}\t\t`]);
});

test('words that came beside an original have the same line in the thing and as a file, and no other long field has one', async () => {
  // Just too long for one message, so the taker lays it beside the thing.
  const LONG = 'Twelve lamps for the quay. '.repeat(195_000);
  const [plan, six] = [hangs('mail/2', 1, { [PLAN]: 'a drawing' }), hangs('mail/3', 1, { words: 'Six.' })];
  const items = [
    { ...MAIL, id: 'mail/1', version: 1, at: 1, original: 'the mail', words: 'Twelve lamps.' },
    { ...MAIL, id: 'mail/2', version: 1, at: 2, original: 'the mail', words: LONG, title: 'Lamps', files: plan.offered },
    { ...MAIL, id: 'mail/3', version: 1, at: 3, original: 'the mail', files: six.offered },
  ];
  const { of, writes, lies, kestrel } = await open(items, week, { ...plan.bytes, ...six.bytes });
  const { pieces, at } = lies('Harbour', 'mail', 'mail/2');
  assert.deepEqual(pieces[at]!.files?.map((one) => one.of), [PLAN, 'words']);
  // As it lies when its title was too long as well.
  const { title, ...bare } = JSON.parse(pieces[at]!.text) as Item & { title: string };
  Object.assign(pieces[at]!, { text: JSON.stringify(bare), files: [...pieces[at]!.files!, { of: 'title', sum: sum(title), size: title.length }] });
  kestrel.saves().disk.files.set(`${olderOf(signOf('Harbour'))} ${sum(title)}`, { bytes: Buffer.from(title), whole: true });
  await writes();
  const lineOf = (id: string) => ['mail', id, 'newest', 'Harbour', '2026-09-09T12:00:00Z', '', '8', `sha256:${sum('the mail')}`, '', restOf(items.find((one) => one.id === id)!)].join('\t');
  const files = [['mail/1', 'words', 'Twelve lamps.'], ['mail/2', PLAN, 'a drawing'], ['mail/2', 'words', LONG], ['mail/3', 'words', 'Six.']] as const;
  assert.deepEqual(of('things'), [...['mail/1', 'mail/2', 'mail/3'].map(lineOf), ...files.map(([id, name, bytes]) => fileLine(lineOf(id), name, bytes))].toSorted(byBytes));
});

test('another title, another folder or another field shows', async () => {
  const { lies, compares } = await open();
  const ID = 'Laptop/t3/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const { pieces, at } = lies(WHOSE, 'conversation', ID);
  const { text } = pieces[at]!;
  for (const change of [{ title: 'A riddle!' }, { folder: '/ann/even' }, { of: 'another' }]) {
    pieces[at]!.text = JSON.stringify({ ...JSON.parse(text) as Item, ...change });
    const { code, differs } = await compares();
    assert.deepEqual([code, differs.map((line) => line.split('\t').slice(0, 3))], [1, [['rest', 'conversation', ID]]]);
  }
});

test('no word, no title, no path and no name of a person stands in a list', async () => {
  const { writes, compares, kestrel } = await open();
  await compares();
  const lists = [...kestrel.lists.get('ours')!.values()].flat().join('\n');
  const texts = all.flatMap((one) => ['title', 'words', 'original', 'path', 'folder', 'person', 'name', 'subject'].flatMap((field) => typeof one[field] === 'string' && one[field] !== '' ? [one[field]] : []));
  assert.ok(texts.length > 50);
  assert.deepEqual(texts.filter((text) => lists.includes(text)), []);
});

test('lists that were cut, emptied or changed after they were written are not compared, and neither is a folder with itself', async () => {
  const { said, says, writes, kestrel, of } = await open();
  await writes();
  const mine = kestrel.lists.get('ours')!;
  const not = (why: string, ...names: string[]) => ({ code: 2, lines: [`Nothing was compared. ${why}`, ...names.map((name) => `  ${name}`)] });
  const CHANGED = 'These lists are not as they were written:';
  said.set('things.tsv', week.things.slice(0, -1));
  assert.deepEqual(kestrel.compares('ours', 'theirs'), not(CHANGED, 'things.tsv of the older archive'));
  says(week);
  for (const [name, lines] of [['about', []], ['writers', of('writers').with(0, 'x')]] as const) {
    const before = of(name);
    mine.set(`${name}.tsv`, [...lines]);
    assert.deepEqual(kestrel.compares('ours', 'theirs'), not(CHANGED, `${name}.tsv of this archive`));
    mine.set(`${name}.tsv`, before);
  }
  said.delete('lists.tsv');
  assert.deepEqual(kestrel.compares('ours', 'theirs'), not('These lists are missing:', 'lists.tsv of the older archive'));
  assert.deepEqual(kestrel.compares('ours', 'ours'), not('Both folders are the same one.'));
  says({ things: [], writers: [] });
  assert.equal(kestrel.compares('ours', 'theirs').code, 1);
  await writes('--to 2020-01-01');
  assert.deepEqual(kestrel.compares('ours', 'theirs'), not('No list holds a thing.'));
});

test('nothing is written into a folder in which the lists of the older archive lie', async () => {
  const { said, types } = await open();
  const before = structuredClone(said);
  assert.deepEqual([await types('older lists theirs'), said], [{ code: 1, shown: ['Nothing was written, because lists of the older archive lie in that folder.'] }, before]);
});

test('what has no time stands in no list of some days, and the comparison says how much that is, and what was damaged before it came', async () => {
  const bare = { from: 'cabinet', kind: 'raw', id: 'raw/1', version: 1, at: SPARE, area: 'Harbour', about: 'a table', words: 'x', sum: 'sha256:another' };
  const { compares, says } = await open([...all, bare].toSorted((a, b) => Number(a.at) - Number(b.at)), week.week);
  const { lines, code } = await compares('--from 2026-09-07 --to 2026-09-14');
  assert.deepEqual([code, lines.slice(0, 2), lines.at(-2)], [0, ['Only the days from 2026-09-07 to 2026-09-14, without the last.', '1 thing here has no time, so it stands outside this comparison.'], 'Nothing else differs on these days.']);
  for (const [days, first] of [['--from 2026-09-07', 'Only the days from 2026-09-07 on.'], ['--to 2026-09-14', 'Only the days before 2026-09-14.']] as const) assert.equal((await compares(days)).lines[0], first);
  says(week);
  const all_ = await compares();
  assert.deepEqual([all_.lines.includes('1 thing was damaged before it came. It stands in otherwise.tsv.'), all_.differs.map((line) => line.split('\t').slice(0, 3))], [true, [['only here', 'raw', 'raw/1']]]);
});

test('nothing is compared while a list is not there, and nothing is ever written beside the lists of the older archive', async () => {
  const { said, writes, kestrel } = await open();
  await writes();
  const before = structuredClone(said);
  kestrel.compares('ours', 'theirs');
  assert.deepEqual(said, before);
  said.delete('forgotten.tsv');
  kestrel.lists.get('ours')!.delete('writers.tsv');
  assert.deepEqual(kestrel.compares('ours', 'theirs'), { code: 2, lines: ['Nothing was compared. These lists are missing:', '  forgotten.tsv of the older archive', '  writers.tsv of this archive'] });
});

test('whoever types something else hears how it goes, and nothing is written', async () => {
  const { kestrel, types } = await open([]);
  for (const typed of ['older', 'older lists', 'older lists --from 2026-09-07', 'older lists ours --from', 'older lists ours --from 2026-02-30', 'older lists ours --until 2026-09-07', 'open older lists', 'older lists ours theirs']) {
    const { code, shown } = await types(typed);
    assert.deepEqual([typed, code, shown.some((line) => line.startsWith('records older lists <folder>')), kestrel.lists.has('ours')], [typed, 2, true, false]);
  }
});
