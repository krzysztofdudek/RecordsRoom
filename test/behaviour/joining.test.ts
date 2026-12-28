import assert from 'node:assert/strict';
import test from 'node:test';
import { shownBy } from '../../sim/computer.ts';
import { ATTACHED, deathsAt } from '../../sim/taker.ts';
import { openWorld, type World } from '../../sim/world.ts';
import { LONG_AGO, PROJECTS, THREADS } from '../../sim/worlds/threads.ts';

const MINUTE = 60;
const DAY = 24 * 60 * MINUTE;
const AT = 'harbor.example:7400';
type Printed = { code: number; text: string };
type Opened = { code: number; shown: string[] };

const at = (...folders: string[]) => ({ folders });
/** Halden is for both laptops, Studio for kestrel and Garden for mill. */
const cards = {
  'Halden.json': { area: 1, name: 'Halden', agents_on: ['kestrel', 'mill'], read_by: ['kestrel', 'mill'], recognise: at('/work/returns', '/work/audit') },
  'Studio.json': { area: 1, name: 'Studio', agents_on: ['kestrel'], read_by: ['kestrel'], recognise: at('/work/studio') },
  'Garden.json': { area: 1, name: 'Garden', agents_on: ['mill'], read_by: ['mill'], recognise: at('/work/garden') },
};
const LAPTOPS: World = { ...THREADS, computers: { harbor: { keys: ['harbor'], cards, at: AT }, kestrel: { keys: ['kestrel'], cards }, mill: { keys: ['mill'], cards } } };

/** harbor keeps the archive, and T3 runs on two laptops that belong to none yet. */
async function open(start: World = LAPTOPS) {
  const world = await openWorld(start);
  const laptop = async (name: string, projects: [string, string, string][]) => {
    const on = world.on(name);
    const does = on.taker as (does: 't3', ...given: unknown[]) => Promise<void>;
    for (const project of projects) await does('t3', 'project', ...project);
    const types = async (thread: string | undefined, ...typed: string[]) => (await on.types(thread === undefined ? "nobody's" : { conversations: [{ source: 't3', place: thread }] }, ...typed)).said as Printed;
    return {
      on, types,
      minutes: (n: number) => world.pass(n * MINUTE),
      t3: (...given: unknown[]) => does('t3', ...given),
      join: async () => {
        await world.on('harbor').types("nobody's", 'computers', 'add', name, shownBy(name));
        const said = await types(undefined, 'join', 'harbor', AT, shownBy('harbor'));
        await on.taker('start');
        return said;
      },
    };
  };
  const harbor = world.on('harbor');
  const adds = async (...typed: string[]) => (await harbor.types("nobody's", 'computers', 'add', ...typed)).said as Printed;
  const kestrel = await laptop('kestrel', PROJECTS);
  const mill = await laptop('mill', [['returns', '/work/returns', 'Returns'], ['garden', '/work/garden', 'Garden']]);
  return { world, harbor, kestrel, mill, adds };
}
/** kestrel has a thread in Halden and one in Studio, mill one in Halden and one in Garden, and all of it is in the archive on harbor. */
async function both() {
  const opened = await open();
  const { world, kestrel, mill } = opened;
  await kestrel.t3('thread', 'one', 'returns', 'The pilot');
  await kestrel.t3('says', 'one', 'asks', 'When does the pilot start?');
  await kestrel.t3('thread', 'poster', 'studio', 'The poster');
  await kestrel.t3('says', 'poster', 'blue', 'The poster needs another blue.');
  await mill.t3('thread', 'two', 'returns', 'The scanners');
  await mill.t3('says', 'two', 'counts', 'Count the scanners at the pilot.');
  await mill.t3('thread', 'roses', 'garden', 'The roses');
  await mill.t3('says', 'roses', 'cut', 'Cut the roses before the pilot.');
  for (const one of [kestrel, mill]) await one.join();
  await world.pass(5 * MINUTE);
  return opened;
}
const ids = (all: { id: string }[]) => all.map(({ id }) => id).filter((id) => id.startsWith('messages/')).toSorted();
/** What mill makes of the key that harbor shows. */
const JOINS = `records join harbor ${AT} ${shownBy('harbor')}`;

test('a computer shows its key, is let in on the computer that keeps the archive, and joins with the line that stands there', async () => {
  const { world, harbor, kestrel, adds } = await open();
  await kestrel.t3('thread', 'one', 'returns', 'The pilot');
  await kestrel.t3('says', 'one', 'asks', 'When does the pilot start?');
  await kestrel.on.taker('start');
  const its = `records computers add kestrel ${shownBy('kestrel')}`;
  assert.deepEqual(await kestrel.types(undefined, 'join'), { code: 1, text: `Not joined yet. On the computer that keeps the archive type: ${its}` });
  const join = ['join', 'harbor', AT, shownBy('harbor')];
  assert.deepEqual(await kestrel.types(undefined, ...join), { code: 1, text: `Nothing was changed. harbor does not know this computer yet. Type there: ${its}` });
  assert.equal((await kestrel.types(undefined, 'join')).code, 1);
  assert.deepEqual(await adds('kestrel', shownBy('kestrel')), { code: 0, text: `kestrel has a key to the archive on harbor now, and with it the rights that the cards here give it: it brings into Halden, Studio, and reads Halden, Studio.\nOn kestrel type: ${JOINS}` });
  // harbor was not started anew for it.
  assert.deepEqual(await kestrel.types('one', ...join), { code: 0, text: 'kestrel belongs to the archive on harbor now, and begins to bring within a minute.' });
  assert.deepEqual(await kestrel.types(undefined, 'join'), { code: 0, text: 'kestrel belongs to the archive on harbor.' });
  await kestrel.on.taker('start');
  await world.pass(4 * MINUTE);
  assert.deepEqual(ids(harbor.held('Halden')), ['messages/asks']);
  const { code, text } = await kestrel.types('one', 'find', 'pilot', 'start');
  assert.deepEqual([code, /^Looked through Halden[^]*When does the pilot start\?/.test(text)], [0, true], text);
  assert.deepEqual([harbor.log, kestrel.on.takers.faults], [[], []]);
});

test('a slip on the way changes nothing: a sign that is lost or another one, no address, nobody there, and another archive', async () => {
  const { kestrel, adds } = await open({ ...LAPTOPS, computers: { ...LAPTOPS.computers, wren: { keys: ['wren'], cards, at: 'wren.example' } } });
  const [its, shown] = [shownBy('kestrel'), shownBy('harbor')];
  const slips = (key: string) => [key.slice(1), key.slice(0, -1), `${key}A`, `${key[0] === 'A' ? 'B' : 'A'}${key.slice(1)}`, `${key.slice(0, 80)}${key[80] === 'A' ? 'B' : 'A'}${key.slice(81)}`, ''];
  for (const slip of slips(its).filter(Boolean)) assert.deepEqual(await adds('kestrel', slip), { code: 1, text: 'That is no whole key. Copy the whole line once more.' });
  await adds('kestrel', its);
  const joins = (where: string, key = shown) => kestrel.types(undefined, 'join', 'harbor', where, key);
  for (const slip of slips(shown).filter(Boolean)) assert.deepEqual(await joins(AT, slip), { code: 1, text: 'Nothing was changed. That is no whole key. Copy the whole line from harbor once more.' });
  for (const [where, why] of [
    ['harbor example', 'harbor example is no address. Copy the whole line from harbor once more.'], ['harbor.example:0', 'harbor.example:0 is no address. Copy the whole line from harbor once more.'],
    ['harbor.example', 'Nobody answers at harbor.example.'], ['wren.example', 'At wren.example answers another archive than the one on harbor. Copy the whole line from harbor once more.'],
  ]) assert.deepEqual(await joins(where!), { code: 1, text: `Nothing was changed. ${why}` });
  assert.match((await kestrel.types(undefined, 'join')).text, /^Not joined yet\./);
});

test('only the computer that keeps the archive lets another one in, one name has one key, and one that was taken back stays out', async () => {
  const { harbor, kestrel, mill, adds } = await both();
  const wren = shownBy('wren');
  assert.deepEqual(await kestrel.types(undefined, 'computers', 'add', 'wren', wren), { code: 1, text: 'Only harbor lets a computer in. Type it there.' });
  const own = { code: 1, text: 'harbor keeps the archive itself and has its key already. Give the name and the key of the other computer.' };
  assert.deepEqual([await adds('harbor', wren), await adds('wren', shownBy('harbor'))], [own, own]);
  const anew = `computers add mill ${wren} --anew`;
  assert.deepEqual(await adds('mill', wren), { code: 4, text: `mill has another key here, so nothing was changed. If mill was set up anew, that key has to end, and it never counts again. Only the person can say so, in a terminal of their own: records ${anew}` });
  // An agent that types it all the same is asked for what only the person knows.
  const byAgent = await harbor.types({ conversations: [{ source: 't3', place: 'one' }] }, ...anew.split(' '));
  assert.match((byAgent.said as Printed).text, /^This terminal belongs to T3 Code, /);
  assert.deepEqual(await adds('mill', wren, '--anew'), { code: 4, text: `A passphrase is typed in a terminal, and this is none. Open one of your own, and type: records ${anew}` });
  const opens = async (word: string, ...typed: string[]) => (await harbor.opens(word, typed)).said as Opened;
  assert.equal((await opens('passphrase', 'crate on the quay')).code, 0);
  const AT_HARBOR = 'Passphrase for harbor:';
  assert.deepEqual(await opens(anew), { code: 1, shown: [AT_HARBOR] });
  assert.deepEqual(await opens(anew, 'crate'), { code: 1, shown: [AT_HARBOR, 'That is not the passphrase.', AT_HARBOR] });
  assert.equal((await mill.types('two', 'find', 'scanners')).code, 0);
  const { code, shown } = await opens(anew, 'crate', 'crate on the quay');
  assert.deepEqual([code, shown.slice(0, 3), /^mill has a key to the archive on harbor now/.test(shown[3]!)], [0, [AT_HARBOR, 'That is not the passphrase.', AT_HARBOR], true]);
  assert.match((await mill.types('two', 'find', 'scanners')).text, /^Nobody could look: the key of this computer was taken back on 15 December 2026/);
  assert.match((await adds('mill', shownBy('mill'))).text, /^This key was taken back on 15 December 2026, .*, and never counts again\.$/);
  assert.match((await adds('Lena\u001b[2J\'s laptop', shownBy('finch'))).text, /^Lena\[2J's laptop has a key.* it brings into nothing, and reads nothing\.\nSo name Lena\[2J's laptop on the card of its area, under agents_on, here and on Lena\[2J's laptop\.\n/);
  assert.equal((await harbor.beat('kestrel')).said !== undefined, true);
});

test('a key that harbor knows goes by another name, and has other areas, only when the person says so', async () => {
  const { harbor, mill, adds } = await both();
  const [its, anew] = [shownBy('mill'), `computers add finch ${shownBy('mill')} --anew`];
  assert.deepEqual(await adds('finch', its), { code: 4, text: `This key belongs to mill here, so nothing was changed. If that computer is called finch now, it has the areas of finch from then on. Only the person can say so, in a terminal of their own: records ${anew}` });
  assert.equal((await adds('finch', its, '--anew')).code, 4);
  assert.equal((await mill.types('two', 'find', 'scanners')).code, 0);
  // The same once more changes nothing, and nobody is asked.
  assert.deepEqual([(await adds('mill', its)).code, (await adds('mill', its, '--anew')).code], [0, 0]);
  await harbor.opens('passphrase', ['crate on the quay']);
  const { code, shown } = (await harbor.opens(anew, ['crate on the quay'])).said as Opened;
  assert.deepEqual([code, /^finch has a key .* it brings into nothing, and reads nothing\.$/.test(shown[1]!)], [0, true], shown.join('\n'));
  assert.deepEqual((await harbor.ask('Halden', { words: ['scanners'] }, { from: 'finch' })).said, 'not-allowed');
});

test('a store that listens to nobody but its own computer says what to type first', async () => {
  const { harbor: { at: _, ...alone } } = LAPTOPS.computers as { harbor: World['computers'][string] };
  const { adds } = await open({ ...LAPTOPS, computers: { ...LAPTOPS.computers, harbor: alone } });
  const { code, text } = await adds('mill', shownBy('mill'));
  assert.deepEqual([code, text.split('\n').slice(1)], [0, ['harbor listens to nobody but itself yet, so mill cannot come. Type here first, with an address of harbor that mill reaches: sh ~/.local/lib/records-room/current/install --address <address>', 'Then type this once more.']]);
});

test('two laptops bring to one archive, each hears only of the areas that are its own, and a stranger of none', async () => {
  const { world, harbor, kestrel, mill } = await both();
  assert.deepEqual([ids(harbor.held('Halden')), ids(harbor.held('Studio')), ids(harbor.held('Garden'))], [['messages/asks', 'messages/counts'], ['messages/blue'], ['messages/cut']]);
  const finds = async (one: typeof mill, thread: string) => {
    const { text } = await one.types(thread, 'find', 'pilot');
    return ['When does the pilot start?', 'another blue', 'Count the scanners', 'Cut the roses'].filter((words) => text.includes(words));
  };
  assert.deepEqual([await finds(kestrel, 'one'), await finds(mill, 'two'), await finds(mill, 'roses'), await finds(kestrel, 'poster')], [['When does the pilot start?', 'Count the scanners'], ['When does the pilot start?', 'Count the scanners'], ['Cut the roses'], []]);
  // A question from a laptop for an area that is not its own hears the same as one for an area that nobody has.
  const asks = async (area: string) => (await harbor.ask(area, { words: ['roses'] }, { from: 'kestrel' })).said;
  assert.deepEqual([await asks('Garden'), await asks('Nowhere')], ['not-allowed', 'not-allowed']);
  // What one brings of an area that is not its own is refused, whatever it calls itself.
  assert.deepEqual((await harbor.bring([{ area: 'Garden', source: 't3', place: 'roses', id: 'messages/false', version: '1', text: '{}' }], 'kestrel')).said, ['not-allowed']);
  assert.deepEqual((await harbor.beat('wren')).said, { said: 'no-key' });
  await world.pass(MINUTE);
  assert.deepEqual(ids(harbor.held('Garden')), ['messages/cut']);
});

test('while one laptop is away for a day the other goes on, and what was said on it comes in when it is back', async () => {
  const { world, harbor, kestrel, mill } = await both();
  await mill.on.taker('kill');
  await mill.t3('says', 'two', 'late', 'The scanners arrived at night.');
  await kestrel.t3('says', 'one', 'goes on', 'The pilot goes on.');
  await world.pass(DAY);
  assert.deepEqual(ids(harbor.held('Halden')), ['messages/asks', 'messages/counts', 'messages/goes on']);
  const away = (await kestrel.types('one', 'find', 'scanners')).text;
  assert.match(away, /mill/);
  assert.doesNotMatch(away, /at night/);
  await mill.on.taker('start');
  await world.pass(4 * MINUTE);
  const back = (await kestrel.types('one', 'find', 'scanners')).text;
  assert.match(back, /The scanners arrived at night\./);
  assert.doesNotMatch(back.split('\nWhat follows')[0]!, /mill/);
});

test('a thread that moved from one laptop to the other stands once, whichever of the two came first', async () => {
  for (const isCopyFirst of [false, true]) {
    const { world, kestrel, mill } = await open();
    await mill.t3('thread', 'original', 'returns', 'The scanners');
    await mill.t3('says', 'original', 'first', 'The scanners need new batteries.', { at: LONG_AGO });
    await kestrel.t3('thread', 'copy', 'returns', 'The scanners');
    await kestrel.t3('says', 'copy', 'copied', 'The scanners need new batteries.', { run: null, creationSource: 'server', at: LONG_AGO });
    await kestrel.t3('says', 'copy', 'more', 'And the scanners need straps.');
    for (const one of isCopyFirst ? [kestrel, mill] : [mill, kestrel]) {
      await one.join();
      await world.pass(5 * MINUTE);
    }
    const { text } = await kestrel.types('copy', 'find', 'scanners', 'batteries');
    assert.equal(text.split('need new batteries').length, 2, text);
  }
});

const PLAN = '\x89PNG\r\n\x1a\n The plan of the hall.';
const MINE = 'one-a7000000-0000-4000-8000-0000000000a1';

test('a laptop that had an archive of its own brings all of it once more to the one that it joins, with files and with what T3 has deleted since, and claims nothing before it is there', async () => {
  const { world, harbor, kestrel } = await open({ ...LAPTOPS, computers: { ...LAPTOPS.computers, kestrel: { keys: ['kestrel'], cards, keeps: true } } });
  await kestrel.t3('file', `${ATTACHED}/${MINE}.png`, PLAN);
  await kestrel.t3('thread', 'one', 'returns', 'The pilot');
  await kestrel.t3('says', 'one', 'gives', 'Here is the plan of the pilot.', { attachments: [{ type: 'image', id: MINE, name: 'plan.png', mimeType: 'image/png', sizeBytes: PLAN.length }] });
  await kestrel.t3('thread', 'old', 'returns', 'The labels');
  await kestrel.t3('says', 'old', 'fades', 'The labels fade before the pilot.');
  await kestrel.on.taker('start');
  await world.pass(4 * MINUTE);
  const before = kestrel.on.held('Halden').map(({ id, text, files }) => ({ id, text, files })).toSorted((a, b) => a.id < b.id ? -1 : 1);
  assert.deepEqual([ids(before), kestrel.on.files('Halden').length, typeof kestrel.on.takers.note().upTo.Halden], [['messages/fades', 'messages/gives'], 1, 'string']);
  await kestrel.t3('deletes', 'old');
  await kestrel.t3('file', `${ATTACHED}/${MINE}.png`);
  await world.pass(2 * MINUTE);

  // The network breaks before the first word: the laptop says of no moment that everything up to it is there.
  await kestrel.on.taker('unplugs', true);
  assert.match((await kestrel.join()).text, /within a minute\.\nIt brought to the archive on kestrel so far\. That one gets nothing more and stays as it is, and everything that is still here goes to harbor too\.$/);
  await world.pass(MINUTE);
  assert.deepEqual([kestrel.on.takers.note().upTo.Halden, kestrel.on.takers.note().waits > 0, harbor.held('Halden')], [undefined, true, []]);
  await kestrel.on.taker('unplugs', false);
  await world.pass(4 * MINUTE);
  const after = new Map(harbor.held('Halden').map(({ id, text, files }) => [id, { id, text, files }]));
  // The row of the thread itself says by now that it was deleted.
  const words = before.filter(({ id }) => id.startsWith('messages/'));
  assert.deepEqual([words.map(({ id }) => after.get(id)), before.map(({ id }) => after.has(id))], [words, [true, true, true, true]]);
  assert.deepEqual([harbor.files('Halden'), kestrel.on.takers.note().waits], [kestrel.on.files('Halden'), 0]);
  // Started once more it brings nothing twice, for it knows this store by now.
  const sent = kestrel.on.takers.sent.flatMap((one) => one === 'beat' ? [] : one).length;
  await kestrel.on.taker('start');
  await world.pass(3 * MINUTE);
  assert.equal(kestrel.on.takers.sent.flatMap((one) => one === 'beat' ? [] : one).length, sent);
  assert.deepEqual(kestrel.on.takers.faults, []);
});

/** kestrel had an archive of its own with a file, joins harbor, and is killed there, perhaps. What stands on harbor at the end. */
async function turned(killed?: { at: number; how: 'before' | 'after' }, first: (kestrel: Awaited<ReturnType<typeof open>>['kestrel']) => Promise<void> = async () => {}) {
  const { world, harbor, kestrel } = await open({ ...LAPTOPS, computers: { ...LAPTOPS.computers, kestrel: { keys: ['kestrel'], cards, keeps: true } } });
  await kestrel.t3('file', `${ATTACHED}/${MINE}.png`, PLAN);
  await kestrel.t3('thread', 'one', 'returns', 'The pilot');
  await kestrel.t3('says', 'one', 'gives', 'Here is the plan of the pilot.', { attachments: [{ type: 'image', id: MINE, name: 'plan.png', mimeType: 'image/png', sizeBytes: PLAN.length }] });
  await kestrel.on.taker('writes', 'returns/before.jsonl', `${JSON.stringify({ type: 'user', uuid: 'early', timestamp: '2026-12-15T08:00:00.000Z', cwd: '/work/returns', message: { role: 'user', content: 'Before T3 there was a pilot too.' } })}\n{"type":"mode","mode":"plan"}\n`);
  await kestrel.on.taker('start');
  await world.pass(4 * MINUTE);
  await first(kestrel);
  await kestrel.on.taker('kill');
  await harbor.types("nobody's", 'computers', 'add', 'kestrel', shownBy('kestrel'));
  await kestrel.types(undefined, 'join', 'harbor', AT, shownBy('harbor'));
  const kills = kestrel.on.takers.changes();
  if (killed) await kestrel.on.taker('kill', killed.at, killed.how);
  await kestrel.on.taker('start');
  await world.pass(3 * MINUTE);
  const steps = [...kills];
  if (killed) await kestrel.on.taker('start');
  await world.pass(4 * MINUTE);
  const { upTo, waits } = kestrel.on.takers.note();
  return { kills: steps, held: harbor.held('Halden').map(({ id, files }) => ({ id, files })).toSorted((a, b) => a.id < b.id ? -1 : 1), files: harbor.files('Halden').length, isUpTo: upTo.Halden > '2026-12-15T08:40', waits, faults: kestrel.on.takers.faults };
}

test('a laptop that had an archive of its own brings what its tools offer to the one that it joins too', async () => {
  const mails = { ...cards, 'Halden.json': { ...cards['Halden.json'], sources: [{ kind: 'mail', on: 'kestrel' }] } };
  const { world, harbor, kestrel } = await open({ ...LAPTOPS, computers: { harbor: { keys: ['harbor'], cards: mails, at: AT }, kestrel: { keys: ['kestrel'], cards: mails, keeps: true }, mill: { keys: ['mill'], cards: mails } } });
  await kestrel.on.taker('tool', 'office', { items: [{ at: 4, from: 'halden-account', id: 'mail/1', version: 1, kind: 'mail', words: 'The pilot begins on Monday.' }] });
  await kestrel.on.taker('start');
  await world.pass(4 * MINUTE);
  assert.deepEqual([kestrel.on.held('Halden').map(({ id }) => id), kestrel.on.takers.note().tools.office.here], [['mail/mail/1'], 4]);
  await kestrel.join();
  await world.pass(4 * MINUTE);
  assert.deepEqual([harbor.held('Halden').map(({ id }) => id), kestrel.on.takers.note().tools.office.here], [['mail/mail/1'], 4]);
});

test('killed at any step while it turns to another store, a taker brings everything there once and whole', async () => {
  const { kills, ...whole } = await turned();
  assert.deepEqual([whole.held.map(({ id }) => id), whole.held.filter(({ files }) => files).length, whole.files, whole.isUpTo, whole.waits, whole.faults], [['early', 'early+1', 'messages/gives', 'threads/one/returns'], 1, 1, true, 0, []]);
  assert.ok(kills.length > 10, `${kills.length}`);
  for (const death of deathsAt(kills)) {
    const { kills: _, ...one } = await turned(death);
    assert.deepEqual(one, whole, `${death.how} ${death.at}`);
  }
});

test('on a full disk a laptop turns to another store all the same, and what it had let go is read again where it stands', async () => {
  const { kills: _, ...whole } = await turned();
  const full = await turned(undefined, (kestrel) => kestrel.on.taker('full', true));
  assert.deepEqual([full.held.length > 0, full.faults], [true, []]);
  const { kills: __, ...short } = await turned(undefined, async (kestrel) => {
    await kestrel.on.taker('room', -1);
    await kestrel.t3('says', 'one', 'goes on', 'The pilot goes on.');
    await kestrel.on.taker('start');
    await kestrel.minutes(2);
    assert.ok(kestrel.on.takers.copies().some(({ kept }) => kept > 0));
    await kestrel.on.taker('room', 1_000_000);
  });
  assert.deepEqual([short.held.filter(({ id }) => id !== 'messages/goes on'), short.held.length, short.files, short.waits, short.faults], [whole.held, whole.held.length + 1, 1, 0, []]);
});

test('a laptop with an archive of its own that was updated brings everything to the one that it joins, also when it was killed before its first round, and sends its own nothing again', async () => {
  for (const [how, isLost, starts] of [['joined before the new release ran', false, false], ['killed before its first round', false, true], ['its note was lost', true, false]] as const) {
    const { world, harbor, kestrel } = await open({ ...LAPTOPS, computers: { ...LAPTOPS.computers, kestrel: { keys: ['kestrel'], cards, keeps: true } } });
    await kestrel.t3('thread', 'one', 'returns', 'The pilot');
    await kestrel.t3('says', 'one', 'asks', 'When does the pilot start?');
    await kestrel.on.taker('start');
    await world.pass(4 * MINUTE);
    await kestrel.on.taker('kill');
    await kestrel.on.taker('olderNote', isLost);
    if (starts) {
      await kestrel.on.taker('kill', 5);
      await kestrel.on.taker('start');
      await world.pass(MINUTE);
      assert.equal(kestrel.on.takers.lives(), false);
    }
    await kestrel.join();
    await world.pass(MINUTE);
    await kestrel.t3('says', 'one', 'goes on', 'The pilot goes on.');
    await world.pass(4 * MINUTE);
    assert.deepEqual([ids(harbor.held('Halden')), kestrel.on.takers.note().waits, kestrel.on.takers.faults], [['messages/asks', 'messages/goes on'], 0, []], how);
  }
  const { world, kestrel } = await open({ ...LAPTOPS, computers: { ...LAPTOPS.computers, kestrel: { keys: ['kestrel'], cards, keeps: true } } });
  await kestrel.t3('thread', 'one', 'returns', 'The pilot');
  await kestrel.t3('says', 'one', 'asks', 'When does the pilot start?');
  await kestrel.on.taker('start');
  await world.pass(4 * MINUTE);
  await kestrel.on.taker('kill');
  await kestrel.on.taker('olderNote');
  const sent = () => kestrel.on.takers.sent.flatMap((one) => one === 'beat' ? [] : one).length;
  const before = sent();
  await kestrel.on.taker('start');
  await world.pass(4 * MINUTE);
  assert.deepEqual([before > 0, sent(), typeof kestrel.on.takers.note().upTo.Halden], [true, before, 'string']);
});

test('of what a laptop had partly let go and nobody has any more the rest goes to the archive that it joins, and the note says what is missing', async () => {
  const { world, harbor, kestrel } = await open({ ...LAPTOPS, computers: { ...LAPTOPS.computers, kestrel: { keys: ['kestrel'], cards, keeps: true } } });
  const line = (id: string, content: string) => `${JSON.stringify({ type: 'user', uuid: id, timestamp: '2026-12-15T08:00:00.000Z', cwd: '/work/returns', message: { role: 'user', content } })}\n`;
  await kestrel.on.taker('writes', 'returns/before.jsonl', line('early', 'Before T3 there was a pilot too.'));
  await kestrel.t3('thread', 'one', 'returns', 'The pilot');
  await kestrel.t3('says', 'one', 'asks', 'When does the pilot start?');
  await kestrel.on.taker('start');
  await world.pass(4 * MINUTE);
  await kestrel.on.taker('room', -1);
  await world.pass(MINUTE);
  await kestrel.t3('says', 'one', 'goes on', 'The pilot goes on.');
  await world.pass(MINUTE);
  await kestrel.on.taker('room', 1_000_000);
  const partly = kestrel.on.takers.copies().filter(({ kept }) => kept > 0);
  assert.ok(partly.length > 0);
  // The own archive is away by now, so these words stand here alone.
  await kestrel.on.taker('unplugs', true);
  await kestrel.t3('says', 'one', 'last', 'The pilot ends in spring.');
  await world.pass(2 * MINUTE);
  await kestrel.t3('deletes', 'one');
  await kestrel.on.taker('removes', 'returns/before.jsonl');
  await kestrel.on.taker('unplugs', false);
  await kestrel.join();
  await world.pass(5 * MINUTE);
  const { waits, trouble } = kestrel.on.takers.note();
  const held = ids(harbor.held('Halden'));
  assert.ok(held.includes('messages/last'), held.join());
  assert.deepEqual([waits, trouble.unread > 0, held.includes('messages/asks'), kestrel.on.takers.faults], [0, true, false, []]);
});
