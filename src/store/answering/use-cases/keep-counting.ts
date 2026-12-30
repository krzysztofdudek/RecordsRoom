import { ENDED, type Means, type ModelIs, type Told, type WriterLine } from '../../../both/line/offers.ts';
import { restAfter, type Clock } from '../../../both/time/offers.ts';
import type { Meaning } from '../domain/by-meaning.ts';
import { closedAt, meantBy, MODEL, packed, type MeaningModel, type ToCount } from '../../search/offers.ts';
import { countElsewhere } from './count-elsewhere.ts';

/** Between two steps, so that nobody else waits long for the disk. After one that only compared it is no longer than that step was. */
const REST = 1_000;
/** While a copy or the index is being made. */
const BEHIND = 30_000;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** So long an answer waits for the numbers of its question. */
const PATIENCE = 3_000;

type Of = { clock: Clock; model: MeaningModel; told(): Told['meaning']; isBusy(): boolean; writer(line: WriterLine): Promise<unknown> };

/** Has the texts counted for the search by meaning, behind all other work, and says which numbers a question has. The model is fetched only once something waits to be counted, which is after the index has everything. */
export function keepCounting({ clock, model, told, isBusy, writer }: Of) {
  const means = (): Means => told()?.means ?? 'on';
  const closed = (now = clock.now()) => {
    const [its, zone = 'UTC'] = [means(), told()?.zone];
    return typeof its === 'string' ? undefined : closedAt(now, { ...its, zone });
  };
  const elsewhere = countElsewhere({ clock, model });
  let missing: string | undefined;
  /** What stops the step that waits, while there is one. */
  let waits: (() => void) | undefined;
  let isAt = false;

  /** Whether the file of the model is here now. */
  const wakes = () => { void model.numbersOf(['.'], 'question'); };
  const brings = async (free: number) => {
    const said = free < MODEL.size ? 'full' : await model.bring();
    // Switched off meanwhile, nobody waits for it any more.
    missing = said === 'here' || means() === 'off' ? undefined : missing ?? clock.now();
    // The first question would wait for the start of its program.
    if (said === 'here') wakes();
    return said === 'here';
  };
  /** How long until the next step, or nothing when there is nothing more to do. */
  const step = async (): Promise<number | undefined> => {
    if (isBusy()) return BEHIND;
    const began = clock.now();
    const said = await writer({ do: 'meaning', ...told()?.there ? { where: 'elsewhere' } : {} });
    if (said === 'more') return restAfter(began, clock.now(), REST);
    if (said === ENDED) return MINUTE;
    if (said === 'full') return HOUR;
    if (said === 'done' || means() === 'off') return undefined;
    const its = closed();
    if (its) return Math.min(HOUR, Date.parse(its.again) - Date.parse(clock.now()));
    const { area, texts, free, isFarBehind } = said as ToCount;
    if (!model.isHere()) return await brings(free) ? REST : HOUR;
    const given = texts.map(({ text }) => text);
    const keeps = (all: (Float32Array | undefined)[]) => writer({ do: 'numbers', area, rows: texts.map(({ sum }, n) => ({ sum, ...all[n] ? { numbers: packed(all[n]) } : {} })) });
    const there = told()?.there;
    if (there) {
      const holds = () => means() !== 'off' && told()?.there?.address === there.address && told()?.there?.model === there.model;
      const { rows, rest } = await elsewhere.count(there, given, holds);
      if (rows) await keeps(rows);
      // Whatever it said of its rest, another word of the person holds at once.
      return holds() ? Math.max(REST, rest) : REST;
    }
    const all = await model.numbersOf(given, 'counting');
    if (all === 'away') return 5 * MINUTE;
    await keeps(all);
    // Nothing is in a hurry, so on most days it takes half of its one core.
    return isFarBehind ? REST : Math.max(REST, restAfter(began, clock.now(), HOUR));
  };
  const go = async () => {
    [waits, isAt] = [undefined, true];
    const next = await step();
    isAt = false;
    if (next !== undefined) waits ??= clock.later(next, () => { void go(); });
  };
  /** Something may have come to count. A step that waits comes at its own time. */
  const soon = () => { if (!isAt) waits ??= clock.later(REST, () => { void go(); }); };
  /** The person said something else, so what waited for an hour begins now. */
  const anew = () => {
    waits?.();
    waits = undefined;
    elsewhere.anew();
    if (means() === 'off') {
      missing = undefined;
      model.end();
    } else if (model.isHere()) wakes();
    soon();
  };
  anew();

  return {
    soon, anew,
    is: (): ModelIs => {
      const there = means() === 'off' ? undefined : told()?.there;
      return { isHere: model.isHere(), ...missing === undefined ? {} : { missing }, ...there ? { elsewhere: elsewhere.is(there) } : {} };
    },
    /** The person gave the file. */
    take: async (path: string) => {
      const said = await model.bring(path);
      if (said === 'here') missing = undefined;
      return said;
    },
    /** What an answer needs to know, or nothing when nobody asks by meaning. */
    of: async (question: unknown): Promise<Meaning | undefined> => {
      const wording = meantBy(question);
      if (wording === undefined) return undefined;
      if (means() === 'off') return { is: 'off' };
      const its = closed();
      const there = told()?.there;
      const rest = { ...its ? { closed: its } : {}, ...there && elsewhere.isUnheard(there) ? { isUnheard: true as const } : {} };
      const away: Meaning = { is: 'away', ...rest };
      if (!model.isHere()) return away;
      let stop = () => {};
      const late = new Promise<'away'>((done) => { stop = clock.later(PATIENCE, () => done('away')); });
      const said = await Promise.race([model.numbersOf([wording], 'question'), late]);
      stop();
      return said === 'away' || !said[0] ? away : { ...away, is: 'here', numbers: packed(said[0]) };
    },
  };
}
