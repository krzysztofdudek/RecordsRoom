import assert from 'node:assert/strict';
import test from 'node:test';
import type { Computer } from '../../sim/computer.ts';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { isBare, ollamaAt } from '../../src/store/person/domain/elsewhere.ts';
import { PROOF } from '../../src/store/search/offers.ts';

type Ollama = NonNullable<NonNullable<Computer['model']>['there']>;
type Found = { looked: string; results: { id: { outside: string }; by?: string }[]; lines: string[] };
type Opened = { code: number; shown: string[] };

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const PASS = 'the passphrase';
const AT = 'https://mill.example';
const ASKS = 'Passphrase for kestrel:';
const YES = ['', 'Type the passphrase again to say yes, or press Enter to leave it:', ASKS];
const card = (name: string) => ({ area: 1, name, agents_on: ['this computer'], sources: [{ kind: 'workspace', on: 'this computer' }] });
const user = (id: string, content: string, said = '2026-12-15T08:00:00.000Z') => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said, text: JSON.stringify({ type: 'user', uuid: id, sessionId: 'returns', timestamp: said, message: { role: 'user', content } }) });
const isProof = (texts: string[]) => texts[0] === PROOF[0]!.text;

const open = async (there: Partial<Ollama> = {}, isNamed = true) => {
  const { kestrel: laptop } = LAPTOP.computers;
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { ...laptop!, keeps: true, model: { isHere: true, there: { name: 'bge-m3', digest: 'one', asked: [], ...there } } } } });
  const kestrel = world.on('kestrel');
  for (const name of ['Halden', 'Studio']) await kestrel.card(`${name}.json`, card(name));
  await kestrel.allows();
  await kestrel.beat();
  const opens = async (word: string, typed: string[]) => (await kestrel.opens(word, typed)).said as Opened;
  if (isNamed) await opens(`open meaning at ${AT} bge-m3`, [PASS, PASS]);
  const model = kestrel.model!;
  return {
    world, kestrel, opens, model, ollama: model.there!,
    bring: async (...things: ReturnType<typeof user>[]) => { assert.deepEqual((await kestrel.bring(things)).said, things.map(() => 'here')); },
    find: async (words: string) => (await kestrel.ask('Halden', { words: [words] }, { zone: 'Europe/Berlin' })).said as Found,
    /** The texts of the archive that went there, by their batches. */
    went: () => model.there!.asked.flatMap(({ texts }) => isProof(texts) ? [] : [texts]),
    proofs: () => model.there!.asked.filter(({ texts }) => isProof(texts)).length,
    counted: () => model.asked.filter(({ what }) => what === 'counting').length,
    /** What the state and `records check` say of it. */
    told: async () => {
      const [state, check] = [(await opens('open', [PASS])).shown, (await opens('check', [])).shown].map((shown) => shown.flatMap((line) => line.includes('new texts are counted') ? [line.trim()] : []));
      assert.deepEqual(state, check);
      return state![0]?.replace(`By meaning new texts are counted at ${AT} by bge-m3. `, '');
    },
  };
};

test('the person names an Ollama with their passphrase, and hears first what goes there', async () => {
  const { opens, world, bring, went, counted, model } = await open({}, false);
  await bring(user('one', 'The forklift waits.'));
  const shown = [
    ASKS, `New texts are counted for the search by meaning at ${AT} by bge-m3, and no longer by kestrel.`,
    '  Goes there      what is said and written in every area, new or still waiting: Halden, Studio.',
    '                  An area that a card adds later goes there too.',
    '  Stays here      every question, which kestrel counts itself, and what is counted already.',
    '  When it is away new texts wait and are found by words alone. kestrel asks again every five minutes.',
    '  Back again      records open meaning here', ...YES,
  ];
  assert.deepEqual(await opens(`open meaning at ${AT}/ bge-m3`, [PASS, PASS]), { code: 0, shown: [...shown, `New texts are counted at ${AT} from now on. How that goes, says: records check`] });
  await world.pass(MINUTE);
  assert.deepEqual([went(), counted()], [[['The forklift waits.']], 0]);
  assert.deepEqual(await opens('open meaning here', [PASS, PASS]), { code: 0, shown: [ASKS, `kestrel counts new texts for the search by meaning itself, and no more of them go to ${AT}.`, ...YES, 'kestrel counts new texts itself from now on.'] });
  await bring(user('two', 'The loader waits.'));
  await world.pass(MINUTE);
  assert.deepEqual([went().length, counted(), model.asked.at(-1)!.texts], [1, 1, ['The loader waits.']]);
});
test('without the yes, by an agent or at a public address without TLS no text goes anywhere', async () => {
  const { opens, world, bring, kestrel, ollama } = await open({}, false);
  const last = async (word: string, typed = [PASS, PASS]) => (await opens(word, typed)).shown.at(-1);
  await opens(`open meaning at ${AT} bge-m3`, [PASS, '']);
  await opens(`open meaning at ${AT} bge-m3`, ['a guess', '']);
  const { shown } = (await kestrel.opens(`open meaning at ${AT} bge-m3`, undefined as never)).said as Opened;
  assert.deepEqual(shown, [`A passphrase is typed in a terminal, and this is none. Open one of your own, and type: records open meaning at ${AT} bge-m3`]);
  assert.equal(await last('open meaning at http://mill.example bge-m3'), 'http://mill.example is not in a private network, so it needs https. Nothing was changed.');
  assert.match(await last('open meaning at mill bge-m3') ?? '', /^mill is no address of an Ollama, and nothing was changed\./);
  assert.match(await last(`open meaning at ${AT} bge;m3`) ?? '', /^bge;m3 is no name of a model/);
  for (const word of ['open meaning at', `open meaning at ${AT}`, `open meaning at ${AT} bge-m3 now`, 'open meaning here now']) assert.equal((await opens(word, [PASS, PASS])).code, 2, word);
  await bring(user('one', 'The forklift waits.'));
  await world.pass(HOUR);
  assert.deepEqual(ollama.asked, []);
});
test('only an address in a private network goes without TLS, and only as far as the port', () => {
  const taken = (host: string) => typeof ollamaAt(`http://${host}:11434`) === 'object';
  assert.deepEqual(['localhost', '127.1', '[::1]', '10.1', '172.16.1', '172.31.1', '192.168.1', '100.64.1', '100.127.1', '169.254.1', `mill.tail${'.ts.net'}`].filter((host) => !taken(host)), []);
  assert.deepEqual(['mill.example', 'mill', '8.1', '172.15.1', '172.32.1', '192.169.1', '100.63.1', '100.128.1', '10.example', `mill${'.ts.net'}.example`, '[::2]'].filter(taken), []);
  assert.deepEqual(['https://a:b@mill.example', 'https://mill.example/api', 'https://mill.example/?a', 'ftp://mill.example', 'mill.example:11434'].map(ollamaAt), Array(5).fill('none'));
  assert.deepEqual([...['10.1', 'localhost'].map((host) => isBare(`http://${host}:11434`)), isBare(AT)], [true, false, false]);
});
test('a question is counted by the own computer alone, also while the other one is away, and what waits goes there once it is back, the latest first', async () => {
  const { world, bring, find, went, counted, ollama, kestrel, told } = await open({ isAway: true });
  await bring(user('old', 'The pallet truck waits.', '2026-11-03T08:00:00.000Z'), user('new', 'The loader waits.', '2026-12-10T08:00:00.000Z'));
  await world.pass(HOUR);
  assert.equal(await told(), 'It has not answered since Records Room started. 2 texts wait for it.');
  assert.deepEqual([counted(), ollama.asked], [0, []]);
  const waiting = await find('forklift');
  assert.deepEqual([waiting.looked, waiting.lines[1]], ['through', 'Searched by words alone: nothing is counted by meaning yet.']);
  ollama.isAway = false;
  await world.pass(5 * MINUTE + 5);
  assert.deepEqual(went(), [['The loader waits.', 'The pallet truck waits.']]);
  assert.match(await told() ?? '', /^It answered last today, 10:3\d\. No text waits for it\.$/);
  ollama.isAway = true;
  await kestrel.beat();
  const found = await find('forklift');
  assert.deepEqual([found.results.map(({ id, by }) => `${id.outside} by ${by}`).toSorted(), ollama.asked.flatMap(({ texts }) => texts).includes('forklift')], [['new by meaning', 'old by meaning'], false]);
});
test('a reply of no use is a gap, and the same Ollama switched off is none', async () => {
  const { world, bring, find, ollama, kestrel } = await open({ isWrong: true });
  await bring(user('old', 'The loader waits.', '2026-12-10T08:00:00.000Z'));
  await world.pass(HOUR);
  await kestrel.beat();
  const wrong = await find('forklift');
  assert.deepEqual([wrong.looked, wrong.lines[1]], ['part', 'Searched by words alone: nothing is counted by meaning yet.']);
  ollama.isAway = true;
  await world.pass(10 * MINUTE);
  await kestrel.beat();
  const off = await find('forklift');
  assert.deepEqual([off.looked, off.lines[1]], ['through', 'Searched by words alone: nothing is counted by meaning yet.']);
});
test('nothing is taken from another model, which is said, and it is held against the known numbers again when its bytes change', async () => {
  const { world, bring, went, proofs, ollama, told, opens } = await open({ isAnother: true });
  await bring(user('one', 'The forklift waits.'));
  await world.pass(10 * MINUTE);
  assert.deepEqual([went(), proofs(), await told()], [[], 1, 'The bge-m3 there is another model than the one of the archive, so nothing is taken from it. 1 text waits for it.']);
  Object.assign(ollama, { isAnother: false, digest: 'two' });
  await world.pass(HOUR);
  assert.deepEqual([went().length, proofs()], [1, 2]);
  Object.assign(ollama, { isAnother: true, digest: 'three' });
  await bring(user('two', 'The loader waits.'));
  await world.pass(MINUTE);
  assert.deepEqual([went().length, proofs()], [1, 3]);
  ollama.name = 'other';
  await opens(`open meaning at ${AT} bge-m3`, [PASS, PASS]);
  await world.pass(MINUTE);
  assert.equal(await told(), 'It has no model bge-m3. 1 text waits for it.');
});
test('one that is too slow for the known texts gets none of the archive, says so, and is tried again in an hour', async () => {
  const { world, bring, went, proofs, ollama, told } = await open({ perText: 30 });
  await bring(user('one', 'The forklift waits.'));
  await world.pass(50 * MINUTE);
  assert.deepEqual([went(), proofs(), await told()], [[], 1, 'It is too slow: it did not count the texts of the trial within 4 minutes. 1 text waits for it.']);
  ollama.perText = 0;
  await world.pass(20 * MINUTE);
  assert.deepEqual([went().length, proofs()], [1, 2]);
});
test('it gives way: small batches, a rest as long as each took, and ten minutes when one takes far longer than usual', async () => {
  const { world, bring, went, ollama } = await open({ perText: 1 });
  await bring(...Array.from({ length: 60 }, (_, n) => user(`${n}`, `Crate ${n} waits at the gate.`)));
  // The known texts take 12 s and are far longer, so what is usual comes from them.
  await world.pass(MINUTE);
  const before = went().length;
  assert.ok(before >= 1 && went().every((texts) => texts.length <= 16), `${before}`);
  await world.pass(9 * MINUTE);
  const slow = went().length;
  assert.ok(slow <= before + 1, `${slow}`);
  ollama.perText = 0;
  await world.pass(40 * MINUTE);
  assert.deepEqual(went().flat().length, 60);
});
test('a text that is deleted while it is on its way there leaves no numbers behind', async () => {
  const { world, bring, kestrel, went } = await open();
  await bring(user('one', 'The forklift waits.'));
  await world.pass(MINUTE);
  await kestrel.hold('ollama');
  await bring(user('two', 'The loader waits.'));
  await world.pass(MINUTE);
  const [two] = kestrel.held('Halden').filter(({ id }) => id === 'two');
  await kestrel.forget('Halden', [two!.number]);
  await kestrel.release('ollama');
  await world.pass(10 * MINUTE);
  const rows = [...kestrel.vectors('Halden')!.values()].flatMap(({ texts }) => [...texts.values()]);
  assert.deepEqual([went().flat().includes('The loader waits.'), rows.length], [true, 1]);
});
