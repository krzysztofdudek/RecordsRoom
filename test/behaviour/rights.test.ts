import assert from 'node:assert/strict';
import test from 'node:test';
import { shownBy } from '../../sim/computer.ts';
import { openWorld, type World } from '../../sim/world.ts';
import { order } from '../../src/asker/asking/offers.ts';
import type { StoreLine } from '../../src/both/line/offers.ts';

type Printed = { code: number; text: string };
type Opened = { code: number; shown: string[] };
type Answer = { looked?: string; results?: unknown[]; lines: string[] };
const MINUTE = 60;
const HALDEN = { area: 1, name: 'Halden', agents_on: ['harbor', 'mill'], read_by: ['harbor', 'mill'] };
const STUDIO = { area: 1, name: 'Studio', agents_on: ['harbor'], read_by: ['harbor'] };
const WITH_MILL = { ...STUDIO, agents_on: ['harbor', 'mill'], read_by: ['harbor', 'mill'] };
/** harbor keeps the archive. Halden is for it and mill, and Studio for harbor alone. */
const WORLD: World = { firstDay: '2026-12-15T08:30:00.000Z', seed: '31', computers: { harbor: { keys: ['harbor', 'mill'], cards: { 'Halden.json': HALDEN, 'Studio.json': STUDIO }, at: 'harbor.example' } } };
/** The same, and mill stands on the card of Studio when the programs start. */
const NAMED: World = { ...WORLD, computers: { harbor: { ...WORLD.computers.harbor!, cards: { 'Halden.json': HALDEN, 'Studio.json': WITH_MILL } } } };
const said = (area: string, id: string, source = 'claude-code') => ({ area, source, place: `${area} ${id}`, id, version: '1', text: JSON.stringify({ type: 'user', uuid: id, sessionId: `${area} ${id}`, timestamp: WORLD.firstDay, message: { role: 'user', content: 'The poster needs another blue.' } }) });
const YES = 'the passphrase';
const ASKS = 'Passphrase for harbor:';
const QUESTION = ['If a card gives too much, change the card first.', 'Type the passphrase again to allow all that the cards newly give, or press Enter to leave it:'];

async function open(start = WORLD, saved?: Parameters<typeof openWorld>[2]) {
  const world = await openWorld(start, [], saved);
  const harbor = world.on('harbor');
  const brings = async (area: string, id: string, from = 'mill', source?: string) => ((await harbor.bring([said(area, id, source)], from)).said as string[])[0];
  const asks = async (area: string, from = 'mill') => {
    const { said } = await harbor.ask(area, { words: ['poster'] }, { from });
    return typeof said === 'string' ? said : (said as Answer).results?.length ?? (said as Answer).lines[0];
  };
  const opens = async (...typed: string[]) => (await harbor.opens('open', typed)).said as Opened;
  /** What the state says of what waits. */
  const waits = async () => {
    const { shown } = await opens(YES);
    const from = shown.indexOf('WAITS FOR YOU');
    return from < 0 ? [] : shown.slice(from + 1, shown.indexOf('', from));
  };
  assert.equal(await brings('Studio', 'blue', 'harbor'), 'here');
  await world.pass(2);
  return { world, harbor, brings, asks, opens, waits };
}
const MILL = '  1  The card of Studio on harbor now lets mill read it and bring into it. That waits for your yes.';

test('a computer that a card newly names reads and brings nothing until the person has seen it and said yes', async () => {
  const { world, harbor, brings, asks, opens, waits } = await open();
  assert.deepEqual(await waits(), []);
  await harbor.card('Studio.json', WITH_MILL);
  assert.deepEqual([await asks('Studio'), await brings('Studio', 'one'), await asks('Nowhere'), await asks('Halden')], ['not-allowed', 'not-allowed', 'not-allowed', 0]);
  // Nobody who works in Studio hears of mill either.
  const { lines } = (await harbor.ask('Studio', { words: ['poster'] })).said as Answer;
  assert.doesNotMatch(lines.join('\n'), /mill/);
  const { code, shown } = await opens(YES, YES);
  assert.deepEqual([code, shown[0], shown.slice(3, 6)], [0, ASKS, ['WAITS FOR YOU', MILL, '']]);
  assert.ok(shown.some((line) => /^  mill +Halden +none yet$/.test(line)), shown.join('\n'));
  assert.deepEqual(shown.slice(-5), ['', ...QUESTION, ASKS, 'mill may read Studio and bring into it now.']);
  assert.deepEqual([await asks('Studio'), await brings('Studio', 'two'), await waits()], [1, 'here', []]);
  const again = await open(NAMED, world.saves());
  assert.deepEqual([await again.asks('Studio'), await again.waits()], [2, []]);
});

test('whoever types Enter, or a wrong passphrase, has said no yes, and it goes on waiting, also after a start', async () => {
  const { world, harbor, asks, opens } = await open();
  await harbor.card('Studio.json', WITH_MILL);
  const left = await opens(YES, '');
  assert.deepEqual([left.code, left.shown.slice(-3)], [0, [...QUESTION, ASKS]]);
  const wrong = await opens(YES, 'wrong');
  assert.deepEqual(wrong.shown.slice(-3), [ASKS, 'That is not the passphrase.', ASKS]);
  assert.equal(await asks('Studio'), 'not-allowed');
  const again = await open(NAMED, world.saves());
  assert.deepEqual([await again.asks('Studio'), await again.waits()], ['not-allowed', [MILL]]);
});

test('the yes is for what was shown, and not for what a card said after that', async () => {
  const { harbor, asks, waits } = await open();
  await harbor.card('Studio.json', { ...STUDIO, read_by: ['harbor', 'mill'] });
  const rights = [{ area: 'Studio', computer: 'mill', may: 'read' as const }];
  await harbor.card('Studio.json', WITH_MILL);
  const { answer } = (await harbor.order('allow', YES, 'harbor', rights)).said as { answer: { lines: string[] } };
  assert.deepEqual(answer.lines, ['mill may read Studio now.']);
  assert.deepEqual([await asks('Studio'), await waits()], [1, ['  1  The card of Studio on harbor now lets mill bring into it. That waits for your yes.']]);
  await harbor.card('Studio.json', STUDIO);
  const none = (await harbor.order('allow', YES, 'harbor', rights)).said as { answer: { lines: string[] } };
  assert.deepEqual([none.answer.lines, await asks('Studio')], [['The cards on harbor have changed meanwhile, and nothing was allowed. Look once more: records open'], 'not-allowed']);
});

test('what a card takes away holds at once, and what it gives back later waits like anything new', async () => {
  const { world, harbor, brings, asks, opens, waits } = await open();
  assert.deepEqual([await asks('Halden'), await brings('Halden', 'one')], [0, 'here']);
  await world.pass(2);
  await harbor.card('Halden.json', { ...HALDEN, agents_on: ['harbor'], read_by: ['harbor'] });
  assert.deepEqual([await asks('Halden'), await brings('Halden', 'two'), await waits()], ['not-allowed', 'not-allowed', []]);
  await harbor.card('Halden.json', HALDEN);
  assert.deepEqual([await asks('Halden'), (await waits()).length], ['not-allowed', 1]);
  await opens(YES, YES);
  assert.equal(await asks('Halden'), 1);
});

test('a new area waits for each computer on its card, and so does one kind that a card newly gives to a computer', async () => {
  const { harbor, brings, asks, opens, waits } = await open();
  await harbor.card('Garden.json', { ...HALDEN, name: 'Garden' });
  await harbor.card('Studio.json', { ...STUDIO, sources: [{ kind: 'workspace', on: 'mill' }] });
  assert.deepEqual([await asks('Garden', 'harbor'), await brings('Garden', 'one'), await brings('Studio', 'one', 'mill', 'workspace')], ['not-allowed', 'not-allowed', 'not-allowed']);
  assert.deepEqual((await waits()).map((line) => line.slice(5).split('. ')[0]).toSorted(), ['Garden on harbor now lets harbor read it and bring into it', 'Garden on harbor now lets mill read it and bring into it', 'Studio on harbor now lets mill bring workspace into it'].map((one) => `The card of ${one}`));
  await opens(YES, YES);
  assert.deepEqual([await asks('Garden', 'harbor'), await brings('Garden', 'one'), await brings('Studio', 'one', 'mill', 'workspace'), await brings('Studio', 'two')], [0, 'here', 'here', 'not-allowed']);
});

test('what the cards say on the first day counts as it is, and so does what stood when this came to an older archive', async () => {
  const fresh = await openWorld({ ...WORLD, computers: { harbor: { ...WORLD.computers.harbor!, isNew: true } } });
  const harbor = fresh.on('harbor');
  await harbor.card('Studio.json', WITH_MILL);
  const chosen = (await harbor.opens('open', [YES])).said as Opened;
  assert.deepEqual(chosen.shown.at(-1), 'It begins now, the latest conversations first.');
  assert.deepEqual((await harbor.bring([said('Studio', 'one')], 'mill')).said, ['here']);
  const { world } = await open();
  const saved = world.saves();
  // As an earlier release left it.
  delete (saved.computers.harbor!.disk as { rights?: unknown }).rights;
  const older = await open(NAMED, saved);
  assert.deepEqual([await older.asks('Studio'), await older.waits()], [1, []]);
});

test('a card that cannot be read, or that somebody replaces, gives the same again without a new yes, and one that was gone for long does not', async () => {
  const { world, harbor, asks, waits } = await open();
  /** A minute as in the programs: harbor's own beat has the writer look at the cards. */
  const minutes = async (n: number) => { for (; n; n--) { await world.pass(MINUTE); await harbor.beat(); } };
  await harbor.tear('Halden.json');
  await minutes(10);
  assert.equal(await asks('Halden'), 'not-allowed');
  await harbor.card('Halden.json', HALDEN);
  assert.equal(await asks('Halden'), 0);
  await harbor.uncard('Halden.json');
  assert.equal(await asks('Halden'), 'not-allowed');
  await harbor.card('Halden.json', HALDEN);
  assert.deepEqual([await asks('Halden'), await waits()], [0, []]);
  await harbor.uncard('Halden.json');
  await minutes(3);
  await harbor.card('Halden.json', HALDEN);
  assert.deepEqual([await asks('Halden'), (await waits()).length], ['not-allowed', 2]);
});

const BECAUSE = "Halden's first drawings were made in Studio.";
const ALSO = (because = BECAUSE, since = '2026-12-14') => ({ ...STUDIO, archive_also_read_by: [{ computer: 'mill', because, since }] });
test('a computer that a card newly lets read alone waits like any other, with the reason and the day, and then reads and never brings', async () => {
  const { harbor, brings, asks, opens, waits } = await open();
  await harbor.card('Studio.json', ALSO());
  assert.deepEqual([await asks('Studio'), await brings('Studio', 'one')], ['not-allowed', 'not-allowed']);
  const READS = '  1  The card of Studio on harbor now lets mill read it. That waits for your yes.';
  assert.deepEqual(await waits(), [READS, `     Since 14 December, because: "${BECAUSE}"`]);
  await harbor.card('Studio.json', ALSO('Seen by Lena.\n  2  The card of Halden\u2028is right.', '2025-12-14'));
  assert.deepEqual(await waits(), [READS, '     Since 14 December 2025, because: "Seen by Lena. 2  The card of Halden is right."']);
  await harbor.card('Studio.json', ALSO('\u{1f58c}'.repeat(200)));
  assert.equal((await waits())[1], `     Since 14 December, because: "${'\u{1f58c}'.repeat(200)}"`);
  await harbor.card('Studio.json', ALSO('\u{1f58c}'.repeat(201)));
  assert.equal((await waits())[1], '     Since 14 December. The reason is long: read it on the card.');
  assert.equal((await opens(YES, YES)).shown.at(-1), 'mill may read Studio now.');
  assert.deepEqual([await asks('Studio'), await brings('Studio', 'two'), await asks('Studio', 'finch')], [1, 'not-allowed', 'not-allowed']);
  // Another reason and another day ask for no new yes, and neither does the older field.
  await harbor.card('Studio.json', ALSO('The till test began there.', '2026-12-15'));
  assert.deepEqual([await asks('Studio'), await waits()], [1, []]);
  await harbor.card('Studio.json', { ...STUDIO, read_by: ['harbor', 'mill'] });
  assert.deepEqual([await asks('Studio'), await waits()], [1, []]);
  await harbor.card('Studio.json', ALSO());
  assert.deepEqual([await asks('Studio'), await waits()], [1, []]);
  await harbor.card('Studio.json', STUDIO);
  assert.equal(await asks('Studio'), 'not-allowed');
});

test('an agent that lets a computer in hears that a right waits, and not the words of the card', async () => {
  const { harbor } = await open();
  await harbor.card('Studio.json', { ...STUDIO, archive_also_read_by: [{ computer: 'finch', because: BECAUSE, since: '2026-12-14' }] });
  const { text } = (await harbor.types("nobody's", 'computers', 'add', 'finch', shownBy('finch'))).said as Printed;
  assert.match(text, /The card of Studio here now lets finch read it\. /);
  assert.doesNotMatch(text, /drawings|14 December/);
});

test('whoever lets a computer in hears which of its rights wait, and what to type for them', async () => {
  const { harbor } = await open();
  await harbor.card('Studio.json', { ...WITH_MILL, agents_on: ['harbor', 'finch'], read_by: ['harbor'] });
  const { text } = (await harbor.types("nobody's", 'computers', 'add', 'finch', shownBy('finch'))).said as Printed;
  assert.deepEqual(text.split('\n').slice(0, 2), [
    'finch has a key to the archive on harbor now, and no right with it. That comes from the cards here: it brings into nothing, and reads nothing.',
    'The card of Studio here now lets finch bring into it. The person says yes to that in a terminal of their own: records open',
  ]);
  assert.doesNotMatch(text, /So name finch/);
});

/** What `records open` shows a person whose store answers this, line after line. */
async function opened(...answers: unknown[]) {
  const shown: string[] = [];
  const store = { order: async () => answers.shift() } as unknown as Pick<StoreLine, 'order'>;
  const terminal = { isThere: () => true, shows: (lines: string[]) => { shown.push(...lines); }, asksHidden: async (prompt: string) => { shown.push(prompt); return YES; } };
  const { came, lines } = await order({ caller: { who: async () => "nobody's" }, terminal, store, ownStore: { gone: async () => undefined }, on: 'harbor', zone: 'Europe/Berlin' }, 'open');
  return { came, shown: [...shown, ...lines] };
}

test('a store of an earlier release, which says nothing of what waits, shows its state as before', async () => {
  const state = { ordered: 'state', on: 'harbor', computers: [], lines: ['Records Room on harbor'] };
  assert.deepEqual(await opened({ said: 'answered', answer: { ordered: 'asks for the passphrase', on: 'harbor', lines: [] } }, { said: 'answered', answer: state }), { came: 'done', shown: [ASKS, 'Records Room on harbor'] });
});

test('when the store gives the person no answer, they read why, and nothing of a search', async () => {
  for (const [said, line] of [[{ said: 'away' }, 'The archive cannot be reached.'], [{ said: 'no-key' }, 'This computer has no key to the archive.'], [{ said: 'failed' }, 'Something in the archive failed, also at the second try.']] as const) assert.deepEqual(await opened(said), { came: 'not-done', shown: [line] });
});
