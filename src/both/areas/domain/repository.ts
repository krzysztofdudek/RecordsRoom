import type { Shows } from './card.ts';

/** The folder in which a repository of Git begins, and all addresses that it knows itself by. */
export type Root = { root: string; addresses: readonly string[] };
/** The innermost repository in which a folder lies. `also`: the folder lies in a worktree, and there it stands in the repository that this one was made from. `around`: all others in which one of these places lies. */
export type Repository = Root & { around?: readonly Root[]; also?: readonly string[] };
/** What the disk says of a folder: its repository, that it lies in `none`, that it is `gone`, or that nobody can tell. */
export type Found = Repository | 'none' | 'gone' | 'unknown';

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
/** An address in one spelling, `git.halden.example/lena/plans`, as House Rules compares them. */
function placeOf(address: string) {
  const said = SCHEME.test(address) ? address.replace(SCHEME, '').replace(/^[^/@]*@/, '')
    : /^[^/@:]*@[^/@:]+:/.test(address) ? address.replace(/^[^@]*@/, '').replace(/:\/?/, '/')
    : address.replace(/^([^/@:]+):(?=[^0-9/])/, '$1/');
  return said.replace(/\/+$/, '').replace(/\.git$/, '').replace(/^([^/:]+):\d+/, '$1').toLowerCase();
}
const serverOf = (place: string) => place.split('/', 1)[0]!;
/** It leads elsewhere than it reads. */
const isBent = (address: string) => /\.\.|\\|%2e/i.test(address);
/** The settings of ssh may call any server by any name. */
const isBySsh = (address: string) => SCHEME.test(address) ? /^[a-z0-9+.-]*ssh/i.test(address) : /^[^/]+:/.test(address);

/** Whether a text is this one, in which a `*` stands for anything. */
function fits(text: string, pattern: string) {
  const parts = pattern.split('*');
  const [first = '', last = ''] = [parts[0], parts.at(-1)];
  if (parts.length === 1) return text === pattern;
  let at = first.length;
  if (!text.startsWith(first)) return false;
  for (const part of parts.slice(1, -1)) {
    const found = text.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  return text.length - last.length >= at && text.endsWith(last);
}

/** Whether a card names this address. The server fits by itself: a `*` before it would else let any other in. */
export const names = ({ repositories }: Shows, address: string) => !isBent(address) && repositories.map(placeOf).some((one) => fits(serverOf(placeOf(address)), serverOf(one)) && fits(placeOf(address), one));

/** A name such as `github.com`, with two more behind it, stands in the way of a folder where a program keeps each repository below its address. */
const isServer = (name: string) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(name);
/** The repository that the way of a folder names which is gone. Certain is only one that a card names, and in which no other begins. */
function byItsWay(folder: string, all: readonly Shows[]): Root | undefined {
  const parts = folder.split('/');
  const begins = parts.flatMap((name, at) => isServer(name) && at + 2 < parts.length ? [at] : []);
  // A group may hold a group, and nobody knows how many of them.
  const addressesFrom = (at: number) => parts.slice(at + 2).map((_, more) => parts.slice(at, at + 3 + more).join('/')).filter((one) => one.split('/').length > 2);
  const at = begins.find((one) => addressesFrom(one).some((address) => all.some((shows) => names(shows, address))));
  if (at === undefined || begins.some((one) => one > at + 2)) return undefined;
  return { root: parts.slice(0, at + 3).join('/'), addresses: addressesFrom(at) };
}

/** The repositories to compare with the cards. `isKnown`: no card may name the place by a repository beyond that. */
export function comparedBy(found: Found, folder: string, all: readonly Shows[]): { repositories: readonly Root[]; isKnown: boolean } {
  if (found === 'none') return { repositories: [], isKnown: true };
  if (found === 'unknown') return { repositories: [], isKnown: false };
  if (found === 'gone') {
    const repository = byItsWay(folder, all);
    return repository ? { repositories: [repository], isKnown: true } : { repositories: [], isKnown: false };
  }
  const servers = new Set(all.flatMap(({ repositories }) => repositories.map((one) => serverOf(placeOf(one)))));
  const repositories = [found, ...found.around ?? []];
  return { repositories, isKnown: repositories.flatMap(({ addresses }) => addresses).every((one) => !isBent(one) && (!isBySsh(one) || servers.has(serverOf(placeOf(one))))) };
}
