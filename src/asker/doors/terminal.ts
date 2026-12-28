import type { Answer } from '../../both/line/offers.ts';
import type { makeOpen } from '../app/open.ts';

const HELP = `records find <word> <word>    search by single words: two or three find more than a sentence
records read <key>            a result, and what stands around it: --before 5 --after 5, --whole, --exact
records read --next <key>     what goes on with a page
records open                  the state, and on the first day the choice of a passphrase: only the person, in a terminal of their own
records passphrase            a new passphrase, on the computer that keeps the archive: only the person`;
const COUNTS = new Set(['limit', 'before', 'after']);
const PLAIN = new Set(['whole', 'exact']);
const CAME = { done: 0, 'not-done': 1, person: 4 };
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

/** A line in a terminal: what is printed, and the exit code. */
export async function terminalDoor({ records, open }: { records: (question: object) => Promise<Answer>; open: ReturnType<typeof makeOpen> }, typed: string[]): Promise<{ code: number; text: string }> {
  const word = typed.join(' ');
  if (word === 'open' || word === 'open state' || word === 'passphrase') {
    const { came, lines } = await open(word === 'passphrase' ? word : 'open');
    return { code: CAME[came], text: lines.join('\n') };
  }
  const asked = questionIn(typed);
  if (!asked) return { code: typed[0] === 'help' ? 0 : 2, text: HELP };
  const { lines, ...said } = await records(asked.question);
  const looked = (said as { looked?: string }).looked ?? '';
  return { code: 'refused' in said ? 2 : CODES[looked] ?? 1, text: asked.isJson ? JSON.stringify(said) : lines.join('\n') };
}
