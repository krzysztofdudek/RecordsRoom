import assert from 'node:assert/strict';
import test from 'node:test';
import { shownBy } from '../../sim/computer.ts';
import { openWorld } from '../../sim/world.ts';
import { THREADS } from '../../sim/worlds/threads.ts';
import { entriesOf, entryAt, settleLines, waitsLines } from '../../src/both/answers/offers.ts';
import { askedFrom, waitsFrom, type Waits } from '../../src/both/line/offers.ts';

const MINUTE = 60;
const AT = 'harbor.example:7400';
const YES = 'the passphrase';
const HALDEN = { area: 1, name: 'Halden', kind: 'own', agents_on: ['kestrel'], read_by: ['kestrel'], recognise: { folders: ['/work/plans'] } };
const STUDIO = { area: 1, name: 'Studio', kind: 'client', agents_on: ['kestrel'], read_by: ['kestrel'], recognise: { folders: ['/ada/studio'] } };
const GARDEN = { area: 1, name: 'Garden', kind: 'client', agents_on: ['kestrel'], recognise: { folders: ['/ada/studio/tools'] } };
const WAITS = { claimed: { ...STUDIO, recognise: { folders: ['/ada/studio', '/ada/studio/tools'] } } };
const ASKS = 'Passphrase for harbor:';
const SURE = 'Type the passphrase again to say yes, or press Enter to leave it:';
type Cards = Record<string, unknown>;
type Opened = { code: number; shown: string[] };

/** A line of Claude Code, as it writes what somebody typed. */
const typed = (content: string, at: string, cwd?: string) => `${JSON.stringify({ type: 'user', uuid: content, timestamp: `${at}T10:00:00.000Z`, ...cwd === undefined ? {} : { cwd }, message: { role: 'user', content } })}\n`;

/** harbor keeps the archive with the cards that let kestrel bring for Studio, and somebody has chosen its passphrase. The taker of kestrel does not run yet. */
async function open(cards: Cards = { 'Halden.json': HALDEN, 'Studio.json': WAITS.claimed, 'Garden.json': GARDEN }, onHarbor: Cards = { 'Studio.json': STUDIO }, keeps = false) {
  const world = await openWorld({ ...THREADS, computers: { harbor: { keys: ['harbor'], cards: onHarbor, at: AT }, kestrel: { keys: ['kestrel'], cards, ...keeps ? { keeps } : {} } } });
  const [harbor, kestrel] = [world.on('harbor'), world.on('kestrel')];
  const does = kestrel.taker as unknown as (does: string, ...given: unknown[]) => Promise<void>;
  // A disk without an end has no number.
  await does('room', 1_000_000_000);
  await harbor.types("nobody's", 'computers', 'add', 'kestrel', shownBy('kestrel'));
  const joins = async () => { await kestrel.types("nobody's", 'join', 'harbor', AT, shownBy('harbor')); };
  if (!keeps) await joins();
  const left = await harbor.listens('kestrel');
  /** The person types `records open waiting` with this behind it, and then these lines. */
  const waiting = async (more = '', ...lines: string[]) => (await kestrel.opens(`open waiting${more && ` ${more}`}`, lines)).said as Opened;
  /** The person typed this and sees what they would say yes to, and before they type the passphrase for it, this happens. */
  const yesAfter = async (more: string, happens: () => Promise<unknown>) => {
    const yes = await kestrel.opens(`open waiting ${more}`, [YES, null]);
    await happens();
    await kestrel.typesNow(YES);
    return (yes.said as Opened).shown;
  };
  /** All that stands behind the question for the passphrase. */
  const list = async (more = '') => (await waiting(more, YES)).shown.slice(1);
  const check = async () => ((await kestrel.opens('check', [])).said as Opened).shown;
  const minutes = (n: number) => world.pass(n * MINUTE);
  const starts = async () => {
    await does('start');
    await minutes(3);
  };
  const held = (area = 'Studio') => harbor.held(area).map(({ text }) => String(text));
  return { harbor, kestrel, joins, does, t3: (...given: unknown[]) => does('t3', ...given), waiting, yesAfter, list, check, minutes, starts, held, left, note: () => kestrel.takers.note(), takers: kestrel.takers };
}
type Open = Awaited<ReturnType<typeof open>>;

/** What waits on kestrel in the design, and what somebody does there before the taker looks. */
async function asInTheDesign(before: (all: Open) => Promise<void> = async () => {}) {
  const all = await open();
  const { does, starts } = all;
  const runs: [name: string, words: string, day: string][] = [['run-5521', 'Rate this answer from 1 to 5.', '2026-12-14'], ['run-5520', 'Rate this answer from 1 to 5.', '2026-12-13'], ['till-test', 'Does the second receipt stay empty?', '2026-12-12'], ...Array.from({ length: 309 }, (_, n): [string, string, string] => [`run-${n}`, 'Rate this answer from 1 to 5.', n ? '2026-06-01' : '2026-03-03'])];
  for (const [name, words, day] of runs) {
    await does('goes', `/tmp/${name}`);
    await does('writes', `${name}/${name}.jsonl`, typed(words, day, `/tmp/${name}`));
  }
  await does('goes', '/ada/plans');
  await does('writes', 'plans/which.jsonl', typed('Which of the two drawings is the newer one?', '2026-11-02', '/ada/plans'));
  await does('writes', 'plans/set.jsonl', typed('Set the date of the audit week on all plans.', '2026-11-04', '/ada/plans'));
  await does('writes', 'plans/test.jsonl', typed('Test', '2026-11-09', '/ada/plans'));
  await does('writes', 'tools/lamps.jsonl', typed('Why does the lamp order come twice?', '2026-12-04', '/ada/studio/tools'));
  await does('writes', 'tools/count.jsonl', typed('Count the lamps once more.', '2026-12-04', '/ada/studio/tools').replace('T10:', 'T11:'));
  await does('writes', 'none/none.jsonl', typed('Which day is the fair?', '2026-10-12'));
  await before(all);
  await starts();
  return all;
}
const GONE = [
  '1   312 folders in /tmp, all gone · 312 conversations, 3 March to 14 December 2026',
  '      1.1   run-5521    Rate this answer from 1 to 5.',
  '      1.2   run-5520    Rate this answer from 1 to 5.',
  '      1.3   till-test   Does the second receipt stay empty?',
  '      and 309 more: records open waiting 1',
];

test('records open waiting lists what waits by its folders, with the first words of each, and what the person can type', async () => {
  const { list, takers } = await asInTheDesign();
  assert.deepEqual(await list(), [
    '318 conversations wait on kestrel, because nobody knows whose they are.',
    '',
    ...GONE,
    '2   ~/plans, gone · 3 conversations, 2 to 9 November 2026',
    '      2.1   Which of the two drawings is the newer one?',
    '      2.2   Set the date of the audit week on all plans.',
    '      2.3   Test',
    '3   ~/studio/tools, which the cards of Studio and Garden claim · 2 conversations, 4 December 2026',
    '      3.1   Why does the lamp order come twice?',
    '      3.2   Count the lamps once more.',
    '4   without a folder · 1 conversation, 12 October 2026',
    '      4.1   Which day is the fair?',
    '',
    'Give a folder to an area: records open waiting 2 Studio',
    'Leave something here for good: records open waiting 1 stay',
  ]);
  const all = await list('1');
  assert.deepEqual([all[0], all.length, all.slice(1, 4), all.slice(-3)], [GONE[0], 1 + 312 + 3, GONE.slice(1, 4).map((one) => one.replace(/^( +1\.\d)/, '$1  ')), ['', 'Give a folder to an area: records open waiting 1.1 Studio', 'Leave something here for good: records open waiting 1 stay']]);
  assert.deepEqual(await list('1.3'), ['1.3   /tmp/till-test, gone · 1 conversation, 12 December 2026', '      1.3.1   Does the second receipt stay empty?', '', 'Give a folder to an area: records open waiting 1.3 Studio', 'Leave something here for good: records open waiting 1.3 stay']);
  assert.deepEqual(takers.faults, []);
});

test('one folder goes to an area once the person has seen every conversation in it, and what is said there later goes along', async () => {
  const { t3, waiting, list, check, held, minutes, takers, left } = await asInTheDesign();
  const GIVES = [
    ASKS,
    'These 3 conversations from ~/plans go to Studio, and all agents of Studio can find them then:',
    '  2 November    Claude Code   Which of the two drawings is the newer one?',
    '  4 November    Claude Code   Set the date of the audit week on all plans.',
    '  9 November    Claude Code   Test',
    SURE,
    ASKS,
  ];
  // Without the yes nothing goes.
  assert.deepEqual(await waiting('2 Studio', YES, ''), { code: 0, shown: GIVES });
  await minutes(3);
  assert.deepEqual([held(), left.some((one) => /drawings|ada.plans/.test(one))], [[], false]);
  assert.deepEqual(await waiting('2 Studio', YES, 'something else', YES), { code: 0, shown: [...GIVES, 'That is not the passphrase.', ASKS, 'Noted. They come in within a few minutes.'] });
  await t3('project', 'plans', '/ada/plans', 'Plans');
  await t3('thread', 'four', 'plans', 'The oldest');
  await t3('session', 'four', 'its', 'its', 'copilot');
  await t3('says', 'four', 'ours', 'Which drawing is the oldest?');
  await minutes(3);
  const has = (words: string) => held().filter((one) => one.includes(words)).length;
  assert.deepEqual(['newer one', 'audit week', '"Test"', 'oldest'].map(has), [1, 1, 1, 0]);
  // A new one in the same place waits for a word of its own.
  assert.equal((await check())[0], 'Waits for a person. 316 conversations stay on kestrel, because nobody knows whose they are.');
  assert.deepEqual((await list()).filter((one) => /plans|oldest/.test(one)), ['3   ~/plans, gone · 1 conversation, 15 December 2026', '      3.1   Which drawing is the oldest?']);
  assert.deepEqual(await waiting('3.1 Studio', YES, YES), { code: 0, shown: [ASKS, 'This conversation from ~/plans goes to Studio, and all agents of Studio can find it then:', '  15 December   Copilot   Which drawing is the oldest?', SURE, ASKS, 'Noted. It comes in within a few minutes.'] });
  await t3('says', 'four', 'more', 'And which one is lost?');
  await minutes(3);
  assert.deepEqual([has('drawing is the oldest'), has('one is lost'), (await list()).some((one) => one.includes('plans')), takers.faults], [1, 1, false, []]);
});

test('what the person leaves here stays for good: harbor gets nothing of it, nobody is asked any more, and it can be answered again', async () => {
  const { does, harbor, waiting, list, check, held, minutes, takers, left, note } = await asInTheDesign();
  const before = note().waits;
  assert.deepEqual(await waiting('1 stay', YES, YES), { code: 0, shown: [
    ASKS,
    'These 312 conversations from /tmp stay on kestrel for good. harbor never gets them, and no agent finds them.',
    'Nothing is deleted. You can still give one of these folders to an area later.',
    SURE,
    ASKS,
    'Noted. Nobody is asked about them any more.',
  ] });
  await minutes(3);
  assert.deepEqual([held(), left.some((one) => /receipt|run-|till/.test(one)), note().waits < before], [[], false, true]);
  assert.equal((await check())[0], 'Waits for a person. 6 conversations stay on kestrel, because nobody knows whose they are.');
  const state = ((await harbor.opens('open state', [YES])).said as Opened).shown;
  assert.deepEqual(state.slice(state.indexOf('STAYS THERE'), -3).map((one) => one.trimEnd()), [
    'STAYS THERE',
    '  kestrel     2 conversations   two cards claim their folder',
    '              3 conversations   their folders are gone, so nobody can tell whose they are',
    '              1 conversation    without a folder, so nobody knows whose it is',
    '            312 conversations   for good, by your word',
    '  Which folders these are, kestrel says itself. Type there: records open waiting',
  ]);
  // The taker knows it after a new start too, and the folder stands at the end of the list.
  await does('kill');
  await does('start');
  await minutes(3);
  assert.deepEqual((await list()).filter((one) => /^\d/.test(one)), [
    '6 conversations wait on kestrel, because nobody knows whose they are.',
    '1   ~/plans, gone · 3 conversations, 2 to 9 November 2026',
    '2   ~/studio/tools, which the cards of Studio and Garden claim · 2 conversations, 4 December 2026',
    '3   without a folder · 1 conversation, 12 October 2026',
    '4   312 folders in /tmp, all gone · 312 conversations, 3 March to 14 December 2026 · left here on 15 December 2026',
  ]);
  assert.equal((await waiting('4.3 Studio', YES, YES)).shown.at(-1), 'Noted. It comes in within a few minutes.');
  await minutes(2);
  assert.deepEqual([held().map((one) => one.includes('receipt')), (await list()).find((one) => one.includes('/tmp'))], [[true], '4   311 folders in /tmp, all gone · 311 conversations, 3 March to 14 December 2026 · left here on 15 December 2026']);
  // One answer for each of the rest, and nothing waits.
  assert.deepEqual((await waiting('3 stay', YES, YES)).shown.slice(1, 3), ['This conversation without a folder stays on kestrel for good. harbor never gets it, and no agent finds it.', 'Nothing is deleted. You can still give it to an area later.']);
  assert.deepEqual((await waiting('2 stay', YES, YES)).shown.slice(1, 3), ['These 2 conversations from ~/studio/tools stay on kestrel for good. harbor never gets them, and no agent finds them.', 'Nothing is deleted. You can still give this folder to an area later.']);
  assert.equal((await waiting('1.3 stay', YES, YES)).shown.at(-1), 'Noted. Nobody is asked about it any more.');
  await waiting('1 stay', YES, YES);
  await minutes(2);
  const end = await list();
  assert.deepEqual([end[0], end.filter((one) => /^\d/.test(one)).length, end.at(-1), (await check())[0]?.split(' ')[0]], ['Nothing on kestrel waits for a word of yours.', 4, 'Give a folder to an area: records open waiting 1 Studio', 'Works.']);
  assert.deepEqual(takers.faults, []);
});

test('no word lets several folders into an area at once, nor one into an area that harbor does not let kestrel bring for', async () => {
  const { does, waiting, minutes, held, takers } = await asInTheDesign(({ does }) => does('writes', 'none/other.jsonl', typed('Who brings the chairs?', '2026-10-13')));
  const one = async (more: string) => { const { code, shown } = await waiting(more, YES, YES); return [code, ...shown.slice(1)]; };
  assert.deepEqual(await one('1 Studio'), [1, "Nothing was noted. These are 312 folders, and a client's work may lie in one of them. Give one at a time, such as: records open waiting 1.3 Studio"]);
  assert.deepEqual(await one('4 Studio'), [1, "Nothing was noted. These are 2 conversations without a folder, and a client's work may lie in one of them. Give one at a time, such as: records open waiting 4.2 Studio"]);
  assert.deepEqual(await one('2 Halden'), [1, 'harbor does not let kestrel bring for Halden, so nothing was noted.']);
  assert.deepEqual(await one('9 Studio'), [1, 'Nothing in the list has the number 9. Look once more: records open waiting']);
  assert.deepEqual(await one('2.7'), [1, 'Nothing in the list has the number 2.7. Look once more: records open waiting']);
  // The taker refuses the same by itself, whoever asks at its socket.
  const taker = takers.answers()!;
  const { waits } = await taker.whatWaits() as { waits: { id: string; folder?: string }[] };
  const idsIn = (folder?: string) => waits.filter((its) => its.folder === folder).map(({ id }) => id);
  assert.deepEqual([
    await taker.settle({ ids: [...idsIn('/tmp/run-1'), ...idsIn('/tmp/run-2')], area: 'Studio' }), await taker.settle({ ids: idsIn(), area: 'Studio' }), await taker.settle({ ids: idsIn('~/plans'), area: 'Halden' }),
    await taker.settle({ ids: [...idsIn('~/plans'), '["another"]'] }), await taker.settle({ ids: [] }),
  ], ['many folders', 'many folders', 'not let', 'not shown', 'not shown']);
  await does('kill');
  await does('start');
  assert.equal(await takers.answers()!.settle({ ids: idsIn('~/plans'), area: 'Studio' }), 'not shown');
  await minutes(3);
  assert.deepEqual(held(), []);
  // One alone may go, also when it has no folder.
  assert.equal((await waiting('4.2 Studio', YES, YES)).shown[1], 'This conversation without a folder goes to Studio, and all agents of Studio can find it then:');
  await minutes(2);
  assert.deepEqual([held().map((its) => its.includes('chairs')), takers.faults], [[true], []]);
});

test('only the person hears what waits: no agent, no script, and nobody without the passphrase', async () => {
  const { kestrel, does, waiting, starts, takers, minutes } = await open();
  await does('writes', 'plans/which.jsonl', typed('Which of the two drawings is the newer one?', '2026-11-02', '/ada/plans'));
  assert.deepEqual(await waiting('', YES), { code: 1, shown: [ASKS, 'Broken. Records Room on kestrel does not answer.', 'The words wait in T3, unless you delete a thread there. Pictures and long results of this time may be lost.', 'Type here: sh ~/.oma/records-room/program/current/install', 'It starts Records Room again, or says why that does not start. If it does not help, start kestrel anew.'] });
  await does('start');
  assert.deepEqual(await waiting('', YES), { code: 1, shown: [ASKS, 'Records Room has just started here. Ask the same again in a minute.'] });
  await minutes(3);
  assert.equal((await waiting('', YES)).code, 0);
  const isHidden = (one: Opened) => one.shown.every((its) => !/drawings|plans/.test(its));
  for (const who of ['an agent', { conversations: [{ source: 't3', place: 'one' }] }] as const) {
    const got = (await kestrel.opens('open waiting', [YES], { who: who as 'an agent' })).said as Opened;
    assert.deepEqual([got.code, got.shown.length, isHidden(got)], [4, 1, true]);
  }
  assert.deepEqual((await kestrel.types("nobody's", 'open', 'waiting')).said, { code: 4, text: 'A passphrase is typed in a terminal, and this is none. Open one of your own, and type: records open waiting' });
  const wrong = await waiting('', 'a', 'b', 'c', 'd', 'e', YES);
  assert.deepEqual([wrong.code, wrong.shown.slice(0, 3), wrong.shown.at(-1)?.replace(/\d\d:\d\d/, ''), isHidden(wrong)], [1, [ASKS, 'That is not the passphrase.', ASKS], 'Five wrong passphrases came from kestrel. It waits until .', true]);
  assert.deepEqual(await waiting('', ''), { code: 1, shown: [ASKS] });
  await starts();
  assert.deepEqual(takers.faults, []);
});

/** What becomes of a thread of Halden that names a file in a folder which is gone, by the word of the person. */
const FILES: [word: string, says: string[], files: (string | undefined)[]][] = [
  ['Halden', [
    'This conversation from ~/plans goes to Halden, and all agents of Halden can find it then:', '  2 November    Claude Code   Which of the two drawings is the newer one?',
    '1 conversation of Halden waits here, because it names a file from ~/plans. It goes to Halden with that file:', '  15 December   T3 Code   Count the ramps.', '      hall.png',
  ], [undefined]],
  ['Studio', [
    'This conversation from ~/plans goes to Studio, and all agents of Studio can find it then:', '  2 November    Claude Code   Which of the two drawings is the newer one?',
    '1 conversation of Halden waits here, because it names a file from ~/plans. It goes to Halden without that file, and the file cannot go there later:', '  15 December   T3 Code   Count the ramps.', '      hall.png',
  ], ['elsewhere']],
  ['stay', [
    'This conversation from ~/plans stays on kestrel for good. harbor never gets it, and no agent finds it.', 'Nothing is deleted. You can still give this folder to an area later.',
    '1 conversation of Halden waits here, because it names a file from ~/plans. It goes to Halden without that file, and the file cannot go there later:', '  15 December   T3 Code   Count the ramps.', '      hall.png',
  ], ['elsewhere']],
];
for (const [word, says, files] of FILES) test(`a row that waits for the sake of a file stands under the folder of that file, and by the word "${word}" it goes ${files[0] ? 'without it' : 'with it'}`, async () => {
  const { does, t3, harbor, waiting, list, check, starts, minutes, held, takers } = await open(undefined, { 'Halden.json': HALDEN, 'Studio.json': STUDIO });
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await t3('file', '/ada/plans/hall.png', '\x89PNG\r\n\x1a\n a plan');
  await t3('entry', 'one', 'looks', 'dynamic_tool', { toolName: 'view', input: {}, viewedImagePath: '/ada/plans/hall.png' });
  await does('goes', '/ada/plans');
  await does('writes', 'plans/which.jsonl', typed('Which of the two drawings is the newer one?', '2026-11-02', '/ada/plans') + typed('Then take that one.', '2026-11-04', '/ada/plans'));
  await starts();
  const row = () => harbor.held('Halden').find(({ id }) => id === 'turn_items/looks')?.files as { not?: string }[] | undefined;
  assert.deepEqual([row(), (await list()).slice(2, 5)], [undefined, ['1   ~/plans, gone · 2 conversations, 2 November to 15 December 2026', '      1.1   Which of the two drawings is the newer one?', '      1.2   the file hall.png, named in Halden: Count the ramps.']]);
  const { shown } = await waiting(`1 ${word}`, YES, YES);
  assert.deepEqual(shown.slice(1, -2), [...says, SURE]);
  assert.equal(shown.at(-1), word === 'stay' ? 'Noted. Nobody is asked about them any more.' : 'Noted. They come in within a few minutes.');
  await minutes(3);
  assert.deepEqual([row()?.map(({ not }) => not), (await check())[0]?.split(' ')[0]], [files, 'Works.']);
  assert.deepEqual(['Halden', 'Studio'].filter((area) => held(area).some((one) => one.includes('newer one'))), word === 'stay' ? [] : [word]);
  assert.deepEqual(takers.faults, []);
});

test('an archive on this very computer is asked in the same way, and what went into an area there waits anew once the computer belongs to another one', async () => {
  const { does, joins, waiting, list, starts, minutes, takers } = await open(undefined, undefined, true);
  await does('goes', '/ada/plans');
  await does('goes', '/ada/sketches');
  await does('writes', 'plans/which.jsonl', typed('Which of the two drawings is the newer one?', '2026-11-02', '/ada/plans'));
  await does('writes', 'sketches/how.jsonl', typed('How wide is the quay?', '2026-11-03', '/ada/sketches'));
  await starts();
  assert.deepEqual((await waiting('1 stay', YES, YES)).shown, ['Passphrase for kestrel:', 'This conversation from ~/sketches stays on kestrel for good. The archive never gets it, and no agent finds it.', 'Nothing is deleted. You can still give this folder to an area later.', SURE, 'Passphrase for kestrel:', 'Noted. Nobody is asked about it any more.']);
  assert.equal((await waiting('1 Mill', YES, YES)).shown.at(-1), 'The archive does not let kestrel bring for Mill, so nothing was noted.');
  assert.equal((await waiting('1 Studio', YES, YES)).shown.at(-1), 'Noted. It comes in within a few minutes.');
  await minutes(3);
  assert.deepEqual((await list()).filter((one) => /^\d/.test(one)), ['1   ~/sketches, gone · 1 conversation, 3 November 2026 · left here on 15 December 2026']);
  await does('kill');
  await joins();
  await starts();
  assert.deepEqual((await list()).filter((one) => /^\d/.test(one)), ['1 conversation waits on kestrel, because nobody knows whose it is.', '1   ~/plans, gone · 1 conversation, 2 November 2026', '2   ~/sketches, gone · 1 conversation, 3 November 2026 · left here on 15 December 2026']);
  await does('kill');
  await starts();
  assert.deepEqual([(await list())[2], takers.faults], ['1   ~/plans, gone · 1 conversation, 2 November 2026', []]);
});

test('two files of one conversation that lie in two folders wait each for a word of their own', async () => {
  const { does, t3, harbor, waiting, list, starts, minutes, takers } = await open(undefined, { 'Halden.json': HALDEN, 'Studio.json': STUDIO });
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  for (const folder of ['drawings', 'plans']) {
    await t3('file', `/ada/${folder}/hall.png`, `\x89PNG\r\n\x1a\n ${folder}`);
    await t3('entry', 'one', folder, 'dynamic_tool', { toolName: 'view', input: {}, viewedImagePath: `/ada/${folder}/hall.png` });
    await does('goes', `/ada/${folder}`);
  }
  await starts();
  const waits = async () => (await list()).filter((one) => /^\d+ {3}/.test(one)).map((one) => one.replace(/^\d +| ·.*/g, ''));
  const isHere = () => ['drawings', 'plans'].map((folder) => harbor.held('Halden').some(({ id }) => id === `turn_items/${folder}`));
  assert.deepEqual([await waits(), isHere()], [['~/drawings, gone', '~/plans, gone'], [false, false]]);
  assert.equal((await waiting('1 stay', YES, YES)).code, 0);
  await minutes(3);
  assert.deepEqual([await waits(), isHere(), takers.faults], [['~/plans, gone'], [true, false], []]);
});

/** Two cards here: the person's own, which also names a repository, and one of a client. So nobody can tell whose a folder of that client was once it is gone. */
const OWN = { ...HALDEN, recognise: { folders: ['/work/plans'], repositories: ['git.halden.example/plans'] } };
const AT_CLIENTS = { 'Halden.json': OWN, 'Studio.json': STUDIO };
const ONLY_STUDIO = 'Nothing was noted. The card of the client Studio names this folder, so it goes to Studio or stays here.';

test("a folder that a client's card names says so once it is gone, and goes to that client or nowhere", async () => {
  const { does, waiting, list, starts, minutes, held, takers } = await open(AT_CLIENTS, AT_CLIENTS);
  await does('goes', '/ada/studio/easels');
  await does('goes', '/ada/plans');
  await does('writes', 'easels/how.jsonl', typed('How high is the easel?', '2026-11-03', '/ada/studio/easels'));
  await does('writes', 'plans/which.jsonl', typed('Which of the two drawings is the newer one?', '2026-11-02', '/ada/plans'));
  await starts();
  assert.deepEqual((await list()).slice(2), [
    '1   ~/studio/easels, gone, named on the card of the client Studio · 1 conversation, 3 November 2026', '      1.1   How high is the easel?',
    '2   ~/plans, gone · 1 conversation, 2 November 2026', '      2.1   Which of the two drawings is the newer one?', '',
    'Give a folder to an area: records open waiting 1 Studio', 'Leave something here for good: records open waiting 1 stay',
  ]);
  assert.deepEqual(await waiting('1 Halden', YES, YES), { code: 1, shown: [ASKS, ONLY_STUDIO] });
  // The taker refuses it by itself, whoever asks at its socket, and also what the person left there before.
  const taker = takers.answers()!;
  const idOf = async (words: string) => (await taker.whatWaits() as { waits: Waits[] }).waits.filter((one) => one.words.includes(words)).map(({ id }) => id);
  assert.equal(await taker.settle({ ids: await idOf('easel'), area: 'Halden' }), "a client's");
  assert.equal((await waiting('1 stay', YES, YES)).code, 0);
  assert.deepEqual([(await waiting('2 Halden', YES, YES)).shown[1], await taker.settle({ ids: await idOf('easel'), area: 'Halden' })], [ONLY_STUDIO, "a client's"]);
  await minutes(3);
  assert.deepEqual([held('Halden'), held()], [[], []]);
  assert.equal((await waiting('2 Studio', YES, YES)).code, 0);
  assert.equal((await waiting('1 Halden', YES, YES)).code, 0);
  await minutes(3);
  assert.deepEqual([held('Halden').map((one) => one.includes('drawings')), held().map((one) => one.includes('easel')), takers.faults], [[true], [true], []]);
});

test("a folder and a file to which a link in a client's folder leads go to that client or nowhere", async () => {
  const all = await open(AT_CLIENTS, AT_CLIENTS);
  const { does, t3, harbor, waiting, list, starts, minutes, held, takers } = all;
  await does('links', '/ada/studio/ext', '/stuff');
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await looksAt(all, 'looks', '/ada/studio/ext/hall.png');
  await does('writes', 'stuff/how.jsonl', typed('How high is the easel?', '2026-11-03', '/ada/studio/ext'));
  await starts();
  assert.deepEqual((await list()).slice(2, 5), ['1   ~/studio/ext, which a card may claim, named on the card of the client Studio · 2 conversations, 3 November to 15 December 2026', '      1.1   How high is the easel?', '      1.2   the file hall.png, named in Halden: Count the ramps.']);
  for (const number of ['1', '1.1', '1.2']) assert.deepEqual((await waiting(`${number} Halden`, YES, YES)).shown.slice(1), [ONLY_STUDIO]);
  const { waits } = await takers.answers()!.whatWaits() as { waits: Waits[] };
  for (const { id } of waits) assert.equal(await takers.answers()!.settle({ ids: [id], area: 'Halden' }), "a client's");
  assert.equal((await waiting('1 Studio', YES, YES)).code, 0);
  await minutes(3);
  assert.deepEqual([held().length, held('Halden').some((one) => one.includes('easel')), harbor.held('Halden').find(({ id }) => id === 'turn_items/looks')?.files, takers.faults], [1, false, [{ of: 'viewedImagePath', not: 'elsewhere' }], []]);
});

const CLAIMED = 'Nothing was noted. The cards of Halden and Garden claim this folder, so it goes to Halden or Garden, or stays here.';
test('a folder that two cards claim goes to one of their two areas or nowhere, also when a card names its repository', async () => {
  const at = { 'Halden.json': OWN, 'Studio.json': STUDIO, 'Garden.json': { ...GARDEN, recognise: { folders: ['/ada/plans'] } } };
  const { does, waiting, list, starts, minutes, held, takers } = await open(at, at);
  await does('repository', '/ada/plans', ['git@git.halden.example:plans.git']);
  await does('writes', 'plans/which.jsonl', typed('Which of the two drawings is the newer one?', '2026-11-02', '/ada/plans'));
  await starts();
  assert.deepEqual((await list()).slice(2), ['1   ~/plans, which the cards of Halden and Garden claim · 1 conversation, 2 November 2026', '      1.1   Which of the two drawings is the newer one?', '', 'Give a folder to an area: records open waiting 1 Halden', 'Leave something here for good: records open waiting 1 stay']);
  assert.deepEqual(await waiting('1 Studio', YES, YES), { code: 1, shown: [ASKS, CLAIMED] });
  const { waits } = await takers.answers()!.whatWaits() as { waits: Waits[] };
  assert.equal(await takers.answers()!.settle({ ids: waits.map(({ id }) => id), area: 'Studio' }), "a client's");
  assert.equal((await waiting('1 Garden', YES, YES)).code, 0);
  await minutes(3);
  assert.deepEqual([held('Garden').length, held('Halden'), held(), takers.faults], [1, [], [], []]);
});
test('of two cards that claim a folder only that is offered for which this computer may bring', async () => {
  const { waiting, list } = await asInTheDesign();
  assert.equal((await list('3')).at(-2), 'Give a folder to an area: records open waiting 3 Studio');
  assert.deepEqual((await waiting('3 Garden', YES, YES)).shown.slice(1), ['harbor does not let kestrel bring for Garden, so nothing was noted.']);
});
test('a file from a folder that two cards of the person claim goes to one of their two areas or nowhere', async () => {
  const cards = { 'Halden.json': { ...HALDEN, recognise: { folders: ['/work/plans', '/ada/plans'] } }, 'Garden.json': { ...GARDEN, kind: 'own', recognise: { folders: ['/ada/plans'] } }, 'Studio.json': STUDIO };
  const all = await open(cards, cards);
  const { t3, harbor, waiting, list, starts, minutes, takers } = all;
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await looksAt(all, 'looks', '/ada/plans/hall.png');
  await starts();
  assert.deepEqual((await list()).slice(2, 4), ['1   ~/plans, which the cards of Halden and Garden claim · 1 conversation, 15 December 2026', '      1.1   the file hall.png, named in Halden: Count the ramps.']);
  assert.deepEqual((await waiting('1 Studio', YES, YES)).shown.slice(1), [CLAIMED]);
  assert.equal((await waiting('1 Halden', YES, YES)).code, 0);
  await minutes(3);
  assert.deepEqual([harbor.held('Halden').find(({ id }) => id === 'turn_items/looks')?.files?.map((one) => 'not' in one), takers.faults], [[false], []]);
});

test("what the person left here stays out of other areas once a client's card names its repository", async () => {
  const { kestrel, does, waiting, list, starts, minutes, held, takers } = await open(AT_CLIENTS, AT_CLIENTS);
  await does('repository', '/ada/easels', ['git@git.studio.example:easels.git']);
  await does('writes', 'easels/how.jsonl', typed('How high is the easel?', '2026-11-03', '/ada/easels'));
  await starts();
  assert.equal((await waiting('1 stay', YES, YES)).code, 0);
  await kestrel.card('Studio.json', { ...STUDIO, recognise: { folders: ['/ada/studio'], repositories: ['git.studio.example/easels'] } });
  await minutes(3);
  assert.equal((await list())[2], '1   ~/easels, named on the card of the client Studio · 1 conversation, 3 November 2026 · left here on 15 December 2026');
  assert.equal((await waiting('1 Halden', YES, YES)).shown[1], ONLY_STUDIO);
  assert.equal((await waiting('1 Studio', YES, YES)).code, 0);
  await minutes(3);
  assert.deepEqual([held().length, held('Halden'), takers.faults], [1, [], []]);
});

test('what the cards say of a folder since the person saw it counts, and not what they said before', async () => {
  const { kestrel, does, yesAfter, list, starts, minutes, held, takers } = await open({ 'Halden.json': OWN, 'Garden.json': { ...GARDEN, recognise: { folders: ['/ada/garden'] } } }, AT_CLIENTS);
  await does('goes', '/ada/studio/easels');
  await does('writes', 'easels/how.jsonl', typed('How high is the easel?', '2026-11-03', '/ada/studio/easels'));
  await starts();
  const shown = await yesAfter('1 Halden', async () => {
    await kestrel.card('Studio.json', STUDIO);
    await kestrel.card('Garden.json', { ...GARDEN, recognise: { folders: ['/ada/studio'] } });
    await kestrel.card('Halden.json', HALDEN);
    await minutes(3);
  });
  assert.equal(shown.at(-1), 'What waits on kestrel has changed meanwhile, and nothing was noted. Look once more: records open waiting');
  await minutes(3);
  assert.deepEqual([held('Halden'), (await list())[2], takers.faults], [[], '1   ~/studio/easels, which the cards of Garden and Studio claim · 1 conversation, 3 November 2026', []]);
});

/** Shows a picture that lies at this path to the agent of a thread, as a tool of its own. */
const looksAt = async ({ t3 }: Pick<Open, 't3'>, id: string, path: string, text = id) => {
  await t3('file', path, `\x89PNG\r\n\x1a\n ${text}`);
  await t3('entry', 'one', id, 'dynamic_tool', { toolName: 'view', input: {}, viewedImagePath: path });
};

test('a yes holds for the files that the person was shown, each by its name, and one that is named later waits for its own', async () => {
  const all = await open(undefined, { 'Halden.json': HALDEN, 'Studio.json': STUDIO });
  const { does, t3, harbor, waiting, yesAfter, list, starts, minutes, takers } = all;
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  for (const [id, name] of [['p', 'p'], ['q', 'q'], ['twice', 'p']] as const) await looksAt(all, id, `/ada/plans/${name}.png`, name);
  await does('goes', '/ada/plans');
  await starts();
  assert.deepEqual((await list()).slice(0, 5), [
    '1 conversation waits on kestrel, because nobody knows whose it is.', '', '1   ~/plans, gone · 1 conversation, 15 December 2026',
    '      1.1   the file p.png, named in Halden: Count the ramps.', '      1.2   the file q.png, named in Halden: Count the ramps.',
  ]);
  assert.deepEqual(await yesAfter('1 Halden', async () => {
    await looksAt(all, 'r', '/ada/plans/r.png');
    await minutes(3);
  }), [
    ASKS, '1 conversation of Halden waits here, because it names 2 files from ~/plans. It goes to Halden with these files:',
    '  15 December   T3 Code   Count the ramps.', '      p.png', '      q.png', SURE, ASKS, 'Noted. It comes in within a few minutes.',
  ]);
  await minutes(3);
  const isHere = () => ['p', 'q', 'twice', 'r', 'again'].map((id) => harbor.held('Halden').some((one) => one.id === `turn_items/${id}`));
  assert.deepEqual([isHere(), (await list())[3]], [[true, true, true, false, false], '      1.1   the file r.png, named in Halden: Count the ramps.']);
  assert.deepEqual((await waiting('1 stay', YES, YES)).shown.slice(1, -2), ['1 conversation of Halden waits here, because it names a file from ~/plans. It goes to Halden without that file, and the file cannot go there later:', '  15 December   T3 Code   Count the ramps.', '      r.png', SURE]);
  // The picture at the same place may be another one by now.
  await looksAt(all, 'again', '/ada/plans/p.png', 'something else');
  await minutes(3);
  assert.deepEqual([isHere(), (await list())[3], takers.faults], [[true, true, true, true, false], '      1.1   the file p.png, named in Halden: Count the ramps.', []]);
});

test('a word that the disk has no room for is not noted, and nothing goes by it', async () => {
  const { does, waiting, list, starts, minutes, held, takers } = await open();
  await does('goes', '/ada/plans');
  await does('writes', 'plans/which.jsonl', typed('Which of the two drawings is the newer one?', '2026-11-02', '/ada/plans'));
  await starts();
  const before = await list();
  await does('full', true);
  assert.deepEqual([(await waiting('1 Studio', YES, YES)).shown.at(-1), await list()], ['Nothing was noted, because the disk of kestrel is full.', before]);
  await does('full', false);
  await minutes(2);
  assert.deepEqual([held(), takers.faults], [[], []]);
});

test('a folder that is gone with the one above it stands at the nearest one that is there', async () => {
  const { does, list, starts, takers } = await open();
  await does('goes', '/tmp/trials');
  for (const [n, folder] of ['trials/a', 'trials/b/c', 'trials/d', 'trials'].entries()) await does('writes', `run-${n}/run-${n}.jsonl`, typed(`Count ${n}.`, `2026-12-0${4 - n}`, `/tmp/${folder}`));
  await starts();
  assert.deepEqual([(await list()).slice(2, 7), takers.faults], [['1   4 folders in /tmp, all gone · 4 conversations, 1 to 4 December 2026', '      1.1   trials/a     Count 0.', '      1.2   trials/b/c   Count 1.', '      1.3   trials/d     Count 2.', '      and 1 more: records open waiting 1'], []]);
});

test('without T3 nothing waits where no conversation lies, and where one lies that nobody has read, nobody hears that nothing does', async () => {
  const { does, t3, list, starts, minutes, takers } = await open();
  await t3('not', 'missing');
  await starts();
  assert.deepEqual(await list(), ['Nothing on kestrel waits for a word of yours.']);
  await does('writes', 'run-1/run-1.jsonl', typed('Count the ramps.', '2026-12-04', '/tmp/trials'));
  await minutes(3);
  assert.deepEqual(await list(), ['Nothing that was read on kestrel so far waits for a word of yours, but not everything was read yet. Ask the same again later.']);
  await t3('not');
  await minutes(3);
  assert.deepEqual([(await list())[0], takers.faults], ['1 conversation waits on kestrel, because nobody knows whose it is.', []]);
});

test('an area for which only mails may come from here is offered to nobody', async () => {
  const mails = { area: 1, name: 'Garden', kind: 'own', agents_on: ['mill'], sources: [{ kind: 'mail', on: 'kestrel' }] };
  const { does, waiting, list, starts } = await open(undefined, { 'Garden.json': mails, 'Studio.json': STUDIO });
  await does('goes', '/ada/plans');
  await does('writes', 'plans/which.jsonl', typed('Which of the two drawings is the newer one?', '2026-11-02', '/ada/plans'));
  await starts();
  assert.deepEqual([(await list()).at(-2), (await waiting('1 Garden', YES, YES)).shown.at(-1)], ['Give a folder to an area: records open waiting 1 Studio', 'harbor does not let kestrel bring for Garden, so nothing was noted.']);
});

test('what cannot be read on the socket is no list and no word of the person', () => {
  const one = { id: 'a', conversation: 'a', program: 'T3 Code', words: 'Test' };
  const list = (...waits: unknown[]) => waitsFrom(JSON.stringify({ waits, into: ['Studio', 7], moved: 0 }));
  assert.deepEqual([list(one), list(one, { ...one, id: 7 }), waitsFrom('Not found'), waitsFrom('{"isNew":true}')], [{ waits: [one], into: ['Studio'], moved: 0 }, undefined, undefined, { isNew: true }]);
  assert.deepEqual(['["one",7]', '{"waits":true}', '{"settles":{"ids":["a"],"area":"Studio"}}', '{"settles":{"ids":["a"]}}', '{"settles":{"ids":["a"],"area":7}}', 'Not found'].map(askedFrom), [{ names: ['one'] }, { waits: true }, { settles: { ids: ['a'], area: 'Studio' } }, { settles: { ids: ['a'] } }, { settles: { ids: [] } }, { names: [] }]);
});

test('what went from one project to another is told and not settled, and nobody hears that nothing waits before all was read', async () => {
  const { t3, does, list, minutes, takers } = await open(undefined, { 'Halden.json': HALDEN, 'Studio.json': STUDIO });
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('project', 'easels', '/ada/studio', 'Easels');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'a', 'Count the ramps.');
  await does('start');
  await minutes(3);
  assert.deepEqual(await list(), ['Nothing on kestrel waits for a word of yours.']);
  await t3('not', 'busy');
  await minutes(1);
  assert.deepEqual(await list(), ['Nothing that was read on kestrel so far waits for a word of yours, but not everything was read yet. Ask the same again later.']);
  await t3('moves', 'one', 'easels');
  await t3('says', 'one', 'b', 'The easel is wet.');
  await minutes(1);
  await t3('moves', 'one', 'plans', 'thread.carried');
  await t3('moves', 'one', 'easels', 'thread.carried');
  await t3('says', 'one', 'c', 'The easel is dry.');
  await minutes(1);
  await t3('not');
  await minutes(2);
  assert.deepEqual([await list(), takers.faults], [['Nothing on kestrel waits for a word of yours.', '1 conversation went from one project to another, and nobody can settle that yet: records check'], []]);
});

test('the first words are those that nobody knows an agent wrote, and the program is the one in which the thread goes on', async () => {
  const { t3, does, waiting, list, starts, minutes, takers } = await open();
  await does('goes', '/ada/plans');
  await t3('project', 'plans', '/ada/plans', 'Plans');
  const agents = { role: 'user', createdBy: 'agent' };
  for (const [id, title] of [['one', 'The ramps'], ['two', 'The oak'], ['three', 'Nothing yet']] as const) await t3('thread', id, 'plans', title);
  await t3('says', 'one', 'a', 'Look at the ramps for me.', agents);
  await t3('says', 'one', 'b', '\u001b[31mCount\u001b[0m   the\n\nramps, '.padEnd(120, 'x'));
  await t3('says', 'two', 'c', 'Look at the oak for me.', agents);
  await starts();
  // The program begins only now, and stands in the copy far behind the words.
  await t3('session', 'one', 'its', 'its', 'codex');
  await minutes(2);
  const all = await list('1');
  assert.deepEqual(all.slice(1, 4).map((one) => one.replace(/^ +1\.\d +/, '')).toSorted(), [`${'[31mCount[0m the ramps, '.padEnd(72, 'x')}…`, 'an agent wrote: Look at the oak for me.', 'nothing that can be read']);
  assert.deepEqual((await waiting('1 Studio', YES)).shown.slice(2, 5).map((one) => one.slice(16, 24).trim()).toSorted(), ['Codex', 'T3 Code', 'T3 Code']);
  await does('kill');
  await does('spoils');
  await starts();
  assert.deepEqual([(await list()).filter((one) => /ramps|oak/.test(one)), takers.faults], [[], []]);
});

const waits = (folder: string | undefined, more: Partial<Waits> = {}): Waits => {
  const id = `${folder} ${JSON.stringify(more)}`;
  return { id, conversation: id, why: folder === undefined ? 'no-folder' : 'gone', program: 'Claude Code', words: 'Test', at: '2026-12-04T10:00:00.000Z', ...folder === undefined ? {} : { folder, place: folder.slice(0, folder.lastIndexOf('/')) || '/' }, ...more };
};
const listed = (all: Waits[], into = ['Studio'], number?: string) => {
  const entries = entriesOf(all);
  return waitsLines(entries, { into, moved: 0 }, { on: 'kestrel', zone: 'Europe/Berlin' }, number === undefined ? undefined : entryAt(entries, number));
};

test('more than three folders in one place stand together, whatever the reason, and three stand each by itself', () => {
  const [a, b, c, d] = ['~/a', '~/b', '~/c', '~/d'] as const;
  const heads = (all: Waits[]) => listed(all).filter((one) => /^\d+ {2}/.test(one)).map((one) => one.replace(/ · .*/, ''));
  assert.deepEqual(heads([a, b, c].map((one) => waits(one))), ['1   ~/a, gone', '2   ~/b, gone', '3   ~/c, gone']);
  assert.deepEqual(heads([a, b, c, d].map((one) => waits(one))), ['1   4 folders in ~, all gone']);
  assert.deepEqual((['claimed', 'unsure', 'no-area'] as const).map((why) => heads([a, b, c, d].map((one) => waits(one, { why })))), [['1   4 folders in ~, which two cards claim'], ['1   4 folders in ~, which a card may claim'], ['1   4 folders in ~, which no card names']]);
  assert.deepEqual((['claimed', 'unsure', 'no-area'] as const).map((why) => heads([waits(a, { why })])), [['1   ~/a, which two cards claim'], ['1   ~/a, which a card may claim'], ['1   ~/a, which no card names']]);
  // What is not alike says so at each, and a folder with more of them how many.
  const mixed = [waits(a, { why: 'claimed' }), waits(b), waits(c), waits('~/deep/er', { place: '~' }), waits(d, { why: undefined, left: '2026-12-10T10:00:00.000Z' }), waits(b, { words: 'Once more', at: '2026-12-05T10:00:00.000Z' })];
  assert.deepEqual(listed(mixed), [
    '5 conversations wait on kestrel, because nobody knows whose they are.', '',
    '1   4 folders in ~ · 5 conversations, 4 to 5 December 2026',
    '      1.1   b, gone, 2 conversations   Test', '      1.2   a, which two cards claim   Test', '      1.3   c, gone                    Test', '      and 1 more: records open waiting 1',
    '2   ~/d · 1 conversation, 4 December 2026 · left here on 10 December 2026', '      2.1   Test', '',
    'Give a folder to an area: records open waiting 2 Studio', 'Leave something here for good: records open waiting 1 stay',
  ]);
  assert.deepEqual(listed(mixed, [], '1.1'), ['1.1   ~/b, gone · 2 conversations, 4 to 5 December 2026', '      1.1.1   Test', '      1.1.2   Once more', '', 'Leave something here for good: records open waiting 1.1 stay']);
  assert.deepEqual(listed(mixed, ['The mill'], '1.1.2'), ['1.1.2   ~/b, gone · 1 conversation, 5 December 2026', '      Once more', '', "Give a conversation to an area: records open waiting 1.1.2 'The mill'", 'Leave something here for good: records open waiting 1.1.2 stay']);
  assert.equal(listed(mixed, [], '1.4')[0], '1.4   ~/deep/er, gone · 1 conversation, 4 December 2026');
});

test('each conversation is counted once, and the days say no more than they have to', () => {
  const twice = waits('~/a', { conversation: 'one', of: 'Halden', file: '~/a/hall.png' });
  assert.equal(listed([twice, { ...twice, folder: '~/b' }])[0], '1 conversation waits on kestrel, because nobody knows whose it is.');
  const days = (...all: (string | undefined)[]) => listed(all.map((day, n) => ({ ...waits('~/a', { words: `${n}` }), at: day === undefined ? undefined : `${day}T10:00:00.000Z` }) as Waits))[2]!.replace(/.* conversations?/, '');
  assert.deepEqual([days('2025-12-30', '2026-01-02'), days('2026-01-02', '2026-01-02'), days(undefined, '2026-01-02'), days(undefined)], [', 30 December 2025 to 2 January 2026', ', 2 January 2026', ', 2 January 2026', '']);
  assert.deepEqual(listed([waits(undefined)]).slice(-2), ['Give a conversation to an area: records open waiting 1 Studio', 'Leave something here for good: records open waiting 1 stay']);
  const said = (all: Waits[], area?: string) => settleLines(entriesOf(all)[0]!, area, '2026-12-15T08:30:00.000Z', { on: 'kestrel', store: 'harbor', zone: 'Europe/Berlin' });
  assert.deepEqual(said([waits('~/a', { at: '2025-12-30T10:00:00.000Z' }), waits('~/a')], 'Studio').slice(1, 3), ['  30 December 2025   Claude Code   Test', '  4 December         Claude Code   Test']);
  // Where only files wait nothing is said of a conversation that stays.
  assert.deepEqual(said([twice, { ...twice, conversation: 'two' }, { ...twice, file: '~/a/q.png' }]), ['2 conversations of Halden wait here, because they name 3 files from ~/a. They go to Halden without these files, and the files cannot go there later:', '  4 December    Claude Code   Test', '      hall.png', '      q.png', '  4 December    Claude Code   Test', '      hall.png', SURE]);
  assert.deepEqual(said([waits(undefined), waits(undefined, { words: 'Once more' })]), ['These 2 conversations without a folder stay on kestrel for good. harbor never gets them, and no agent finds them.', 'Nothing is deleted. You can still give one of them to an area later.', SURE]);
  assert.equal(said(['~/a', '~/b', '~/c', '~/d'].map((one) => waits(one)))[0], 'These 4 conversations from ~ stay on kestrel for good. harbor never gets them, and no agent finds them.');
});

const REST = { ...HALDEN, kind: 'own', takes_the_rest: true };
/** kestrel keeps one conversation of each kind that waits, of no card, of two, of a folder that is gone and without a folder, and one that the card of Studio names. */
async function unclaimed(cards: Cards) {
  const all = await open(cards, { 'Halden.json': HALDEN, 'Studio.json': STUDIO });
  const { does, starts } = all;
  await does('goes', '/ada/trials');
  for (const [id, folder] of Object.entries({ sketch: '/ada/sketches', tool: '/ada/studio/tools', trial: '/ada/trials', none: undefined, easel: '/ada/studio' })) await does('writes', `${id}/${id}.jsonl`, typed(`Count the ${id}.`, '2026-12-14', folder));
  await starts();
  return all;
}
const sorted = (all: string[]) => all.map((one) => /Count the (\w+)/.exec(one)?.[1]).toSorted();

test('a card that takes the rest gets what waited, within minutes, and records check says so no more, while an agent reads what it read before', async () => {
  const { kestrel, check, minutes, held, t3 } = await unclaimed({ 'Halden.json': HALDEN, 'Studio.json': WAITS.claimed, 'Garden.json': GARDEN });
  assert.match((await check())[0]!, /^Waits for a person\. 4 conversations stay/);
  await kestrel.card('Halden.json', REST);
  await minutes(5);
  assert.deepEqual([sorted(held('Halden')), sorted(held())], [['none', 'sketch', 'tool', 'trial'], ['easel']]);
  assert.match((await check()).join('\n'), /^Works\./);
  // A new thread in a folder that no card names has no area to read, as before.
  await t3('project', 'beds', '/ada/beds', 'Beds');
  await t3('thread', 'new', 'beds', 'The beds');
  const asked = await kestrel.types({ conversations: [{ source: 't3', place: 'new' }] }, 'before-you-ask', 'beds');
  assert.match(JSON.stringify(asked.said), /Nobody could look/);
});

test('of two cards that take the rest none counts, and records check says it in one line', async () => {
  const { check, held } = await unclaimed({ 'Halden.json': REST, 'Studio.json': { ...WAITS.claimed, kind: 'own', takes_the_rest: true }, 'Garden.json': GARDEN });
  const said = await check();
  assert.deepEqual([said.filter((one) => one.includes('takes_the_rest')), sorted(held('Halden'))], [['Waits for a person. Two or more cards here have takes_the_rest, so none of them counts. Leave it on one.'], []]);
  assert.match(said.join('\n'), /4 conversations stay on kestrel/);
});
