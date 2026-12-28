import assert from 'node:assert/strict';
import test from 'node:test';
import { shownBy } from '../../sim/computer.ts';
import { openWorld } from '../../sim/world.ts';
import { THREADS } from '../../sim/worlds/threads.ts';
import { refusedFor, troublesIn } from '../../src/asker/asking/domain/health.ts';
import { healthLines, type Health } from '../../src/both/answers/offers.ts';
import type { Left } from '../../src/both/line/offers.ts';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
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
  const checks = async (on = kestrel) => (await on.types("nobody's", 'check')).said as Printed;
  return { world, harbor, kestrel, does, joins, checks, minutes: (n: number) => world.pass(n * MINUTE) };
}
/** The lines and the exit code. */
const read = ({ code, text }: Printed) => [code, ...text.split('\n')];

test('records check says of a computer that it belongs to no archive, has just begun, works, and when it brought last', async () => {
  const { does, joins, checks, minutes, world } = await open();
  assert.deepEqual(read(await checks()), [5, `Not joined yet. On the computer that keeps the archive type: records computers add kestrel ${shownBy('kestrel')}`]);
  await joins();
  // Its taker does not run yet.
  assert.deepEqual(read(await checks()), [1, 'Broken. Records Room on kestrel does not answer.', 'The words wait in T3, unless you delete a thread there. Pictures and long results of this time may be lost.', 'Start kestrel anew.']);
  await does('t3', 'project', 'plans', '/work/plans', 'Plans');
  await does('t3', 'thread', 'one', 'plans', 'The ramps');
  await does('t3', 'says', 'one', 'ours', 'Count the ramps.');
  await does('start');
  await minutes(3);
  assert.deepEqual(read(await checks()), [0, 'Works. Brought to harbor last: today, 09:33.']);
  await does('unplugs', true);
  await world.pass(2 * DAY);
  assert.deepEqual(read(await checks()), [0, 'Works. Brought to harbor last: 15 December, 09:33.']);
  await world.pass(2 * DAY);
  assert.deepEqual(read(await checks()), [4, 'Waits for a person. The archive on harbor has not answered since 15 December, 09:34.', 'Nothing waits here. Switch harbor on.']);
  await does('kill');
  assert.deepEqual(read(await checks()).slice(0, 2), [1, 'Broken. Records Room on kestrel does not answer, and wrote down nothing since today, 09:33.']);
});

test('where words wait because nobody knows whose they are, records check names their folders and no area, and what does not come here not at all', async () => {
  const { kestrel, does, joins, checks, minutes } = await open({ 'Halden.json': HALDEN, 'Studio.json': STUDIO, 'Garden.json': GARDEN });
  // Two clients name this one, nobody can look at the next two, no card names the third, and the last belongs to an area that harbor does not have.
  await kestrel.card('Studio.json', { ...STUDIO, recognise: { folders: ['/ada/studio', '/ada/studio/tools'] } });
  for (const gone of ['/ada/trials', '/ada/ropes']) await does('goes', gone);
  const folders = { 'tool-1': '/ada/studio/tools', 'tool-2': '/ada/studio/tools', 'trial-1': '/ada/trials', 'trial-2': '/ada/trials', rope: '/ada/ropes', sketch: '/ada/sketches', oak: '/ada/studio/oak', plan: '/ada/plans' };
  for (const [id, folder] of Object.entries(folders)) await does('writes', `${id}/${id}.jsonl`, says(id, folder));
  await does('writes', 'none/none.jsonl', says('none'));
  await joins();
  await does('start');
  await minutes(3);
  const [code, ...lines] = read(await checks());
  assert.deepEqual([code, lines], [4, [
    'Waits for a person. 7 conversations stay on kestrel, because nobody knows whose they are.',
    'The cards are in ~/.config/areas',
    '2 in ~/studio/tools: two cards claim it. Take it off one of them.',
    '3 in ~/trials and ~/ropes: a card may claim them, and nobody can tell. A card cannot be read, a place on it cannot be',
    '  looked up, or the folder is gone.',
    '1 in ~/sketches: no card names it. Say on a card whose it is.',
    '1 without a folder.',
  ]]);
  // An agent may type it too.
  assert.deepEqual(await kestrel.types('an agent', 'check').then(({ said }) => said), await checks());
  // Once the cards say it, nothing waits.
  await kestrel.card('Halden.json', { ...HALDEN, recognise: { folders: ['/ada/plans', '/ada/trials', '/ada/ropes', '/ada/sketches', '/ada/studio/tools'] } });
  await kestrel.card('Studio.json', STUDIO);
  await kestrel.uncard('Garden.json');
  await does('removes', 'none/none.jsonl');
  await minutes(3);
  const left = (await checks()).text.split('\n');
  assert.deepEqual(left.filter((one) => /sketches|trials|ropes/.test(one)), []);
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
  const { code, text } = await checks();
  assert.equal(code, 4);
  assert.match(text, /^1 went from ~\/(plans|studio) to ~\/(plans|studio), and nobody can tell what was said in which today, from 09:3\d to 09:3\d\.$/m);
});

test('the computer that keeps the archive says that something waits for the person there, and not what', async () => {
  const { world, harbor, does, joins, checks, minutes } = await open(undefined, { 'Halden.json': HALDEN });
  await harbor.taker('start');
  await minutes(3);
  assert.deepEqual(read(await checks(harbor)), [0, 'Works. Brought to harbor last: today, 09:33.']);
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
    'Type here: records update',
    'Waits for a person. 1 conversation stays on kestrel, because nobody knows whose it is.',
  ]]);
  const asks = async (source: string, place: string) => ((await kestrel.types({ conversations: [{ source, place }] }, 'find', 'ramps')).said as Printed).text;
  const UNREAD = 'Nobody could look: T3 on this computer cannot be read, so it is not known which area this conversation belongs to. The person sees why with: records check. This does not mean there is nothing.';
  assert.deepEqual([await asks('t3', 'one'), await asks('t3', 'one that began since')], [UNREAD, UNREAD]);
  // T3 has nothing to do with this one.
  assert.match(await asks('claude-code', 'sketch'), /The person names its folder on a card/);
});

const CALM = { ofNoArea: [], unsure: [], noFolder: 0, missing: [], tooLong: 0, unread: 0 };
const GB = 1_000_000_000;
const NOW = '2026-12-15T08:15:00.000Z';
const LEFT: Left = { at: NOW, heard: 'away', since: '2026-12-02T07:15:00.000Z', waits: 2.6 * GB, free: 10.8 * GB, floor: 10 * GB, trouble: CALM };
const linesOf = (all: Health[]) => all.flatMap((one) => healthLines(one, 'kestrel', 'harbor', NOW, 'Europe/Berlin'));

test('an archive that is away for long: what waits, how much room there is, and until when', () => {
  assert.deepEqual(linesOf(troublesIn(LEFT, NOW)), [
    'Waits for a person. The archive on harbor has not answered since 2 December, 08:15.',
    'What was said since then waits here, 2.6 GB with its long results and pictures.',
    'There is room for 0.8 GB more, until about 19 December. From then on the words wait in T3 alone,',
    'and long results and pictures may be lost. Switch harbor on, or make room here.',
  ]);
  const since = (hours: number) => new Date(Date.parse(NOW) - hours * 3_600_000).toISOString();
  const kinds = (more: Partial<Left>) => troublesIn({ ...LEFT, ...more }, NOW).map(({ why }) => why);
  assert.deepEqual([kinds({ since: since(71) }), kinds({ since: since(72) }), kinds({ heard: 'heard' })], [[], ['away'], []]);
  // Without room it does not wait for three days, and says it once.
  const full = { free: 9 * GB, trouble: { ...CALM, lostFrom: '2026-12-19' } };
  assert.deepEqual([kinds({ ...full, since: since(2) }), kinds({ ...full, since: since(0.5) }), kinds({ ...full, heard: 'heard' })], [['away'], ['lost'], ['lost']]);
  assert.equal(linesOf(troublesIn({ ...LEFT, ...full }, NOW))[2], 'There is no room for more. From now on the words wait in T3 alone,');
  assert.deepEqual(linesOf(troublesIn({ ...LEFT, ...full, heard: 'heard' }, NOW)), ['Waits for a person. There is no more room on kestrel for what the archive does not have yet.', 'From 19 December on something may be lost that stands nowhere else. Make room here.']);
  // So little waits that nobody knows the day.
  assert.equal(linesOf(troublesIn({ ...LEFT, waits: 90 }, NOW))[2], 'There is room for 0.8 GB more. From then on the words wait in T3 alone,');
});

test('what the taker heard last tells what keeps the archive from taking anything in, once that will not pass by itself', () => {
  const refused = (heard: string, minutes: number) => refusedFor({ ...LEFT, heard, since: new Date(Date.parse(NOW) - minutes * 60_000).toISOString() }, NOW);
  assert.deepEqual(['heard', 'away', 'no-key', 'later', 'failed'].map((one) => [refused(one, 1), refused(one, 60)]), [[undefined, undefined], [undefined, undefined], ['no-key', 'no-key'], [undefined, 'later'], [undefined, 'failed']]);
  assert.deepEqual(linesOf([{ is: 'works', why: 'works' }]), ['Works. Nothing was brought to harbor yet.']);
});

test('the words of the design for what stays on a computer, whatever the number of folders', () => {
  const doubt: Health = {
    is: 'person', why: 'doubt', stays: [{ why: 'claimed', conversations: 2 }, { why: 'unsure', conversations: 4 }, { why: 'no-area', conversations: 3 }, { why: 'moved', conversations: 1 }, { why: 'no-folder', conversations: 1 }],
    claimed: ['~/studio/tools'], unsure: ['~/plans', '~/trials'], ofNoArea: ['~/sketches'], moved: [{ from: '~/easels', to: '~/ramps', since: '2026-12-15T07:52:00.000Z', until: '2026-12-15T10:07:00.000Z' }],
  };
  assert.deepEqual(linesOf([doubt]), [
    'Waits for a person. 11 conversations stay on kestrel, because nobody knows whose they are.',
    'The cards are in ~/.config/areas',
    '2 in ~/studio/tools: two cards claim it. Take it off one of them.',
    '4 in ~/plans and ~/trials: a card may claim them, and nobody can tell. A card cannot be read, a place on it cannot be\n  looked up, or the folder is gone.',
    '3 in ~/sketches: no card names it. Say on a card whose it is.',
    '1 went from ~/easels to ~/ramps, and nobody can tell what was said in which today, from 08:52 to 11:07.',
    '1 without a folder.',
  ]);
  const many = (...ofNoArea: string[]) => linesOf([{ ...doubt, stays: [{ why: 'no-area', conversations: 9 }], ofNoArea, moved: [] }]).at(-1);
  assert.deepEqual([many('~/a', '~/b', '~/c'), many('~/a', '~/b', '~/c', '~/d', '~/e', '~/f', '~/g')], ['9 in ~/a, ~/b and ~/c: no card names them. Say on a card whose they are.', '9 in ~/a, ~/b, ~/c and 4 more: no card names them. Say on a card whose they are.']);
  const one = { from: '~/easels', to: '~/ramps', since: '2026-12-14T21:40:00.000Z', until: '2026-12-15T07:10:00.000Z' };
  assert.deepEqual(linesOf([{ ...doubt, stays: [{ why: 'moved', conversations: 5 }], moved: [one, one, one, one] }]).slice(2), [...Array<string>(3).fill('1 went from ~/easels to ~/ramps, and nobody can tell what was said in which from yesterday, 22:40, to today, 08:10.'), 'And 2 more like that.']);
  // A name of a folder moves no cursor and colours no line.
  assert.doesNotMatch(many('~/a\u001b[31m')!, /\u001b/);
});

test('each way in which T3 fails has words of its own', () => {
  const unread = (how: 'changed' | 'busy' | 'unreadable' | 'missing') => linesOf([{ is: 'broken', why: 'unread', how, since: '2026-12-15T07:40:00.000Z' }])[0];
  assert.deepEqual([unread('changed'), unread('busy'), unread('unreadable'), unread('missing')], [
    'Broken. T3 on kestrel has another form since today, 08:40, and Records Room cannot read it.',
    'Broken. Another program holds what T3 on kestrel keeps since today, 08:40, and Records Room cannot read it.',
    'Broken. What T3 on kestrel keeps cannot be read since today, 08:40.',
    'Broken. What T3 on kestrel kept is not there any more since today, 08:40.',
  ]);
  assert.deepEqual(linesOf(troublesIn({ ...LEFT, heard: 'heard', trouble: { ...CALM, cuts: true, deletes: true } }, NOW)), [
    'Broken. T3 on kestrel names no file for the rest of a long result, so only its beginning comes in.', 'What the archive already has stays whole. T3 names it since its version 0.1.18, so bring T3 up to date here.',
    'Broken. T3 on kestrel is set to delete old commands and their results.', 'What the archive already has stays whole. Switch that off in T3.',
  ]);
});
