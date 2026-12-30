import { isDay, meansFrom, type Answer, type ListsAsked } from '../../both/line/offers.ts';
import type { makeCheck } from '../app/check.ts';
import type { makeCollections, makeOpenCollections } from '../app/collections.ts';
import type { makeComputers } from '../app/computers.ts';
import type { makeHello } from '../app/hello.ts';
import type { makeLayDown } from '../app/lay-down.ts';
import type { makeOlder } from '../app/older.ts';
import type { makeOlderLists } from '../app/older-lists.ts';
import type { makeOpen } from '../app/open.ts';
import type { makeWaiting } from '../app/waiting.ts';

const HELP = `records find <word> <word>    search by single words: two or three find more than a sentence
records before-you-ask "<question>" --words <word> <word>
                              what the person said about it, before you ask them
  --question "<what you want to know>"    by the meaning of the question too, and by words alone with: --by words
  to narrow find:             --who, --name, --source, --collection, --computer, --project, --day, --from, --to, --as-of <day>
records read <key>            a result, and what stands around it: --before 5 --after 5, --whole, --exact
records read <key> --into <file>    a file of an older archive, or any thing, with all its bytes, into a new file here
records read --next <key>     what goes on with a page
records check                 how it is on this computer, and what to do about it
records collections           the collections that this computer brings
records collections add "<name>" <folder>          puts a folder in: --area <name>, --files <number>, --all with what Git leaves out
records collections rename "<name>" "<new name>"   or: records collections rest "<name>"
records open collections ["<name>"]                what waits for a yes, and the yes to it: only the person
records open                  the state, and on the first day the choice of a passphrase: only the person, in a terminal of their own
records open waiting          whose the conversations are that wait on this computer, and which stay there: only the person
records open copies accept    what the last copy lacks, and the yes to it: only the person
records open restore <copy>   goes back to the nightly copy, called as the state calls it: only the person
records open meaning on [<file>]     the search by meaning, with a model of your own, or: off, from 19:00 to 07:00 to count at night. Only the person
records open meaning at <address> <model>            new texts are counted by an Ollama there, or again by the archive's computer: here. Only the person
records older whose           what of an older archive on this computer has no known area
records older whose propose <file>                 proposes the areas for it, one line of JSON for each group or id
records open older whose [yes]                     that proposal with folders and titles, and the yes to it: only the person
records older lists <folder>  writes what came from an older archive into lists to compare by: --from <day> --to <day>, without the last
records open older lists <folder>    the same with what is kept apart: only the person
records passphrase            a new passphrase, on the computer that keeps the archive: only the person
records join                  to which archive this computer belongs, and what to type there to let it in
records join <computer> <address> <key>            turns this computer to the archive there
records computers add <computer> <key> [--anew]    lets that computer in, on the computer that keeps the archive`;
const COUNTS = new Set(['limit', 'before', 'after']);
const PLAIN = new Set(['whole', 'exact']);
/** What only the person types, by its words. */
const OPENS: Record<string, Parameters<ReturnType<typeof makeOpen>>[0]> = { open: 'open', 'open state': 'open', 'open copies accept': 'accept', passphrase: 'passphrase' };
const RESTORE = 'open restore';
const NUMBER = /^\d+(\.\d+)*$/;
const CAME = { done: 0, 'not-done': 1, person: 4 };
const HEALTH: Record<Awaited<ReturnType<ReturnType<typeof makeCheck>>>['is'], number> = { works: 0, broken: 1, new: 1, person: 4, 'not joined': 5 };
const CODES: Record<string, number> = { through: 0, nobody: 1, part: 3 };

/** What somebody typed, as a question, or nothing when it is none. The archive itself says what is wrong with a filter or a number. */
function questionIn([does, ...typed]: string[]): { question: object; isJson: boolean } | undefined {
  const words: string[] = [];
  const more = new Map<string, unknown>();
  for (let at = 0; at < typed.length; at++) {
    const one = typed[at]!;
    const [, name, given] = /^--([^=]+)(?:=(.*))?$/s.exec(one) ?? [];
    if (name === undefined) words.push(one);
    else if (name === 'json' || does === 'read' && PLAIN.has(name)) more.set(name, true);
    else if (name === 'words' && does === 'before-you-ask') {
      const all = given === undefined ? [] : [given];
      while (typed[at + 1] !== undefined && !typed[at + 1]!.startsWith('--')) all.push(typed[++at]!);
      more.set(name, all);
    }
    else {
      const said = given ?? typed[++at] ?? '';
      more.set(name, COUNTS.has(name) ? said.trim() ? Number(said) : null : said);
    }
  }
  const isJson = more.delete('json');
  if (does === 'find' && words.length) return { question: { ...Object.fromEntries(more), words }, isJson };
  // Its own `words` are what is typed behind `--words`, so a second wording without quotes is no question.
  if (does === 'before-you-ask' && words.length === 1) return { question: { words: [], ...Object.fromEntries(more), before: words[0] }, isJson };
  if (does === 'read' && (words.length === 1 || !words.length && more.has('next'))) return { question: { ...Object.fromEntries(more), ...words.length ? { read: words[0] } : {} }, isJson };
  return undefined;
}

/** What somebody wants of the search by meaning, or nothing when it is something else. */
function meaningIn([open, meaning, ...typed]: string[]) {
  if (open !== 'open' || meaning !== 'meaning') return undefined;
  const [first, second, third, fourth] = typed;
  if (first === 'here' && typed.length === 1) return { there: 'here' as const };
  if (first === 'at' && second && third && typed.length === 3) return { there: { address: second, model: third } };
  if (first === 'from' && third === 'to' && typed.length === 4) {
    const means = meansFrom({ from: second, to: fourth });
    return means && { means };
  }
  if (first === 'on' && typed.length > 1) return { means: 'on' as const, file: typed.slice(1).join(' ') };
  return typed.length === 1 && (first === 'on' || first === 'off') ? { means: first } as const : undefined;
}

/** The lists of an older archive that somebody wants, or nothing when it is something else. */
function listsIn(typed: string[]): ListsAsked | undefined {
  const isOpen = typed[0] === 'open';
  const [older, lists, folder, ...more] = isOpen ? typed.slice(1) : typed;
  if (older !== 'older' || lists !== 'lists' || !folder || folder.startsWith('--')) return undefined;
  const asked: ListsAsked = { folder, ...isOpen ? { withApart: true } : {} };
  for (let word = more.shift(); word !== undefined; word = more.shift()) {
    const day = more.shift();
    if (word !== '--from' && word !== '--to' || !isDay(day)) return undefined;
    asked[word === '--from' ? 'from' : 'to'] = day;
  }
  return asked;
}

/** What somebody typed so that a computer comes to an archive, or nothing when it is something else. */
function joiningIn(computers: ReturnType<typeof makeComputers>, [does, ...typed]: string[]) {
  const anew = typed.includes('--anew');
  const [first, second, third, ...more] = typed.filter((one) => one !== '--anew');
  if (does === 'join' && !typed.length) return computers.joined();
  if (does === 'join' && !anew && first && second && third && !more.length) return computers.join(first, second, third);
  if (does === 'computers' && first === 'add' && second && third && !more.length) return computers.add(second, third, anew);
  return undefined;
}

/** What somebody typed about the older archive of this computer, or nothing when it is something else. */
function olderIn(older: ReturnType<typeof makeOlder>, typed: string[]) {
  const word = typed.join(' ');
  if (word === 'older whose') return older.waits();
  if (word === 'open older whose' || word === 'open older whose yes') return older.opens(word.endsWith('yes'));
  const [first, second, third, path, ...more] = typed;
  return first === 'older' && second === 'whose' && third === 'propose' && path && !more.length ? older.proposes(path) : undefined;
}

/** What somebody typed about the collections of this computer, or nothing when it is something else. `at` gives a folder with its whole way. */
function collectionsIn([first, ...typed]: string[], at: (folder: string) => string): Parameters<ReturnType<typeof makeCollections>>[0] | undefined {
  if (first !== 'collections') return undefined;
  const words: string[] = [];
  const more: { area?: string; files?: number; all?: true } = {};
  for (let n = 0; n < typed.length; n++) {
    const one = typed[n]!;
    if (one === '--all') more.all = true;
    else if (one === '--area' && typed[n + 1]) more.area = typed[++n]!;
    else if (one === '--files' && /^\d+$/.test(typed[n + 1] ?? '')) more.files = Number(typed[++n]);
    else if (one.startsWith('--')) return undefined;
    else words.push(one);
  }
  const [does, name, second, ...rest] = words;
  if (rest.length) return undefined;
  if (does === undefined) return { does: 'list', ...more };
  if (does === 'add' && name && second) return { does, name, folder: at(second), ...more };
  if (does === 'rename' && name && second) return { does, name, to: second, ...more };
  return does === 'rest' && name && second === undefined ? { does, name, ...more } : undefined;
}

/** A line in a terminal: what is printed, and the exit code. */
export async function terminalDoor({ records, layDown, open, waiting, older, olderLists, computers, check, hello, collections, openCollections, at, stamp }: { openCollections: ReturnType<typeof makeOpenCollections>; collections: ReturnType<typeof makeCollections>; at: (folder: string) => string; stamp?: () => string; records: (question: object) => Promise<Answer>; layDown: ReturnType<typeof makeLayDown>; open: ReturnType<typeof makeOpen>; waiting: ReturnType<typeof makeWaiting>; older: ReturnType<typeof makeOlder>; olderLists: ReturnType<typeof makeOlderLists>; computers: ReturnType<typeof makeComputers>; check: ReturnType<typeof makeCheck>; hello: ReturnType<typeof makeHello> }, typed: string[]): Promise<{ code: number; text: string }> {
  const word = typed.join(' ');
  const copy = word.startsWith(RESTORE) ? word.slice(RESTORE.length).trim() : undefined;
  const meaning = meaningIn(typed);
  const opens = meaning ? 'there' in meaning ? 'counting' : 'meaning' : copy === undefined ? OPENS[word] : 'restore';
  if (opens) {
    const { came, lines } = await open(opens, meaning ?? (copy === undefined ? {} : { copy }));
    return { code: CAME[came], text: lines.join('\n') };
  }
  const [first, second, number, ...says] = typed;
  if (first === 'open' && second === 'waiting' && (number === undefined || NUMBER.test(number))) {
    const { came, lines } = await waiting(number, says.join(' ').trim() || undefined);
    return { code: CAME[came], text: lines.join('\n') };
  }
  if (word === 'check') {
    const { is, lines } = await check();
    return { code: HEALTH[is], text: [...lines, ...stamp ? [stamp()] : []].join('\n') };
  }
  // The plugin types it at the start of a session, so the help leaves it out.
  if (word === 'hello') {
    const { came, lines } = await hello();
    return { code: CAME[came], text: lines.join('\n') };
  }
  if (typed[0] === 'open' && typed[1] === 'collections' && typed.length <= 3) {
    const { came, lines } = await openCollections(typed[2]);
    return { code: CAME[came], text: lines.join('\n') };
  }
  const about = collectionsIn(typed, at);
  if (about) {
    const { came, lines } = await collections(about);
    return { code: CAME[came], text: lines.join('\n') };
  }
  const lists = listsIn(typed);
  if (lists) {
    const { came, lines } = await olderLists(lists);
    return { code: CAME[came], text: lines.join('\n') };
  }
  const joins = await (olderIn(older, typed) ?? joiningIn(computers, typed));
  if (joins) return { code: CAME[joins.came], text: joins.lines.join('\n') };
  const [does, key, into, file, ...rest] = typed;
  if (does === 'read' && key && into === '--into' && file && !rest.length) {
    const { came, lines } = await layDown(key, at(file));
    return { code: CAME[came], text: lines.join('\n') };
  }
  const asked = questionIn(typed);
  if (!asked) return { code: typed[0] === 'help' ? 0 : 2, text: HELP };
  const { lines, ...said } = await records(asked.question);
  const looked = (said as { looked?: string }).looked ?? '';
  const unheard = typed[0] === 'before-you-ask' && looked === 'nobody' ? ['They may have said it before. Ask them, or try again later.'] : [];
  return { code: 'refused' in said ? 2 : CODES[looked] ?? 1, text: asked.isJson ? JSON.stringify(said) : [...lines, ...unheard].join('\n') };
}
