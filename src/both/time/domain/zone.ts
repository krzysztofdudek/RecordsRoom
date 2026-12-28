/** A zone by the name that computers give it, or UTC for one that nobody knows here. */
export function zoneFrom(said: unknown) {
  const zone = typeof said === 'string' && said ? said : 'UTC';
  try {
    partsOf(0, zone);
    return zone;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return 'UTC';
  }
}

/** Made once for a zone, for that takes far longer than to read a moment with it. */
const formats = new Map<string, Intl.DateTimeFormat>();
function formatOf(zone: string) {
  const format = formats.get(zone) ?? new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  // One zone has many spellings, and whoever asks chooses.
  if (formats.size >= 20) formats.clear();
  formats.set(zone, format);
  return format;
}

type Parts = Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', string>;
/** A page is put together anew for each entry that may still fit, with the same moments again. */
const read = new Map<string, Parts>();
function partsOf(at: number, zone: string) {
  const known = read.get(`${at} ${zone}`);
  if (known) return known;
  const parts = Object.fromEntries(formatOf(zone).formatToParts(at).map(({ type, value }) => [type, value])) as Parts;
  if (read.size >= 1000) read.clear();
  read.set(`${at} ${zone}`, parts);
  return parts;
}

/** A moment as somebody in that zone reads it: `14 December 2026` and `16:12`. */
export function momentIn(at: string, zone: string) {
  const { day, month, year, hour, minute } = partsOf(Date.parse(at), zone);
  return { day: `${day} ${month} ${year}`, time: `${hour}:${minute}` };
}

/** What the clock on the wall there says, as if it stood in UTC. */
const wallOf = (at: number, zone: string) => {
  const { day, month, year, hour, minute, second } = partsOf(at, zone);
  return Date.parse(`${day} ${month} ${year} ${hour}:${minute}:${second} UTC`);
};
/** The day on which that moment lies there, as `2026-12-14`. */
export const dayIn = (at: string, zone: string) => new Date(wallOf(Date.parse(at), zone)).toISOString().slice(0, 10);
/** When a day begins there, or when it is this time of it. Twice, for the clocks may have been changed between the guess and the day. */
export function beginningOf(day: string, zone: string, time = '00:00') {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  const near = (at: number) => wanted - (wallOf(at, zone) - Math.floor(at / 1000) * 1000);
  return near(near(wanted));
}
