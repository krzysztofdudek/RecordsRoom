import type { DiskRoom } from '../../../both/room/offers.ts';
import type { Chance, Clock } from '../../../both/time/offers.ts';
import type { Records } from '../../records/offers.ts';
import { lacking, totalOf, untilNight, type Back, type Failure, type Kept, type Night, type Tried } from '../domain/night.ts';
import type { NightCopy } from '../ports/night-copy.ts';
import type { WayBack } from '../ports/way-back.ts';

type Ports = { copy: NightCopy; way: WayBack; room: DiskRoom; records: Pick<Records, 'taken'>; clock: Clock; chance: Chance; zone: string };
/** So long the archive that was replaced stays. */
const DAY = 24 * 60 * 60_000;
const isRecent = ({ at }: Back, now: string) => Math.abs(Date.parse(now) - Date.parse(at)) < DAY;
const isFailure = (said: unknown): said is Failure => typeof said === 'string';

/** One step of the copy of tonight at a time, for deliveries wait meanwhile. `more`: there is another one. `back`: the archive went back to a copy, and this program has to start anew to see it. Else it says how long until the next. */
export function nightly({ copy, way, room, records, clock, chance, zone }: Ports) {
  let night: Night | undefined;
  /** The copy to which the archive is going back. */
  let laid: Night | undefined;
  const wait = async () => untilNight((await copy.noted()).tried, clock.now(), zone) ?? 0;
  const ends = async (tried: Tried) => {
    night = undefined;
    await copy.note({ tried });
    return wait();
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
    const { at, files } = laid;
    const failed = await way.ready({ tried: { at, how: 'good' }, held: { at, counts: totalOf(files) }, back: { to: at, at: clock.now(), how: 'done' }, life: Buffer.from(chance.bytes(8)).toString('hex') });
    return failed ? not(failed) : 'back';
  };
  return async (): Promise<'more' | 'back' | number> => {
    const { back } = await copy.noted();
    if (back?.how === 'asked') return goes(back);
    if (!night) {
      if (back?.how === 'done' && !isRecent(back, clock.now())) await way.drop();
      const at = clock.now();
      const due = untilNight((await copy.noted()).tried, at, zone);
      if (due !== undefined) return due;
      await copy.note({ tried: { at, how: 'begun' } });
      const files = await copy.begin();
      if (isFailure(files)) return ends({ at, how: files });
      night = { at, files };
      return 'more';
    }
    const { at } = night;
    const files = await copy.more();
    if (files !== 'done') {
      if (isFailure(files)) return ends({ at, how: files });
      night.files.push(...await withGone(files));
      return 'more';
    }
    const made = await copy.end(night);
    if (isFailure(made)) return ends({ at, how: made });
    const { held } = await copy.noted();
    if (held && lacking(held.counts, totalOf(made.files)).length) return ends({ at, how: 'lacks' });
    const not = await copy.take();
    if (not) return ends({ at, how: not });
    await copy.note({ held: { at, counts: totalOf(made.files) } });
    return ends({ at, how: 'good' });
  };
}

/** What the last copy that was made does not have, when it waits for a yes. */
export async function lacks({ copy }: Pick<Ports, 'copy'>) {
  const { tried, held } = await copy.noted();
  const made = tried?.how === 'lacks' && held ? await copy.other() : undefined;
  return made && held ? { at: made.at, before: held.at, missing: lacking(held.counts, totalOf(made.files)) } : undefined;
}

/** The person saw what is missing of the copy from that moment, and lets it count. `gone`: another one was made since. */
export async function accept({ copy }: Pick<Ports, 'copy'>, at: string): Promise<'taken' | 'gone' | Failure> {
  const { tried } = await copy.noted();
  const made = tried?.how === 'lacks' ? await copy.other() : undefined;
  if (!made || made.at !== at) return 'gone';
  const not = await copy.take();
  if (not) return not;
  await copy.note({ held: { at, counts: totalOf(made.files) } });
  await copy.note({ tried: { at, how: 'good' } });
  return 'taken';
}

/** From now on the archive goes back to the copy of that moment. False when that is not the one that counts. */
export async function restore({ copy, clock }: Pick<Ports, 'copy' | 'clock'>, to: string) {
  if ((await copy.last())?.at !== to) return false;
  await copy.note({ back: { to, at: clock.now(), how: 'asked' } });
  return true;
}

/** For the state. `at`: the copy that counts. */
export async function copiesOf({ copy, clock }: Pick<Ports, 'copy' | 'clock'>) {
  const [last, { tried, back }, lack] = [await copy.last(), await copy.noted(), await lacks({ copy })];
  const failed = tried && ['full', 'failed', 'away'].includes(tried.how) ? { at: tried.at, why: tried.how as Failure } : undefined;
  return {
    ...last ? { at: last.at } : {},
    ...failed ? { failed } : {},
    ...lack ? { lacks: { at: lack.at, before: lack.before, things: lack.missing.reduce((so, { things }) => so + things, 0) } } : {},
    ...back && (back.how === 'asked' || isRecent(back, clock.now())) ? { back } : {},
    unread: last?.files.flatMap(({ older, records }) => older && records ? [records.file.slice(0, 10)] : []) ?? [],
  };
}
