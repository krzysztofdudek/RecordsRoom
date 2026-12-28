import assert from 'node:assert/strict';
import test from 'node:test';
import { deathsAt } from '../../sim/taker.ts';
import { openWorld } from '../../sim/world.ts';
import { PROJECTS, THREADS } from '../../sim/worlds/threads.ts';

const MINUTE = 60;
/** Kestrel, whose taker has run for a minute. Each word is said in a turn of its own, and time passes behind each of these. */
async function open(projects = PROJECTS) {
  const world = await openWorld(THREADS);
  const kestrel = world.on('kestrel');
  const { taker, takers } = kestrel;
  const t3 = async (...what: unknown[]) => {
    await (taker as (does: 't3', ...given: unknown[]) => Promise<void>)('t3', ...what);
    await world.pass(1);
  };
  for (const project of projects) await t3('project', ...project);
  await taker('start');
  await world.pass(MINUTE);
  const says = (id: string, run: string, more: object = {}, text = 'Count the ramps.') => t3('says', 'one', id, text, { run, ...more });
  const goes = (project: string) => t3('moves', 'one', project);
  const held = () => ['Halden', 'Studio'].map((area) => [...new Set(kestrel.held(area).flatMap(({ id }) => id.startsWith('messages/') ? [id.slice(9)] : []))].toSorted());
  const waits = () => (takers.note().trouble.moved ?? []).length;
  /** What happens while nobody can read T3, and what the taker makes of it. */
  const unseen = async (does: () => Promise<unknown>) => {
    await t3('not', 'busy');
    await does();
    await t3('not');
    await world.pass(2 * MINUTE);
  };
  /** The next look reads rows once, and then somebody holds T3. */
  const breaksOff = async (begins: () => Promise<unknown> = () => world.pass(MINUTE)) => {
    await taker('slow', true);
    await begins();
    await taker('goesOn');
    await t3('not', 'busy');
    await taker('slow', false);
    await taker('goesOn');
    await t3('not');
  };
  /** The rows of a table of T3 in Halden, and those in Studio. */
  const rows = (table: string) => ['Halden', 'Studio'].map((area) => [...new Set(kestrel.held(area).flatMap(({ id }) => id.startsWith(`${table}/`) ? [id.slice(table.length + 1)] : []))].toSorted());
  return { world, kestrel, taker, takers, t3, says, goes, held, waits, unseen, breaksOff, rows };
}

test('a clock that is set back before a move that no look saw brings no word into the other area', async () => {
  const { world, kestrel, t3, says, goes, held } = await open();
  await t3('not', 'busy');
  await t3('thread', 'one', 'studio');
  await says('a', 'run-1');
  await kestrel.set('2026-12-15T08:00:00.000Z');
  await goes('returns');
  await says('b', 'run-2');
  await t3('not');
  await world.pass(2 * MINUTE);
  assert.ok(!held()[0]!.includes('a'));
});

test('a clock that is set back behind a move that no look saw brings no word into the other area', async () => {
  const { world, kestrel, t3, says, goes, held } = await open();
  await t3('not', 'busy');
  await t3('thread', 'one', 'returns');
  await says('a', 'run-1');
  await goes('studio');
  await kestrel.set('2026-12-15T08:00:00.000Z');
  await says('b', 'run-2');
  await t3('not');
  await world.pass(2 * MINUTE);
  assert.ok(!held()[0]!.includes('b'));
});

test('an unfinished word between two moves that no look saw waits also when it is finished', async () => {
  const { world, t3, says, goes, held, waits } = await open();
  await t3('not', 'busy');
  await t3('thread', 'one', 'returns');
  await says('a', 'run-1');
  await goes('studio');
  await says('b', 'run-2', { streaming: true });
  await goes('returns');
  await says('c', 'run-3');
  await t3('not');
  await world.pass(2 * MINUTE);
  await says('b', 'run-2', {}, 'Count the ramps again.');
  await world.pass(2 * MINUTE);
  assert.deepEqual([held(), waits()], [[['a', 'c'], []], 1]);
});

test('a thread that was moved before the first look stands in both areas, each word where it was said, and new words follow it also when the taker is set up anew', async () => {
  const { world, kestrel, taker, t3, says, goes, held, waits, unseen } = await open();
  await unseen(async () => {
    await t3('thread', 'one', 'returns');
    await says('a', 'run-1');
    await t3('entry', 'one', 'call', 'command_execution', { run: null, input: 'ls', startedAt: '2026-12-15T08:31:01.000Z' });
    await goes('studio');
    await says('b', 'run-2');
  });
  assert.deepEqual([held(), waits(), kestrel.held('Halden').some(({ id }) => id === 'turn_items/call')], [[['a'], ['b']], 0, true]);
  await kestrel.card('Studio.json', { ...THREADS.computers.kestrel!.cards['Studio.json'] as object, recognise: { folders: ['/work/easels'] } });
  await kestrel.card('Halden.json', { ...THREADS.computers.kestrel!.cards['Halden.json'] as object, recognise: { folders: ['/work/audit'] } });
  await says('c', 'run-3');
  await world.pass(2 * MINUTE);
  assert.deepEqual(held(), [['a'], ['b', 'c']]);
  await taker('kill');
  await taker('start');
  await says('d', 'run-4');
  await world.pass(2 * MINUTE);
  assert.deepEqual([held(), waits()], [[['a'], ['b', 'c', 'd']], 0]);
});

test('of three moves that no look saw the words before the first and after the last stand where they were said, and those between wait', async () => {
  const { world, taker, takers, t3, says, goes, held, unseen } = await open();
  await unseen(async () => {
    await t3('thread', 'one', 'returns');
    await says('a', 'run-1');
    await goes('studio');
    await says('b', 'run-2');
    await goes('returns');
    await says('c', 'run-3');
    await goes('studio');
    await says('d', 'run-4');
  });
  const told = [{ conversation: 'one', from: '/work/returns', to: '/work/studio', since: '2026-12-15T08:31:06.000Z', until: '2026-12-15T08:31:10.000Z' }];
  assert.deepEqual([held(), takers.note().trouble.moved], [[['a'], ['d']], told]);
  // Once more, and the state names the time from the first gap to the last one.
  await unseen(async () => {
    await goes('audit');
    await goes('studio');
  });
  await taker('kill');
  await taker('start');
  await world.pass(MINUTE);
  assert.deepEqual([held(), takers.note().trouble.moved], [[['a'], ['d']], told]);
});

test('there and back between two looks: what was said there waits, and the state names the thread', async () => {
  const { world, takers, t3, says, goes, held, unseen } = await open();
  await t3('thread', 'one', 'returns');
  await says('a', 'run-1');
  await world.pass(MINUTE);
  await unseen(async () => {
    await says('b', 'run-2');
    await goes('studio');
    await says('c', 'run-3');
    await goes('returns');
    await says('d', 'run-4');
  });
  assert.deepEqual(held(), [['a', 'b', 'd'], []]);
  const [{ since, until, ...told }] = takers.note().trouble.moved;
  assert.deepEqual([told, Date.parse(until) - Date.parse(since)], [{ conversation: 'one', from: '/work/returns', to: '/work/returns' }, 2000]);
  // A folder that changes later settles nothing of it, and the state still names the time from the first change on.
  await unseen(async () => {
    await goes('returns');
    await says('e', 'run-5', { at: '2026-12-15T08:34:13.000Z' });
  });
  assert.deepEqual([held(), takers.note().trouble.moved], [[['a', 'b', 'd'], []], [{ ...told, since, until: '2026-12-15T08:34:13.000Z' }]]);
});

test('nothing waits when every project of T3 belongs to the same area, and one that belongs to none is another', async () => {
  for (const [projects, all] of [[PROJECTS.slice(0, 2), 0], [[...PROJECTS.slice(0, 2), ['private', '/private/diary', 'Diary'] as [string, string, string]], 1]] as const) {
    const { t3, says, goes, held, waits, unseen } = await open([...projects]);
    await unseen(async () => {
      await t3('thread', 'one', 'returns');
      await goes('audit');
      await says('b', 'run-2');
      await goes('returns');
      await says('c', 'run-3');
    });
    assert.deepEqual([held()[0], waits()], [all ? ['c'] : ['b', 'c'], all]);
  }
});

test('nothing waits in three projects of the same area, also when nothing was said in the first', async () => {
  const { t3, says, goes, held, waits, unseen } = await open([...PROJECTS.slice(0, 2), ['cellar', '/work/audit/cellar', 'Cellar']]);
  await unseen(async () => {
    await t3('thread', 'one', 'returns');
    await goes('audit');
    await says('a', 'run-1');
    await goes('cellar');
  });
  assert.deepEqual([held(), waits()], [[['a'], []], 0]);
});

test('another folder in the same project is no move, and neither is a new place for the lost folder of a project', async () => {
  const { t3, says, goes, held, waits, unseen } = await open();
  await unseen(async () => {
    await t3('thread', 'one', 'returns');
    await says('a', 'run-1');
    await goes('returns');
    await says('b', 'run-2');
    for (let n = 0; n < 2; n++) await t3('repairs', 'one');
    await says('c', 'run-3');
  });
  assert.deepEqual([held(), waits()], [[['a', 'b', 'c'], []], 0]);
});

test('a word said in the moment of a move waits, and those a moment before and after it do not', async () => {
  const { world, t3, says, goes, held, waits, unseen } = await open();
  await unseen(async () => {
    await t3('thread', 'one', 'returns');
    await goes('studio');
    const moment = Date.parse('2026-12-15T08:31:05.000Z');
    for (const [id, ms] of [['before', -1], ['same', 0], ['after', 1]] as const) await says(id, `run-${id}`, { at: new Date(moment + ms).toISOString() });
  });
  await world.pass(MINUTE);
  assert.deepEqual([held(), waits()], [[['before'], ['after']], 1]);
});

test('a taker that is set up anew when a thread was moved meanwhile puts each word where it was said', async () => {
  const { world, taker, t3, says, goes, held, waits } = await open();
  await t3('thread', 'one', 'returns');
  await says('a', 'run-1');
  await world.pass(MINUTE);
  await taker('kill');
  await taker('loses');
  await says('b', 'run-2');
  await goes('studio');
  await says('c', 'run-3');
  await taker('start');
  await world.pass(2 * MINUTE);
  assert.deepEqual([held(), waits()], [[['a', 'b'], ['c']], 0]);
});

test('the thread of a helper stays in the project that T3 names for it when the one that sent it out is moved', async () => {
  const { world, t3, says, goes, held } = await open();
  await t3('thread', 'one', 'returns');
  await t3('thread', 'two', 'returns', 'Count', { lineage: { parentThreadId: 'one', rootThreadId: 'one' } });
  await says('a', 'run-1');
  await world.pass(MINUTE);
  await goes('studio');
  await t3('says', 'two', 'h', 'Three ramps.', { run: 'run-2' });
  await says('b', 'run-3');
  await world.pass(2 * MINUTE);
  assert.deepEqual(held(), [['a', 'h'], ['b']]);
});

test('a taker that is set up anew after a thread went there and back does not ask about words that the store has', async () => {
  const { world, taker, t3, says, goes, held, waits } = await open();
  await t3('thread', 'one', 'returns');
  await says('a', 'run-1');
  await world.pass(MINUTE);
  await goes('studio');
  await says('b', 'run-2');
  await world.pass(MINUTE);
  await goes('returns');
  await says('c', 'run-3');
  await world.pass(MINUTE);
  await taker('kill');
  await taker('loses');
  await taker('start');
  await world.pass(120 * MINUTE);
  assert.deepEqual([held(), waits()], [[['a', 'c'], ['b']], 0]);
});

test('what is in doubt is asked of the store once, and again after a start, and goes when both areas are one', async () => {
  const { world, kestrel, taker, takers, t3, says, goes, held, waits, unseen } = await open(PROJECTS.slice(0, 3));
  await unseen(async () => {
    await t3('thread', 'one', 'returns');
    await says('a', 'run-1');
    await goes('studio');
    await says('b', 'run-2');
    await goes('returns');
    await says('c', 'run-3');
  });
  const { waits: bytes } = takers.note();
  assert.deepEqual([held(), waits(), bytes > 0], [[['a', 'c'], []], 1, true]);
  await world.pass(120 * MINUTE);
  await taker('kill');
  await taker('start');
  await world.pass(2 * MINUTE);
  assert.deepEqual([held(), waits(), takers.note().waits], [[['a', 'c'], []], 1, bytes]);
  await kestrel.card('Studio.json', { ...THREADS.computers.kestrel!.cards['Studio.json'] as object, recognise: { folders: ['/work/easels'] } });
  await kestrel.card('Halden.json', { ...THREADS.computers.kestrel!.cards['Halden.json'] as object, recognise: { folders: PROJECTS.map(([, folder]) => folder) } });
  await world.pass(3 * MINUTE);
  assert.deepEqual([held(), waits(), takers.note().waits], [[['a', 'b', 'c'], []], 0, 0]);
});

test('a newer text of a word in doubt that the store has goes where the word stands, and without the name of the other project', async () => {
  const { world, kestrel, taker, t3, says, goes, held, waits } = await open();
  await t3('thread', 'one', 'returns');
  await says('a', 'run-1');
  await world.pass(MINUTE);
  await goes('studio');
  await says('b', 'run-2');
  await world.pass(MINUTE);
  await goes('returns');
  await world.pass(MINUTE);
  await taker('kill');
  await taker('loses');
  await says('b', 'run-2', {}, 'Count the ramps again.');
  await taker('start');
  await world.pass(3 * MINUTE);
  const texts = kestrel.held('Studio').filter(({ id }) => id === 'messages/b');
  assert.deepEqual([held(), waits(), texts.map(({ project }) => project), texts.at(-1)!.text.includes('again')], [[['a'], ['b']], 0, ['Studio', undefined], true]);
});

test('the store keeps nothing of a word whose area nobody knows, and says nothing of where it stands when it has it', async () => {
  const { world, kestrel, t3, says, goes, held } = await open();
  await t3('thread', 'one', 'returns');
  await says('a', 'run-1');
  await world.pass(MINUTE);
  await goes('studio');
  await says('b', 'run-2');
  await world.pass(MINUTE);
  const before = [kestrel.held('Halden').length, kestrel.held('Studio').length];
  const known = kestrel.held('Halden').find(({ id }) => id === 'messages/a')!;
  const { source, place, id, version, text } = known;
  const thing = { area: 'Studio', source, place, id, version, text, moved: true, unsure: true } as const;
  const { said: heard } = await kestrel.send([thing, { ...thing, id: 'messages/new' }, { ...thing, place: 'nowhere' }]);
  assert.deepEqual(heard, { said: 'taken', things: [{ said: 'here', area: 'Studio' }, { said: 'unsure' }, { said: 'unsure' }] });
  assert.deepEqual([[kestrel.held('Halden').length, kestrel.held('Studio').length], held()], [before, [['a'], ['b']]]);
  // A new word that is not in doubt goes where the thread went last, when a card has given its folder to a third area since.
  const { said: next } = await kestrel.send([{ area: 'Garden', source, place, id: 'messages/next', version, text }]);
  assert.deepEqual([next, held()], [{ said: 'taken', things: [{ said: 'here', area: 'Studio' }] }, [['a'], ['b', 'next']]]);
});

test('a thread with a word in doubt is named only when the store does not have it, and not while the store is away', async () => {
  const { world, taker, t3, says, goes, held, waits, unseen } = await open();
  await taker('unplugs', true);
  await unseen(async () => {
    await t3('thread', 'one', 'returns');
    await goes('studio');
    await says('a', 'run-1');
    await goes('returns');
  });
  assert.deepEqual([held(), waits()], [[[], []], 0]);
  await taker('unplugs', false);
  await world.pass(2 * MINUTE);
  assert.deepEqual([held(), waits()], [[[], []], 1]);
});

test('a thread between two projects neither of which this computer may bring is named without a question to the store', async () => {
  const { t3, says, goes, held, waits, unseen } = await open([['private', '/private/diary', 'Diary'], ['garage', '/private/garage', 'Garage']]);
  await unseen(async () => {
    await t3('thread', 'one', 'private');
    await goes('garage');
    await says('a', 'run-1');
    await goes('private');
  });
  assert.deepEqual([held(), waits()], [[[], []], 1]);
});

/** A thread that was seen in Studio with nothing in it, and since went back to Halden unseen. The taker has lost its folder. */
async function returned() {
  const all = await open();
  const { world, taker, t3, goes, held, unseen } = all;
  await unseen(async () => {
    await t3('thread', 'one', 'returns');
    await goes('studio');
  });
  await world.pass(MINUTE);
  // With the title that it had before, its row would not go into the other area at all.
  await t3('titles', 'one', 'Crates');
  await world.pass(MINUTE);
  assert.deepEqual([all.rows('threads')[1], held()], [['one/studio'], [[], []]]);
  await t3('not', 'busy');
  await goes('returns');
  await taker('kill');
  await taker('loses');
  return all;
}
/** Two of them are more than the taker reads at once. */
const LONG = 'Count the ramps. '.repeat(6000);

test('a taker that is set up anew leaves new words of a thread that came back where they were said, though the store has only the row of the thread in the other area', async () => {
  const { world, taker, t3, says, held, waits, rows } = await returned();
  await t3('turn', 'one', 'run-1', 'running');
  await says('a', 'run-1');
  await t3('entry', 'one', 'ls', 'command_execution', { run: 'run-1', input: 'ls', output: 'ramps' });
  await t3('turn', 'one', 'run-1', 'completed');
  await t3('not');
  await taker('start');
  await world.pass(3 * MINUTE);
  assert.deepEqual([held(), rows('runs'), rows('turn_items'), waits()], [[['a'], []], [['run-1'], []], [['ls'], []], 0]);
});

test('a taker that is set up anew leaves the words of a thread that came back where they were said, also when its first two looks are broken off', async () => {
  const { world, taker, t3, says, held, waits, breaksOff } = await returned();
  for (const id of ['a', 'b', 'c']) await says(id, `run-${id}`, {}, LONG);
  await t3('not');
  await breaksOff(() => taker('start'));
  await breaksOff();
  assert.equal(held().flat().length, 1);
  await world.pass(3 * MINUTE);
  assert.deepEqual([held(), waits()], [[['a', 'b', 'c'], []], 0]);
});

test('a look at a moved thread that is broken off counts as none, so the next one puts each word where it was said', async () => {
  const { world, t3, says, goes, held, waits, breaksOff } = await open();
  await t3('not', 'busy');
  await t3('thread', 'one', 'returns');
  for (const id of ['a', 'b']) await says(id, `run-${id}`, {}, LONG);
  await goes('studio');
  await says('c', 'run-c');
  await t3('not');
  await breaksOff();
  await world.pass(2 * MINUTE);
  assert.deepEqual([held(), waits()], [[['a', 'b'], ['c']], 0]);
});

test('a question box and its answers stand together when the clock is set back in the middle of a turn, and wait when they have no turn', async () => {
  const { world, kestrel, t3, goes, waits, rows } = await open();
  await t3('not', 'busy');
  await t3('thread', 'one', 'returns');
  await goes('studio');
  await t3('turn', 'one', 'run-1', 'running');
  await kestrel.set('2026-12-15T08:00:00.000Z');
  await t3('entry', 'one', 'entry', 'user_input_request', { requestId: 'box', questions: [] });
  await t3('box', 'one', 'box');
  await t3('turn', 'one', 'run-1', 'completed');
  await t3('not');
  await world.pass(2 * MINUTE);
  assert.deepEqual([rows('turn_items'), rows('runtime_requests'), waits()], [[[], ['entry']], [[], ['box']], 0]);
  await t3('box', 'one', 'alone', { run: null });
  await goes('returns');
  await world.pass(2 * MINUTE);
  assert.deepEqual([rows('runtime_requests'), waits()], [[[], ['box']], 1]);
});

/** The first looks at a thread that was moved three times, while the taker is killed at one of its steps. */
async function first(kill?: { at: number; how: 'before' | 'after' }) {
  const { world, taker, takers, t3, says, goes, held, waits } = await open();
  await taker('kill');
  await t3('thread', 'one', 'returns');
  for (const [id, project] of [['a', 'studio'], ['b', 'returns'], ['c', 'studio']] as const) {
    await says(id, `run-${id}`);
    await goes(project);
  }
  await says('d', 'run-d');
  if (!kill) takers.changes();
  if (kill) await taker('kill', kill.at, kill.how);
  await taker('start');
  await world.pass(MINUTE);
  const [steps, kills] = [takers.steps(), kill ? [] : [...takers.changes()]];
  if (!takers.lives()) await taker('start');
  await world.pass(MINUTE);
  return { steps, kills, held: held(), waits: waits(), faults: takers.faults };
}
test('killed at any step of its first looks at a moved thread the taker puts each word where it was said, and asks about the same', async () => {
  const { steps, kills, ...whole } = await first();
  assert.deepEqual(whole, { held: [['a'], ['d']], waits: 1, faults: [] });
  assert.ok(steps > 30 && kills.length > 15);
  for (const death of deathsAt(kills)) {
    const { steps: _, kills: __, ...one } = await first(death);
    assert.deepEqual({ ...death, ...one }, { ...death, ...whole });
  }
});

test('a computer that says it is in doubt hears nothing of what another one brought, and lays nothing beside it', async () => {
  const { world, kestrel, t3, says, held } = await open();
  await kestrel.card('Halden.json', { ...THREADS.computers.kestrel!.cards['Halden.json'] as object, agents_on: ['this computer'] });
  await t3('thread', 'one', 'returns');
  await says('a', 'run-1');
  await world.pass(3 * MINUTE);
  const { source, place, id, version, text } = kestrel.held('Halden').find((one) => one.id === 'messages/a')!;
  const before = kestrel.held('Halden').length;
  await kestrel.beat('mill');
  const thing = { source, place, id, version, text, moved: true, unsure: true } as const;
  for (const area of ['Studio', 'Halden']) {
    const { said } = await kestrel.send([{ ...thing, area }, { ...thing, area, version: '9', text: text.replace('ramps', 'lamps') }, { ...thing, area, id: 'messages/none' }, { ...thing, area, place: 'nowhere' }], 'mill');
    assert.deepEqual(said, { said: 'taken', things: Array(4).fill({ said: 'unsure' }) });
  }
  const { said } = await kestrel.send([{ area: 'Studio', source, place, id, version, text, unsure: true }]);
  assert.deepEqual([said, kestrel.held('Halden').length, held()], [{ said: 'taken', things: [{ said: 'here', area: 'Halden' }] }, before, [['a'], []]]);
});

test('a computer hears of no row that another one brought, and lays nothing beside it that a newer text would follow', async () => {
  const { world, kestrel, t3, says, goes, held } = await open();
  await kestrel.card('Halden.json', { ...THREADS.computers.kestrel!.cards['Halden.json'] as object, agents_on: ['this computer'] });
  await t3('thread', 'one', 'studio');
  await says('a', 'run-1');
  await world.pass(3 * MINUTE);
  await goes('returns');
  await says('b', 'run-2');
  await world.pass(2 * MINUTE);
  assert.deepEqual(held(), [['b'], ['a']]);
  const { source, place, id, version, text } = kestrel.held('Halden').find((one) => one.id === 'messages/b')!;
  await kestrel.beat('mill');
  const { said } = await kestrel.send([{ area: 'Studio', source, place, id, version, text }, { area: 'Studio', source, place, id: 'messages/none', version, text }], 'mill');
  assert.deepEqual(said, { said: 'taken', things: Array(2).fill({ said: 'here', area: 'Studio' }) });
  await says('b', 'run-2', {}, 'Count the lamps.');
  await world.pass(2 * MINUTE);
  assert.deepEqual(['Halden', 'Studio'].map((area) => kestrel.held(area).filter((one) => one.id === 'messages/b' && one.text.includes('lamps')).length), [1, 0]);
});

test('a thread that is moved just before the taker is set up anew goes on in its new area, with its words, its commands and its turns', async () => {
  const { world, taker, t3, says, goes, held, waits, rows } = await open();
  const turn = async (name: string) => {
    await t3('turn', 'one', `run-${name}`, 'running');
    await says(name, `run-${name}`);
    await t3('entry', 'one', `ls-${name}`, 'command_execution', { run: `run-${name}`, input: 'ls', output: 'ramps' });
    await t3('turn', 'one', `run-${name}`, 'completed');
  };
  await t3('thread', 'one', 'studio');
  await turn('a');
  await world.pass(MINUTE);
  await turn('b');
  // What was begun before the move and is written to its end behind it.
  await says('late', 'run-b', { streaming: true });
  await goes('returns');
  await taker('kill');
  await taker('loses');
  await taker('start');
  await world.pass(60 * MINUTE);
  await turn('c');
  await says('late', 'run-b', {}, 'Count the ramps again.');
  await world.pass(2 * MINUTE);
  assert.deepEqual([held(), waits()], [[['c'], ['a', 'b', 'late']], 0]);
  assert.deepEqual([rows('turn_items'), rows('runs')], [[['ls-c'], ['ls-a', 'ls-b']], [['run-c'], ['run-a', 'run-b']]]);
});
