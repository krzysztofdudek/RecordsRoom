import { fieldsOf, fromJson } from '../../json.ts';
import type { Line } from './holds.ts';
import type { Said } from './who.ts';

const isText = (one: unknown): one is string => typeof one === 'string' && one !== '';
const listOf = (one: unknown): unknown[] => Array.isArray(one) ? one : [];

/** Where an answer of Front Desk stands, by its mark: `141/2` is the second to question 141, and `W12` are words to the coordinator. Nothing for any other word. */
export function deskPlace(mark: unknown) {
  const [, item] = typeof mark === 'string' ? /^(\d+(?=\/\d+$)|W\d+$)/.exec(mark) ?? [] : [];
  return item === undefined ? undefined : `front-desk/${item}`;
}

/** What the person picked, in words. Front Desk counts the choices from 1, and at a consent the first one agrees. */
function picked(kind: unknown, options: unknown, pick: unknown) {
  if (typeof pick !== 'number') return undefined;
  if (kind === 'consent') return pick === 1 ? 'Agreed.' : 'Not agreed.';
  return kind === 'steps' ? 'Done.' : fieldsOf(listOf(options)[pick - 1]).choice;
}

/** An answer of Front Desk, or words to its coordinator, as the taker lays it down: what was asked and what the person gave. */
export function deskLine(text: string): Line | undefined {
  const { person, question, proof, ended } = fieldsOf(fromJson(text));
  const { words, pick } = fieldsOf(fieldsOf(proof).text);
  if (words !== null && typeof words !== 'string') return undefined;
  const { project, kind, shown } = fieldsOf(question);
  const { short, context, details, options, agree, steps, text: put } = fieldsOf(shown);
  // The question itself comes last, for by the last sentence a short answer is found.
  const asked = [context, details, ...listOf(options).map((one) => fieldsOf(one)).map(({ choice, leads }) => [choice, leads].filter(isText).join(': ')), fieldsOf(agree).text, ...listOf(steps).map((one) => fieldsOf(one).text), put].filter(isText).join('\n\n');
  const given = [picked(kind, options, pick), words].filter(isText).join('\n');
  const said: Said[] = [
    ...asked ? [{ who: 'an agent' as const, ...isText(project) ? { name: project } : {}, text: asked }] : [],
    ...given ? [{ who: 'the person, answering' as const, ...isText(person) ? { name: person } : {}, text: given }] : [],
  ];
  const { at, why } = fieldsOf(ended);
  return { holds: { parts: said.length ? [{ is: 'words' }] : [] }, said, ...isText(short) ? { title: { text: short } } : {}, ...isText(at) ? { back: { at, why: why === 'replaced' ? 'changed' as const : 'taken back' as const } } : {} };
}
