import { isDay, type Answer, type ListsAsked } from '../../both/line/offers.ts';
import type { makeCheck } from '../app/check.ts';
import type { makeComputers } from '../app/computers.ts';
import type { makeOlder } from '../app/older.ts';
import type { makeOlderLists } from '../app/older-lists.ts';
import type { makeOpen } from '../app/open.ts';
import type { makeWaiting } from '../app/waiting.ts';

const HELP = `records find <word> <word>    search by single words: two or three find more than a sentence
records read <key>            a result, and what stands around it: --before 5 --after 5, --whole, --exact
records read --next <key>     what goes on with a page
records check                 how it is on this computer, and what to do about it
records open                  the state, and on the first day the choice of a passphrase: only the person, in a terminal of their own
records open waiting          whose the conversations are that wait on this computer, and which stay there: only the person
records open copies accept    what the last copy lacks, and the yes to it: only the person
records open restore <copy>   goes back to the nightly copy, called as the state calls it: only the person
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
    else {
      const said = given ?? typed[++at] ?? '';
      more.set(name, COUNTS.has(name) ? said.trim() ? Number(said) : null : said);
    }
  }
  const isJson = more.delete('json');
  // There is no search by meaning yet, so every one is by words.
  if (does === 'find' && more.get('by') === 'words') more.delete('by');
  if (does === 'find' && words.length) return { question: { ...Object.fromEntries(more), words }, isJson };
  if (does === 'read' && (words.length === 1 || !words.length && more.has('next'))) return { question: { ...Object.fromEntries(more), ...words.length ? { read: words[0] } : {} }, isJson };
  return undefined;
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

/** A line in a terminal: what is printed, and the exit code. */
export async function terminalDoor({ records, open, waiting, older, olderLists, computers, check }: { records: (question: object) => Promise<Answer>; open: ReturnType<typeof makeOpen>; waiting: ReturnType<typeof makeWaiting>; older: ReturnType<typeof makeOlder>; olderLists: ReturnType<typeof makeOlderLists>; computers: ReturnType<typeof makeComputers>; check: ReturnType<typeof makeCheck> }, typed: string[]): Promise<{ code: number; text: string }> {
  const word = typed.join(' ');
  const copy = word.startsWith(RESTORE) ? word.slice(RESTORE.length).trim() : undefined;
  const opens = copy === undefined ? OPENS[word] : 'restore';
  if (opens) {
    const { came, lines } = await open(opens, copy);
    return { code: CAME[came], text: lines.join('\n') };
  }
  const [first, second, number, ...says] = typed;
  if (first === 'open' && second === 'waiting' && (number === undefined || NUMBER.test(number))) {
    const { came, lines } = await waiting(number, says.join(' ').trim() || undefined);
    return { code: CAME[came], text: lines.join('\n') };
  }
  if (word === 'check') {
    const { is, lines } = await check();
    return { code: HEALTH[is], text: lines.join('\n') };
  }
  const lists = listsIn(typed);
  if (lists) {
    const { came, lines } = await olderLists(lists);
    return { code: CAME[came], text: lines.join('\n') };
  }
  const joins = await (olderIn(older, typed) ?? joiningIn(computers, typed));
  if (joins) return { code: CAME[joins.came], text: joins.lines.join('\n') };
  const asked = questionIn(typed);
  if (!asked) return { code: typed[0] === 'help' ? 0 : 2, text: HELP };
  const { lines, ...said } = await records(asked.question);
  const looked = (said as { looked?: string }).looked ?? '';
  return { code: 'refused' in said ? 2 : CODES[looked] ?? 1, text: asked.isJson ? JSON.stringify(said) : lines.join('\n') };
}
