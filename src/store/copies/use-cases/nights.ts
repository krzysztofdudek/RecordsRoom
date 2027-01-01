import type { DiskRoom } from '../../../both/room/offers.ts';
import type { Chance, Clock } from '../../../both/time/offers.ts';
import type { Records } from '../../records/offers.ts';
import { isWhole, lacking, missingFrom, settledOf, totalOf, untilNight, type Back, type Broken, type Failure, type Held, type Kept, type Lost, type Night, type Tried } from '../domain/night.ts';
import type { NightCopy } from '../ports/night-copy.ts';
import type { WayBack } from '../ports/way-back.ts';

/** `room` is that of the disk with the archive, `there` that of the one with the copies, and `floor` what stays free there. */
type Ports = { copy: NightCopy; way: WayBack; room: DiskRoom; there: DiskRoom; floor: number; records: Pick<Records, 'taken'>; clock: Clock; chance: Chance; zone: string };
/** So long the archive that was replaced stays. */
const DAY = 24 * 60 * 60_000;
const isRecent = ({ at }: Back, now: string) => Math.abs(Date.parse(now) - Date.parse(at)) < DAY;
const isLost = (one: Kept | Lost): one is Lost => 'lost' in one;
const isFailure = (said: unknown): said is Failure => typeof said === 'string';

/** What is held of a night that counts. One that is not whole takes `safe` back. */
function heldOf(night: Night, before: Held | undefined): Held {
  const { at, nr, files } = night;
  const [held, whole] = [{ at, counts: totalOf(files) }, isWhole(night)];
  const gap = whole ? before?.gap : at;
  return { ...held, ...whole && nr !== undefined ? { safe: nr } : {}, ...gap === undefined ? {} : { gap } };
}

/**
 * What a night lacks of the one that counts: in number, and once one lacked something, file by file, until the person says
 * yes or it is all there again.
 */
async function missingIn(copy: NightCopy, { at, counts, waits }: Held, made: Night) {
  const last = await copy.last();
  // Without the listing of the one that counts only what was noted of it is left, and a file that moved looks lost.
  if (last?.at !== at) return lacking(counts, totalOf(made.files));
  const [before, now] = [settledOf(last.files), settledOf(made.files)];
  return waits ? missingFrom(before, now) : lacking(totalOf(before), totalOf(now));
}

/** No fewer than the safe one counts, also when a full disk kept the count from being noted. */
const begunOf = ({ begun = 0, held }: { begun?: number; held?: Held }) => Math.max(begun, held?.safe ?? 0);

/** For a computer, which lets go of nothing but on this. `upTo`: only while the very copy that it was won by is there and counts. */
export async function safeOf({ copy }: Pick<Ports, 'copy'>) {
  const noted = await copy.noted();
  const { held } = noted;
  const upTo = held?.safe !== undefined && await copy.stands() === held.at ? held.safe : undefined;
  return { begun: begunOf(noted), gap: held?.gap ?? '', ...upTo === undefined ? {} : { upTo } };
}

/** One step of the copy of tonight at a time, for deliveries wait meanwhile. `more`: there is another one. `back`: the archive went back to a copy, and this program has to start anew to see it. Else it says how long until the next. */
export function nightly({ copy, way, room, there, floor, records, clock, chance, zone }: Ports) {
  let night: Night | undefined;
  /** The copy to which the archive is going back. */
  let laid: Night | undefined;
  const wait = async () => untilNight((await copy.noted()).tried, clock.now(), zone) ?? 0;
  const ends = async (tried: Tried) => {
    night = undefined;
    // Before anything is noted: on a full disk that could not be, and no writer could start there again.
    if (tried.how !== 'good' && tried.how !== 'lacks') await copy.drop();
    await copy.note({ tried });
    return wait();
  };
  /** Why what is still to be copied does not fit. */
  const tight = async (): Promise<Failure | undefined> => {
    const needs = await copy.needs();
    if (typeof needs === 'string') return needs;
    return await there.free() < needs + floor ? 'full' : undefined;
  };
  /** Asked in the same step, so the file and this are of one moment. */
  const withGone = async (files: Kept[]) => {
    const all: Kept[] = [];
    for (const one of files) all.push(one.records ? { ...one, gone: await records.taken(one.records.area, one.records.file) } : one);
    return all;
  };
  const goes = async (back: Back): Promise<'more' | 'back' | number> => {
    const not = async (how: Back['how']) => {
      laid = undefined;
      await way.drop();
      await copy.note({ back: { ...back, how } });
      return wait();
    };
    if (!laid) {
      night = undefined;
      const last = await copy.last();
      if (last?.at !== back.to) return not('failed');
      if (await room.free() < last.files.reduce((so, { size }) => so + size, 0)) return not('full');
      const failed = await way.begin(last);
      if (failed) return not(failed);
      laid = last;
      return 'more';
    }
    const said = await way.more();
    if (said === 'more') return said;
    if (said !== 'done') return not(said);
    const { at } = laid;
    // The state of the copy has counted fewer nights.
    const { held, begun = 0 } = await copy.noted();
    const failed = await way.ready({ tried: { at, how: 'good' }, begun, held: heldOf(laid, held), back: { to: at, at: clock.now(), how: 'done' }, life: Buffer.from(chance.bytes(8)).toString('hex') });
    return failed ? not(failed) : 'back';
  };
  const step = async (): Promise<'more' | 'back' | number> => {
    const { back } = await copy.noted();
    if (back?.how === 'asked') return goes(back);
    if (!night) {
      if (back?.how === 'done' && !isRecent(back, clock.now())) await way.drop();
      const at = clock.now();
      const due = untilNight((await copy.noted()).tried, at, zone);
      if (due !== undefined) return due;
      // Noted here too, for a release before this one noted only what became of the night.
      const { tried, held } = await copy.noted();
      if (tried?.how === 'lacks' && held && !held.waits) await copy.note({ held: { ...held, waits: true } });
      // One that waited for a word gives its room to this one.
      await copy.drop();
      const not = await tight();
      if (not) return ends({ at, how: not });
      const nr = begunOf(await copy.noted()) + 1;
      await copy.note({ tried: { at, how: 'begun' }, begun: nr });
      const files = await copy.begin();
      if (isFailure(files)) return ends({ at, how: files });
      night = { at, nr, files };
      return 'more';
    }
    const { at } = night;
    const no = await tight();
    if (no) return ends({ at, how: no });
    const files = await copy.more();
    if (files !== 'done') {
      if (isFailure(files)) return ends({ at, how: files });
      night.files.push(...await withGone(files.flatMap((one) => isLost(one) ? [] : [one])));
      const lost = files.filter(isLost);
      if (lost.length) night.lost = [...night.lost ?? [], ...lost];
      return 'more';
    }
    const made = await copy.end(night);
    if (isFailure(made)) return ends({ at, how: made });
    const { held } = await copy.noted();
    if (held && (await missingIn(copy, held, made)).length) {
      // What newer things make up for in number, the next night no longer shows as missing.
      await copy.note({ held: { ...held, gap: at, waits: true } });
      return ends({ at, how: 'lacks' });
    }
    const not = await copy.take();
    if (not) return ends({ at, how: not });
    await copy.note({ held: heldOf(made, held) });
    return ends({ at, how: 'good' });
  };
  /** `running`: when the copy that is under way was begun. */
  return Object.assign(step, { running: () => night?.at });
}

/** What the last copy that was made does not have, when it waits for a yes. */
export async function lacks({ copy }: Pick<Ports, 'copy'>) {
  const { tried, held } = await copy.noted();
  const made = tried?.how === 'lacks' && held ? await copy.other() : undefined;
  return made && held ? { at: made.at, before: held.at, missing: await missingIn(copy, held, made) } : undefined;
}

/** The person saw what is missing of the copy from that moment, and lets it count. `gone`: another one was made since. */
export async function accept({ copy }: Pick<Ports, 'copy'>, at: string): Promise<'taken' | 'gone' | Failure> {
  const { tried } = await copy.noted();
  const made = tried?.how === 'lacks' ? await copy.other() : undefined;
  if (!made || made.at !== at) return 'gone';
  const not = await copy.take();
  if (not) return not;
  // What it lacks is lost, so nothing is safe until a whole night after it.
  await copy.note({ held: { at, counts: totalOf(made.files), gap: at } });
  await copy.note({ tried: { at, how: 'good' } });
  return 'taken';
}

/** From now on the archive goes back to the copy of that moment. False when that is not the one that counts. */
export async function restore({ copy, clock }: Pick<Ports, 'copy' | 'clock'>, to: string) {
  if ((await copy.last())?.at !== to) return false;
  await copy.note({ back: { to, at: clock.now(), how: 'asked' } });
  return true;
}

/** Only what the writer cannot start without goes back to the night, and everything that came in stays. */
export async function mend({ way, clock }: Pick<Ports, 'way' | 'clock'>, { files }: Broken, night: Night) {
  const { at } = night;
  // The state of the night was copied before anybody knew what became of it.
  const its = files.includes('state') ? { tried: { at, how: 'good' as const }, held: { at, counts: totalOf(night.files), gap: clock.now() } } : {};
  return way.mend(files, night, { ...its, back: { to: at, at: clock.now(), how: 'done', only: files } });
}

const weekOf = ({ records }: Pick<Kept, 'records'>) => records ? [records.file.slice(0, 10)] : [];
/** For the state. `at`: the copy that counts. */
export async function copiesOf({ copy, clock }: Pick<Ports, 'copy' | 'clock'>, running?: string) {
  const [last, { tried, back }, lack] = [await copy.last(), await copy.noted(), await lacks({ copy })];
  // Noted as begun, and nobody is at it: the program that was has ended. While the archive goes back, none is made.
  const isCut = tried?.how === 'begun' && tried.at !== running && back?.how !== 'asked';
  const failed = tried && (isCut || ['full', 'failed', 'away'].includes(tried.how)) ? { at: tried.at, why: isCut ? 'failed' as const : tried.how as Failure } : undefined;
  return {
    ...last ? { at: last.at } : {},
    ...failed ? { failed } : {},
    ...lack ? { lacks: { at: lack.at, before: lack.before, things: lack.missing.reduce((so, { things }) => so + things, 0) } } : {},
    ...back && (back.how === 'asked' || isRecent(back, clock.now())) ? { back } : {},
    unread: [...new Set(last?.files.filter(({ older }) => older).flatMap(weekOf))],
    lost: { weeks: [...new Set([...last?.lost ?? [], ...last?.files.filter(({ unread }) => unread) ?? []].flatMap(weekOf))].toSorted(), others: last?.lost?.filter(({ records }) => !records).length ?? 0 },
  };
}
