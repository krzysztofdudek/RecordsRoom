/** Who wrote a text, in the words in which it is told. */
export type Who =
  | 'the person, typed' | 'the person, typed or pasted' | 'pasted by the person' | 'the person, answering' | 'the person, spoken' | 'probably the person' | "written down as the person's, not signed"
  | 'another person' | 'an agent' | 'a program' | 'nobody knows who' | "the file's words";
/** `name`: that of whoever wrote it, when the source says one. */
export type Said = { who: Who; name?: string; text: string };

/** A program that sends an agent a prompt begins it so. Whoever else wrote such a beginning, it only takes a text away from the person. */
export const isByAProgram = (text: unknown) => typeof text === 'string' && text.trimStart().startsWith('[from a program:');

const WHOM: Record<string, readonly Who[]> = {
  person: ['the person, typed', 'the person, typed or pasted', 'pasted by the person', 'the person, answering', 'the person, spoken', 'probably the person', "written down as the person's, not signed"], 'another person': ['another person'], agent: ['an agent'], program: ['a program'], file: ["the file's words"], nobody: ['nobody knows who'],
};
/** All that somebody may be asked for by. */
export const isWhom = (word: string) => Object.hasOwn(WHOM, word);
export const whomOf = (who: Who) => Object.keys(WHOM).find((word) => WHOM[word]!.includes(who))!;

/** What each of them said, as one text for each. */
export const byWriter = (all: readonly Said[]): Said[] => [...Map.groupBy(all, ({ who, name }) => JSON.stringify([who, name])).values()].map((some) => ({ ...some[0]!, text: some.map(({ text }) => text).join('\n\n') }));
