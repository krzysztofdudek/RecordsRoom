import type { Break } from './ports/both/line/store-line.ts';
import { seededChance } from './ports/both/time/chance.ts';
import { rowText } from '../src/both/conversations/offers.ts';
import { archiveOf, forgetLooks, judge, type Truth } from './sentences.ts';
import { openWorld, type Move, type World } from './world.ts';

/** `projects`: the id, the folder and the name of each. `home` is the one in which the first threads stand, and `other` the computer from which threads moved here. */
export type Start = { world: World; on: string; other: string; projects: [string, string, string][]; areaOf: Record<string, string>; home: string; says: string[] };
type Thread = { id: string; project: string; turn: string; busy: boolean; copied: boolean };
type Writing = { thread: Thread; row: string; text: string; more: object };

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const PERSON = 'the person, typed or pasted';
const ANSWERING = 'the person, answering';
const [AGENT, PROGRAM, NOBODY] = ['an agent', 'a program', 'nobody knows who'];
const BY_AGENT = { role: 'assistant', createdBy: 'agent', creationSource: 'provider' };
/** What comes in under the role of the person, and who really wrote it. `id` and `before` stand in front of the message's own. */
const SENT: Record<string, { who: string; more: object; id?: string; before?: string }> = {
  'sent by an agent': { who: AGENT!, more: { createdBy: 'agent', creationSource: 'mcp', senderThreadId: 'one' } },
  'sent by T3': { who: PROGRAM!, more: { createdBy: 'system', creationSource: 'server' } },
  'sent by a schedule': { who: PROGRAM!, more: { scheduledTaskId: 'nightly' } },
  'sent by another thread': { who: NOBODY!, more: { senderThreadId: 'one' } },
  'sent in a way that nobody knows': { who: NOBODY!, more: { creationSource: 'provider' } },
  'a plan of an agent': { who: AGENT!, more: {}, before: 'PLEASE IMPLEMENT THIS PLAN:\n' },
  'written beside a yes or a no': { who: PERSON, more: { creationSource: 'server' }, id: 'approval-feedback:' },
};
/** T3 writes this when somebody sends a file and no word. */
const ONLY_ATTACHED = '[User attached one or more files without additional text. Respond using the conversation context and the attached files.]';
const SIGN = '🚚';
const BREAKS: Break[] = ['refused', 'no way there', 'no such name', 'wrong key', 'before', 'after', 'half', 'garbled', 'lost', 'slow'];

/** A day on one laptop. Each of its acts is made of moves, so the journal holds them all, and what is true of each word is written down when it is said. */
export async function openDay({ world: description, on: name, other, projects, areaOf: areas, home, says }: Start, seed = description.seed) {
  const areaOf = { ...areas };
  const chance = seededChance(`a day ${seed}`);
  const below = (n: number) => Buffer.from(chance.bytes(4)).readUInt32BE() % n;
  const pick = <T>(all: readonly T[]): T => all[below(all.length)]!;
  const world = await openWorld({ ...description, seed });
  const on = world.on(name);
  const { takers } = on;
  const does = (...what: unknown[]) => world.play([[name, ...what] as unknown as Move]);
  const taker = (...what: unknown[]) => does('taker', ...what);
  const TABLES: Record<string, string> = { says: 'messages', entry: 'turn_items', turn: 'runs', box: 'runtime_requests', helper: 'subagents' };
  let isSlow = false;
  /** T3 carries out the commands of a thread one after another. Each begins after the last has ended, has the time of its beginning, and shows when it ends. */
  const t3 = async (does: string, id?: string, row?: unknown, ...what: unknown[]) => {
    const [key, thread] = [`${TABLES[does]}/${row}`, threads.find((one) => one.id === id)];
    const seconds = thread && isSlow ? 1 + below(28) : 0;
    if (seconds) await world.pass(1);
    const began = on.now();
    if (seconds) {
      await world.pass(seconds);
      await taker('t3', 'slow', seconds);
    }
    if (does === 'turn' && !asked.has(`${row}`)) asked.set(`${row}`, began);
    const { at = began } = Object(what.at(-1)) as { at?: string };
    if (TABLES[does] && thread && !truth.rows.has(key)) truth.rows.set(key, { thread: thread.id, area: areaOf[thread.project]!, look: takers.looks().length, moves: (truth.moves[thread.id] ?? []).length, at, asked: asked.get(thread.turn) ?? at });
    if (does === 'moves') (truth.moves[id!] ??= []).push(takers.looks().length);
    await taker('t3', does, ...[id, row, ...what].filter((one) => one !== undefined));
    if (seconds) await taker('t3', 'slow', 0);
  };

  const truth: Truth = { words: [], rows: new Map(), lots: [], unsaid: [], areaOf, called: Object.fromEntries(projects.map(([id, , title]) => [title, areaOf[id]!])), titles: {}, back: new Set(), moves: {}, twice: [] };
  const judged = judge(on, truth);
  const { inOrder } = judged;
  /** The other computer speaks before anybody asks, or for its sake the first line would stay in the past. */
  const spoken = <T>(asks: () => Promise<T>) => does('beat', other).then(asks);
  const [afterMove, atRest] = [() => spoken(judged.afterMove), (...given: Parameters<typeof judged.atRest>) => spoken(() => judged.atRest(...given))];
  const wrong: string[] = [];
  const threads: Thread[] = [];
  /** When each turn was asked for. */
  const asked = new Map<string, string>();
  /** What each trap needs to show at the end that it was sprung: words that are found, or a count of what happened. */
  const words: Record<string, string[]> = {};
  const counts: Record<string, number> = {};
  const count = (what: string, n = 1) => { counts[what] = (counts[what] ?? 0) + n; };
  const writing: Writing[] = [];
  const answers: { thread: Thread; row: string; run: string }[] = [];
  /** When each message was written last. */
  const changed = new Map<string, string>();
  const choked: string[] = [];
  const shut: string[] = [];
  const originals: (() => Promise<void>)[] = [];
  let ids = 0;
  let latest = '';
  /** The latest moment that the clock ever showed before somebody set it. */
  let furthest = '';
  let awaited = 0;
  let wasFull = false;

  const next = (kind: string) => `${kind}${++ids}`;
  /** A text with a word of its own, and what is true of it. */
  const text = (thread: Thread, row: string, who: string, trap = 'words') => {
    const n = truth.words.length;
    if (n % 10 === 0) truth.lots.push(`${7001 + n / 10}`);
    const word = `${800_001 + n}`;
    const before = truth.words.filter((one) => one.row === row);
    const said = `${pick(says)} ${word} ${truth.lots.at(-1)}`;
    truth.words.push({ word, row, thread: thread.id, version: before[0] ? before.at(-1)!.version + 1 : 0, who, turn: before[0]?.turn ?? thread.turn, text: said });
    (words[trap] ??= []).push(word);
    if (on.now() < latest) (words['said after the clock went back'] ??= []).push(word);
    else latest = on.now();
    return said;
  };
  /** Two texts of one row stand under one version. */
  const together = () => { truth.words.at(-1)!.version = truth.words.at(-2)!.version; };
  const turn = async (thread: Thread, status: string, more: object = {}) => {
    if (status === 'running') Object.assign(thread, { turn: next('run-'), busy: true });
    else thread.busy = false;
    await t3('turn', thread.id, thread.turn, status, more);
  };
  const say = async (thread: Thread, who: string, more: object = {}, trap?: string, row = next('m'), before = '') => {
    await t3('says', thread.id, row, before + text(thread, `messages/${row}`, who, trap), { run: thread.turn, ...more });
    changed.set(row, on.now());
    return row;
  };
  const opens = async (project = pick(projects)[0], copied = false) => {
    const thread: Thread = { id: next('t'), project, turn: '', busy: false, copied };
    threads.push(thread);
    truth.titles[thread.id] = `${pick(says)}, ${thread.id}`;
    await t3('thread', thread.id, project, truth.titles[thread.id]);
    if (!copied) {
      await turn(thread, 'running');
      await turn(thread, 'completed');
    }
    return thread;
  };
  /** One in which something may still be said. */
  const one = () => pick(threads.filter(({ id, copied }) => !copied && !shut.includes(id)));
  const pass = async (seconds: number) => {
    await world.pass(seconds);
    const isFull = takers.note().trouble?.lostFrom !== undefined;
    if (isFull && !wasFull) count('the disk of the laptop was full');
    wasFull = isFull;
    if (!takers.lives()) {
      count('the taker was killed');
      await taker('start');
    }
  };
  /** The clock goes on around a move, and what is said behind it begins another turn. */
  const goes = async (thread: Thread, project = pick(projects.filter(([id]) => id !== thread.project))[0]) => {
    if (thread.busy) await turn(thread, 'completed');
    await world.pass(1);
    thread.project = project;
    await t3('moves', thread.id, project);
    await world.pass(1);
    await turn(thread, 'running');
    await turn(thread, 'completed');
  };
  /** A project of another area. */
  const far = (thread: Thread) => pick(projects.filter(([id]) => areaOf[id] !== areaOf[thread.project]))[0];
  const calls = async (thread: Thread) => {
    await t3('entry', thread.id, next('e'), 'command_execution', { run: thread.turn, input: 'ls crates', output: 'three crates' });
    await t3('helper', thread.id, next('h'), { run: thread.turn, title: 'Count the crates' });
    await t3('box', thread.id, next('b'), { run: thread.turn });
  };
  /** A turn, words, a command, a helper and a question box on both sides of a move that no look saw. */
  const goesBetween = async (thread: Thread, project = far(thread)) => {
    if (!thread.busy) await turn(thread, 'running');
    await say(thread, PERSON);
    await calls(thread);
    await goes(thread, project);
    await say(thread, PERSON);
    await calls(thread);
  };
  /** What an agent was still writing, it ends. */
  const finish = async () => { for (const { thread, row, text, more } of writing.splice(0)) await t3('says', thread.id, row, `${text} at last`, more); };
  const fill = async (what: string, times: number) => {
    count('the disk of the store was full', awaited - on.toFail());
    await does('fill', what, times);
    awaited = on.toFail();
  };
  /** The original stands in the archive once mill has brought it, and says who wrote. A program that was killed over it is asked again. */
  const brings = async (word: string, said: string, at: string, role: string, who: string) => {
    const kept = { id: next('o'), role, text: said, createdBy: role === 'user' ? 'user' : 'agent', creationSource: role === 'user' ? 'web' : 'provider' };
    const id = `messages/${kept.id}`;
    const row = { payload_json: JSON.stringify(kept), message_id: kept.id, thread_id: 'far', run_id: 'run-0', created_at: at, updated_at: at };
    const things = [{ area: areaOf[home]!, source: 't3', place: 'far', id, version: at, said: at, text: rowText({ id, row }) }];
    truth.words.find((one) => one.word === word)!.who = who;
    for (let tries = 0; tries < 5; tries++) if (((await on.bring(things, other)).said as string[])[0] === 'here') return;
    throw new Error('the original was not taken');
  };
  const copied = async (hasOriginal: boolean) => {
    const thread = await opens(home, true);
    const at = `2026-12-01T10:00:00.${String(ids).padStart(3, '0')}Z`;
    const [role, who] = pick([['user', PERSON], ['assistant', AGENT]] as const);
    const row = next('m');
    const said = text(thread, `messages/${row}`, NOBODY!, `copied, ${hasOriginal ? 'with' : 'without'} its original`);
    const { word } = truth.words.at(-1)!;
    await t3('says', thread.id, row, said, { role, run: null, creationSource: 'server', at });
    if (hasOriginal) originals.push(() => brings(word, said, at, role, who!));
  };
  const away = async () => {
    const thread = await opens();
    const said = await say(thread, PERSON, {}, 'deleted while the store was away').then(() => truth.words.at(-1)!.word);
    await taker('unplugs', true);
    await pass(2 * MINUTE);
    if (!on.held(areaOf[thread.project]!).some((one) => one.text.includes(said))) count('deleted before the store had it');
    await t3('deletes', thread.id);
    threads.splice(threads.indexOf(thread), 1);
    await pass(MINUTE);
    await taker('unplugs', false);
  };

  const acts = {
    types: async () => { await say(one(), PERSON, { creationSource: pick(['web', 'mobile']) }); },
    answers: async () => {
      const thread = one();
      const row = await say(thread, AGENT!, BY_AGENT);
      answers.push({ thread, row, run: thread.turn });
      await t3('entry', thread.id, next('e'), 'assistant_message', { run: thread.turn, messageId: row });
    },
    /** The person writes while the agent works. */
    interrupts: async () => {
      const thread = one();
      if (!thread.busy) await turn(thread, 'running');
      await say(thread, PERSON, { creationSource: 'mobile' }, 'said to a busy agent');
    },
    ends: async () => {
      for (const thread of threads) if (thread.busy) await turn(thread, 'completed');
      await finish();
    },
    takesBack: async () => {
      const thread = one();
      truth.back.add(thread.turn);
      await turn(thread, 'rolled_back');
      await turn(thread, 'running');
    },
    quotes: async () => {
      const thread = one();
      const row = next('m');
      const encoded = (who: string, trap: string) => encodeURIComponent(text(thread, `messages/${row}`, who, trap)).replaceAll('%20', '+');
      const link = `[the agent](t3-citation:${thread.id}/answer?text=${encoded(AGENT!, 'a passage')}&comment=${encoded(PERSON, 'a comment on a quotation')})`;
      together();
      await t3('says', thread.id, row, link, { run: thread.turn });
    },
    /** T3 may repeat the box in a message, and only there says that an agent answered. */
    asksInABox: async (repeats = pick(['', 'user', 'agent'])) => {
      const thread = one();
      const row = next('e');
      const question = text(thread, `turn_items/${row}`, AGENT!);
      const byAgent = repeats === 'agent';
      const answer = text(thread, `turn_items/${row}`, byAgent ? AGENT! : ANSWERING, `an answer in a box${byAgent ? ', of an agent' : ''}`);
      together();
      await t3('entry', thread.id, row, 'user_input_request', { run: thread.turn, requestId: row, questions: [{ id: 'when', question }], questionAnswer: { answers: { [question]: answer } } });
      await t3('box', thread.id, row, { run: thread.turn });
      if (!repeats) return;
      count('a box that a message repeats');
      await t3('says', thread.id, `async-answer:${row}`, `${question}\n${answer}`, { run: thread.turn, createdBy: repeats, creationSource: byAgent ? 'mcp' : 'web' });
    },
    attachesOnly: async () => {
      const thread = one();
      truth.unsaid = [['additional', 'attached']];
      count('a file without a word');
      await t3('says', thread.id, next('m'), ONLY_ATTACHED, { run: thread.turn, attachments: [{ type: 'image' }] });
    },
    /** It has the person's role, and most of it somebody else wrote. */
    sends: async (what = pick(Object.keys(SENT))) => {
      const { who, more, id = '', before } = SENT[what]!;
      await say(one(), who, more, what, id + next('m'), before);
    },
    /** A program begins a turn, and nothing comes of it. */
    beginsEmpty: async () => {
      const thread = one();
      if (thread.busy) await turn(thread, 'completed');
      await turn(thread, 'running');
      await say(thread, PROGRAM!, { createdBy: 'system', creationSource: 'server', notification: { outcome: 'ended' } }, 'a turn that stayed empty');
      await turn(thread, 'completed');
    },
    begins: async () => {
      const thread = one();
      if (!thread.busy) await turn(thread, 'running');
      const row = next('m');
      const said = text(thread, `messages/${row}`, AGENT!);
      const more = { run: thread.turn, ...BY_AGENT };
      writing.push({ thread, row, text: said, more });
      await t3('says', thread.id, row, said.slice(0, 12), { ...more, streaming: true });
    },
    /** An answer of any time before gets another text. */
    changes: async (): Promise<void> => {
      const open = answers.filter(({ thread }) => threads.includes(thread) && !shut.includes(thread.id));
      if (!open.length) return acts.answers();
      const { thread, row, run } = pick(open);
      if (on.now() < changed.get(row)!) count('a text was changed at an earlier time than before');
      await say(thread, AGENT!, { ...BY_AGENT, run }, 'a text that was changed', row);
    },
    cuts: async (where = pick(['end', 'middle'])) => {
      const thread = one();
      const row = next('m');
      await t3('says', thread.id, row, `${text(thread, `messages/${row}`, AGENT!, 'a text that T3 cut')} ${SIGN} and so on for many pages`, { run: thread.turn, ...BY_AGENT });
      if (below(2)) await pass(MINUTE);
      await t3('cuts', thread.id, row, SIGN, where);
    },
    works: async () => {
      const thread = one();
      if (below(2)) await calls(thread);
      else await t3('entry', thread.id, next('e'), 'hologram', { run: thread.turn, shape: 'a pallet' });
    },
    talks: async (times = 5 + below(20)) => {
      const thread = await opens();
      for (let n = 0; n < times; n++) await (n % 2 ? say(thread, AGENT!, BY_AGENT) : say(thread, PERSON));
    },
    opens: async () => { await say(await opens(), PERSON); },
    goes: async () => { await goes(one()); },
    /** Nobody can read T3 while a thread goes to another project. */
    goesUnseen: async () => {
      await t3('not', 'busy');
      await goesBetween(one());
      await pass(MINUTE);
      await t3('not');
    },
    /** The folder changes and the project does not, for one thread or for all of a project. T3 writes a move for each of them. */
    changesFolder: async () => {
      const thread = one();
      count('another folder, and no other project');
      await goesBetween(thread, thread.project);
      for (const { id, project } of threads) if (project === thread.project) await t3('repairs', id);
    },
    /** T3 is busy, and each command takes up to half a minute. */
    goesSlowly: async (isUnseen = below(2) === 0) => {
      count('commands that took their time');
      isSlow = true;
      await (isUnseen ? acts.goesUnseen() : goesBetween(one()));
      isSlow = false;
    },
    goesAtOnce: async () => {
      count('moved before its first look');
      await goesBetween(await opens());
    },
    goesThereAndBack: async () => {
      const thread = one();
      const { project } = thread;
      count('there and back between two looks');
      await goesBetween(thread);
      await goesBetween(thread, project);
    },
    /** Of a project that T3 has no more only its deleted row says whose the first words were. */
    dropsProject: async () => {
      const project = next('p');
      const title = `The annex ${project}`;
      Object.assign(truth.areaOf, { [project]: areaOf[home] });
      Object.assign(truth.called, { [title]: areaOf[home] });
      count('a project that was deleted');
      await t3('project', project, `/work/${home}/${project}`, title);
      await goesBetween(await opens(project));
      await t3('drops', project);
    },
    deletedWhileAway: away,
    copiedWithOriginal: () => copied(true),
    copiedWithoutOriginal: () => copied(false),
    bringsOriginals: async () => { for (const brings of originals.splice(0)) await brings(); },
    elsewhere: () => t3('elsewhere'),
    /** T3 has another form for a while. */
    changesForm: async () => {
      const since = on.now();
      // A round that waits for an answer looked before the change, and writes its note after it.
      const isFree = Math.abs(Date.parse(since) - Date.parse(takers.note().at)) <= MINUTE * 1000;
      await t3('not', 'changed');
      await say(one(), PERSON);
      await pass(2 * MINUTE);
      const { at, heard, trouble } = takers.note();
      if (isFree && at > since && heard === 'heard' && trouble.t3?.why !== 'changed') wrong.push('nobody told that T3 has another form');
      count('T3 changed its form');
      await t3('not');
    },
    /** The beat is cut, or the delivery behind it. */
    breaks: async (how = pick(BREAKS), later = below(3) ? 1 : 0) => {
      await does('breaks', how, name, later);
      await say(one(), PERSON);
      await pass(MINUTE);
      if (takers.note().heard !== 'heard') count('the line broke');
      if (below(2)) await does('arrive');
    },
    setsClock: async (by = pick([HOUR, -HOUR, -10 * MINUTE, 3 * MINUTE])): Promise<void> => {
      if (by < 0) count('the clock was set back');
      const before = on.now();
      // No two looks have one moment, so it is known which of them a note speaks of.
      await does('set', new Date(Date.parse(on.now()) + by * 1000 + 1 + below(997)).toISOString());
      furthest = before > furthest ? before : furthest;
      if (on.now() < furthest) truth.twice.push([on.now(), furthest]);
      if (by < 0) await acts.changes();
    },
    killsWriter: async () => {
      await does('kill', 'writer', pick(['before', 'done', 'after']));
      await say(one(), PERSON);
    },
    killsTaker: async () => {
      await taker('kill', 1 + below(40), pick(['before', 'after']));
      await taker('start');
    },
    fillsStore: async (what = pick(['records', 'register', 'places', 'index', 'note', 'file'])) => {
      await fill(what, 1 + below(3));
      await say(one(), PERSON);
    },
    /** Somebody asks before it is made again. */
    losesIndex: async () => {
      count('the index was gone');
      await does('lose', 'index');
      wrong.push(...(await afterMove()).map((one) => `without an index: ${one}`));
      await does('kill', 'writer', 'before');
      await say(one(), PERSON);
    },
    fillsTaker: async (full = pick([true, 'to shrink', false])) => {
      await (full ? taker('full', full) : taker('room', 1 + below(2000)));
      await say(one(), PERSON);
    },
    frees: async () => {
      await taker('full', false);
      await taker('room', 1_000_000);
    },
    /** The writer ends over this one, as often as it is brought. Once it is put aside, it may get another text, which comes in. */
    chokes: async (isChanged = below(2) === 1) => {
      if (choked.length) return;
      choked.push(`${800_001 + truth.words.length}`);
      await does('fault', 'writer', choked[0], 'always');
      const thread = one();
      const row = await say(thread, AGENT!, BY_AGENT);
      if (!isChanged) return;
      await pass(5 * MINUTE);
      count('put aside, and then changed');
      await say(thread, AGENT!, { ...BY_AGENT }, 'a text that was changed', row);
    },
    /** The disk does not give back the rows of a thread. */
    spoils: async () => {
      if (shut.length) return;
      const thread = await opens();
      await say(thread, PERSON);
      shut.push(thread.id);
      await t3('spoils', thread.id);
    },
    /** The laptop's taker begins with an empty folder. */
    setsUpAnew: async () => {
      forgetLooks(truth);
      count('the taker was set up anew');
      await taker('kill');
      await taker('loses');
      await taker('start');
    },
  };

  /** A thread goes to another area, the taker begins anew before it saw that, and an hour later somebody writes there. */
  const goesBeforeAnew = async () => {
    const thread = one();
    await goes(thread, far(thread));
    await acts.setsUpAnew();
    await pass(HOUR);
    await say(thread, PERSON);
  };

  /** One act, and then some time, and what always has to hold. */
  const act = async <K extends keyof typeof acts>(what: K, ...given: Parameters<typeof acts[K]>) => {
    await (acts[what] as (...all: typeof given) => Promise<void>)(...given);
    await pass(20 + below(130));
    wrong.push(...(await afterMove()).map((one) => `after ${what}: ${one}`));
  };
  /** Everything is mended but what cannot be read, and then that as well. */
  const evening = async () => {
    await acts.ends();
    await acts.bringsOriginals();
    await taker('unplugs', false);
    await does('arrive');
    await t3('not');
    await acts.frees();
    await fill('records', 0);
    // A taker that is still to be killed dies in here, and is started again before the quiet.
    await pass(5 * MINUTE);
    if (choked.length || shut.length) {
      // The newest thread is looked at first, so one that cannot be read stands before the others.
      await say(one(), PERSON);
      await world.pass(1);
      for (const thread of threads.filter(({ id }) => shut.includes(id))) await say(thread, PERSON);
      // What the writer died over is tried again after an hour.
      await pass(65 * MINUTE);
      wrong.push(...(await atRest(13, [...choked, ...shut])).wrong);
      count('something could not be read');
    }
    await does('mend');
    for (const id of shut) await t3('spoils', id, false);
    // The store puts a thing aside for a day.
    if (choked.length) await world.skip(24 * HOUR);
    await pass(2 * HOUR);
    const end = await atRest(14);
    wrong.push(...end.wrong, ...takers.faults.map((one) => `the taker fell over ${one}`));
    count('a word that the first line answers for', judged.answeredFor());
    count('a delivery was cut', takers.unheard());
    count('the writer was killed', on.killed.length);
    count('waits between two areas', end.between);
    for (const [trap, all] of Object.entries(words)) count(trap, all.filter((word) => end.found.has(word)).length);
    return { wrong, counts, journal: world.journal, truth, on, inOrder };
  };

  for (const project of projects) await t3('project', ...project);
  // It was moved long before anybody looked.
  await goesBetween(await opens(home));
  await taker('start');
  await pass(MINUTE);
  await opens(home);
  for (const what of ['interrupts', 'quotes', 'copiedWithOriginal', 'bringsOriginals', 'copiedWithoutOriginal'] as const) await act(what);
  await act('asksInABox', 'user');
  return { act, evening, acts, goesBeforeAnew, world, on, truth, pick };
}
export type Act = keyof Awaited<ReturnType<typeof openDay>>['acts'];

/** How often each act comes, against the others. */
const OFTEN: Partial<Record<Act, number>> = { types: 4, answers: 3, interrupts: 2, ends: 2, quotes: 2, setsClock: 2, goes: 2, goesUnseen: 2, breaks: 3, killsWriter: 2, killsTaker: 2, frees: 2, copiedWithOriginal: 2 };
/** A day of so many acts by chance. The same seed gives the same day. */
export async function randomDay(start: Start, seed: string, length: number) {
  const day = await openDay(start, seed);
  const all = (Object.keys(day.acts) as Act[]).flatMap((one) => Array.from({ length: OFTEN[one] ?? 1 }, () => one));
  for (let n = 0; n < length; n++) await day.act(day.pick(all));
  return day.evening();
}

/** The archive that these moves leave in a new world. */
export async function playedBack(start: Start, seed: string, journal: string[], truth: Truth) {
  const world = await openWorld({ ...start.world, seed });
  await world.play(journal.map((one) => JSON.parse(one) as Move));
  return archiveOf(world.on(start.on), truth);
}
