import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { constants, freemem, setPriority } from 'node:os';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import type { Clock } from '../../../../both/time/offers.ts';
import { LENGTH, MODEL } from '../../domain/meaning.ts';
import type { MeaningModel } from '../../ports/meaning-model.ts';
import { filesOf } from './file.ts';
import { ollama } from './ollama.ts';

const SECOND = 1_000;
const GB = 1_000_000_000;
/** Of a text that is refused only the first half counts, and so on, so many times. */
const HALVES = 4;
/** `least`: so much memory has to be free, `within`: an answer that takes longer never comes, and `idle`: so long it stays without a question. */
type Kind = { name: string; words: number; at: number; priority: number; threads: number; least: number; within: number; idle?: number };
/** A long message takes a small server half a minute, so a question has a program of its own. Both have the same file in their memory, and it lies there once. */
const KINDS: Record<'question' | 'counting', Kind> = {
  question: { name: 'question', words: 4096, at: 4, priority: constants.priority.PRIORITY_NORMAL, threads: 4, least: GB, within: 60 * SECOND },
  // Linux takes the priority for the disk from this one, so it comes last there too.
  counting: { name: 'counting', words: 8192, at: 1, priority: constants.priority.PRIORITY_LOW, threads: 1, least: 2 * GB, within: 600 * SECOND, idle: 120 * SECOND },
};

/** One `llama-server`, started with the first question. It answers at a socket file that only this account opens, and writes down nothing of what it is asked. */
function server({ name, words, at, priority, threads, least, within, idle }: Kind, program: string, folder: string, file: string, clock: Clock, free: () => number) {
  const socket = `${folder}/${name}.sock`;
  let run: { program: ChildProcess; isReady: Promise<boolean> } | undefined;
  let rests = () => {};
  const end = () => {
    rests();
    run?.program.kill('SIGKILL');
    run = undefined;
  };
  /** Nothing when nobody answers. */
  const ask = (path: string, body?: string) => new Promise<{ code: number; text: string } | undefined>((done) => {
    const line = request({ socketPath: socket, path, method: body === undefined ? 'GET' : 'POST', agent: false, headers: { 'content-type': 'application/json' } }, (answer) => {
      const parts: Uint8Array[] = [];
      answer.on('data', (part) => parts.push(part)).on('end', () => done({ code: answer.statusCode ?? 0, text: Buffer.concat(parts).toString() })).on('error', () => done(undefined));
    });
    line.on('error', () => done(undefined)).end(body);
  });
  const start = () => {
    rmSync(socket, { force: true });
    const mine = spawn(program, ['-m', file, '--embedding', '--host', socket, '-c', `${words}`, '-b', `${words}`, '-ub', `${words}`, '-np', `${at}`, '-t', `${threads}`, '--no-ui', '--no-slots', '--offline', '--log-disable'], { stdio: 'ignore' });
    let isOver = false;
    const over = () => {
      isOver = true;
      if (run?.program === mine) run = undefined;
    };
    mine.once('error', over).once('exit', over);
    if (mine.pid !== undefined) setPriority(mine.pid, priority);
    const isReady = async () => {
      for (let n = 0; n < 600 && !isOver; n++) {
        if ((await ask('/health'))?.code === 200) return true;
        await new Promise<void>((done) => { clock.later(SECOND / 10, done); });
      }
      return false;
    };
    return { program: mine, isReady: isReady() };
  };
  /** `refused`: not this one, and others may do. */
  const embed = async (texts: string[]): Promise<Float32Array[] | 'refused' | 'away'> => {
    const said = await ask('/v1/embeddings', JSON.stringify({ input: texts }));
    if (!said || said.code === 503) return 'away';
    const { data } = fieldsOf(fromJson(said.text));
    const all = (Array.isArray(data) ? data.map(fieldsOf) : []).toSorted((a, b) => Number(a.index) - Number(b.index)).map(({ embedding }) => Float32Array.from(Array.isArray(embedding) ? embedding as number[] : []));
    return said.code === 200 && all.length === texts.length && all.every((one) => one.length === LENGTH && one.every(Number.isFinite)) ? all : 'refused';
  };
  const one = async (text: string) => {
    for (let n = 0, some = text; n < HALVES; n++, some = some.slice(0, some.length / 2).toWellFormed()) {
      const said = await embed([some]);
      if (said !== 'refused') return said === 'away' ? said : said[0];
    }
    return undefined;
  };
  const eachOf = async (texts: string[]) => {
    const all = await embed(texts);
    if (all !== 'refused') return all;
    const each: (Float32Array | undefined)[] = [];
    for (const text of texts) {
      const its = await one(text);
      if (its === 'away') return its;
      each.push(its);
    }
    return each;
  };
  return {
    end,
    numbersOf: async (texts: string[]): Promise<(Float32Array | undefined)[] | 'away'> => {
      if (free() < least) {
        end();
        return 'away';
      }
      rests();
      const mine = run ??= start();
      const stop = clock.later(within, () => mine.program.kill('SIGKILL'));
      try {
        const said = await mine.isReady ? await eachOf(texts) : 'away';
        // Its end may not be known here yet, and the next text starts another one.
        if (said === 'away' && run === mine) end();
        return said;
      } finally {
        stop();
        if (idle !== undefined && run === mine) rests = clock.later(idle, end);
      }
    },
  };
}

/** `folder` is for the file and the sockets, `program` the `llama-server` of this release, and `given` the path that somebody named at the installing, which is tried before the file is fetched. */
export function modelIn({ folder, program, clock, given, needs = MODEL, from, free = freemem }: { folder: string; program: string; clock: Clock; given?: () => string | undefined; needs?: typeof MODEL; from?: string; free?: () => number }): MeaningModel {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = `${folder}/${needs.sum.slice(0, 12)}.gguf`;
  const files = filesOf(folder, file, clock, needs, from);
  const [question, counting] = [KINDS.question, KINDS.counting].map((kind) => server(kind, program, folder, file, clock, free)) as [ReturnType<typeof server>, ReturnType<typeof server>];
  const { end, ...elsewhere } = ollama(clock);
  // Nothing may be left behind, whatever ends this program.
  process.once('exit', () => { for (const one of [question, counting]) one.end(); });
  const isHere = () => existsSync(file) && statSync(file).size === needs.size;
  return {
    ...elsewhere,
    numbersOf: async (texts, what) => isHere() ? (what === 'question' ? question : counting).numbersOf(texts) : 'away',
    isHere,
    bring: async (path) => {
      if (path !== undefined) return files.take(path);
      const there = given?.();
      return there !== undefined && await files.take(there) === 'here' ? 'here' : files.fetches();
    },
    end: () => {
      files.stop();
      end();
      question.end();
      counting.end();
    },
  };
}
