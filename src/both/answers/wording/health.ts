import type { Staying } from '../../areas/offers.ts';
import type { Health } from '../domain/health.ts';
import { plain } from './fence.ts';
import { counted, dayOf, recentIn, timesIn } from './times.ts';

type Doubt = Extract<Health, { why: 'doubt' }>;
const sized = (bytes: number) => bytes >= 100_000_000 ? `${(bytes / 1_000_000_000).toFixed(1)} GB` : `${Math.ceil(bytes / 1_000_000)} MB`;
const STILL = 'The words wait in T3, unless you delete a thread there. Pictures and long results of this time may be lost.';

/** Three folders by name, and how many more there are. */
function folders(all: string[]) {
  const [named, more] = [all.slice(0, 3).map(plain), all.length - 3];
  if (more > 0) return `${named.join(', ')} and ${counted(more)} more`;
  return named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named.at(-1)}` : named.join('');
}

function doubtLines({ stays, claimed, unsure, ofNoArea, moved }: Doubt, on: string, now: string, zone: string) {
  const of = (why: Staying['why']) => stays.find((one) => one.why === why)?.conversations ?? 0;
  const all = stays.reduce((so, { conversations }) => so + conversations, 0);
  const recent = recentIn(now, zone);
  const { day, time } = timesIn(zone);
  const during = (since: string, until: string) => day(since) === day(until) ? `${recent(since).replace(/, [^,]*$/, '')}, from ${time(since)} to ${time(until)}` : `from ${recent(since)}, to ${recent(until)}`;
  const within = (why: Staying['why'], where: string[], says: (isOne: boolean) => string) => of(why) ? [`${counted(of(why))}${where.length ? ` in ${folders(where)}` : ''}: ${says(where.length < 2)}`] : [];
  const more = of('moved') - Math.min(moved.length, 3);
  return [
    `Waits for a person. ${counted(all)} ${all === 1 ? 'conversation stays' : 'conversations stay'} on ${on}, because nobody knows whose ${all === 1 ? 'it is' : 'they are'}.`,
    'The cards are in ~/.config/areas',
    ...within('claimed', claimed, (isOne) => `two cards claim ${isOne ? 'it' : 'each'}. Take it off one of them.`),
    ...within('unsure', unsure, (isOne) => `a card may claim ${isOne ? 'it' : 'them'}, and nobody can tell. A card cannot be read, a place on it cannot be\n  looked up, or the folder is gone.`),
    ...within('no-area', ofNoArea, (isOne) => `no card names ${isOne ? 'it' : 'them'}. Say on a card whose ${isOne ? 'it is' : 'they are'}.`),
    ...moved.slice(0, 3).map(({ from, to, since, until }) => `1 went from ${plain(from)} to ${plain(to)}, and nobody can tell what was said in which ${during(since, until)}.`),
    ...more > 0 ? [moved.length ? `And ${counted(more)} more like that.` : `${counted(more)} went from one project to another, and nobody can tell what was said in which.`] : [],
    ...of('no-folder') ? [`${counted(of('no-folder'))} without a folder.`] : [],
  ];
}

function awayLines({ since, bytes, room, until }: Extract<Health, { why: 'away' }>, on: string, store: string, now: string, zone: string) {
  const recent = recentIn(now, zone);
  const first = `Waits for a person. The archive on ${store} has not answered since ${recent(since)}.`;
  if (!bytes) return [first, `Nothing waits here. Switch ${store} on.`];
  const year = timesIn(zone).day(now).slice(-5);
  return [
    first,
    `What was said since then waits here, ${sized(bytes)} with its long results and pictures.`,
    room > 0 ? `There is room for ${sized(room)} more${until === undefined ? '' : `, until about ${timesIn(zone).day(until).replace(year, '')}`}. From then on the words wait in T3 alone,` : 'There is no room for more. From now on the words wait in T3 alone,',
    `and long results and pictures may be lost. Switch ${store} on, or make room here.`,
  ];
}

const UNREAD: Record<Extract<Health, { why: 'unread' }>['how'], (on: string, since: string) => string[]> = {
  changed: (on, since) => [`T3 on ${on} has another form${since}, and Records Room cannot read it.`, STILL, 'Type here: records update'],
  busy: (on, since) => [`Another program holds what T3 on ${on} keeps${since}, and Records Room cannot read it.`, STILL, `Close that program, or start ${on} anew.`],
  unreadable: (on, since) => [`What T3 on ${on} keeps cannot be read${since}.`, STILL, 'Look whether T3 itself still opens here.'],
  missing: (on, since) => [`What T3 on ${on} kept is not there any more${since}.`, 'What came in before that stays whole. If T3 has moved its folder, put it back.'],
};

/** How it is here, what is wrong, or what the person has to do, as its lines. `on` is this computer, and `store` the one of the archive. */
export function healthLines(one: Health, on: string, store: string, now: string, zone: string): string[] {
  const [here, there, recent] = [plain(on), plain(store), recentIn(now, zone)];
  const broken = ([first, ...more]: string[]) => [`Broken. ${first}`, ...more];
  switch (one.why) {
    case 'works': return [one.last === undefined ? `Works. Nothing was brought to ${there} yet.` : `Works. Brought to ${there} last: ${recent(one.last)}.`];
    case 'new': return ['Records Room has just started here. Ask the same again in a minute.'];
    case 'silent': return broken([`Records Room on ${here} does not answer${one.since === undefined ? '' : `, and wrote down nothing since ${recent(one.since)}`}.`, STILL, `Start ${here} anew.`]);
    case 'unread': return broken(UNREAD[one.how](here, one.since === undefined ? '' : ` since ${recent(one.since)}`));
    case 'cuts': return broken([`T3 on ${here} names no file for the rest of a long result, so only its beginning comes in.`, 'What the archive already has stays whole. T3 names it since its version 0.1.18, so bring T3 up to date here.']);
    case 'deletes': return broken([`T3 on ${here} is set to delete old commands and their results.`, 'What the archive already has stays whole. Switch that off in T3.']);
    case 'stands still': return broken(['The archive stands still, because a file of its own cannot be read. Tell the person: records open.']);
    case 'refused': return broken(one.lines);
    case 'away': return awayLines(one, here, there, now, zone);
    case 'lost': return [`Waits for a person. There is no more room on ${here} for what the archive does not have yet.`, `From ${dayOf(one.from).replace(timesIn(zone).day(now).slice(-5), '')} on something may be lost that stands nowhere else. Make room here.`];
    case 'doubt': return doubtLines(one, here, now, zone);
    case 'first': return ['Waits for a person. Nobody has chosen a passphrase for this archive yet. The person chooses it first: records open'];
    case 'state': return ['Waits for a person. They see it with: records open state'];
  }
}
