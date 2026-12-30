import type { Elsewhere, Ordered } from '../domain/answer.ts';
import { plain } from './fence.ts';
import { counted, recentIn } from './times.ts';

/** Where new texts are counted for the search by meaning, how it is there, and how many wait. That it is away is ordinary. */
export function elsewhereLine({ address, model, seen, is, waits }: Elsewhere, now: string, zone: string) {
  const [at, its] = [plain(address), plain(model)];
  const how = is === 'another' ? `The ${its} there is another model than the one of the archive, so nothing is taken from it.`
    : is === 'slow' ? 'It is too slow: it did not count the texts of the trial within 4 minutes.'
    : is === 'none' ? `It has no model ${its}.` : seen === undefined ? 'It has not answered since Records Room started.' : `It answered last ${recentIn(now, zone)(seen)}.`;
  return `By meaning new texts are counted at ${at} by ${its}. ${how} ${waits === 0 ? 'No text waits' : waits === 1 ? '1 text waits' : `${counted(waits)} texts wait`} for it.`;
}

/** What a word about where texts are counted will do, before the yes to it. */
export function countsLines(what: Extract<Ordered, { ordered: 'may count' }>) {
  const on = plain(what.on);
  if (!what.there) return [`${on} counts new texts for the search by meaning itself${what.before === undefined ? '.' : `, and no more of them go to ${plain(what.before)}.`}`];
  const { there, areas, nameless, isBare, isOff } = what;
  const others = nameless ? [`${counted(nameless)} that no card names`] : [];
  const pad = (head: string) => `  ${head.padEnd(16)}`;
  return [
    `New texts are counted for the search by meaning at ${plain(there.address)} by ${plain(there.model)}, and no longer by ${on}.`,
    `${pad('Goes there')}what is said and written in every area, new or still waiting: ${[...areas.map(plain), ...others].join(', ') || 'none yet'}.`,
    `${pad('')}An area that a card adds later goes there too.`,
    ...isBare ? [`${pad('Without TLS')}who sits on the way there can read it, unless the network itself encrypts, as Tailscale does.`] : [],
    `${pad('Stays here')}every question, which ${on} counts itself, and what is counted already.`,
    `${pad('When it is away')}new texts wait and are found by words alone. ${on} asks again every five minutes.`,
    ...isOff ? [`${pad('Not yet')}The search by meaning is switched off. Nothing goes there until: records open meaning on`] : [],
    `${pad('Back again')}records open meaning here`,
  ];
}

/** Why this is no Ollama that the archive may use. */
export function noOllamaLine({ address, model, why }: Extract<Ordered, { ordered: 'no ollama' }>) {
  if (why === 'model') return `${plain(model)} is no name of a model, and nothing was changed. One looks like this: bge-m3`;
  if (why === 'open') return `${plain(address)} is not in a private network, so it needs https. Nothing was changed.`;
  return `${plain(address)} is no address of an Ollama, and nothing was changed. One looks like this: https://ollama.example, or in a private network http://<address>:11434`;
}
