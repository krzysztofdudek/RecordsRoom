import type { Kind, Line, Part } from './holds.ts';
import { isByAProgram, type Said, type Who } from './who.ts';

/** Gathers what one line holds and says, for a program whose lines are known by their type alone. `noted`: for whom an older archive took whoever wrote it. */
export function gathering(noted: Who) {
  const found = new Map<string, Part>();
  const said: Said[] = [];
  let isPrompt = false;
  let strange = false;
  let unread = false;
  const hold = (is: Kind, id?: unknown) => {
    const part = typeof id === 'string' && id ? { is, id } : { is };
    found.set(JSON.stringify(part), part);
  };
  /** Something stands in it that nobody knows here, and that may be what somebody said. */
  const wonder = () => { strange = unread = true; };
  return {
    hold, wonder,
    /** `who` stays as it was noted, unless the line itself tells it. */
    say: (text: unknown, id: unknown, who: Who = noted) => {
      if (text === undefined || text === null || text === '') return;
      hold('words', id);
      if (typeof text !== 'string') return wonder();
      isPrompt ||= !said.length && who !== 'an agent' && isByAProgram(text);
      said.push({ who: isPrompt ? 'a program' : who, text });
    },
    /** A document that somebody gave, which is not read. */
    given: (id: unknown) => {
      hold('document given', id);
      unread = true;
    },
    line: (): Line => ({ holds: { parts: [...found.values()], ...strange ? { strange } : {} }, said, ...unread ? { unread } : {} }),
  };
}
