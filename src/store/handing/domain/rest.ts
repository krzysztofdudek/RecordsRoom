/** A piece of a conversation, by all that finds it again: once it is gone, its time and its number say what stood next to it. */
export type Place = { id: string; at: string; number: number };
/** What a page goes on with. `key`: that of the conversation, or of the one thing. `after`: the last piece that was given. `end`: the last one that stood there at the first page. `letters`: so many of the next piece were given already, and of a file so many bytes. `exact`: as its source gave it. */
export type Rest = { key: string; after?: Place; end?: Place; letters: number; exact?: true };

const DAY = 24 * 60 * 60_000;
/** The Monday, in UTC, of the week of that moment. Day 0 was a Thursday. */
export function mondayOf(at: string) {
  const day = Math.floor(Date.parse(at) / DAY);
  return new Date((day - (day + 3) % 7) * DAY).toISOString().slice(0, 10);
}
