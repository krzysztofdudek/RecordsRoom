import { nobody, typed, type Ordered } from '../../../both/answers/offers.ts';
import { addressIn, shownIn, type Joined, type StoreLine } from '../../../both/line/offers.ts';
import { why } from '../domain/why.ts';
import type { Caller } from '../ports/caller.ts';
import type { OwnStore } from '../ports/own-store.ts';
import type { Terminal } from '../ports/terminal.ts';
import { notHere, type Done } from './order.ts';

/** `here` is this computer, `shown` what it shows of its key, and `lineTo` the line to a store that somebody names. */
type Ports = { ownStore: OwnStore; here: string; shown: string; zone: string; lineTo(to: Joined): Pick<StoreLine, 'order'> };

/** To which archive this computer belongs, and what somebody types there to let it in. What it shows is no secret. */
export async function joined({ ownStore, here, shown }: Pick<Ports, 'ownStore' | 'here' | 'shown'>): Promise<Done> {
  const now = await ownStore.read();
  const adds = `records computers add ${typed(here)} ${shown}`;
  if (now && !('on' in now)) return { came: 'done', lines: [`${here} keeps the archive itself. To bring to another one, type on the computer that keeps that: ${adds}`] };
  if (now) return { came: 'done', lines: [`${here} belongs to the archive on ${now.on}.`] };
  return { came: 'not-done', lines: [`Not joined yet. On the computer that keeps the archive type: ${adds}`] };
}

/** Why the store there does not let this computer in. `at`: where it answers, and `adds`: what is typed there so that it does. */
export function whyNot(said: string, on: string, at: string, adds: string) {
  switch (said) {
    case 'away': return `Nobody answers at ${at}.`;
    case 'stranger': return `At ${at} answers another archive than the one on ${on}. Copy the whole line from ${on} once more.`;
    case 'no-key': return `${on} does not know this computer yet. Type there: ${adds}`;
    case 'key-taken-back': return `${on} has taken the key of this computer back.`;
    case 'too-old': return `Records Room on this computer is too old for the archive on ${on}.`;
    case 'store-too-old': return `The archive on ${on} is too old for Records Room here.`;
    default: return `Something failed on ${on}.`;
  }
}

/** Turns this computer to the store of that name. It asks there first, so a slip never costs the store that it had. */
export async function join({ ownStore, here, shown, zone, lineTo }: Ports, on: string, at: string, key: string): Promise<Done> {
  const [address, its] = [addressIn(at), shownIn(key)];
  if (!address || !its) return { came: 'not-done', lines: [`Nothing was changed. ${address ? 'That is no whole key' : `${at} is no address`}. Copy the whole line from ${on} once more.`] };
  const to = { ...address, on, certificate: its.certificate };
  // It shows nothing and changes nothing, and whoever is not known there hears that.
  const heard = await lineTo(to).order({ order: 'open', zone });
  if (heard.said !== 'answered') return { came: 'not-done', lines: [`Nothing was changed. ${whyNot(heard.said, on, at, `records computers add ${typed(here)} ${shown}`)}`] };
  const before = await ownStore.read();
  await ownStore.join(to);
  return { came: 'done', lines: [
    `${here} belongs to the archive on ${on} now, and begins to bring within a minute.`,
    ...before === undefined || before.certificate === to.certificate ? [] : [`It brought to the archive on ${'on' in before ? before.on : here} so far. That one gets nothing more and stays as it is, and everything that is still here goes to ${on} too.`],
  ] };
}

/** Lets another computer in, on the computer that keeps the archive. Where a key would end or get another name, the passphrase is asked. */
export async function letIn({ caller, terminal, store, on, zone }: { caller: Caller; terminal: Terminal; store: Pick<StoreLine, 'order'>; on: string; zone: string }, name: string, key: string, anew: boolean): Promise<Done> {
  for (let proof: string | undefined; ;) {
    const heard = await store.order({ order: 'add', zone, name, key, ...anew ? { anew } : {}, ...proof === undefined ? {} : { proof } });
    const said = heard.said === 'answered' ? heard.answer as Partial<Ordered> & { lines: string[] } : { ordered: undefined, ...nobody(why(heard, on), zone) };
    if (said.ordered === 'asks for a first one') return { came: 'person', lines: ['Nobody has chosen a passphrase for this archive yet. The person chooses it first: records open'] };
    if (said.ordered === 'another key' || said.ordered === 'another name') return { came: 'person', lines: said.lines };
    if (said.ordered !== 'asks for the passphrase' && said.ordered !== 'wrong') return { came: said.ordered === 'added' ? 'done' : 'not-done', lines: said.lines };
    const not = await notHere({ caller, terminal }, `computers add ${typed(name)} ${key} --anew`);
    if (not) return not;
    if (said.ordered === 'wrong') terminal.shows(said.lines);
    proof = await terminal.asksHidden(`Passphrase for ${on}:`);
    if (proof === undefined) return { came: 'not-done', lines: [] };
  }
}
