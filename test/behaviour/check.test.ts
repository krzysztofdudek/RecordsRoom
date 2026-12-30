import assert from 'node:assert/strict';
import test from 'node:test';
import { shownBy } from '../../sim/computer.ts';
import { openWorld } from '../../sim/world.ts';
import { THREADS } from '../../sim/worlds/threads.ts';
import { refusedFor, troublesIn, worksBy } from '../../src/asker/asking/domain/health.ts';
import { healthLines, releaseLine, type Health } from '../../src/both/answers/offers.ts';
import type { Left } from '../../src/both/line/offers.ts';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const AT = 'harbor.example:7400';
const HALDEN = { area: 1, name: 'Halden', kind: 'own', agents_on: ['kestrel'], read_by: ['kestrel'], recognise: { folders: ['/ada/plans', '/work/plans'] } };
const STUDIO = { area: 1, name: 'Studio', kind: 'client', agents_on: ['kestrel'], read_by: ['kestrel'], recognise: { folders: ['/ada/studio'] } };
const GARDEN = { area: 1, name: 'Garden', kind: 'client', agents_on: ['kestrel'], recognise: { folders: ['/ada/studio/tools', '/ada/beds'] } };
const at = '2026-12-15T08:30:00.000Z';
const says = (id: string, cwd?: string) => `${JSON.stringify({ type: 'user', uuid: id, timestamp: at, ...cwd === undefined ? {} : { cwd }, message: { role: 'user', content: `Count the ${id}.` } })}\n`;
type Cards = Record<string, unknown>;
type Printed = { code: number; text: string };

/** harbor keeps the archive with the card of Halden, and kestrel has joined it with these. */
async function open(cards: Cards = { 'Halden.json': HALDEN, 'Studio.json': STUDIO }, onHarbor: Cards = { 'Halden.json': HALDEN }) {
  const world = await openWorld({ ...THREADS, computers: { harbor: { keys: ['harbor'], cards: onHarbor, at: AT }, kestrel: { keys: ['kestrel'], cards } } });
  const [harbor, kestrel] = [world.on('harbor'), world.on('kestrel')];
  const does = kestrel.taker as unknown as (does: string, ...given: unknown[]) => Promise<void>;
  // A disk without an end has no number.
  for (const one of [harbor, kestrel]) await one.taker('room', 1_000_000_000);
  await harbor.types("nobody's", 'computers', 'add', 'kestrel', shownBy('kestrel'));
  const joins = () => kestrel.types("nobody's", 'join', 'harbor', AT, shownBy('harbor'));
  /** The person types it in a terminal of their own. */
  const checks = async (on = kestrel): Promise<Printed> => {
    const { code, shown } = (await on.opens('check', [])).said as { code: number; shown: string[] };
    return { code, text: shown.join('\n') };
  };
  return { world, harbor, kestrel, does, joins, checks, days: world.days, minutes: (n: number) => world.pass(n * MINUTE) };
}
/** The lines and the exit code. */
const read = ({ code, text }: Printed) => [code, ...text.split('\n')];

test('records check says of a computer that it belongs to no archive, has just begun, works, and when it brought last', async () => {
  const { does, joins, checks, days, minutes } = await open();
  assert.deepEqual(read(await checks()), [5, `Not joined yet. On the computer that keeps the archive type: records computers add kestrel ${shownBy('kestrel')}`]);
  await joins();
  // Its taker does not run yet.
  assert.deepEqual(read(await checks()), [1, 'Broken. Records Room on kestrel does not answer.', 'The words wait in T3, unless you delete a thread there. Pictures and long results of this time may be lost.', 'Type here: sh ~/.oma/records-room/program/current/install', 'It starts Records Room again, or says why that does not start. If it does not help, start kestrel anew.']);
  await does('t3', 'project', 'plans', '/work/plans', 'Plans');
  await does('t3', 'thread', 'one', 'plans', 'The ramps');
  await does('t3', 'says', 'one', 'ours', 'Count the ramps.');
  await does('start');
  await minutes(3);
  assert.deepEqual(read(await checks()), [0, 'Works. Brought to harbor last: today, 09:33.']);
  // It has all of it since.
  await minutes(20);
  assert.deepEqual(read(await checks()), [0, 'Works. Brought to harbor last: today, 09:53.']);
  await does('unplugs', true);
  await minutes(59);
  assert.deepEqual(read(await checks()), [0, 'Works. Brought to harbor last: today, 09:53.']);
  await days(2);
  assert.deepEqual(read(await checks()), [0, 'Works. Brought to harbor last: 15 December, 09:53.', 'harbor has not answered since 15 December, 09:54. What is said here waits.']);
  await days(10);
  assert.deepEqual(read(await checks()), [0, 'Works. Brought to harbor last: 15 December, 09:53.', 'harbor has not answered since 15 December, 09:54. What is said here waits.']);
  await does('kill');
  assert.deepEqual(read(await checks()).slice(0, 2), [1, 'Broken. Records Room on kestrel does not answer. It was last at work today, 10:52.']);
});

test('when the archive is not in the folder that a setting names, open and check say so on its computer alone, and it is all there once the disk is back', async () => {
  const { harbor, kestrel, joins, checks, minutes } = await open();
  await joins();
  await harbor.taker('start');
  await minutes(3);
  const works = read(await checks(harbor));
  await harbor.unplugArchive('/srv/records');
  const GONE = 'The archive is not in /srv/records, which archive.txt names. Connect the disk, or mend ~/.oma/records-room/config/archive.txt.';
  assert.deepEqual([(await harbor.opens('open', [])).said, read(await checks(harbor)).slice(0, 2)], [{ code: 1, shown: [GONE] }, [1, `Broken. ${GONE}`]]);
  assert.equal((await checks(kestrel)).text.includes('archive.txt'), false);
  await harbor.unplugArchive(undefined);
  assert.deepEqual(read(await checks(harbor)), works);
});

test('where words wait because nobody knows whose they are, records check names their folders and no area, and what does not come here not at all', async () => {
  const { kestrel, does, joins, checks, minutes } = await open({ 'Halden.json': HALDEN, 'Studio.json': STUDIO, 'Garden.json': GARDEN });
  // Two clients name this one, the next two are gone, nobody can look into the one after them, no card names the next, and the last belongs to an area that harbor does not have.
  await kestrel.card('Studio.json', { ...STUDIO, recognise: { folders: ['/ada/studio', '/ada/studio/tools'] } });
  for (const gone of ['/ada/trials', '/ada/ropes']) await does('goes', gone);
  await does('repository', '/ada/closed', 'closed');
  const folders = { 'tool-1': '/ada/studio/tools', 'tool-2': '/ada/studio/tools', 'trial-1': '/ada/trials', 'trial-2': '/ada/trials', rope: '/ada/ropes', shut: '/ada/closed', sketch: '/ada/sketches', oak: '/ada/studio/oak', plan: '/ada/plans' };
  for (const [id, folder] of Object.entries(folders)) await does('writes', `${id}/${id}.jsonl`, says(id, folder));
  await does('writes', 'none/none.jsonl', says('none'));
  await joins();
  await does('start');
  await minutes(3);
  const [code, ...lines] = read(await checks());
  assert.deepEqual([code, lines], [4, [
    'Waits for a person. 8 conversations stay on kestrel, because nobody knows whose they are.',
    'The cards are in ~/.oma/areas',
    '2 in ~/studio/tools: two cards claim it. Take it off one of them.',
    '1 in ~/closed: a card may claim it, and nobody can tell. A card cannot be read, or a place on it cannot be looked up.',
    '3 in ~/trials and ~/ropes: these folders are gone, so nobody can tell whose they are.',
    '1 in ~/sketches: no card names it. Say on a card whose it is.',
    '1 without a folder.',
    'Say whose they are, or leave them here for good: records open waiting',
  ]]);
  // What an agent reads goes to harbor with its conversation, and what a timer printed an agent may read. So none of them hears the name of a folder.
  for (const who of ['an agent', { conversations: [{ source: 't3', place: 'one' }] }, "nobody's"] as const) {
    const [asked, ...told] = read((await kestrel.types(who as 'an agent', 'check')).said as Printed);
    assert.deepEqual([asked, told[0], told.slice(1, -1).toSorted(), told.at(-1)], [4, lines[0], ['1 without a folder.', '1: no card names its folder.', '2: two cards claim their folder.', '3: their folders are gone, so nobody can tell whose they are.', '1: a card here may claim it, and nobody can tell.'].toSorted(), 'Which folders these are, the person sees in a terminal of their own, and settles it there: records open waiting']);
  }
  // An agent may have a terminal at hand too, whether or not its program says in which thread.
  for (const who of ['an agent', { conversations: [{ source: 't3', place: 'one' }] }] as const) assert.deepEqual((await kestrel.opens('check', [], { who: who as 'an agent' })).said, { code: 4, shown: ((await kestrel.types('an agent', 'check')).said as Printed).text.split('\n') });
  // Once the cards say it, nothing waits.
  await kestrel.card('Halden.json', { ...HALDEN, recognise: { folders: ['/ada/plans', '/ada/trials', '/ada/ropes', '/ada/sketches', '/ada/studio/tools', '/ada/closed'] } });
  await kestrel.card('Studio.json', STUDIO);
  await kestrel.uncard('Garden.json');
  await does('removes', 'none/none.jsonl');
  await minutes(3);
  const left = (await checks()).text.split('\n');
  assert.deepEqual(left.filter((one) => /sketches|trials|ropes|closed/.test(one)), []);
});

test('where only the folders are gone, records check says so, with the number of all of them and the three with the most conversations', async () => {
  const { kestrel, does, joins, checks, minutes } = await open({ 'Halden.json': HALDEN, 'Studio.json': STUDIO });
  const LONG = `/ada/${'t'.repeat(180)}`;
  await does('goes', LONG);
  for (let n = 0; n < 120; n++) await does('writes', `run-${n}/run-${n}.jsonl`, says(`run-${n}`, `${LONG}/${n < 4 ? 'one' : n < 7 ? 'two' : n < 9 ? 'three' : n}`));
  await joins();
  await does('start');
  await minutes(3);
  const [code, first, ...lines] = read(await checks());
  const its = `~/${'t'.repeat(180)}`;
  assert.deepEqual([code, first, lines], [4, 'Waits for a person. 120 conversations stay on kestrel, because nobody knows whose they are.', [
    'The cards are in ~/.oma/areas',
    `120 in ${its}/one, ${its}/two, ${its}/three and 111 more: these folders are gone, so nobody can tell whose they are.`,
    'Say whose they are, or leave them here for good: records open waiting',
  ]]);
  const [asked, waits, ...told] = read((await kestrel.types('an agent', 'check')).said as Printed);
  assert.deepEqual([asked, waits, told], [4, first, ['120: their folders are gone, so nobody can tell whose they are.', 'Which folders these are, the person sees in a terminal of their own, and settles it there: records open waiting']]);
});

test('a thread that went from one area to another while nobody could look is named with both folders and the time', async () => {
  const { does, joins, checks, minutes } = await open({ 'Halden.json': HALDEN, 'Studio.json': STUDIO }, { 'Halden.json': HALDEN, 'Studio.json': STUDIO });
  await does('t3', 'project', 'plans', '/ada/plans', 'Plans');
  await does('t3', 'project', 'easels', '/ada/studio', 'Easels');
  await does('t3', 'thread', 'one', 'plans', 'The ramps');
  await does('t3', 'says', 'one', 'a', 'Count the ramps.');
  await joins();
  await does('start');
  await minutes(2);
  await does('t3', 'not', 'busy');
  await does('t3', 'moves', 'one', 'easels');
  await does('t3', 'says', 'one', 'b', 'The easel is wet.');
  await minutes(1);
  await does('t3', 'moves', 'one', 'plans', 'thread.carried');
  await does('t3', 'moves', 'one', 'easels', 'thread.carried');
  await does('t3', 'says', 'one', 'c', 'The easel is dry.');
  await minutes(1);
  await does('t3', 'not');
  await minutes(1);
  // Nobody can settle it yet, so nobody is waited for.
  const [code, works, stays, moved, ...more] = read(await checks());
  assert.deepEqual([code, stays, more], [0, '1 conversation stays on kestrel, because nobody knows whose it is.', []]);
  assert.match(String(works), /^Works\. Brought to harbor last: today, 09:3\d\.$/);
  assert.match(String(moved), /^1 went from ~\/(plans|studio) to ~\/(plans|studio)\. What was said in it today, from 09:3\d to 09:3\d, may belong to either\.$/);
});

test('the computer that keeps the archive says that something waits for the person there, and not what', async () => {
  const { world, harbor, does, joins, checks, minutes } = await open(undefined, { 'Halden.json': HALDEN });
  await harbor.taker('start');
  await minutes(3);
  assert.deepEqual(read(await checks(harbor)), [0, 'Works. Nothing was brought to harbor yet.']);
  await joins();
  await does('start');
  await harbor.card('Halden.json', { ...HALDEN, read_by: ['kestrel', 'mill'] });
  await harbor.joins('mill');
  await minutes(3);
  assert.deepEqual(read(await checks(harbor)), [4, 'Waits for a person. They see it with: records open state']);
  // No other computer hears of it.
  const heard = await harbor.order('open', undefined, 'kestrel') as { said: { answer?: object } };
  assert.deepEqual(heard.said.answer, { ordered: 'asks for the passphrase', on: 'harbor', lines: [] });
  // An archive into which nothing came begins anew.
  await does('writes', 'plan/plan.jsonl', says('plan', '/ada/plans'));
  await minutes(3);
  await harbor.breakOwn('orders');
  await world.pass(2 * MINUTE);
  assert.deepEqual(read(await checks(harbor))[1], 'Broken. The archive stands still, because a file of its own cannot be read. Tell the person: records open.');
  const fresh = await openWorld({ ...THREADS, computers: { harbor: { keys: ['harbor'], cards: { 'Halden.json': HALDEN }, at: AT, isNew: true } } });
  await fresh.on('harbor').taker('room', 1_000_000_000);
  await fresh.on('harbor').taker('start');
  await fresh.pass(3 * MINUTE);
  assert.deepEqual(read((await fresh.on('harbor').types("nobody's", 'check')).said as Printed), [4, 'Waits for a person. Nobody has chosen a passphrase for this archive yet. The person chooses it first: records open']);
});

test('a T3 of another form breaks it, before all that waits, and an agent in a thread there hears why nobody can tell its area', async () => {
  const { kestrel, does, joins, checks, minutes } = await open();
  await does('t3', 'project', 'plans', '/work/plans', 'Plans');
  await does('t3', 'thread', 'one', 'plans', 'The ramps');
  await does('t3', 'says', 'one', 'ours', 'Count the ramps.');
  await does('writes', 'sketch/sketch.jsonl', says('sketch', '/ada/sketches'));
  await joins();
  await does('start');
  await minutes(3);
  await does('t3', 'not', 'changed');
  await minutes(10);
  const [code, ...lines] = read(await checks());
  assert.deepEqual([code, lines.slice(0, 4)], [1, [
    'Broken. T3 on kestrel has another form since today, 09:33, and Records Room cannot read it.',
    'The words wait in T3, unless you delete a thread there. Pictures and long results of this time may be lost.',
    'Bring the newest release of Records Room to kestrel.',
    'Waits for a person. 1 conversation stays on kestrel, because nobody knows whose it is.',
  ]]);
  const asks = async (source: string, place: string) => ((await kestrel.types({ conversations: [{ source, place }] }, 'find', 'ramps')).said as Printed).text;
  const UNREAD = 'Nobody could look: T3 on this computer cannot be read, so it is not known which area this conversation belongs to. After an hour at the latest, records check says why. This does not mean there is nothing.';
  assert.deepEqual([await asks('t3', 'one'), await asks('t3', 'one that began since')], [UNREAD, UNREAD]);
  // T3 has nothing to do with this one.
  assert.match(await asks('claude-code', 'sketch'), /The person names its folder on a card/);
});

const CALM = { ofNoArea: [], unsure: [], noFolder: 0, missing: [], tooLong: 0, unread: 0 };
const GB = 1_000_000_000;
const NOW = '2026-12-15T08:15:00.000Z';
const LEFT: Left = { at: NOW, heard: 'away', since: '2026-12-02T07:15:00.000Z', waits: 2.6 * GB, free: 10.8 * GB, floor: 10 * GB, trouble: CALM };
/** As the person reads it, or an agent. */
const FILLING: Left = { ...LEFT, free: 10.5 * GB };
const troubles = (left: Left, isPerson = true) => troublesIn(left, NOW, isPerson);
test('the last line of records check names the release with its build, and the system', () => {
  assert.equal(releaseLine({ version: '0.1.0', sum: '4f1c2a9b0d3e77aa' }, 'Linux 6.8.0 x64'), 'Records Room 0.1.0, build 0.1.0-4f1c2a9b0d3e, on Linux 6.8.0 x64.');
  assert.equal(releaseLine({ version: '0.1.1', sum: '4f1c2a9b0d3e77aa', commit: '9c2e5f10ab' }, 'Linux 6.8.0 x64'), 'Records Room 0.1.1, build 0.1.1-4f1c2a9b0d3e, commit 9c2e5f1, on Linux 6.8.0 x64.');
});

test('records check names each folder in which cards lie', () => {
  const doubt: Health = { is: 'person', why: 'doubt', stays: [{ why: 'no-folder', conversations: 1 }], folders: { claimed: [], unsure: [], ofNoArea: [], moved: [] } };
  const named = (...cards: string[]) => healthLines(doubt, 'kestrel', 'harbor', at, 'Europe/Berlin', cards)[1];
  assert.deepEqual([named('~/.config/areas'), named('~/.oma/areas', '~/.config/areas')], ['The cards are in ~/.config/areas', 'The cards are in ~/.oma/areas and ~/.config/areas']);
});

const linesOf = (all: Health[]) => all.flatMap((one) => healthLines(one, 'kestrel', 'harbor', NOW, 'Europe/Berlin'));

test('an archive that is away for long: what waits, how much room there is, and until when', () => {
  assert.deepEqual(linesOf(troubles(FILLING)), [
    'Waits for a person. The archive on harbor has not answered since 2 December, 08:15.',
    'What was said since then waits here, 2.6 GB with its long results and pictures.',
    'There is room for 0.5 GB more, until about 17 December. From then on the words wait in T3 alone,',
    'and long results and pictures may be lost. Switch harbor on, or make room here.',
  ]);
  const since = (hours: number) => new Date(Date.parse(NOW) - hours * 3_600_000).toISOString();
  const kinds = (more: Partial<Left>) => troubles({ ...LEFT, ...more }).map(({ why }) => why);
  // With room for longer than three days nobody is waited for, however long it takes.
  assert.deepEqual([kinds({}), kinds({ since: since(24 * 90), free: 100 * GB }), kinds({ since: since(24 * 90), waits: 0 }), kinds({ free: 10.5 * GB }), kinds({ free: 10.5 * GB, heard: 'heard' })], [[], [], [], ['away'], []]);
  // Without room it says it once.
  const full = { free: 9 * GB, trouble: { ...CALM, lostFrom: '2026-12-19' } };
  assert.deepEqual([kinds({ ...full, since: since(2) }), kinds({ ...full, since: since(0.5) }), kinds({ ...full, heard: 'heard' })], [['away'], ['lost'], ['lost']]);
  assert.equal(linesOf(troubles({ ...LEFT, ...full }))[2], 'There is no room for more. From now on the words wait in T3 alone,');
  assert.deepEqual(linesOf(troubles({ ...LEFT, ...full, heard: 'heard' })), ['Waits for a person. There is no more room on kestrel for what the archive does not have yet.', 'From 19 December on something may be lost that stands nowhere else. Make room here.']);
});

test('what the taker heard last tells what keeps the archive from taking anything in, once that will not pass by itself', () => {
  const ago = (minutes: number) => new Date(Date.parse(NOW) - minutes * 60_000).toISOString();
  const refused = (heard: string, minutes?: number, since = 1) => refusedFor({ ...LEFT, heard, since: ago(since), ...minutes === undefined ? {} : { stuck: ago(minutes) } }, NOW);
  assert.deepEqual(['no-key', 'key-taken-back', 'too-old', 'store-too-old', 'stranger', 'clock-off'].map((one) => refused(one)), ['no-key', 'key-taken-back', 'too-old', 'store-too-old', 'stranger', 'clock-off']);
  assert.deepEqual(['heard', 'away', 'later', 'failed'].map((one) => [refused(one), refused(one, 59), refused(one, 60)]), [[undefined, undefined, { nothing: ago(60) }], [undefined, undefined, undefined], [undefined, undefined, { nothing: ago(60) }], [undefined, undefined, { nothing: ago(60) }]]);
  // A beat that is refused itself is no other thing.
  assert.deepEqual([refused('failed', undefined, 59), refused('failed', undefined, 61), refused('failed', 90, 61), refused('failed', 30, 61)], [undefined, { nothing: ago(61) }, { nothing: ago(90) }, { nothing: ago(61) }]);
  const works = (more: Partial<Left>) => linesOf([worksBy({ ...LEFT, heard: 'heard', ...more }, NOW)]);
  assert.deepEqual(works({}), ['Works. Nothing was brought to harbor yet.']);
  assert.deepEqual(works({ brought: ago(90), heard: 'away', since: ago(59) }), ['Works. Brought to harbor last: today, 07:45.']);
  assert.deepEqual(works({ brought: ago(150), heard: 'away', since: '2026-12-15T06:05:00.000Z' }), ['Works. Brought to harbor last: today, 06:45.', 'harbor has not answered since today, 07:05. What is said here waits, 2.6 GB so far.']);
});

/** kestrel has joined, and a thread of the person's own is in the archive. */
async function atWork(...given: Parameters<typeof open>) {
  const all = await open(...given);
  const says = (id: string) => all.does('t3', 'says', 'one', id, `Count the ${id}.`);
  await all.does('t3', 'project', 'plans', '/work/plans', 'Plans');
  await all.does('t3', 'thread', 'one', 'plans', 'The ramps');
  await says('ramps');
  await all.joins();
  await all.does('start');
  await all.minutes(3);
  return { ...all, says };
}
const NOTHING = ['Broken. harbor has taken nothing in since today, 09:34. What was said since waits here.', 'Type there: records check. If that finds nothing, look whether the disk there is full.'];

test('while the disk of the archive is full nothing is said to work, and once it takes the words it does', async () => {
  const { world, harbor, does, checks, minutes, says } = await atWork();
  await harbor.fill('records', 1_000_000);
  await says('beams');
  await minutes(30);
  // It may pass by itself, and the time stands still.
  assert.deepEqual(read(await checks()), [0, 'Works. Brought to harbor last: today, 09:33.']);
  await world.pass(5 * HOUR);
  assert.deepEqual(read(await checks()), [1, ...NOTHING]);
  // Neither a while without harbor nor a new start begins a new hour.
  await does('unplugs', true);
  await minutes(5);
  await does('unplugs', false);
  await does('kill');
  await does('start');
  await minutes(2);
  assert.deepEqual(read(await checks()), [1, ...NOTHING]);
  await harbor.fill('records', 0);
  await world.pass(HOUR);
  const [code, works] = read(await checks());
  assert.deepEqual([code, harbor.held('Halden').some(({ id }) => id === 'messages/beams')], [0, true]);
  assert.match(String(works), /^Works\. Brought to harbor last: today, 1\d:\d\d\.$/);
});

const LATE = ['Broken. Something from 1 conversation has waited on kestrel since today, 09:34, although harbor answers.', 'It stays here, and kestrel goes on offering it. Type there: records check', 'If that finds nothing, a newer release may take it. Bring the newest release of Records Room to harbor and kestrel.'];

test('when harbor fails over one message for hours it is said, and once others go through it is this one alone', async () => {
  const { world, harbor, does, checks, says } = await atWork();
  await harbor.fault('writer', 'beams', 'always');
  await says('beams');
  await world.pass(3 * HOUR);
  assert.deepEqual(read(await checks()), [1, ...NOTHING]);
  await says('stairs');
  await world.pass(3 * HOUR);
  assert.deepEqual(read(await checks()), [1, ...LATE]);
  // The hour goes on, also when harbor puts it aside.
  await does('kill');
  await says('walls');
  await does('start');
  await world.pass(3 * MINUTE);
  assert.deepEqual([read(await checks()), harbor.held('Halden').map(({ id }) => id).filter((id) => id.startsWith('messages/')).toSorted()], [[1, ...LATE], ['messages/ramps', 'messages/stairs', 'messages/walls']]);
  await harbor.mend();
});

test('what harbor refused is late after an hour, and what it takes no more of is not', async () => {
  const { harbor, checks, minutes, says } = await atWork();
  await harbor.fault('writer', 'beams', 'always');
  await says('beams');
  await minutes(5);
  await says('stairs');
  await minutes(50);
  assert.equal(read(await checks())[0], 0);
  await minutes(10);
  assert.deepEqual(read(await checks()), [1, ...LATE]);
  // harbor is full too, and then only that is said.
  await harbor.fill('records', 1_000_000);
  await says('walls');
  await minutes(70);
  assert.match(String(read(await checks())[1]), /^Broken\. harbor has taken nothing in since today, 10:3\d\. What was said since waits here\.$/);
  assert.equal(read(await checks()).length, 3);
});

test('what harbor does not take of a whole conversation is late too, and a client\'s area that harbor takes no more is not', async () => {
  const { harbor, does, checks, minutes } = await atWork(undefined, { 'Halden.json': HALDEN, 'Studio.json': STUDIO });
  await does('t3', 'project', 'easels', '/ada/studio', 'Easels');
  await does('t3', 'thread', 'two', 'easels', 'The easels');
  await does('hears', 'bring', { said: 'not-allowed' }, 100);
  await does('t3', 'says', 'two', 'easel', 'The easel is wet.');
  await minutes(70);
  assert.deepEqual(read(await checks()), [1, 'Broken. harbor has taken nothing in since today, 09:34. What was said since waits here.', NOTHING[1]]);
  await harbor.uncard('Studio.json');
  await minutes(5);
  assert.equal(read(await checks())[0], 0);
});

test('a start tries at once what was refused a while ago, for a newer release may take it', async () => {
  const { harbor, does, minutes, says } = await atWork();
  await harbor.fault('writer', 'beams', 'always');
  await says('beams');
  await minutes(10);
  await harbor.mend();
  await does('kill');
  await does('start');
  await minutes(3);
  assert.ok(harbor.held('Halden').some(({ id }) => id === 'messages/beams'));
});

test('a long queue is no fault, however long it has waited, while harbor has refused nothing of it', async () => {
  const { kestrel, does, checks, minutes, says } = await atWork();
  await does('unplugs', true);
  for (let n = 0; n < 50; n++) {
    await does('t3', 'thread', `t${n}`, 'plans', `The ramps ${n}`);
    await does('t3', 'says', `t${n}`, `m${n}`, `Count the ramps ${n}.`);
  }
  await says('beams');
  await minutes(3 * 60);
  // The line breaks for a few looks more, so nothing goes yet.
  await does('hears', 'bring', { said: 'away' }, 3);
  await does('unplugs', false);
  await minutes(2);
  const { waits, heard } = kestrel.takers.note() as { waits: number; heard: string };
  assert.deepEqual([waits > 0, heard, await checks()], [true, 'heard', { code: 0, text: 'Works. Brought to harbor last: today, 09:33.' }]);
  await minutes(4);
  assert.deepEqual([(kestrel.takers.note() as { waits: number }).waits, (await checks()).text], [0, 'Works. Brought to harbor last: today, 12:39.']);
});

test('a message whose file is still on its way is no fault, and one whose file harbor fails over is, after an hour', async () => {
  const { does, checks, minutes, harbor } = await atWork();
  await does('hears', 'file', { said: 'away' }, 100);
  await does('t3', 'file', '/work/plans/ramps.png', '\x89PNG\r\n\x1a\n the ramps');
  await does('t3', 'entry', 'one', 'looks', 'dynamic_tool', { toolName: 'view', input: {}, viewedImagePath: '/work/plans/ramps.png' });
  await minutes(90);
  assert.deepEqual([harbor.held('Halden').some(({ id }) => id === 'turn_items/looks'), read(await checks())], [false, [0, 'Works. Brought to harbor last: today, 09:33.']]);
  await does('hears', 'file', { said: 'failed' }, 100);
  await minutes(130);
  assert.equal(read(await checks())[0], 1);
});

test('a message that harbor put off once is no fault while its file is on its way, however long that takes', async () => {
  for (const heard of [{ said: 'later' }, { said: 'taken', things: [{ said: 'later' }] }]) {
    const { does, checks, minutes, kestrel } = await atWork();
    await does('t3', 'file', '/work/plans/ramps.png', '\x89PNG\r\n\x1a\n the ramps');
    await does('t3', 'entry', 'one', 'looks', 'dynamic_tool', { toolName: 'view', input: {}, viewedImagePath: '/work/plans/ramps.png' });
    await does('hears', 'bring', heard, 1, 'turn_items/looks');
    await minutes(1);
    const { sent, parts } = kestrel.takers;
    assert.deepEqual([sent.filter((one) => one.includes('turn_items/looks')).length, parts.length], [1, 0]);
    await does('hears', 'file', { said: 'away' }, 1000);
    await minutes(150);
    assert.deepEqual([parts.length > 0, read(await checks())[0]], [true, 0], JSON.stringify(heard));
  }
});

test('what harbor does not let this computer bring waits for the person when it is their own, without the name of the area', async () => {
  const mills = { ...HALDEN, agents_on: ['mill'], read_by: ['mill'] };
  const { harbor, checks, days } = await atWork(undefined, { 'Halden.json': mills });
  const MISSING = [
    'Waits for a person. 1 conversation stays on kestrel, because harbor does not let kestrel bring it.', "A card here says that kestrel brings for its area, and the area is the person's own.",
    'The yes may be missing. The person gives it on harbor: records open', 'If it asks for none, the card there is missing or does not name kestrel. Name kestrel there too, under agents_on.',
  ];
  assert.deepEqual(read(await checks()), [4, ...MISSING]);
  // The card names it now, and the yes is missing.
  await harbor.card('Halden.json', HALDEN);
  await days(3);
  assert.deepEqual(read(await checks()), [4, ...MISSING]);
  assert.deepEqual(linesOf([{ is: 'person', why: 'not let', conversations: 5 }]).slice(0, 2), ['Waits for a person. 5 conversations stay on kestrel, because harbor does not let kestrel bring them.', "A card here says that kestrel brings for their area, and the area is the person's own."]);
  // Of a client nobody is asked: that it does not come here is meant so.
  const other = await atWork(undefined, { 'Halden.json': HALDEN });
  await other.does('t3', 'project', 'easels', '/ada/studio', 'Easels');
  await other.does('t3', 'thread', 'two', 'easels', 'The easels');
  await other.does('t3', 'says', 'two', 'easel', 'The easel is wet.');
  await other.days(1);
  assert.deepEqual(read(await other.checks()), [0, 'Works. Brought to harbor last: today, 09:33.']);
});

test('what is too long or cannot be read is counted below, and the first word stays', () => {
  const kept = (tooLong: number, unread: number) => troubles({ ...LEFT, heard: 'heard', trouble: { ...CALM, tooLong, unread } });
  assert.deepEqual([kept(0, 2).map(({ is }) => is), kept(0, 0)], [['works'], []]);
  assert.deepEqual([[2, 1], [1, 1], [2, 0], [1, 0], [0, 3], [0, 1]].flatMap(([long = 0, unread = 0]) => linesOf(kept(long, unread))), [
    '2 things here are too long for the archive, and 1 cannot be read. None of them came in.', '1 thing here is too long for the archive, and 1 cannot be read. None of them came in.',
    '2 things here are too long for the archive. None of them came in.', '1 thing here is too long for the archive. It did not come in.', '3 things here cannot be read. None of them came in.', '1 thing here cannot be read. It did not come in.',
  ]);
});

test('a T3 that somebody holds is told after an hour, also when the taker starts anew meanwhile', async () => {
  const { checks, minutes, does } = await atWork();
  await does('t3', 'not', 'busy');
  await minutes(50);
  assert.equal(read(await checks())[0], 0);
  await does('kill');
  await does('start');
  await minutes(20);
  assert.equal(read(await checks())[1], 'Broken. Another program has held the files of T3 on kestrel since today, 09:33, and Records Room cannot read them.');
});

test('what the store says in place of taking anything has its own words, with what is typed there', async () => {
  const { harbor, does, joins, checks, minutes } = await open();
  await joins();
  await does('start');
  await minutes(2);
  await harbor.takeBack('kestrel');
  await minutes(2);
  assert.deepEqual(read(await checks()), [1, 'Broken. The key of this computer was taken back on harbor. It brings nothing and reads nothing any more.']);
});

test('on the computer of the archive nobody is sent there', () => {
  assert.deepEqual(healthLines({ is: 'broken', why: 'takes nothing', since: '2026-12-15T06:05:00.000Z', isOwn: true }, 'harbor', 'harbor', NOW, 'Europe/Berlin'), ['Broken. harbor has taken nothing in since today, 07:05. What was said since waits here.', 'Look whether the disk here is full.']);
  assert.deepEqual(healthLines({ is: 'broken', why: 'late', conversations: 1, since: '2026-12-15T06:05:00.000Z', isOwn: true }, 'harbor', 'harbor', NOW, 'Europe/Berlin').slice(1), ['It stays here, and harbor goes on offering it.', 'A newer release may take it. Bring the newest release of Records Room to harbor.']);
  assert.deepEqual(healthLines({ is: 'broken', why: 'not there' }, 'harbor', 'harbor', NOW, 'Europe/Berlin'), ['Broken. The archive on harbor does not answer.', 'Type here: sh ~/.oma/records-room/program/current/install', 'It starts Records Room again, or says why that does not start. If it does not help, start harbor anew.']);
});

test('each reason for which the store takes nothing has the words of the design', () => {
  const adds = 'records computers add kestrel sha256/x';
  assert.deepEqual(linesOf([
    { is: 'broken', why: 'clock-off' }, { is: 'broken', why: 'takes nothing', since: '2026-12-15T06:05:00.000Z' }, { is: 'broken', why: 'no-key', adds }, { is: 'broken', why: 'key-taken-back' },
    { is: 'broken', why: 'late', conversations: 3, since: '2026-12-15T06:05:00.000Z' }, { is: 'broken', why: 'stranger', at: '192.0.2.7', adds }, { is: 'broken', why: 'too-old' }, { is: 'broken', why: 'store-too-old' },
  ]), [
    'Broken. The clocks of kestrel and harbor are more than 5 minutes apart, so harbor takes nothing from kestrel.', 'Set the one that is wrong. What is said here waits until then.',
    'Broken. harbor has taken nothing in since today, 07:05. What was said since waits here.', 'Type there: records check. If that finds nothing, look whether the disk there is full.',
    `Broken. harbor does not know this computer yet. Type there: ${adds}`,
    'Broken. The key of this computer was taken back on harbor. It brings nothing and reads nothing any more.',
    'Broken. Something from 3 conversations has waited on kestrel since today, 07:05, although harbor answers.', ...LATE.slice(1),
    'Broken. At 192.0.2.7 another archive answers than the one that kestrel belongs to.', `If the archive on harbor was set up anew, type there: ${adds}`,
    'Broken. Records Room on kestrel is too old for the archive on harbor. Bring the newest release of Records Room to kestrel.',
    'Broken. The archive on harbor is too old for Records Room on kestrel. Bring the newest release of Records Room to harbor.',
  ]);
});

test('the words of the design for what stays on a computer, whatever the number of folders', () => {
  const folders = { claimed: ['~/studio/tools'], unsure: ['~/trials'], gone: { folders: ['~/plans'], many: 1 }, ofNoArea: ['~/sketches'], moved: [{ from: '~/easels', to: '~/ramps', since: '2026-12-15T07:52:00.000Z', until: '2026-12-15T10:07:00.000Z' }] };
  const doubt = {
    is: 'person', why: 'doubt', stays: [{ why: 'claimed', conversations: 2 }, { why: 'unsure', conversations: 1 }, { why: 'gone', conversations: 3 }, { why: 'no-area', conversations: 3 }, { why: 'moved', conversations: 1 }, { why: 'no-folder', conversations: 1 }],
    folders,
  } as const satisfies Health;
  assert.deepEqual(linesOf([doubt]), [
    'Waits for a person. 11 conversations stay on kestrel, because nobody knows whose they are.',
    'The cards are in ~/.oma/areas',
    '2 in ~/studio/tools: two cards claim it. Take it off one of them.',
    '1 in ~/trials: a card may claim it, and nobody can tell. A card cannot be read, or a place on it cannot be looked up.',
    '3 in ~/plans: the folder is gone, so nobody can tell whose they are.',
    '3 in ~/sketches: no card names it. Say on a card whose it is.',
    '1 went from ~/easels to ~/ramps. What was said in it today, from 08:52 to 11:07, may belong to either.',
    '1 without a folder.',
    'Say whose they are, or leave them here for good: records open waiting',
  ]);
  const many = (...ofNoArea: string[]) => linesOf([{ ...doubt, stays: [{ why: 'no-area', conversations: 9 }], folders: { ...folders, ofNoArea, moved: [] } }]).at(-2);
  assert.deepEqual([many('~/a', '~/b', '~/c'), many('~/a', '~/b', '~/c', '~/d', '~/e', '~/f', '~/g')], ['9 in ~/a, ~/b and ~/c: no card names them. Say on a card whose they are.', '9 in ~/a, ~/b, ~/c and 4 more: no card names them. Say on a card whose they are.']);
  const one = { from: '~/easels', to: '~/ramps', since: '2026-12-14T21:40:00.000Z', until: '2026-12-15T07:10:00.000Z' };
  assert.deepEqual(linesOf([{ ...doubt, stays: [{ why: 'moved', conversations: 5 }], folders: { ...folders, moved: [one, one, one, one] } }]).slice(2, -1), [...Array<string>(3).fill('1 went from ~/easels to ~/ramps. What was said in it from yesterday, 22:40, to today, 08:10, may belong to either.'), '2 more went from one project to another like that.']);
  assert.equal(linesOf([{ ...doubt, stays: [{ why: 'claimed', conversations: 2 }], folders: { ...folders, claimed: ['~/easels', '~/ramps'], moved: [] } }]).at(-2), '2 in ~/easels and ~/ramps: two cards claim each of them. Take each off one card.');
  const gone = (conversations: number, many: number, ...named: string[]) => linesOf([{ ...doubt, stays: [{ why: 'gone', conversations }], folders: { ...folders, gone: { folders: named, many }, moved: [] } }]).at(-2);
  assert.deepEqual([gone(1, 1, '~/plans'), gone(5, 2, '~/plans', '~/ropes'), gone(458, 448, '~/a', '~/b', '~/c')], [
    '1 in ~/plans: the folder is gone, so nobody can tell whose it is.', '5 in ~/plans and ~/ropes: these folders are gone, so nobody can tell whose they are.',
    '458 in ~/a, ~/b, ~/c and 445 more: these folders are gone, so nobody can tell whose they are.',
  ]);
  assert.deepEqual([1, 458].map((conversations) => linesOf([{ is: 'works', why: 'doubt', stays: [{ why: 'gone', conversations }] }])[1]), ['1: its folder is gone, so nobody can tell whose it is.', '458: their folders are gone, so nobody can tell whose they are.']);
  assert.equal(linesOf([{ ...doubt, stays: [{ why: 'gone', conversations: 1 }], folders: { ...folders, gone: { folders: ['~/plans'], many: 1 }, moved: [] } }]).at(-1), 'Say whose it is, or leave it here for good: records open waiting');
  // What nobody can settle yet waits for nobody, and what the person left here is told no more.
  const idle = { ...LEFT, heard: 'heard', trouble: { ...CALM, stays: [{ why: 'moved' as const, conversations: 1 }, { why: 'for-good' as const, conversations: 4 }], moved: [{ ...one, conversation: 'one' }] } };
  assert.deepEqual(troubles(idle).map(({ is }) => is), ['works']);
  assert.deepEqual(linesOf(troubles(idle)), ['1 conversation stays on kestrel, because nobody knows whose it is.', '1 went from ~/easels to ~/ramps. What was said in it from yesterday, 22:40, to today, 08:10, may belong to either.']);
  assert.deepEqual(linesOf(troubles(idle, false)).at(-1), 'Which folders these are, the person sees in a terminal of their own: records check');
  assert.deepEqual(troubles({ ...idle, trouble: { ...CALM, stays: [{ why: 'for-good', conversations: 4 }] } }), []);
  for (const why of ['gone', 'no-folder', 'no-area'] as const) assert.deepEqual(troubles({ ...idle, trouble: { ...idle.trouble, stays: [...idle.trouble.stays, { why, conversations: 1 }] } }).map(({ is }) => is), ['person']);
  assert.doesNotMatch(linesOf(troubles({ ...idle, trouble: { ...idle.trouble, ofNoArea: [{ folder: '~/sketches', conversations: 1 }], unsure: [{ folder: '~/plans', conversations: 1 }], claimed: [{ folder: '~/tools', conversations: 1 }] } }, false)).join(), /~/);
  assert.deepEqual(linesOf(troubles({ ...idle, trouble: { ...CALM, stays: [{ why: 'no-folder', conversations: 1 }] } }, false)), ['Waits for a person. 1 conversation stays on kestrel, because nobody knows whose it is.', '1 without a folder.', 'Which folders these are, the person sees in a terminal of their own, and settles it there: records open waiting']);
  // A name of a folder moves no cursor and colours no line.
  assert.doesNotMatch(many('~/a\u001b[31m')!, /\u001b/);
});

test('each way in which T3 fails has words of its own', () => {
  const unread = (how: 'changed' | 'busy' | 'unreadable' | 'missing', since?: string) => linesOf([{ is: 'broken', why: 'unread', how, ...since === undefined ? {} : { since } }]);
  const all = (['changed', 'busy', 'unreadable', 'missing'] as const).map((how) => unread(how, '2026-12-15T07:40:00.000Z'));
  const STILL = 'The words wait in T3, unless you delete a thread there. Pictures and long results of this time may be lost.';
  assert.deepEqual(all, [
    ['Broken. T3 on kestrel has another form since today, 08:40, and Records Room cannot read it.', STILL, 'Bring the newest release of Records Room to kestrel.'],
    ['Broken. Another program has held the files of T3 on kestrel since today, 08:40, and Records Room cannot read them.', STILL, 'Close that program. If nobody knows which one it is, start kestrel anew.'],
    ['Broken. The files of T3 on kestrel have been unreadable since today, 08:40.', STILL, 'Look whether T3 itself still opens here.'],
    ['Broken. The files of T3 on kestrel are gone. They were last there today, 08:40.', 'What came in before that stays whole. If T3 has moved its folder, put it back.'],
  ]);
  assert.deepEqual((['changed', 'busy', 'unreadable'] as const).map((how) => unread(how)[0]), [
    'Broken. T3 on kestrel has another form, and Records Room cannot read it.', 'Broken. Another program holds the files of T3 on kestrel, and Records Room cannot read them.', 'Broken. The files of T3 on kestrel cannot be read.',
  ]);
  assert.deepEqual(linesOf(troubles({ ...LEFT, heard: 'heard', trouble: { ...CALM, cuts: true, deletes: true } })), [
    'Broken. T3 on kestrel cuts long results and names no file for the rest, so only their beginning comes in.', 'What the archive already has stays whole. Bring T3 here up to date, to 0.1.18 or later.', 'If it is, bring the newest release of Records Room to kestrel.',
    'Broken. T3 on kestrel is set to delete old commands and their results. What is not in the archive by then is lost.', 'What the archive already has stays whole. Switch it off in the settings of T3.',
  ]);
});
