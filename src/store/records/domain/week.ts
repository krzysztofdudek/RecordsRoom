const DAY = 24 * 60 * 60_000;
/** A file with so many bytes of lines takes no more. */
export const FULL = 256 * 1024 * 1024;
const EARLIEST = Date.parse('2000-01-01T00:00:00Z');
/** How far a computer's clock may be off. */
const AHEAD = 5 * 60_000;

/** The one form of a time that counts. Without a zone it is in UTC, whatever that of this computer is. */
const TIME = /^(\d{4}-\d\d-\d\d)T\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)?$/;
/** The moment that a time names, or no number. */
export function toldBy(said = '') {
  const [, day = '', , zone] = TIME.exec(said) ?? [];
  // 30 February would be read as 2 March.
  const isDay = !!day && new Date(`${day}T00:00:00Z`).toJSON()?.startsWith(day);
  return isDay ? Date.parse(zone ? said : `${said}Z`) : NaN;
}

/** When a thing was said, or came in when the time it gives cannot be true. */
export function momentOf(said: string | undefined, came: string) {
  const told = toldBy(said);
  return told >= EARLIEST && told <= Date.parse(came) + AHEAD ? told : Date.parse(came);
}

/** The Monday, in UTC, of the week of that moment. */
export function weekOf(said: string | undefined, came: string) {
  const day = Math.floor(momentOf(said, came) / DAY);
  // Day 0 was a Thursday.
  return new Date((day - (day + 3) % 7) * DAY).toISOString().slice(0, 10);
}

/** Full, or its week is over and a day passed without anything for it. `lastCame` is when the piece of its highest number came. One without a piece is open. */
export const isClosed = (file: { week: string; bytes: number; lastCame?: string }, now: string, full: number) =>
  file.lastCame !== undefined && (file.bytes >= full || Date.parse(now) >= Date.parse(file.week) + 7 * DAY && Date.parse(now) - Date.parse(file.lastCame) >= DAY);
