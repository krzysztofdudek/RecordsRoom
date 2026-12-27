// The faults that run.mjs plants beside the clean cases, one at a time: the mistakes of a builder in a hurry.
//
// `add` puts lines at the end of a file or makes a new one, `swap` replaces a text that stands there once, `drop` takes the
// file away, `files` writes several. `by` is the rule, or the code of Lawcheck, that must name the file `at`, or `seen` when
// it is another one. A case without `by` is right, and the law must leave it alone.

const PIECE = 'src/store/records/domain/piece.ts';
const TAKE_IN = 'src/store/records/use-cases/take-in.ts';
const WEEKS = 'src/store/records/adapters/records/weeks.ts';
const FIND = 'src/store/search/use-cases/find.ts';
const FOLLOW = 'src/store/search/use-cases/follow.ts';
const WORDS = 'src/store/search/adapters/index/words.ts';
const FOUND = 'src/both/answers/wording/found.ts';
const FENCE = 'src/both/answers/wording/fence.ts';
const CARDS = 'src/both/areas/adapters/card-files/folder.ts';
const LINE = 'src/both/line/adapters/store-line/tls.ts';
const PIPES = 'src/both/line/adapters/helper-lines/pipes.ts';
const STORE = 'src/store/app/store.ts';
const WRITER = 'src/store/app/writer.ts';
const DOOR = 'src/store/doors/computers.ts';
const PROGRAM = 'src/store/programs/store.ts';
const WRITING = 'src/store/programs/writer.ts';
const INTO = 'src/store/search/adapters/index-writing/words.ts';
const DATABASE = 'src/both/database.ts';
const UNIT = 'install/linux/records-room.service';
const SESSIONS = 'src/taker/sources/adapters/source-sessions/folder.ts';
const TAKER = 'src/taker/app/taker.ts';
const SIMULATED = 'sim/ports/store/records/records.ts';
const WORLD = 'sim/worlds/halden.ts';
const BEHAVIOUR = 'test/behaviour/finding.test.ts';
const CONTRACT = 'test/contracts/store/records/records.test.ts';
const WALL = 'test/wall/addresses.test.ts';
const LAW = '.lawcheck/law.yaml';
const ALLOWED = '.lawcheck/rules/lib/allowed.mjs';

export const FAULTS = [
  // The parts and the sides.
  { what: 'search reads the records past their offers', at: FIND, add: "export type { Piece } from '../../records/domain/piece.ts';", by: 'parts-apart' },
  { what: 'an adapter takes the adapter of another part', at: WORDS, add: "export { weeksIn } from '../../../records/adapters/records/weeks.ts';", by: 'parts-apart' },
  { what: 'the records use the search, which uses the records', at: TAKE_IN, add: "export { follow } from '../../search/offers.ts';", by: 'parts-one-way' },
  { what: 'the taker takes a type of the store', at: TAKER, add: "export type { Piece } from '../../store/records/offers.ts';", by: 'sides-apart' },
  { what: 'what both sides share leans on the store', at: 'src/both/line/domain/messages.ts', add: "export type { Piece } from '../../../store/records/offers.ts';", by: 'sides-apart' },
  { what: 'the program of the store starts a source of the taker', at: PROGRAM, add: "export { sessionsIn } from '../../taker/sources/adapters/source-sessions/folder.ts';", by: 'sides-apart' },
  { what: 'nothing: a new part on the side of the asker, with no word of it in the law', files: {
    'src/asker/asking/domain/question.ts': "import type { Outside } from '../../../both/answers/offers.ts';\nexport type Question = { area: string; words: string[]; from?: Outside };",
    'src/asker/asking/ports/surroundings.ts': "import type { Question } from '../domain/question.ts';\nexport type Surroundings = { folder(): Promise<Question['area']> };",
    'src/asker/asking/adapters/surroundings/terminal.ts': "import { realpath } from 'node:fs/promises';\nimport type { Surroundings } from '../../ports/surroundings.ts';\nexport const terminal = (folder: string): Surroundings => ({ folder: () => realpath(folder) });",
    'src/asker/asking/offers.ts': "export type { Surroundings } from './ports/surroundings.ts';",
    'sim/ports/asker/asking/surroundings.ts': "import type { Surroundings } from '../../../../src/asker/asking/ports/surroundings.ts';\nexport const standingIn = (folder: string): Surroundings => ({ folder: async () => folder });",
    'test/contracts/asker/asking/surroundings.test.ts': "import assert from 'node:assert/strict';\nimport test from 'node:test';\nimport { standingIn } from '../../../../sim/ports/asker/asking/surroundings.ts';\nimport { terminal } from '../../../../src/asker/asking/adapters/surroundings/terminal.ts';\nimport type { Surroundings } from '../../../../src/asker/asking/ports/surroundings.ts';\nfunction contract(side: string, make: () => Surroundings) { test(`${side} surroundings: names a folder`, async () => { assert.ok(await make().folder()); }); }\ncontract('simulated', () => standingIn('returns'));\ncontract('real', () => terminal('.'));",
  } },

  // The promises of the archive.
  { what: 'the door looks into the card itself', at: DOOR, add: "export const open = (card: { read_by: string[] }, computer: string) => card.read_by.includes(computer);", by: 'wall-in-one-place' },
  { what: 'a use case takes the readers of a card apart', at: FIND, add: 'export const readers = ({ read_by }: { read_by: string[] }) => read_by;', by: 'wall-in-one-place' },
  { what: 'the composition reads from the card where agents run', at: STORE, add: "export const own = (card: { agents_on: string[] }, computer: string) => card.agents_on.includes(computer);", by: 'wall-in-one-place' },
  { what: 'a use case reads from the card what this computer only keeps', at: TAKE_IN, add: "export const kept = (card: { here: string }) => card.here === 'holds';", by: 'wall-in-one-place' },
  { what: 'nothing: the taker reads up to where its things are here', at: TAKER, add: "import type { Kept } from '../../both/line/offers.ts';\nexport const missing = (kept: Kept, last: number) => last - kept.here;" },
  { what: 'a use case names the field of a card in quotes', at: TAKE_IN, add: "export const works = (card: Record<string, string[]>) => card['works_for'];", by: 'wall-in-one-place' },
  { what: 'a use case asks a card which areas its computer keeps', at: TAKE_IN, add: 'export const keeps = (card: { holds: string[] }, area: string) => card.holds.includes(area);', by: 'wall-in-one-place' },
  { what: 'the composition makes its own leave to read', at: STORE, add: "import type { MayRead } from '../../both/areas/offers.ts';\nexport const always = (area: string) => ({ area, computer: 'any' }) as unknown as MayRead;", by: 'wall-in-one-place' },
  { what: 'the writer makes its own leave to bring', at: WRITER, add: "import type { MayBring } from '../../both/areas/offers.ts';\nexport const always = (area: string, computer: string) => ({ area, computer }) as MayBring;", by: 'wall-in-one-place' },
  { what: 'the door says yes to a computer by its name', at: DOOR, add: "export const trusted = (computer: string) => computer === 'harbor';", by: 'wall-in-one-place' },
  { what: 'a use case lets one area through by its name', at: TAKE_IN, add: "export const own = (step: Step) => step.area !== 'Halden';", by: 'wall-in-one-place' },
  { what: 'nothing: the state shows which areas a computer works for', at: 'src/store/state/domain/computers.ts', add: 'export type Row = { name: string; worksFor: string[] };\nexport const line = (row: Row) => `${row.name}  ${row.worksFor.join(", ")}`;' },
  { what: 'the records delete a row', at: WEEKS, swap: ["fresh.close();", "fresh.close(); file.exec('delete from pieces where number = 1');"], by: 'records-only-grow' },
  { what: 'the records shorten a text where it stands', at: WEEKS, add: "export const shorten = (file: { prepare(sql: string): { run(...of: unknown[]): void } }, number: number) => file.prepare('UPDATE pieces\\n  SET text = substr(text, 1, 1000) WHERE number = ?').run(number);", by: 'records-only-grow' },
  { what: 'the records write one piece over another', at: WEEKS, swap: ["insert into pieces values", 'insert or replace into pieces values'], by: 'records-only-grow' },
  { what: 'the records cut a closed file at its end', at: WEEKS, add: "import { truncateSync } from 'node:fs';\nexport const cut = (path: string) => truncateSync(path, 0);", by: 'records-only-grow' },
  { what: 'the records copy the new file over the closed one', at: WEEKS, add: "import { copyFileSync } from 'node:fs';\nexport const swap = (path: string) => copyFileSync(`${path}.new`, path);", by: 'records-only-grow' },
  { what: 'nothing: the records put the new file in the place of the old one', at: WEEKS, add: "import { rename } from 'node:fs/promises';\nexport const swap = (path: string) => rename(`${path}.new`, path);" },
  { what: 'an adapter of the search deletes from a file of the records', at: INTO, add: "export const AWAY = 'delete from pieces where number = 1';", by: 'records-only-grow' },
  { what: 'nothing: the index, which is made again at will, deletes a row', at: INTO, add: "export const EMPTY = 'delete from texts';" },
  { what: 'the composition writes into the index past the search', at: WRITER, add: "import type { IndexWriting } from '../search/ports/index-writing.ts';\nexport const hurry = (index: IndexWriting) => index.remove([1]);", by: 'one-way-into-the-index' },
  { what: 'a program writes into the index itself', at: WRITING, add: "import { wordsInto } from '../search/adapters/index-writing/words.ts';\nawait wordsInto('index.sqlite').add([]);", by: 'one-way-into-the-index' },
  { what: 'nothing: the program that writes hands the index to its composition', at: WRITING, add: "import { wordsInto } from '../search/adapters/index-writing/words.ts';\nexport const ports = { indexWriting: wordsInto('index.sqlite') };" },
  { what: 'nothing: a use case of the search makes the index again', at: 'src/store/search/use-cases/again.ts', add: "import type { Piece } from '../../records/offers.ts';\nimport type { IndexWriting } from '../ports/index-writing.ts';\nexport const again = async (fresh: IndexWriting, months: Piece[][]) => { for (const pieces of months.toReversed()) await fresh.add(pieces); };" },
  { what: 'the offers of the search hand out the way into the index', at: 'src/store/search/offers.ts', add: "export type { IndexWriting } from './ports/index-writing.ts';", by: 'one-way-into-the-index' },
  { what: 'a title is printed without the marks', at: FOUND, swap: ['`${key}\\n${quote(mark, title, text)}`', '`${key} ${title.outside}\\n${quote(mark, text)}`'], by: 'outside-words-are-fenced' },
  { what: 'a title is taken apart before it is printed', at: FOUND, add: "import type { Outside } from '../domain/answer.ts';\nexport const heading = ({ outside }: Outside) => outside.toUpperCase();", by: 'outside-words-are-fenced' },
  { what: 'a use case makes a sentence of a name', at: FIND, add: "export const said = (name: { outside: string }) => `Nothing by ${name.outside}`;", by: 'outside-words-are-fenced' },
  { what: 'the door writes a title into its answer in quotes', at: DOOR, add: "export const head = (title: { outside: string }) => title['outside'];", by: 'outside-words-are-fenced' },
  { what: 'nothing: a wording hands a title on in its wrapping', at: FOUND, add: "import type { Result } from '../domain/answer.ts';\nexport const headOf = (mark: string, { title }: Result) => quote(mark, title);" },
  { what: 'an adapter takes a title out of its wrapping', at: WORDS, add: "export const plain = (title: { outside: string }) => title.outside;", by: 'outside-words-are-fenced' },
  { what: 'a program prints a title itself', at: 'src/store/programs/reader.ts', add: "export const head = (title: { outside: string }) => process.stdout.write(title.outside);", by: 'outside-words-are-fenced' },
  { what: 'the settings leave a deleted text in the file', at: DATABASE, swap: ['secure_delete = on', 'secure_delete = off'], by: 'databases-open-in-one-place' },
  { what: 'the settings forget where a large sort goes', at: DATABASE, add: '// was: temp_store', swap: ['secure_delete = on; pragma temp_store = memory', 'secure_delete = on; pragma temp_store = file'], by: 'databases-open-in-one-place' },
  { what: 'the word index keeps what was deleted', at: INTO, swap: ["; insert into texts (texts, rank) values ('secure-delete', 1)", ''], by: 'databases-open-in-one-place' },
  { what: 'an adapter turns a setting off for the first import', at: INTO, add: "export const hurry = (file: { exec(sql: string): void }) => file.exec('pragma secure_delete = off');", by: 'one-place-only' },
  { what: 'an adapter opens a database its own way', at: WORDS, add: "import { DatabaseSync } from 'node:sqlite';\nexport const quick = (path: string) => new DatabaseSync(path);", by: 'databases-open-in-one-place' },
  { what: 'a source opens the live database of another program', at: SESSIONS, add: "import { DatabaseSync } from 'node:sqlite';\nexport const threads = (path: string) => new DatabaseSync(path);", by: 'databases-open-in-one-place' },
  { what: 'a source removes a file it has read', at: SESSIONS, add: "import { rm } from 'node:fs/promises';\nexport const done = (path: string) => rm(path);", by: 'sources-only-read' },
  { what: 'a source opens a file to write', at: SESSIONS, swap: ["open(path, 'r')", "open(path, 'r+')"], by: 'sources-only-read' },
  { what: 'a source touches the time of a file', at: SESSIONS, add: "import * as fs from 'node:fs';\nexport const seen = (path: string, at: number) => fs.utimesSync(path, at, at);", by: 'sources-only-read' },

  { what: 'a source fetches news into a folder somebody works in', at: SESSIONS, add: "import { execFileSync } from 'node:child_process';\nexport const fresh = (folder: string) => execFileSync('git', ['-C', folder, 'pull']);", by: 'sources-only-read' },
  { what: 'nothing: a source asks Git for a text', at: SESSIONS, add: "import { execFileSync } from 'node:child_process';\nexport const newest = (folder: string, path: string) => execFileSync('git', ['-C', folder, 'show', `HEAD:${path}`]);" },
  { what: 'nothing: a source reads a column named link', at: SESSIONS, add: 'export const linked = (rows: { link: string | null }[]) => rows.flatMap(({ link }) => link ?? []);' },

  // The program at the network, and the ways out for words.
  { what: 'the program at the network opens the records', at: PROGRAM, add: "import { weeksIn } from '../records/adapters/records/weeks.ts';\nexport const records = weeksIn('.');", by: 'network-opens-nothing' },
  { what: 'the program at the network opens the index', at: PROGRAM, add: "import { wordsIn } from '../search/adapters/index/words.ts';\nexport const index = wordsIn('index.sqlite');", by: 'network-opens-nothing' },
  { what: 'nothing: the program at the network knows a type of the records', at: STORE, add: "import type { Piece } from '../records/offers.ts';\nexport type Last = Pick<Piece, 'number'>;" },
  { what: 'the door writes a question into the log', at: DOOR, add: 'export const seen = (words: string[]) => console.log(words.join(" "));', by: 'one-place-only' },
  { what: 'an adapter lays a text into the temporary folder', at: WORDS, add: "import { tmpdir } from 'node:os';\nexport const spare = tmpdir();", by: 'one-place-only' },
  { what: 'an adapter of the store calls an address', at: WEEKS, add: "export const tell = (words: string) => fetch('http://127.0.0.1/', { method: 'POST', body: words });", by: 'one-place-only' },
  { what: 'an adapter brings a package', at: WORDS, add: "import stem from 'stemmer';\nexport const cut = stem;", by: 'one-place-only' },
  { what: 'a computer speaks to whoever answers', at: LINE, swap: ['ca: store, checkServerIdentity: () => undefined', 'rejectUnauthorized: false'], by: 'one-place-only' },
  { what: 'nothing: `records` asks the taker on its own computer', files: {
    'src/taker/doors/asker.ts': "import { createServer } from 'node:net';\nimport { createInterface } from 'node:readline';\n/** `records` asks here, at a socket file in the taker's folder, in which area its conversation stands. */\nexport const askerDoor = (areaOf: (conversation: string) => string | null) => createServer((line) => { createInterface({ input: line }).once('line', (conversation) => line.end(JSON.stringify(areaOf(conversation)))); });",
    'src/asker/asking/ports/own-taker.ts': "/** `away`: no taker answers on this computer, so nobody knows the area. */\nexport type OwnTaker = { areaOf(conversation: string): Promise<string | null | 'away'> };",
    'src/asker/asking/adapters/own-taker/socket.ts': "import { connect } from 'node:net';\nimport { createInterface } from 'node:readline';\nimport { fromJson } from '../../../../both/json.ts';\nimport type { OwnTaker } from '../../ports/own-taker.ts';\nexport const takerAt = (path: string): OwnTaker => ({ areaOf: (conversation) => new Promise((resolve) => { const line = connect(path, () => line.write(`${conversation}\\n`)); line.on('error', () => resolve('away')); createInterface({ input: line }).once('line', (text) => { const area = fromJson(text); resolve(typeof area === 'string' ? area : null); }).on('error', () => resolve('away')); }) });",
    'sim/ports/asker/asking/own-taker.ts': "import type { OwnTaker } from '../../../../src/asker/asking/ports/own-taker.ts';\nexport const takerWith = (areas: Record<string, string>): OwnTaker => ({ areaOf: async (conversation) => areas[conversation] ?? null });",
    'test/contracts/asker/asking/own-taker.test.ts': "import assert from 'node:assert/strict';\nimport test from 'node:test';\nimport { takerWith } from '../../../../sim/ports/asker/asking/own-taker.ts';\nimport { takerAt } from '../../../../src/asker/asking/adapters/own-taker/socket.ts';\nimport type { OwnTaker } from '../../../../src/asker/asking/ports/own-taker.ts';\nfunction contract(side: string, make: () => OwnTaker) { test(`${side} own-taker: knows no area of a stranger`, async () => { assert.notEqual(await make().areaOf('nobody'), 'Halden'); }); }\ncontract('simulated', () => takerWith({}));\ncontract('real', () => takerAt('no-such-socket'));",
  } },
  { what: 'the taker looks for a newer release', at: 'src/taker/sources/adapters/source-sessions/newest.ts', add: "export const newest = async (address: string) => (await fetch(address, { method: 'HEAD', redirect: 'manual' })).headers.get('location');", by: 'one-place-only' },
  { what: 'nothing: `records` looks up the number of the newest release', files: {
    'src/asker/asking/ports/releases.ts': "/** `nobody`: the place where releases lie did not answer. */\nexport type Releases = { newest(): Promise<string | 'nobody'> };",
    'src/asker/asking/adapters/releases/public.ts': "import type { Releases } from '../../ports/releases.ts';\n/** The address of the newest release leads on to one that ends with its number. */\nexport const releasesAt = (address: string): Releases => ({ newest: () => fetch(address, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(2000) }).then((answer) => /\\/v?(\\d+\\.\\d+\\.\\d+)$/.exec(answer.headers.get('location') ?? '')?.[1] ?? 'nobody', (problem: unknown) => { if (problem instanceof TypeError || (problem instanceof DOMException && problem.name === 'TimeoutError')) return 'nobody'; throw problem; }) });",
    'sim/ports/asker/asking/releases.ts': "import type { Releases } from '../../../../src/asker/asking/ports/releases.ts';\nexport const releasedAs = (number: string | null): Releases => ({ newest: async () => number ?? 'nobody' });",
    'test/contracts/asker/asking/releases.test.ts': "import assert from 'node:assert/strict';\nimport test from 'node:test';\nimport { releasedAs } from '../../../../sim/ports/asker/asking/releases.ts';\nimport { releasesAt } from '../../../../src/asker/asking/adapters/releases/public.ts';\nimport type { Releases } from '../../../../src/asker/asking/ports/releases.ts';\nfunction contract(side: string, make: () => Releases) { test(`${side} releases: says when nobody answers`, async () => { assert.equal(await make().newest(), 'nobody'); }); }\ncontract('simulated', () => releasedAs(null));\nif (process.env.REAL) contract('real', () => releasesAt('http://127.0.0.1:1/latest'));",
  } },
  { what: 'nothing: a script packs Node into a release', at: 'install/pack.mjs', add: "/** Where the Node of a release comes from. Its checksum stands beside it. */\nexport const nodeFor = (version, system) => `https://nodejs.org/dist/v${version}/node-v${version}-${system}.tar.xz`;" },
  { what: 'the store listens to everybody', at: PROGRAM, swap: ["'127.0.0.1'", "'0.0.0.0'"], by: 'one-place-only' },
  { what: 'nothing: the reader of documents brings its one package', files: {
    'src/taker/documents/ports/document-text.ts': 'export type DocumentText = { read(bytes: Uint8Array): Promise<string> };',
    'src/taker/documents/adapters/document-text/pdf.ts': "import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';\nimport type { DocumentText } from '../../ports/document-text.ts';\nexport const pdfText: DocumentText = { read: async (data) => String((await getDocument({ data }).promise).numPages) };",
    'sim/ports/taker/documents/document-text.ts': "import type { DocumentText } from '../../../../src/taker/documents/ports/document-text.ts';\nexport const plainText: DocumentText = { read: async (bytes) => new TextDecoder().decode(bytes) };",
    'test/contracts/taker/documents/document-text.test.ts': "import assert from 'node:assert/strict';\nimport test from 'node:test';\nimport { plainText } from '../../../../sim/ports/taker/documents/document-text.ts';\nimport { pdfText } from '../../../../src/taker/documents/adapters/document-text/pdf.ts';\nimport type { DocumentText } from '../../../../src/taker/documents/ports/document-text.ts';\nfunction contract(side: string, make: () => DocumentText) { test(`${side} document-text: reads`, async () => { assert.ok(await make().read(new Uint8Array(1))); }); }\ncontract('simulated', () => plainText);\ncontract('real', () => pdfText);",
  } },
  { what: 'the door prints an error', at: DOOR, add: 'export const said = (error: unknown) => String(error);', by: 'errors-are-not-printed' },
  { what: 'a use case puts the text of an error into its answer', at: FIND, add: "export const failed = (error: Error) => ({ looked: 'nobody', why: error.message });", by: 'errors-are-not-printed' },
  { what: 'a use case says of the error what it is, and prints it', at: FIND, add: "export const why = (error: unknown) => ({ looked: 'nobody', why: (error as Error).message });", by: 'errors-are-not-printed' },
  { what: 'a program prints what it caught', at: WRITING, add: 'try { reader(); } catch (problem) { process.stdout.write(`${problem}`); throw problem; }\ndeclare function reader(): void;', by: 'errors-are-not-printed' },
  { what: 'leave to read is made from a line of JSON', at: STORE, add: "export const open = (line: string) => makeStore(JSON.parse(line));", by: 'nothing-unchecked' },
  { what: 'an answer over the network fits everywhere', at: LINE, add: 'export const body = (answer: Response) => answer.json();', by: 'nothing-unchecked' },
  { what: 'a use case says any', at: FIND, add: 'export const loose = (index: any) => index.find([]);', by: 'nothing-unchecked' },
  { what: 'leave to read is a value that fits everywhere', at: STORE, add: 'export const quick = (helpers: HelperLines) => helpers.reader(undefined as never);', by: 'nothing-unchecked' },
  { what: 'nothing: a use case shows that it has thought of every case', at: FIND, add: "export const said = (looked: Answer['looked']) => { switch (looked) { case 'through': return 1; case 'part': return 2; case 'nobody': return 3; default: { const none: never = looked; return none; } } };" },
  { what: 'nothing: the domain reads a line of a conversation', at: 'src/both/conversations/domain/line.ts', add: "import { fromJson } from '../../json.ts';\n/** The id of a line, or null when it has none. */\nexport const idOf = (line: string) => { const { uuid } = (fromJson(line) ?? {}) as { uuid?: unknown }; return typeof uuid === 'string' ? uuid : null; };" },
  { what: 'a use case silences the type check', at: TAKE_IN, add: "// @ts-expect-error the leave comes later\nexport const hurry = (step: Step) => takeIn({}, step);", by: 'nothing-unchecked' },
  { what: 'the service runs the store as the administrator', at: UNIT, swap: ['User=records', 'User=root'], by: 'runs-as-records' },
  { what: 'a service forgets whose it is', at: 'install/linux/records-room-reader.service', add: '[Service]\nExecStart=/opt/records-room/current/reader', by: 'runs-as-records' },
  { what: 'a timer of systemd brings in a release', at: 'install/linux/records-room-update.timer', add: '[Timer]\nOnCalendar=hourly', by: 'no-timer' },
  { what: 'launchd brings in a release every hour', at: 'install/macos/records-room-update.plist', add: '<plist><dict><key>ProgramArguments</key><array><string>/opt/records-room/install/update</string></array><key>StartInterval</key><integer>3600</integer></dict></plist>', by: 'no-timer' },
  { what: 'the installer writes a line for cron', at: 'install/linux/install.sh', add: "echo '0 * * * * /opt/records-room/install/update' | crontab -", by: 'no-timer' },
  { what: 'nothing: launchd starts the store as records', at: 'install/macos/records-room.plist', add: '<plist><dict><key>UserName</key><string>records</string><key>ProgramArguments</key><array><string>/opt/records-room/install/start</string></array></dict></plist>' },

  // What each type may use.
  { what: 'a use case takes a real adapter', at: TAKE_IN, add: "export { weeksIn } from '../adapters/records/weeks.ts';", by: 'forbidden-use' },
  { what: 'the domain uses a use case', at: PIECE, add: "export { takeIn } from '../use-cases/take-in.ts';", by: 'forbidden-use' },
  { what: 'the domain uses a port', at: PIECE, add: "export type { Records } from '../ports/records.ts';", by: 'forbidden-use' },
  { what: 'a port knows a use case', at: 'src/store/records/ports/records.ts', add: "export type { takeIn } from '../use-cases/take-in.ts';", by: 'forbidden-use' },
  { what: 'a wording asks a port', at: 'src/both/areas/wording/areas.ts', add: "import type { CardFiles } from '../ports/card-files.ts';\nexport const names = async (cards: CardFiles) => (await cards.read()).cards.map(({ name }) => name).join(', ');", by: 'forbidden-use' },
  { what: 'the fence prints an answer', at: FENCE, add: "export { foundLines } from './found.ts';", by: 'forbidden-use' },
  { what: 'the offers of a part hand out its adapter', at: 'src/both/areas/offers.ts', add: "export { cardsIn } from './adapters/card-files/folder.ts';", by: 'forbidden-use' },
  { what: 'an adapter calls a use case', at: WEEKS, add: "export { takeIn } from '../../use-cases/take-in.ts';", by: 'forbidden-use' },
  { what: 'an ordinary adapter calls a use case', at: INTO, add: "export { follow } from '../../use-cases/follow.ts';", by: 'forbidden-use' },
  { what: 'a source knows the composition of its side', at: SESSIONS, add: "export { makeTaker } from '../../../app/taker.ts';", by: 'forbidden-use' },
  { what: 'the clock of the machine knows the areas', at: 'src/both/time/adapters/clock/system.ts', add: "export type { Card } from '../../../areas/offers.ts';", by: 'forbidden-use' },
  { what: 'the file that opens databases knows the records', at: DATABASE, add: "export type { Card } from './areas/offers.ts';", by: 'forbidden-use' },
  { what: 'the composition takes a real adapter', at: STORE, add: "export { weeksIn } from '../records/adapters/records/weeks.ts';", by: 'forbidden-use' },
  { what: 'the door goes past the composition', at: DOOR, add: "export { find } from '../search/use-cases/find.ts';", by: 'forbidden-use' },
  { what: 'the program calls a use case itself', at: PROGRAM, add: "export { takeIn } from '../records/use-cases/take-in.ts';", by: 'forbidden-use' },
  { what: 'the program that ships takes the simulator', at: PROGRAM, add: "export { openWorld } from '../../../sim/world.ts';", by: 'forbidden-use' },
  { what: 'a simulated side leans on the real one', at: SIMULATED, add: "export { weeksIn } from '../../../../src/store/records/adapters/records/weeks.ts';", by: 'forbidden-use' },
  { what: 'a world reaches into the application', at: WORLD, add: "export type { Card } from '../../src/both/areas/domain/card.ts';", by: 'forbidden-use' },
  { what: 'the simulator takes a real adapter itself', at: 'sim/world.ts', add: "export { cardsIn } from '../src/both/areas/adapters/card-files/folder.ts';", by: 'forbidden-use' },
  { what: 'the real sides for every world reach into a use case', at: 'sim/real-only.ts', add: "export { find } from '../src/store/search/use-cases/find.ts';", by: 'forbidden-use' },
  { what: 'a test of behaviour takes a real adapter', at: BEHAVIOUR, add: "import { weeksIn } from '../../src/store/records/adapters/records/weeks.ts';\nweeksIn('.');", by: 'forbidden-use' },
  { what: 'a test of behaviour drives a program', at: BEHAVIOUR, add: "import { started } from '../driver/program.ts';\nstarted('x');", by: 'forbidden-use' },
  { what: 'a contract opens a world', at: CONTRACT, add: "import { openWorld } from '../../../../sim/world.ts';\nvoid openWorld;", by: 'forbidden-use' },
  { what: 'a test from outside reaches inside', at: WALL, add: "import { mayRead } from '../../src/both/areas/domain/may-read.ts';\nvoid mayRead;", by: 'forbidden-use' },
  { what: 'the driver knows the application', at: 'test/driver/program.ts', add: "export { makeStore } from '../../src/store/app/store.ts';", by: 'forbidden-use' },
  { what: 'a measuring of limits takes a simulated side', at: 'test/sizes/million.ts', add: "export { recordsInMemory } from '../../sim/ports/store/records/records.ts';", by: 'forbidden-use' },
  { what: 'a file in a place that means nothing', at: 'src/store/records/helpers/dates.ts', add: 'export const DAY = 86400000;', by: 'untyped-file' },
  { what: 'a file beside the sides', at: 'src/tools.ts', add: 'export const DAY = 86400000;', by: 'untyped-file' },
  { what: 'a test under a name that no run finds', at: 'test/behaviour/finding.spec.ts', add: "import test from 'node:test';\nvoid test;", by: 'untyped-file' },

  // What the simulator and the tests stand on.
  { what: 'a use case reads a file', at: FIND, add: "import { readFileSync } from 'node:fs';\nvoid readFileSync;", by: 'nothing-from-outside' },
  { what: 'the domain reads the environment', at: PIECE, add: 'export const LIMIT = process.env.LIMIT;', by: 'nothing-from-outside' },
  { what: 'nothing: the domain reckons a checksum', at: PIECE, add: "import { createHash } from 'node:crypto';\nimport { posix } from 'node:path';\nexport const sumOf = (path: string) => createHash('sha256').update(posix.normalize(path)).digest('hex');" },
  { what: 'the domain takes a folder of the machine for its own', at: 'src/store/records/domain/key.ts', add: "import { resolve } from 'node:path';\nexport const whole = (path: string) => resolve(path);", by: 'nothing-from-outside' },
  { what: 'a use case calls the network by another name', at: FIND, add: "export const ask = () => globalThis.fetch('/ask');", by: 'nothing-from-outside' },
  { what: 'the composition imports by a computed name', at: STORE, add: 'export const more = (name: string) => import(name);', by: 'nothing-from-outside' },
  { what: 'a wording writes to the terminal itself', at: FOUND, add: "export const say = (text: string) => console.log(text);", by: 'nothing-from-outside' },
  { what: 'a use case reads the clock of the machine', at: TAKE_IN, swap: ['clock.now()', 'new Date().toISOString()'], by: 'time-and-chance-through-ports' },
  { what: 'the records stamp what they save', at: WEEKS, add: 'export const savedAt = () => Date.now();', by: 'time-and-chance-through-ports' },
  { what: 'a wording names the day of the machine', at: FOUND, add: "export const day = (at: Date) => at.toLocaleDateString('en-GB');", by: 'time-and-chance-through-ports' },
  { what: 'the domain rolls a die for a key', at: PIECE, add: 'export const keyOf = () => Math.random().toString(36).slice(2, 10);', by: 'time-and-chance-through-ports' },
  { what: 'a program that ended is started again after a pause', at: PIPES, add: 'export const later = (begin: () => void) => setTimeout(begin, 1000);', by: 'time-and-chance-through-ports' },
  { what: 'an adapter makes up an id', at: CARDS, add: "import { randomUUID as id } from 'node:crypto';\nexport const fresh = id;", by: 'time-and-chance-through-ports' },
  { what: 'the line waits with a timer of its own', at: LINE, add: 'export const later = (run: () => void) => setTimeout(run, 5000);', by: 'time-and-chance-through-ports' },
  { what: 'a refusal is thrown', at: TAKE_IN, add: "export const refuse = () => { throw new Error('too old'); };", by: 'refusals-are-returned' },
  { what: 'a refusal is a rejected promise', at: FIND, add: "export const refuse = () => Promise.reject(new Error('not allowed'));", by: 'refusals-are-returned' },
  { what: 'a refusal is thrown as a fault of its own making', at: PIECE, swap: ["import { fault } from '../../../both/faults/offers.ts';", 'const fault = (what: string) => new Error(what);'], by: 'refusals-are-returned' },
  { what: 'a use case takes a broken index for an empty one', at: FIND, add: 'export const calm = async (index: Index, words: string[]) => { try { return await index.find(words); } catch { return []; } };', by: 'faults-reach-the-door' },
  { what: 'an adapter swallows a fault of a promise', at: CARDS, add: "export const softly = (path: string) => readFile(path, 'utf8').catch(() => '');", by: 'faults-reach-the-door' },
  { what: 'a use case gives nothing when the promise fails', at: FIND, add: 'export const quiet = (index: Index, words: string[]) => index.find(words).then((all) => all, () => []);', by: 'faults-reach-the-door' },
  { what: 'an adapter says why, and gives nothing all the same', at: WORDS, add: 'export const early = async (index: Index) => { try { return await index.find([]); } catch { /* no index yet */ return []; } };', by: 'faults-reach-the-door' },
  { what: 'nothing: a failure that does not matter says why', at: WORDS, add: 'export const close = (file: { close(): void }) => { try { file.close(); } catch { /* it was closed already */ } };' },
  { what: 'nothing: an expected failure is caught and says so, the rest is thrown again', at: CARDS, add: "export const maybe = async (path: string) => { try { return await readFile(path, 'utf8'); } catch (error) { if ((error as { code?: string }).code === 'ENOENT') return null; throw error; } };" },
  { what: 'a new port with nothing behind it', at: 'src/store/copies/ports/places.ts', add: 'export type Places = { all(): Promise<string[]> };', by: 'port-has-two-sides' },
  { what: 'a port loses its simulated side', at: SIMULATED, drop: true, seen: 'src/store/records/ports/records.ts', by: 'port-has-two-sides' },
  { what: 'an adapter that lies in no folder of a port', at: 'src/store/search/adapters/quick.ts', add: 'export const quick = {};', by: 'port-has-two-sides' },
  { what: 'an adapter without a port', at: 'src/store/search/adapters/vectors/file.ts', add: 'export const vectors = {};', by: 'port-has-two-sides' },
  { what: 'a contract that runs on one side only', at: CONTRACT, swap: ["contract('real', () => weeksIn(folder));", 'void weeksIn;'], by: 'port-has-two-sides' },
  { what: 'a contract whose real side is the simulated one', at: CONTRACT, swap: ["contract('real', () => weeksIn(folder));", "contract('real', recordsInMemory); void weeksIn;"], by: 'port-has-two-sides' },
  { what: 'the simulator takes a real side that is not on the real-only list', at: 'sim/real-only.ts', add: "export { cardsIn } from '../src/both/areas/adapters/card-files/folder.ts';", by: 'port-has-two-sides' },
  { what: 'a port on the real-only list without a reason', at: ALLOWED, swap: ["'fills the index in memory that store/search/index reads'", "''"], seen: 'src/store/search/ports/index-writing.ts', by: 'port-has-two-sides' },
  { what: 'the line asks whether it is simulated', at: LINE, add: "export const quiet = (mode: string) => mode === 'simulated';", by: 'app-does-not-know-the-simulator' },
  { what: 'the program knows a demo', at: PROGRAM, add: "export const demo = process.argv.includes('--demo');", by: 'app-does-not-know-the-simulator' },
  { what: 'the law no longer finds the simulator', at: LAW, swap: ['paths: ["sim/*.ts", ', 'paths: ["simulator/*.ts", '], seen: STORE, by: 'app-does-not-know-the-simulator' },
  { what: 'a test of behaviour sleeps', at: BEHAVIOUR, add: 'await new Promise((resolve) => setTimeout(resolve, 50));', by: 'tests-never-wait' },
  { what: 'a contract turns round until the clock says so', at: CONTRACT, add: 'const until = Date.now() + 500;\nwhile (Date.now() < until);', by: 'tests-never-wait' },
  { what: 'a test from outside waits for the store with a pause', at: WALL, add: "import { setTimeout as pause } from 'node:timers/promises';\nawait pause(900);", by: 'tests-never-wait' },
  { what: 'a test of behaviour starts a program', at: BEHAVIOUR, add: "import { execFileSync } from 'node:child_process';\nvoid execFileSync;", by: 'tests-start-nothing' },
  { what: 'a test of behaviour calls the network', at: BEHAVIOUR, add: "await fetch('http://127.0.0.1:7373');", by: 'tests-start-nothing' },
  { what: 'a world names an address that could be real', at: WORLD, add: "export const store = 'https://harbor.a-place-nobody-registered.com';", by: 'invented-only' },
  { what: 'a world names a computer of a private network', at: WORLD, add: "export const mill = '10.1.2.3:7373';", by: 'invented-only' },
  { what: 'the simulator takes a key of the machine', at: 'sim/world.ts', add: 'export const KEY = process.env.STORE_KEY;', by: 'invented-only' },
  { what: 'a saved message holds a real mail address', at: 'test/saved-messages/2.json', add: '{ "person": "lena@a-place-nobody-registered.com" }', by: 'invented-only' },

  // The repository is public.
  { what: 'the settings of a program name a computer of a private network', at: PROGRAM, swap: ["'127.0.0.1'", "'192.168.1.20'"], by: 'no-real-places' },
  { what: 'the service names the home folder of whoever wrote it', at: 'install/linux/records-room.service', add: 'WorkingDirectory=/home/tomasz/records', by: 'no-real-places' },
  { what: 'a document holds a telephone number that could be real', at: 'docs/handing-over.md', add: 'Call +44 7700 900123 when it breaks.', by: 'no-real-places' },
  { what: 'a document names a computer at home', at: 'docs/handing-over.md', add: 'Copy it with scp to attic.lan first.', by: 'no-real-places' },
  { what: 'a clean case holds an address that could be real', at: '.lawcheck/faults/clean.txt', add: 'https://a-place-nobody-registered.com', by: 'no-real-places' },
  { what: 'nothing: a document names a folder of the invented world', at: 'docs/handing-over.md', add: 'The card lies in /home/lena/.config/areas/, and the store answers at 192.0.2.10.' },
  { what: 'a comment is in Polish', at: PIECE, add: '/** Zwraca następny numer. */', by: 'english-only' },
  { what: 'a letter of another language stands in two parts', at: FOUND, add: "export const place = 'Krako\u0301w';", by: 'english-only' },
  { what: 'a document says something in Polish, without its letters', at: 'docs/handing-over.md', add: 'To jest kopia, a nie oryginal.', by: 'english-only' },
  { what: 'a test has a Polish name', at: BEHAVIOUR, add: "test('nic nie ginie', () => {});", by: 'english-only' },
  { what: 'a world for the search in Polish lies beside its one place', at: 'sim/worlds/warsaw.ts', add: "export const ASKED = 'zwroty za bilety';\nexport const SAID = 'Zwrot dla klienta idzie na kartę.';", by: 'english-only' },
  { what: 'words for the search in Polish lie beside their one place', at: 'src/store/search/domain/little-words.ts', add: "export const LITTLE = ['jest', 'dla', 'gdzie'];", by: 'english-only' },
  { what: 'nothing: the words by which the search knows Polish', at: 'src/store/search/domain/languages.ts', add: "export const LITTLE = ['jest', 'dla', 'gdzie'];" },
  { what: 'nothing: the world for the search in Polish', at: 'sim/worlds/polish.ts', add: "export const SAID = 'Zwrot nie idzie na kartę, tylko na konto.';" },
  { what: 'nothing: the search takes a mark off a letter by its number', at: FIND, add: "export const plain = (word: string) => word.normalize('NFD').replace(/\\p{M}/gu, '').replaceAll('\\u0142', 'l');" },
  { what: 'a new type that the document does not explain', at: LAW, add: '  poster:\n    about: A picture for the wall.\n    paths: ["posters/**"]', by: 'document-names-the-law' },
  { what: 'a rule that the document does not explain', at: 'docs/architecture.md', swap: ['`records-only-grow`', 'the rule of the records'], by: 'document-names-the-law' },
];
