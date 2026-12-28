import type { Collections } from '../domain/collections.ts';
import { plain } from './fence.ts';

/** So many names are written out, and the rest are counted. */
const NAMED = 20;
const sizeOf = (bytes: number) => bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
const named = (all: string[]) => [...all.slice(0, NAMED).map(plain), ...all.length > NAMED ? [`and ${all.length - NAMED} more`] : []].join(', ');

export function collectionsLines(one: Collections): string[] {
  switch (one.said) {
    case 'added': return [`${plain(one.name)} is in for ${plain(one.area)}. All of it comes within the hour.`];
    case 'proposals': return one.all.length
      ? one.all.flatMap((its) => [`${plain(its.name)} · for ${plain(its.area)} · ${plain(its.folder)} · asked by ${its.by}, ${its.at.slice(0, 10)}`, `Say yes: records open collections "${plain(its.name)}"`])
      : ['No collection waits for your yes on this computer.'];
    case 'proposed': return [
      `${plain(one.name)}, ${one.files} files, ${sizeOf(one.bytes)}, for ${plain(one.area)}`,
      `  found by their text   ${one.byText}`,
      `  found by their name   ${one.byName}   files without a text, not read`,
      ...one.over.length ? [`  over 500 MB           ${one.over.length}   ${named(one.over)}. Name and checksum come in, and the file stays only in the folder`] : [],
      ...one.keys.length ? [`  left out              ${one.keys.length}   they look like keys: ${named(one.keys)}`] : [],
      ...one.elsewhere ? [`  left out              ${one.elsewhere}   they lie in another area's folder`] : [],
      `${plain(one.area)} may read it. ${plain(one.on)} brings it, and looks once an hour what has changed.`,
      `Nothing is in yet. The person says yes in a terminal of their own: records open collections "${plain(one.name)}"`,
    ];
    case 'how many': return [`That is ${one.files} files, ${sizeOf(one.bytes)}. So much goes in only when the number is typed back: --files ${one.files}`];
    case 'listed': return one.all.length
      ? one.all.map((its) => `${plain(its.name)} · ${plain(its.area)} · ${its.files} files · ${plain(its.folder)} · put in by ${its.by}, ${its.at.slice(0, 10)}${its.rests ? ' · at rest' : ''}${its.proposed ? ' · waits for the person' : ''}`)
      : ['No collection is in from this computer.'];
    case 'renamed': return [`${plain(one.name)} is now ${plain(one.to)}. Every key goes on.`];
    case 'rests': return [`${plain(one.name)} is at rest. Its folder is not looked at any more, and what came stays.`];
    case 'name taken': return [`There is a collection "${plain(one.name)}" already.`];
    case 'no such proposal': return [`No collection "${plain(one.name)}" waits for a yes here. See them: records open collections`];
    case 'keys folder': return [`${plain(one.folder)} holds keys. Nothing was added.`];
    case 'no such collection': return [`There is no collection "${plain(one.name)}" here. See them: records collections`];
    case 'no folder': return [`${plain(one.folder)} is no folder that can be opened.`];
    case 'folder elsewhere': return [`${plain(one.folder)} lies in another area's folder, as the cards say. Nothing was added.`];
    case 'which area': return [`Name the area: --area ${one.areas.map(plain).join(' or --area ')}`];
    case 'not here': return [`The cards do not have this computer bring collections into ${plain(one.area)}.`];
    case 'not yet': return ['The taker has not heard from the archive yet. Try again in a minute.'];
  }
}
