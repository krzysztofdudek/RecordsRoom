// The faults that test/planted.mjs plants, one at a time: one for each way past the wall and each promise of test/run.mjs.
// `add` makes a new file or puts lines at the end of one, `swap` replaces a text that stands once, `env` is set for the
// run. `by` is what the run must say when it goes red.
const CARD = 'src/both/areas/domain/card.ts';
const WALL = 'src/both/areas/domain/may-read.ts';
const READER = 'src/store/answering/use-cases/planted-reader.ts';
const PLANTED = 'test/behaviour/planted.test.ts';
const TABLE = 'test/behaviour/wall.test.ts';
const STORE = 'src/store/app/store.ts';
const TALK = 'src/both/line/domain/talk.ts';
const FRAMES = 'src/both/line/domain/lines.ts';
const PIPES = 'src/both/line/adapters/helper-lines/pipes.ts';
const LINES = 'test/behaviour/lines.test.ts';
const SYSTEM_CLOCK = 'src/both/time/adapters/clock/system.ts';
const TYPES = 'the type check failed';
const FORGED = 'Fault: a leave that the wall did not give';

/** A reader that starts only with leave to read, and one way of asking it without. */
const reader = (how) => `import { areaOf, mayBring, mayRead, type Card, type MayRead } from '../../../both/areas/offers.ts';
const start = (leave: MayRead) => areaOf(leave);
export const ask = (cards: Card[]) => ${how};`;

/** A reader that the type check lets through with a leave nobody gave, started by a test. */
const forged = (how) => `import test from 'node:test';
import { areaOf, mayRead, type MayRead } from '../../src/both/areas/offers.ts';
const real = mayRead([{ name: 'Halden', read_by: ['mill'], agents_on: [], sources: [] }], 'mill', 'Halden')!;
type Alias = MayRead;
const taken = <T>(one: unknown) => one as T;
const is = (one: object): one is MayRead => one !== null;
test('a forged leave', () => { const forge = (): MayRead => { ${how} }; areaOf(forge()); });`;
const FORGERIES = {
  assign: "return Object.assign({}, real, { area: 'Studio' });",
  create: 'return Object.create(Object.getPrototypeOf(real));',
  spread: "return { ...real };",
  construct: 'return Reflect.construct(real.constructor, []);',
  'a cast through an alias': 'return {} as Alias;',
  'a generic': 'return taken<MayRead>({});',
  'a type predicate': "const one = { area: 'Studio' }; if (is(one)) return one; return real;",
};

const test = (body) => `import test, { after, describe } from 'node:test';\nimport assert from 'node:assert/strict';\n${body}`;

export const FAULTS = [
  { what: 'a reader started with a leave written by hand', at: READER, add: reader("start({ area: 'Studio' })"), by: TYPES },
  { what: 'a reader started although the wall may have said no', at: READER, add: reader("start(mayRead(cards, 'mill', 'Studio'))"), by: TYPES },
  { what: 'a reader started with leave to bring', at: READER, add: reader("{ const leave = mayBring(cards, 'mill', 'Studio', 'mail'); return leave && start(leave); }"), by: TYPES },
  { what: 'a reader started without any leave', at: READER, add: reader('start()'), by: TYPES },
  ...Object.entries(FORGERIES).map(([kind, how]) => ({ what: `a forged leave: ${kind}`, at: PLANTED, add: forged(how), by: FORGED })),
  { what: 'the wall believes any object', at: WALL, swap: ['const area = given.get(leave);', "const area = given.get(leave) ?? 'Studio';"], by: 'what the wall did not give is a fault' },
  { what: 'code in a file the type check does not read', at: 'src/both/areas/domain/quiet.js', add: 'export const quiet = 1;', by: 'the type check does not look at' },
  { what: 'code in a hidden folder', at: 'src/both/.hidden/quiet.ts', add: "export const quiet: number = 'one';", by: 'the type check does not look at' },
  { what: 'the type check is not strict', at: 'tsconfig.json', swap: ['    "strict": true,\n', ''], by: 'does not ask for the strict check' },

  { what: 'the type check is switched off', at: 'tsconfig.json', swap: ['"strict": true,', '"strict": true,\n    "noCheck": true,'], by: 'it takes no extends and no noCheck' },
  { what: 'the type check takes its settings from elsewhere', at: 'tsconfig.json', swap: ['"compilerOptions"', '"extends": "./base.json",\n  "compilerOptions"'], by: 'it takes no extends and no noCheck' },
  { what: 'a script of the installation with a wrong type', at: 'install/pack.mjs', add: "export const size = Math.max('one');", by: TYPES },
  { what: 'a script of the installation the type check does not read', at: 'install/pack.cjs', add: 'module.exports = 1;', by: 'the type check does not look at' },

  { what: 'a card of another form is read', at: CARD, swap: ['area !== 1 ||', 'area === undefined ||'], by: TABLE },
  { what: 'a list of another form counts as empty', at: CARD, swap: ['every(is) ? said : null', 'every(is) ? said : []'], by: TABLE },
  { what: 'without read_by every agent computer reads', at: CARD, swap: ['agents.includes(HERE) ? [...readers, here] : readers', 'read_by === undefined ? agents.map(computer) : agents.includes(HERE) ? [...readers, here] : readers'], by: TABLE },
  { what: 'a card that cannot be read does not shut its area', at: CARD, swap: ['else if (!others.length) {', 'else {'], by: TABLE },
  { what: 'a torn file shuts nothing by its name', at: CARD, swap: ["file.replace(/\\.json$/, '')", 'file'], by: TABLE },
  { what: 'documents do not come like conversations', at: CARD, swap: ["'t3', 'documents'", "'t3'"], by: TABLE },
  { what: 'a source of a kind nobody knows is taken from its computer', at: WALL, swap: ['!card || !KINDS.has(source)', '!card'], by: TABLE },
  { what: 'the owner is taken for a computer', at: WALL, swap: ["if (computer === 'owner') return null;", ''], by: TABLE },
  { what: 'a name in read_by is followed to the computers of an area', at: WALL, swap: ['read_by.includes(computer);', 'read_by.some((one) => one === computer || cardOf(cards, one)?.agents_on.includes(computer));'], by: TABLE },
  { what: 'a source without a computer comes from each agent computer', at: WALL, swap: ['ITS_OWN.has(source) ?', 'ITS_OWN.has(source) || !named.length ?'], by: TABLE },
  { what: 'sources says nothing about conversations', at: WALL, swap: ['listed && named.every(({ on }) => on === computer)', 'listed && (ITS_OWN.has(source) || named.every(({ on }) => on === computer))'], by: TABLE },

  { what: 'an assertion that nobody awaited', at: PLANTED, add: test("test('a', () => { setTimeout(() => assert.fail('late'), 20); });"), by: 'FAILED behaviour' },
  { what: 'a test registered late', at: PLANTED, add: test("setTimeout(() => test('late', () => assert.fail('late')), 20);"), by: 'FAILED late' },
  { what: 'a file that ends the process', at: PLANTED, add: 'process.exit(0);', by: 'ended before they were counted' },
  { what: 'a failure under exit code 0', at: PLANTED, add: test("process.on('exit', () => { process.exitCode = 0; });\ntest('a', () => assert.fail('no'));"), by: 'FAILED a' },
  { what: 'an error in after()', at: PLANTED, add: test("test('a', () => {});\nafter(() => { throw new Error('after all'); });"), by: 'after all' },
  { what: 'a group of tests is skipped', at: PLANTED, add: test("describe.skip('a group', () => { test('a', () => {}); });"), by: 'is skipped or still to do' },
  { what: 'a test is skipped', at: PLANTED, add: test("test('later', { skip: true }, () => {});"), by: 'is skipped or still to do' },
  { what: 'a test is still to do', at: PLANTED, add: test("test.todo('later');"), by: 'is skipped or still to do' },
  { what: 'a file without a test', at: PLANTED, add: 'export {};', by: 'planted.test.ts holds no test' },
  { what: 'only, imported', at: PLANTED, add: "import { test, only } from 'node:test';\nonly('a', () => {});\ntest('b', () => {});", by: 'holds an "only"' },
  { what: 'only, as an option in quotes', at: PLANTED, add: test("test('a', { 'only': true }, () => {});\ntest('b', () => {});"), by: 'holds an "only"' },
  { what: 'a test that no group runs', at: 'test/behavior/planted.test.ts', add: test("test('a', () => {});"), by: 'is a test that no group runs' },
  { what: 'a failure that was expected', at: PLANTED, add: test("test('a', { expectFailure: true } as object, () => assert.fail('no'));"), by: 'is skipped or still to do' },
  { what: 'only, asked while the tests run', at: PLANTED, add: test("test('a', (t) => { t.runOnly(true); });"), by: 'holds an "only"' },
  { what: 'a test takes stdout away', at: PLANTED, add: test("process.stdout.write = () => true;\ntest('a', () => assert.fail('no'));"), by: 'ended before they were counted' },
  { what: 'a test writes without a line end', at: PLANTED, add: test("test('a', () => { process.stdout.write('half a line'); assert.fail('no'); });"), by: 'FAILED a' },
  { what: 'a test outside test/', at: 'planted.test.ts', add: test("test('a', () => {});"), by: 'is a test that no group runs' },
  { what: 'a test under the name spec', at: 'test/behaviour/planted.spec.ts', add: test("test('a', () => {});"), by: 'is a test that no group runs' },
  { what: 'NODE_OPTIONS leaves tests out', env: { NODE_OPTIONS: '--test-name-pattern=reading' }, by: 'NODE_OPTIONS' },
  { what: 'the tests of behaviour take more than their budget', at: 'test/run.mjs', swap: ['BUDGET_MS = 30_000', 'BUDGET_MS = 1'], by: 'and may take' },
  { what: 'a writer that died is not asked again', at: STORE, swap: ['return said === ENDED ? within(helpers.writer, line, STILL) : said;', 'return said;'], by: 'is started again' },
  { what: 'a reader that died is not asked again', at: STORE, swap: ['if (said === ENDED && !late) said = await within(reader, question, HELD);', ''], by: 'is started again' },
  { what: 'a thing is put aside without waiting for the next one', at: STORE, swap: ['doubted.set(one.sum, false);', 'putAside(one.sum);'], by: 'nothing is put aside' },
  { what: 'five in a row do not stop the delivery', at: STORE, swap: ['if (failed === TOO_MANY) break;', ''], by: 'do not block it' },
  { what: 'a refused thing counts as gone through', at: STORE, swap: ["} else if (one.said === 'allowed') {", '} else {'], by: 'did not go through' },
  { what: 'the doubted are put aside without another try', at: STORE, swap: ['for (const sum of doubted.keys()) doubted.set(sum, true);', 'for (const sum of [...doubted.keys()]) putAside(sum);'], by: 'puts no healthy one aside' },
  { what: 'what went through in an earlier delivery still counts', at: STORE, swap: ['for (const sum of doubted.keys()) doubted.set(sum, false);', ''], by: 'full again' },
  { what: 'the doubted are not tried longest untried first', at: STORE, swap: ['doubted.delete(one.sum);\n                doubted.set(one.sum, false);', 'doubted.set(one.sum, false);'], by: 'not held back by them' },
  { what: 'a late question is still given to the reader', at: STORE, swap: ["if (late) return 'late';", ''], by: 'late before its turn' },
  { what: 'the quiet time starts while a question is left', at: STORE, swap: ['if (!reading.open) reading.quiet', 'reading.quiet'], by: 'no question of the area is left' },
  { what: 'a program that was ended is started all the same', at: PIPES, swap: ['if (run === mine) launch(mine);', 'launch(mine);'], by: 'before it could start' },
  { what: 'deliveries do not wait in turn', at: STORE, swap: ['return await toWriter(async () => {', 'return await inTurn()(async () => {'], by: 'one delivery at a time' },
  { what: 'questions of an area do not wait in turn', at: STORE, swap: ['const answered = reading.turn(async () => {', 'const answered = inTurn()(async () => {'], by: 'one question at a time' },
  { what: 'the queue of the writer has no limit', at: STORE, swap: ['queued >= QUEUE', 'queued >= Number.MAX_SAFE_INTEGER'], by: 'says later when it is full' },
  { what: 'a writer may stand still for ever', at: STORE, swap: ['const STILL = 60_000;', 'const STILL = 6_000_000;'], by: 'stands still' },
  { what: 'a reader is ended at five seconds', at: STORE, swap: ['late = true; tooLate();', 'late = true; tooLate(); reading.reader?.end();'], by: 'goes on for thirty' },
  { what: 'a reader may stand still for ever', at: STORE, swap: ['const HELD = 30_000;', 'const HELD = 3_000_000;'], by: 'goes on for thirty' },
  { what: 'a reader is never ended for being quiet', at: STORE, swap: ['reading.quiet = clock.later(QUIET, () => reading.reader?.end())', 'reading.quiet = () => {}'], by: 'two quiet minutes' },
  { what: 'a waiting question is not asked about again', at: STORE, swap: ['const still = mayRead(known.cards, computer, area);', 'const still = leave;'], by: 'a question that waits' },
  { what: 'the store answers before it was told', at: STORE, swap: ['const first = await helpers.told((said) => { known = said; });', 'void helpers.told((said) => { known = said; }); const first: unknown = 0;'], by: 'before the writer has told it' },
  { what: 'a writer that failed before it told is not started again', at: STORE, swap: ['if (first !== ENDED) break;', 'break;'], by: 'after a pause' },
  { what: 'a card is kept from the first telling', at: STORE, swap: ['known = said;', 'if (!known.cards.length) known = said;'], by: 'takes a right away' },
  { what: 'a reader answers for the area the question names', at: 'src/store/app/reader.ts', swap: ['async (_question: unknown) => ({ area })', 'async (question: unknown) => ({ area: (question as { area?: string }).area ?? area })'], by: 'answers for it' },
  { what: 'one reader for all areas', at: PIPES, swap: ['readers.get(area) ??', "readers.get('Halden') ??"], by: 'each area has its own reader' },
  { what: 'a line a helper may not say is passed over', at: TALK, swap: ['} else return refuse();', '} else return;'], by: 'the tests of contracts ended before they were counted' },
  { what: 'a written line keeps the signs that break lines', at: FRAMES, swap: ['replace(/[\\u2028\\u2029]/g', 'replace(/[\\u0000]/g'], by: 'the signs that break lines' },
  { what: 'a line may be of any length', at: FRAMES, swap: ['if (size + part.length > LONGEST) return null;', ''], by: 'one too long is refused' },
  { what: 'whoever waits for the telling never hears that the writer ended', at: PIPES, swap: ['void writer.begin().ended.promise.then(heard);', 'writer.begin();'], by: 'cannot be started' },
  { what: 'a helper that ended by itself leaves no line', at: PIPES, swap: ["if (byItself) log.say('a helper ended');", ''], by: 'is not on the list' },
  { what: 'the doubted go first again', at: STORE, swap: ['[...all.filter((one) => !last.includes(one)), ...last]', 'all'], by: 'do not block it' },
  { what: 'a helper may write any words into the log', at: FRAMES, swap: ['const log = LOG_LINES.find((one) => one === fields.log);', "const log = fields.log as 'a call failed';"], by: 'is not on the list' },
  { what: 'the next program starts while the old one is there', at: PIPES, swap: ['gone = mine.exited;', ''], by: 'only once the old one is gone' },
  { what: 'waits come due in the order of their making', at: 'sim/ports/both/time/clock.ts', swap: ['.toSorted((a, b) => a.due - b.due)', ''], by: 'in the order of time' },
  { what: 'the real clock does not take a call back', at: SYSTEM_CLOCK, swap: ['return () => clearTimeout(timer);', 'return () => {};'], by: 'FAILED real clock: calls in the order of time' },
  { what: 'the real clock calls in the order of asking', at: SYSTEM_CLOCK, swap: ['setTimeout(run, ms)', 'setTimeout(run, 0)'], by: 'FAILED real clock: calls in the order of time' },
  { what: 'a fault is logged with its words', at: 'src/store/doors/lines.ts', swap: ["return written({ n, answer: await answer(ask) ?? null });\n  } catch {", "return written({ n, answer: await answer(ask) ?? null });\n  } catch (cause) {\n    log.say(String(cause) as 'a call failed');"], by: 'leaves fixed lines' },
];
