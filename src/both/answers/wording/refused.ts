import { plain } from './fence.ts';

/** What is wrong with a question, and `about` which part of it. */
export type Refusal = { refused: 'no words' | 'too many words' | 'no such filter' | 'no such value' | 'no such limit' | 'no such key' | 'no such page'; about?: string };
const FILTERS = 'who, name, source, collection, computer, project, day, from, to, as-of';

function because({ refused, about = '' }: Refusal, isPart: boolean) {
  const said = plain(about);
  switch (refused) {
    case 'no words': return 'There is no word in the question that could be looked for.';
    case 'too many words': return 'A question has at most 50 words.';
    case 'no such filter': return `There is no filter "${said}". There are: ${FILTERS}.`;
    case 'no such value': return `The filter "${said}" cannot be read. A day is written as 2026-12-14, and who is person, another person, agent, program, file or nobody.`;
    case 'no such limit': return 'A question asks for 1 to 50 results.';
    case 'no such key': return isPart ? `No such key in what could be looked at: ${said}.` : `No such key here: ${said}.`;
    case 'no such page': return 'A page is asked for with a key, or with --next, and with whole numbers of entries.';
  }
}
export const refused = (what: Refusal, isPart = false) => ({ ...what, lines: [because(what, isPart)] });
