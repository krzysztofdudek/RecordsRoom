import { fieldsOf, fromJson } from '../../../../both/json.ts';
import type { Clock } from '../../../../both/time/offers.ts';
import { LENGTH } from '../../domain/meaning.ts';
import type { MeaningModel, There } from '../../ports/meaning-model.ts';

const SECOND = 1_000;
/** As long a text as the own program takes. */
const WORDS = 8192;
/** Of a text that is refused only the first half counts, and so on, so many times, as in the own program. */
const HALVES = 4;
const WITHIN = { digest: 10 * SECOND, numbers: 240 * SECOND };

/** An Ollama on another computer. A redirect is an answer like any other that is not 200, so no text follows it. */
export function ollama(clock: Clock): Pick<MeaningModel, 'digestAt' | 'numbersAt'> & { end(): void } {
  const going = new Set<AbortController>();
  const ask = async (url: string, within: number, body?: object) => {
    const mine = new AbortController();
    going.add(mine);
    let isLate = false;
    const stop = clock.later(within, () => { isLate = true; mine.abort(); });
    try {
      const answer = await fetch(url, { signal: mine.signal, redirect: 'manual', ...body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {} });
      return { code: answer.status, said: fieldsOf(fromJson(await answer.text())) };
    } catch (error) {
      // What `fetch` throws when the way there is broken. It is away, and it is asked again later.
      if (error instanceof TypeError || mine.signal.aborted) return isLate ? 'late' : undefined;
      throw error;
    } finally {
      stop();
      going.delete(mine);
    }
  };
  /** `refused`: it answered, and gave no numbers. `wrong`: a reply of no use. `away`: no connection. */
  const embed = async ({ address, model }: There, texts: string[]): Promise<{ all: Float32Array[]; loading: number } | 'refused' | 'wrong' | 'away' | 'slow'> => {
    const came = await ask(`${address}/api/embed`, WITHIN.numbers, { model, input: texts, truncate: false, keep_alive: '1m', options: { num_ctx: WORDS } });
    if (came === 'late') return 'slow';
    if (!came) return 'away';
    if (came.code === 400 || came.code === 500) return 'refused';
    if (came.code !== 200) return 'wrong';
    const { embeddings, load_duration: loaded } = came.said;
    const all = (Array.isArray(embeddings) ? embeddings : []).map((one) => Float32Array.from(Array.isArray(one) ? one as number[] : []));
    if (all.length !== texts.length || !all.every((one) => one.length === LENGTH && Number.isFinite(1 / Math.hypot(...one)))) return 'refused';
    return { all: all.map((one) => { const long = Math.hypot(...one); return one.map((n) => n / long); }), loading: typeof loaded === 'number' ? loaded / 1e6 : 0 };
  };
  const one = async (there: There, text: string) => {
    for (let n = 0, some = text; n < HALVES; n++, some = some.slice(0, some.length / 2).toWellFormed()) {
      const said = await embed(there, [some]);
      if (said !== 'refused') return typeof said === 'string' ? said : said.all[0];
    }
    return undefined;
  };
  return {
    end: () => { for (const one of going) one.abort(); },
    digestAt: async ({ address, model }) => {
      const came = await ask(`${address}/api/tags`, WITHIN.digest);
      if (came === 'late' || !came) return 'away';
      if (came.code !== 200 || !Array.isArray(came.said.models)) return 'wrong';
      const { digest } = came.said.models.map(fieldsOf).find(({ name }) => name === model || name === `${model}:latest`) ?? {};
      return typeof digest === 'string' ? { digest } : 'none';
    },
    numbersAt: async (there, texts) => {
      const said = await embed(there, texts);
      if (said !== 'refused') return said;
      // One that breaks over every text would leave each of them without numbers for good.
      const least = await embed(there, ['.']);
      if (typeof least === 'string') return least === 'refused' ? 'wrong' : least;
      const all: (Float32Array | undefined)[] = [];
      for (const text of texts) {
        const its = await one(there, text);
        if (typeof its === 'string') return its;
        all.push(its);
      }
      return { all, loading: 0 };
    },
  };
}
