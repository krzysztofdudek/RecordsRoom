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
const TAKE = 'src/store/records/use-cases/take-in.ts';
const CLAUDE = 'src/both/conversations/domain/claude.ts';
const FORMS = 'src/both/conversations/domain/claude-forms.ts';
const PIECE = 'src/store/records/domain/piece.ts';
const REGISTER = 'src/store/records/adapters/register/file.ts';
const WRITER = 'src/store/app/writer.ts';
const WEEK = 'src/store/records/domain/week.ts';
const NUMBERS = 'src/store/records/domain/numbers.ts';
const WEEKS = 'src/store/records/adapters/records/weeks.ts';
const CATCH_UP = 'src/store/records/use-cases/catch-up.ts';
const DATABASE = 'src/both/database.ts';
const FILE = 'src/store/records/adapters/records/file.ts';
const PACK = 'src/store/records/adapters/records/pack.ts';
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
  { what: 'a refused thing counts as gone through', at: STORE, swap: ["} else if (one.said === 'here') {", '} else {'], by: 'did not go through' },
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
  { what: 'a line a helper may not say is passed over', at: TALK, swap: ['} else return refuse();', '} else return;'], by: 'FAILED real helper-lines: a helper that fails as "garbled" is ended' },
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
  { what: 'here is said before the thing is written', at: TAKE, swap: ["const put = await ports.records.add(area, piece);", "const put = await ports.records.add(area, piece).catch(() => ({ number: 0, file: '' }));"], by: 'only when the thing is on the disk' },
  { what: 'a thing brought again is written again', at: TAKE, swap: ["if (number !== undefined && others.every((one) => one === number) && !namedBefore.includes(undefined)) return 'here';", 'void [number, others, namedBefore];'], by: 'stands once' },
  { what: 'nothing is made good at the start', at: WRITER, swap: ['await catchUp(ports);', ''], by: 'made good from the records' },
  { what: 'a known place does not decide', at: WRITER, swap: ['const area = moved ? cards.find(({ name }) => signOf(name) === stands.area)?.name : thing.area;', 'const area = thing.area;'], by: 'a known place decides' },
  { what: 'another computer may move a place', at: WRITER, swap: ["if (moved && stands.computer !== computer) return 'not-allowed';", ''], by: 'another computer brought first' },
  { what: 'an impossible time is believed', at: WEEK, swap: ['told >= EARLIEST && told <= Date.parse(came) + AHEAD ? told', '!Number.isNaN(told) ? told'], by: 'impossible time' },
  { what: 'a week closes while it is still on', at: WEEK, swap: ['Date.parse(now) >= Date.parse(file.week) + 7 * DAY && ', ''], by: 'the week is not over' },
  { what: 'a killed writer takes its old numbers again', at: NUMBERS, swap: ['note(next + ROW - 1);', 'note(noted);'], by: 'the next thousand' },
  { what: 'a second writer is let in', at: DATABASE, swap: ['begin exclusive; pragma incremental_vacuum(1)', ''], by: 'a second writer' },
  { what: 'records without their state count as new', at: WEEKS, swap: ["throw fault('records without their state');", '{ /* nothing */ }'], by: 'without their state' },
  { what: 'a changed byte is not seen', at: FILE, swap: ['sealOf(row.number, row.about, line).equals(row.seal)', 'row.seal.length'], by: 'a file that is changed' },
  { what: 'half made files stay', at: WEEKS, swap: ["if (name.includes('.new') || name.includes('.packed'))", "if (name.includes('.new'))"], by: 'half made' },
  { what: 'a file that the disk did not take whole gets its name', at: FILE, swap: ['    settleJournal(file);\n', ''], by: 'did not take whole' },
  { what: 'a file is made before its number is noted', at: WEEKS, swap: [`      const number = next();\n      const about = aboutOf(piece);`, `      fileFor(area, weekOf(piece.said, piece.came), piece.came);\n      const number = next();\n      const about = aboutOf(piece);`], by: 'could not be noted' },
  { what: 'a file that holds less than was noted is not seen', at: CATCH_UP, swap: ['await register.clear(area);', '{ /* nothing */ }'], by: 'taken again: older' },
  { what: 'the register does not note how far a file is', at: 'src/store/records/adapters/register/file.ts', swap: ['note.run(name, number);', 'void [note, name];'], by: 'how far each file was' },
  { what: 'one damaged file stops the writer', at: WEEKS, swap: ['if (!found) throw error;', 'if (!found || isDamaged(error)) throw error;'], by: 'holds up nothing else' },
  { what: 'whoever reads for an answer hears nothing of a damaged file', at: WEEKS, swap: ['        reading(path, (file) => {\n          let taken', "        if (typeof orPassed(path, () => reading(path, (file) => [...piecesIn(file, 0)])) === 'string') continue;\n        reading(path, (file) => {\n          let taken"], by: 'a fault for whoever reads' },
  { what: 'more is put into a damaged file', at: WEEKS, swap: ["return typeof put === 'string' ? into(file()) : put;", "if (typeof put === 'string') throw fault('a damaged file of the records');\n      return put;"], by: 'is damaged while' },
  { what: 'a file without a piece counts as closed', at: WEEK, swap: ['file.lastCame !== undefined && (', "((file.lastCame ??= '2000-01-01T00:00:00Z') && "], by: 'however old its week is' },
  { what: 'only the first pieces are read at the start', at: CATCH_UP, swap: ['some = await records.notedAfter(area, from, AT_ONCE)) {', 'some = []) {'], by: 'more pieces than are read at once' },
  { what: 'the latest time counts, not the last piece', at: WEEKS, swap: ['select came from pieces order by number desc limit 1', 'select came from pieces order by came desc limit 1'], by: 'the clock was set back' },
  { what: 'any name counts as an area', at: 'src/both/areas/domain/sign.ts', swap: ['/^[\\da-f]{12}$/.test(name)', 'name.length > 0'], by: 'what is no area' },
  { what: 'something in the lock stops the writer', at: DATABASE, swap: ["    if (!isDamage(error)) throw error;\n    // Emptied", "    throw error;\n    // Emptied"], by: 'a lock with something in it' },
  { what: 'one file is packed in an hour', at: STORE, swap: ["if (said === 'packed') tidy(); else clock", 'clock'], by: 'packed in the same hour' },
  { what: 'every week stays open', at: WEEKS, swap: ['if (open.size > OPEN) shut(open.keys().next().value!);', ''], by: 'leave a file open for each' },
  { what: 'half a character is changed silently', at: WEEKS, swap: ["if (!piece.text.isWellFormed()) return 'unreadable';", ''], by: 'half a character' },
  { what: 'the journal of a week that is gone stays', at: FILE, swap: ['  forget(path);\n  giveName', '  giveName'], by: 'a week that is gone holds everything once' },
  { what: 'the name of a week that is gone is given again', at: WEEKS, swap: ['Math.max(there?.part ?? 0, seen.part)', '(there?.part ?? 0)'], by: 'gone while a writer runs' },
  { what: 'a week that holds less than before is gone on with', at: WEEKS, swap: ['facts.highest >= seen.number && ', ''], by: 'older while a writer runs' },
  { what: 'what this writer put into a week is forgotten when it is closed', at: WEEKS, swap: ['        last.saw(area, held.name, number);\n', ''], by: 'closed when others came' },
  { what: 'a first page that cannot be read stops the writer', at: DATABASE, swap: ['[1, 8, 8458]', '[1, 8]'], by: 'does not give back' },
  { what: 'a file that may not be opened stops the writer', at: WEEKS, swap: ["isShut(path, error) ? 'shut' : undefined", 'undefined; void isShut'], by: 'that is shut' },
  { what: 'a file beside which there is no room counts as one that may not be opened', at: DATABASE, swap: ['return !statSync(one).isFile();', 'return true;'], by: 'no room beside a week' },
  { what: 'a file that may not be opened counts as lost', at: WEEKS, swap: ["highest === 'damaged' ? [] : [[name, highest === 'shut' ? Infinity : highest]]", "typeof highest === 'string' ? [] : [[name, highest]]"], by: 'that is shut' },
  { what: 'the register forgets what is in a file that may not be opened', at: CATCH_UP, swap: ['if (lost && !Object.values(held).includes(Infinity))', 'if (lost)'], by: 'beside a file that may not be opened' },
  { what: 'pieces that cannot be read end the reading', at: WEEKS, swap: ['if (found.length) return', 'if (found.length >= 0) return'], by: 'do not end the reading' },
  { what: 'a lock that may only be read lets everybody in', at: DATABASE, swap: ['; pragma incremental_vacuum(1)', ''], by: 'may only be read' },
  { what: 'a file beside a week that may not be opened stops the writer', at: DATABASE, swap: ['return [path, `${path}-wal`, `${path}-shm`]', 'return [path]'], by: 'the journal of a week that has no permission' },
  { what: 'the records do not hear what the register noted', at: CATCH_UP, swap: ['    await records.expect(area, await register.files(area));\n', ''], by: 'does not hide the loss' },
  { what: 'the name of a file that was noted is given again', at: WEEKS, swap: ['last.saw(area, name, number); },', 'void [area, name, number]; },'], by: 'its name is not given again' },
  { what: 'a second start in one process gives the lock away', at: DATABASE, swap: ['  const hold = () => {', "  closeSync(openSync(path, 'w'));\n  const hold = () => {"], by: 'does not give the lock away' },
  { what: 'the archive has to be named from the root', at: WEEKS, swap: ['resolve(archive)', 'archive; void resolve'], by: 'in which the program stands' },
  { what: 'whoever has a file for a moment ends the writer', at: DATABASE, swap: ['const BUSY_MS = 5000;', 'const BUSY_MS = 0;'], by: 'does not end the writer' },
  { what: 'packing loses the last piece', at: PACK, swap: ['  press();\n  fresh.exec', '  fresh.exec'], by: 'reads the same' },
  { what: 'a text that was changed back is taken for the old one', at: PIECE, swap: ["new Set(['documents', 'workspace'])", 'new Set([])'], by: 'stands three times' },
  { what: 'only documents may be changed back', at: PIECE, swap: ["['documents', 'workspace']", "['documents']"], by: 'is known: workspace' },
  { what: 'an older version of a message counts as changed back', at: PIECE, swap: ['...CHANGING.has(source) ?', '...CHANGING.has(source) || source ?'], by: 'an older version of a message' },
  { what: 'another text under the same version is dropped', at: PIECE, swap: ['const own = [source, place, id, version, text];', 'const own = [source, place, id, version, text && version];'], by: 'FAILED another text under the same version' },
  { what: 'a line is known by its id alone, wherever it stands', at: PIECE, swap: ['const own = [source, place, id, version, text];', "const own = [source, place && '', id, version, text];"], by: 'copied into another one' },
  { what: 'the same thing from two computers is two', at: TAKE, swap: ['const named = { source, place, id, version,', 'const named = { source, place, id, version: `${version} ${computer}`,'], by: 'two computers bring' },
  { what: 'the newest text is not noted', at: 'src/store/records/use-cases/keep.ts', swap: ['Object.values(sumsOf(one)).flat().map(', '[sumsOf(one).thing[0]!].map('], by: 'FAILED a text that was changed back' },
  { what: 'the real register keeps the first number', at: REGISTER, swap: ['on conflict (sum) do update set number = max(number, excluded.number)', 'on conflict (sum) do nothing'], by: 'FAILED real register: a text that was changed back' },
  { what: 'the real register takes the number that was noted last', at: REGISTER, swap: ['on conflict (sum) do update set number = max(number, excluded.number)', 'on conflict (sum) do update set number = excluded.number'], by: 'FAILED real register: knows what stands' },
  { what: 'the simulated register takes the number that was noted last', at: 'sim/ports/store/records/register.ts', swap: ['register.sums.set(sum, Math.max(register.sums.get(sum) ?? 0, number))', 'register.sums.set(sum, number)'], by: 'FAILED simulated register: knows what stands' },
  { what: 'the records forget the sum of a text', at: FILE, swap: ['({ text: _, ...about }: Piece)', '({ text: _, sum: _sum, ...about }: Piece)'], by: 'FAILED real register: a line that comes twice' },
  { what: 'the records forget what a line holds', at: FILE, swap: ['({ text: _, ...about }: Piece)', '({ text: _, holds: _holds, ...about }: Piece)'], by: 'gives the pieces back as they were' },
  { what: 'a table is changed, and the weeks before it count as damaged', at: FILE, swap: ['line blob, block integer', 'line blob, holds text, block integer'], by: 'week in the first form' },
  { what: 'a line that is written has another seal than before', at: FILE, swap: ['`${number} ${about}\\n`', '`${number}  ${about}\\n`'], by: 'week in the first form' },
  { what: 'what a line holds is not noted', at: TAKE, swap: ['holds: holdsOf(source, text), ', 'holds: holdsOf(source, text) && undefined, '], by: 'is marked' },
  { what: 'a strange line is refused', at: TAKE, swap: ["  const put = await", "  if (piece.holds?.strange) return 'unreadable';\n  const put = await"], by: 'comes in whole' },
  { what: 'a time without a zone is one of this computer', at: WEEK, swap: ['Date.parse(zone ? said : `${said}Z`)', 'Date.parse(zone ? said : said)'], by: 'counts in its own zone' },
  { what: 'a line of a kind nobody knows is a note', at: CLAUDE, swap: ["LINES.get([line.type, line.subtype, line.operation].filter(isText).join('/'))", "LINES.get([line.type, line.subtype, line.operation].filter(isText).join('/')) ?? new Map(Object.keys(line).map((name) => [name, { types: 'snboa0', needed: false }]))"], by: 'a type with the name of something else' },
  { what: 'a kind is made into a text, whatever it is', at: CLAUDE, swap: [".filter(isText).join('/')", ".filter((one) => one !== undefined).join('/')"], by: 'cannot be made into a text' },
  { what: 'a field that nobody knows is passed over', at: FORMS, swap: ['known.get(name)?.types.includes(typeOf(value))', '(known.get(name)?.types ?? typeOf(value)).includes(typeOf(value))'], by: 'a line with a field that nobody knows' },
  { what: 'a field of another type is passed over', at: FORMS, swap: ['known.get(name)?.types.includes(typeOf(value))', 'known.has(name) && typeOf(value) !== undefined'], by: 'a note of the system with blocks' },
  { what: 'a field that is missing is passed over', at: FORMS, swap: ['!needed || Object.hasOwn(said as object, name)', '!needed || name.length > 0'], by: 'a command without an id' },
  { what: 'an attachment nobody knows is a note', at: CLAUDE, swap: ['expect(fits(attached, ATTACHMENTS.get(attached.type)));', ''], by: 'an attachment nobody knows' },
  { what: 'a block nobody knows is passed over', at: CLAUDE, swap: ['    known(said, BLOCKS);\n', ''], by: 'a block nobody knows' },
  { what: 'a block nobody knows in a result is passed over', at: CLAUDE, swap: ['          known(inner, IN_A_RESULT);\n', ''], by: 'a result whose text is an object' },
  { what: 'a picture from elsewhere is passed over', at: CLAUDE, swap: ["    if (said.type === 'image' || said.type === 'document') expect(fits(said.source, SOURCE));\n", ''], by: 'a picture that lies elsewhere' },
  { what: 'what else stands in a message is passed over', at: CLAUDE, swap: ['fits(message, MESSAGES.get(line.type)) && ', ''], by: 'as soon as one part of it is: assistant' },
  { what: 'anybody may write a message', at: CLAUDE, swap: [' && (role === line.type ||', ' && (true || role === line.type ||'], by: 'a message of somebody else' },
  { what: 'an agent may give a picture', at: CLAUDE, swap: ["    if (role === 'assistant') expect(![...found.values()].some(({ is }) => is.endsWith(' given')));\n", ''], by: 'a picture that an agent gave' },
  { what: 'usage in another form is passed over', at: CLAUDE, swap: ['      expect(fits(usage, USAGE));\n', ''], by: 'as soon as one part of it is: assistant' },
  { what: 'what stands in an attached file is passed over', at: CLAUDE, swap: ['        expect(fits(attached.content, NAMED_FILE) && fits(fieldsOf(attached.content).file, FILE));\n', ''], by: 'a file without what stands in it' },
  { what: 'an attached file is a note', at: CLAUDE, swap: ["        hold('document given', line.uuid);\n      }", '      }'], by: 'a file that was named in a question' },
  { what: 'a line of any length is looked through', at: CLAUDE, swap: ['4 * 1024 * 1024', '4096 * 1024 * 1024'], by: 'is not looked through' },
  { what: 'a picture that a tool took is only a result', at: CLAUDE, swap: ["          if (inner.type === 'image') hold('picture taken', said.tool_use_id);\n", ''], by: 'a picture that a tool took' },
  { what: 'a picture that the person gave counts as one that a tool took', at: CLAUDE, swap: ["case 'image': return hold('picture given'", "case 'image': return hold('picture taken'"], by: 'a picture that the person gave' },
  { what: 'a result has the id of its line and not of its command', at: CLAUDE, swap: ["hold('result', said.tool_use_id);", "hold('result', line.uuid);"], by: 'known: a result' },
  { what: 'words typed while the agent was busy are a note', at: CLAUDE, swap: ["if (attached.type === 'queued_command') said(attached.prompt);", ''], by: 'words typed while the agent was busy' },
  { what: 'words that wait to be sent are a note', at: CLAUDE, swap: ["if (line.operation !== 'dequeue') said(line.content);", ''], by: 'words that wait to be sent' },
  { what: 'words behind a command of the program are a note', at: CLAUDE, swap: ["if (line.subtype === 'local_command') said(line.content);", ''], by: 'words typed behind a command' },
  { what: 'the name of a conversation is a note', at: CLAUDE, swap: ["    case 'custom-title':\n", ''], by: 'the name that somebody gave' },
  { what: 'usage is not seen', at: CLAUDE, swap: ["      hold('usage', id);\n", ''], by: 'words of the agent, and usage' },
  { what: 'a further name of a thing that stands is dropped', at: TAKE, swap: [' && !namedBefore.includes(undefined)', ' && namedBefore'], by: 'FAILED a further name of a thing' },
  { what: 'the same names in another order are new', at: PIECE, swap: ['names.map((name) => sum(...own, name))', 'names.length ? [sum(...own, names.join())] : []'], by: 'FAILED a further name of a thing' },
  { what: 'the simulated records do not tell the names', at: 'sim/ports/store/records/records.ts', swap: ['computer, names, sum, number, file', 'computer, sum, number, file'], by: 'FAILED simulated records: tells what came in' },
  { what: 'the real records do not tell the names', at: FILE, swap: ['computer, names, sum, number, file', 'computer, sum, number, file'], by: 'FAILED real register: a further name' },
  { what: 'names that are no list stop the reading', at: FILE, swap: ['Array.isArray(names) ? names : [names, null]', 'Array.isArray(names) ? names : []'], by: 'do not end the reading' },
  { what: 'a time in any form counts', at: WEEK, swap: ['return isDay ? Date.parse(zone ? said : `${said}Z`) : NaN;', 'return Date.parse(isDay && !zone ? `${said}Z` : said);'], by: 'impossible time' },
  { what: '30 February is 2 March', at: WEEK, swap: ['const isDay = !!day && new Date(`${day}T00:00:00Z`).toJSON()?.startsWith(day);', 'const isDay = !!day;'], by: 'impossible time' },
];
