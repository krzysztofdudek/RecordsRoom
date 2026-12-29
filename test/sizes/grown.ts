// The index on real files: grown under a writer that is killed in the middle of its steps, it holds what one made at once
// holds. A text that is taken out leaves no word, no beginning of one and no sign, in it, its journal and the half made one of a further form.
// And a disk without room makes it later and leaves nothing out.
//   node test/sizes/grown.ts [kills]
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { holdsOf } from '../../src/both/conversations/offers.ts';
import { recordsIn } from '../../src/store/records/adapters/records/weeks.ts';
import { textSum } from '../../src/store/records/domain/piece.ts';
import { attachmentsIn } from '../../src/store/records/adapters/files/folder.ts';
import { registersIn } from '../../src/store/records/adapters/register/file.ts';
import { filesIn, FORM, nameOf, type IndexFiles } from '../../src/store/search/adapters/index/files.ts';
import { wordsIn } from '../../src/store/search/adapters/index/words.ts';
import { vectorsIn } from '../../src/store/search/adapters/vectors/files.ts';
import { wordsInto } from '../../src/store/search/adapters/index-writing/words.ts';
import { find, follower, forget, proven } from '../../src/store/search/offers.ts';
import { started } from '../driver/program.ts';

const KILLS = Number(process.argv[2] ?? 60);
const seed = process.env.SEED ?? randomBytes(4).toString('hex');
let asked = 0;
const below = (n: number) => createHash('sha256').update(`${seed} ${asked++}`).digest().readUInt32LE() % n;
const one = <T>(of: readonly T[]) => of[below(of.length)]!;
const WORDS = ['refund', 'refunds', 'audit', 'forklift', 'scanner', 'shelves', 'ledger', 'Monday', 'plans', 'Halden', 'kestrel', 'harbor'];
/** Nine letters that stand nowhere else, and neither do the first six of them. */
const rare = (n: number) => createHash('sha256').update(`rare ${seed} ${n}`).digest('hex').replace(/\d/g, (digit) => 'ghijklmnop'[Number(digit)]!).slice(0, 9);

const folder = mkdtempSync(join(tmpdir(), 'grown-'));
mkdirSync(join(folder, '.oma/areas'), { recursive: true });
writeFileSync(join(folder, '.oma/areas/Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['this computer'], sources: [{ kind: 'workspace', on: 'this computer' }] }));
const area = () => readdirSync(join(folder, 'areas'))[0]!;
const at = () => join(folder, 'areas', area());

let things = 0;
function thing() {
  const n = things++;
  const day = new Date(Date.parse('2026-12-15T00:00:00Z') - below(40 * 24) * 60 * 60_000).toISOString();
  const text = `${Array.from({ length: 1 + below(30) }, () => one(WORDS)).join(' ')} ${rare(n)}`;
  const id = `${below(400)}`;
  const place = `returns ${below(9)}`;
  const line = (fields: object) => JSON.stringify({ uuid: id, sessionId: place, timestamp: day, ...fields });
  const [source, body] = one([
    ['claude-code', line({ type: 'user', message: { role: 'user', content: text } })],
    ['claude-code', line({ type: 'user', message: { role: 'user', content: text } })],
    ['claude-code', line({ type: 'custom-title', customTitle: text })],
    ['claude-code', line({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call', content: text }] } })],
    ['workspace', text],
  ] as const);
  return { area: 'Halden', source, place, id, version: source === 'workspace' ? text : `${1 + below(3)}`, said: day, text: body, ...below(4) ? {} : { names: [`old/${id}`] } };
}

/** A writer with a line for each thing it is told, all of them sent at once, so that a kill falls in the middle of any. */
const writer = () => {
  const program = started('test/sizes/writer-at.ts', folder, { env: { NODE_NO_WARNINGS: '1' } });
  return { ...program, send: (line: object) => program.say({ at: '2026-12-15T08:00:00.000Z', line }) };
};
/** A start brings into the register what the last kill left out. */
async function caughtUp() {
  const last = writer();
  last.send({ do: 'look' });
  await last.next();
  await last.kill();
}
async function growing() {
  for (let kill = 0; kill < KILLS; kill++) {
    const its = writer();
    const lines = Array.from({ length: 5 + below(30) }, () => below(3) ? { do: 'take', computer: 'kestrel', things: Array.from({ length: 1 + below(4) }, thing) } : { do: 'index' });
    for (const line of lines) its.send(line);
    for (let left = below(lines.length); left > 0; left--) await its.next();
    // Up to some thousandths of a second of work, so that it is not always at the beginning of a line.
    for (const until = performance.now() + below(4000) / 1000; performance.now() < until;);
    await its.kill();
  }
  await caughtUp();
}

const narrow = { room: true };
const opened = async (files = (folder: string): IndexFiles => { const its = filesIn(folder); return { ...its, hasRoom: (form) => narrow.room && its.hasRoom(form) }; }, form = FORM) => {
  const records = recordsIn(folder);
  const index = wordsInto((area) => files(join(folder, 'areas', area)), { bytes: randomBytes }, form);
  return { records, index, step: follower({ records, files: attachmentsIn(folder), register: registersIn(folder), index, room: { free: async () => Infinity }, floor: 0, mayTryAnew: () => true }) };
};
const through = async (step: () => Promise<unknown>) => { let [said, steps]: [unknown, number] = ['more', 0]; for (; said === 'more'; steps++) said = await step(); return { said, steps }; };

/** Everything but what differs each time: the signs, and by which number a file or a conversation goes. */
function heldIn(path: string) {
  const file = new DatabaseSync(path);
  file.exec("insert into words (words) values ('integrity-check')");
  file.exec('create virtual table temp.standing using fts5vocab(main, words, instance)');
  const signs = new Set(file.prepare('select sign from units where sign is not null').all().map((row) => row.sign));
  const held = {
    files: file.prepare('select name, upto, last, passed from files order by name').all(),
    things: file.prepare('select number, name, source, place, things.id, version, hex(sum) as sum, names, computer, at, came, holds, given, title, missing from things join files on files.id = file left join conversations on conversations.id = conversation order by number').all(),
    units: file.prepare('select unit, who, name, text, listed is not null as listed from units order by unit').all(),
    conversations: file.prepare('select source, place from conversations order by source, place').all(),
    words: file.prepare('select term, doc, col, offset from temp.standing order by doc, col, offset').all().filter((row) => !signs.has(row.term as string)),
    signs: signs.size,
  };
  file.close();
  return held;
}

const bytesOf = () => Buffer.concat(readdirSync(at()).filter((name) => name.startsWith('index')).map((name) => readFileSync(join(at(), name))));
const standing = (all: string[]) => { const bytes = bytesOf(); return all.filter((text) => bytes.includes(text)); };

async function takenOut(index: Awaited<ReturnType<typeof opened>>['index'], form: number) {
  const file = new DatabaseSync(join(at(), nameOf(form)), { readOnly: true });
  const rows = file.prepare('select number, units.text as text, title, units.sign as sign from things join units on number = unit / 8 where units.text <> \'\' or title is not null').all() as { number: number; text: string; title: string | null; sign: string | null }[];
  file.close();
  const going = rows.filter(() => below(3) === 0);
  const letters = going.map((row) => (row.text || row.title)!.slice(-7));
  assert.ok(going.length > 2 && standing(letters).length === letters.length, 'before, all of it is there');
  const numbers = going.map(({ number }) => number);
  narrow.room = false;
  assert.equal(await forget(index, area(), numbers), 'full');
  narrow.room = true;
  const signs = await forget(index, area(), numbers);
  assert.ok(signs !== 'full');
  assert.ok(going.filter(({ sign }) => sign).every(({ sign }) => signs.includes(sign!.slice(-10))), 'it names each sign');
  // The words without what they begin with, that beginning, and the signs. Two of the words may begin alike.
  const kept = new Set(rows.filter((row) => !going.includes(row)).map((row) => (row.text || row.title)!.slice(-9, -3)));
  assert.deepEqual(standing([...letters, ...going.map((row) => (row.text || row.title)!.slice(-9, -3)).filter((one) => !kept.has(one)), ...signs]), []);
  await proven(index, area(), numbers);
  assert.deepEqual(standing(signs.map((sign) => sign.toUpperCase())), []);
  return going.length;
}

try {
  const began = performance.now();
  const past = () => `${((performance.now() - began) / 1000).toFixed(0)} s`;
  await growing();
  const first = await opened();
  await through(first.step);
  const grown = heldIn(join(at(), nameOf(FORM)));
  first.records.close();
  let pages = Math.max(20, Math.floor(statSync(join(at(), nameOf(FORM))).size / 4096 / 2));
  for (const name of readdirSync(at())) if (name.startsWith('index')) rmSync(join(at(), name));

  const small: IndexFiles[] = [];
  const second = await opened((at) => {
    const files = filesIn(at);
    small.push(files);
    return { ...files, open: (form) => { const file = files.open(form); file.exec(`pragma max_page_count = ${pages}`); return file; } };
  });
  assert.equal((await through(second.step)).said, 'full');
  for (let time = 0; time < 20; time++) assert.equal(await second.step(), 'full');
  second.records.close();
  pages = 1_000_000;
  const third = await opened();
  assert.equal((await through(third.step)).said, 'done');
  const now = heldIn(join(at(), nameOf(FORM)));
  assert.deepEqual(grown, now);
  assert.ok(now.things.length > KILLS && now.signs > 20);
  console.log(`grown under ${KILLS} kills as made now: ${now.things.length} things, ${now.words.length} words, ${now.signs} signs; a full disk left nothing out; ${past()}`);

  const gone = await takenOut(third.index, FORM);
  heldIn(join(at(), nameOf(FORM)));
  console.log(`${gone} texts taken out, first without room and then with it: no word, no beginning of one and no sign is left; ${past()}`);
  third.records.close();

  let further = await opened(undefined, FORM + 1);
  const reader = wordsIn(filesIn(at()), FORM + 1);
  /** Whether something is found, and the index knows all that lies there. */
  const looks = async () => {
    const found = await find(reader, vectorsIn(at()), { words: ['refund'], limit: 50 }, { zone: 'UTC', day: '2026-12-15' });
    if (typeof found === 'string' || !('state' in found)) return [];
    const held = await further.records.files(area());
    return [found.results.length > 0, Object.entries(held).every(([name, upTo]) => found.state.files[name] === upTo)];
  };
  for (let step = 0; step < 3; step++) assert.equal(await further.step(), 'more');
  assert.deepEqual(await looks(), [true, true], 'the one before answers');
  const text = `refund ${rare(things)}`;
  await further.records.add(area(), { source: 'workspace', place: 'returns', id: 'last', version: text, sum: textSum(text), computer: 'kestrel', said: '2026-12-15T08:00:00.000Z', came: '2026-12-15T08:00:00.000Z', holds: holdsOf('workspace', text), text });
  assert.deepEqual(await looks(), [true, false], 'and what comes in now is not in it');
  assert.deepEqual([existsSync(join(at(), nameOf(FORM))), existsSync(join(at(), nameOf(FORM + 1)))], [true, true]);
  const half = await takenOut(further.index, FORM + 1);
  assert.ok(!existsSync(join(at(), nameOf(FORM))));
  await through(further.step);
  further.records.close();
  await caughtUp();
  further = await opened(undefined, FORM + 1);
  await through(further.step);
  assert.deepEqual(await looks(), [true, true]);
  console.log(`${half} texts taken out of the half made one, and with it goes the one before; ${past()}`);
  further.records.close();
} catch (error) {
  console.log(`seed ${seed}: ${(error as Error).message.slice(0, 3000)}`);
  process.exitCode = 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
