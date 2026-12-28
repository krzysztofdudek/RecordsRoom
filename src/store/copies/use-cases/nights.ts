import type { Clock } from '../../../both/time/offers.ts';
import type { Records } from '../../records/offers.ts';
import { lacking, totalOf, untilNight, type Failure, type Kept, type Night, type Tried } from '../domain/night.ts';
import type { NightCopy } from '../ports/night-copy.ts';

type Ports = { copy: NightCopy; records: Pick<Records, 'taken'>; clock: Clock; zone: string };
const isFailure = (said: unknown): said is Failure => typeof said === 'string';

/** One step of the copy of tonight at a time, for deliveries wait meanwhile. `more`: there is another one. Else it says how long until the next. */
export function nightly({ copy, records, clock, zone }: Ports) {
  let night: Night | undefined;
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
  return async (): Promise<'more' | number> => {
    if (!night) {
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

/** For the state. `at`: the copy that counts. */
export async function copiesOf({ copy }: Pick<Ports, 'copy'>) {
  const [last, { tried }, lack] = [await copy.last(), await copy.noted(), await lacks({ copy })];
  const failed = tried && ['full', 'failed', 'away'].includes(tried.how) ? { at: tried.at, why: tried.how as Failure } : undefined;
  return {
    ...last ? { at: last.at } : {},
    ...failed ? { failed } : {},
    ...lack ? { lacks: { at: lack.at, before: lack.before, things: lack.missing.reduce((so, { things }) => so + things, 0) } } : {},
    unread: last?.files.flatMap(({ older, records }) => older && records ? [records.file.slice(0, 10)] : []) ?? [],
  };
}
