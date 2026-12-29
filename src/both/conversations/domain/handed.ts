import { fieldsOf, fromJson } from '../../json.ts';
import type { Line } from './holds.ts';
import { notedWho } from './older.ts';
import type { Said, Who } from './who.ts';

type Fields = Record<string, unknown>;
const isText = (said: unknown): said is string => typeof said === 'string' && said !== '';
const listOf = (said: unknown): unknown[] => Array.isArray(said) ? said : [];

/** Whose words these are: the noted one counts, else `self` for the person, and else a name. */
function sayingIn(thing: Fields, asPerson: Who): Omit<Said, 'text'> {
  const { person, self, signed } = thing;
  const noted = notedWho(thing);
  const mine = self === true ? asPerson : undefined;
  const who = noted !== 'nobody knows who' ? noted : mine ?? (isText(person) ? 'another person' : noted);
  if (signed === false && who.startsWith('the person')) return { who: "written down as the person's, not signed" };
  return { who, ...isText(person) && who !== 'an agent' && who !== 'a program' ? { name: person } : {} };
}

/**
 * What a message, a mail, an event, a meeting, an answer or a reason says that an older archive handed over, and nothing for
 * any other kind. One that was taken back there says nothing any more.
 */
export function handedLine(text: string): Line | undefined {
  const thing = fieldsOf(fromJson(text));
  const { kind, words, title, question, lines, withdrawn, files } = thing;
  if (!['message', 'mail', 'event', 'meeting', 'answer', 'reason'].includes(String(kind))) return undefined;
  if (withdrawn === true) return { holds: { parts: [] }, said: [] };
  const spoken = listOf(lines).map(fieldsOf);
  const known = [...lines === undefined ? [] : [Array.isArray(lines)], ...words === undefined ? [] : [typeof words === 'string'], ...spoken.map((one) => typeof one.words === 'string')].every(Boolean);
  const { by, text: asked } = fieldsOf(question);
  const said: Said[] = [
    ...isText(asked) ? [{ who: 'an agent' as const, ...isText(by) ? { name: by } : {}, text: asked }] : [],
    ...isText(question) ? [{ who: 'nobody knows who' as const, text: question }] : [],
    ...isText(words) ? [{ ...sayingIn(thing, kind === 'answer' ? 'the person, answering' : 'the person, typed'), text: words }] : [],
    ...spoken.flatMap((one) => isText(one.words) ? [{ ...sayingIn(one, 'the person, spoken'), text: one.words }] : []),
  ];
  // Nobody looks into an attached file.
  const unread = !known || listOf(files).length > 0;
  return { holds: { parts: said.length ? [{ is: 'words' }] : [], ...known ? {} : { strange: true } }, said, ...isText(title) ? { title: { text: title } } : {}, ...unread ? { unread } : {} };
}
