import type { Staying } from '../../areas/offers.ts';
import type { Health } from '../domain/health.ts';
import { elsewhereLine } from './elsewhere.ts';
import { plain } from './fence.ts';
import { counted, dayOf, recentIn, timesIn } from './times.ts';

type Doubt = Extract<Health, { why: 'doubt' }>;
const sized = (bytes: number) => bytes >= 100_000_000 ? `${(bytes / 1_000_000_000).toFixed(1)} GB` : `${Math.ceil(bytes / 1_000_000)} MB`;
const GIB = 1024 ** 3;
const STILL = 'The words wait in T3, unless you delete a thread there. Pictures and long results of this time may be lost.';
const STAYS = 'What the archive already has stays whole.';
const newest = (on: string) => `Bring the newest release of Records Room to ${on}.`;
const startsAgain = (on: string) => ['Type here: sh ~/.oma/records-room/program/current/install', `It starts Records Room again, or says why that does not start. If it does not help, start ${on} anew.`];

/** The last line of `records check`, for a report of a fault. Only a packed release has a `sum`, and its build is named as the folder in which it lies. */
export const releaseLine = ({ version, sum, commit }: { version: string; sum?: string; commit?: string }, system: string) => `Records Room ${version}${sum === undefined ? '' : `, build ${version}-${sum.slice(0, 12)}`}${commit === undefined ? '' : `, commit ${commit.slice(0, 7)}`}, on ${system}.`;

/** The disk of the archive is away, or the setting is wrong. */
export const archiveGoneLine = (folder: string) => `The archive is not in ${plain(folder)}, which archive.txt names. Connect the disk, or mend ~/.oma/records-room/config/archive.txt.`;

/** Three folders by name, and how many more there are. */
function folders(all: string[], many = all.length) {
  const [named, more] = [all.slice(0, 3).map(plain), many - 3];
  if (more > 0) return `${named.join(', ')} and ${counted(more)} more`;
  return named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named.at(-1)}` : named.join('');
}

/** What an agent reads, for what it reads goes to the archive with its conversation. */
const HIDDEN: Record<Staying['why'], (isOne: boolean) => string> = {
  claimed: (isOne) => `: two cards claim ${isOne ? 'its' : 'their'} folder.`, unsure: (isOne) => `: a card here may claim ${isOne ? 'it' : 'them'}, and nobody can tell.`,
  gone: (isOne) => `: ${isOne ? 'its folder is' : 'their folders are'} gone, so nobody can tell whose ${isOne ? 'it is' : 'they are'}.`, 'no-area': (isOne) => `: no card names ${isOne ? 'its' : 'their'} folder.`,
  moved: () => ' went from one project to another. What was said meanwhile may belong to either.', 'no-folder': () => ' without a folder.', elsewhere: () => ' of another archive.', 'for-good': () => ' for good, by a word of the person.',
};

function doubtLines({ is, stays, folders: named }: Doubt, on: string, now: string, zone: string, cards: string[]) {
  const of = (why: Staying['why']) => stays.find((one) => one.why === why)?.conversations ?? 0;
  const all = stays.reduce((so, { conversations }) => so + conversations, 0);
  const first = `${is === 'person' ? 'Waits for a person. ' : ''}${counted(all)} ${all === 1 ? 'conversation stays' : 'conversations stay'} on ${on}, because nobody knows whose ${all === 1 ? 'it is' : 'they are'}.`;
  if (!named) return [first, ...stays.map(({ why, conversations }) => `${counted(conversations)}${HIDDEN[why](conversations === 1)}`), `Which folders these are, the person sees in a terminal of their own${is === 'person' ? ', and settles it there: records open waiting' : ': records check'}`];
  const { claimed, unsure, gone, ofNoArea, moved } = named;
  const recent = recentIn(now, zone);
  const { day, time } = timesIn(zone);
  const during = (since: string, until: string) => day(since) === day(until) ? `${recent(since).replace(/, [^,]*$/, '')}, from ${time(since)} to ${time(until)}` : `from ${recent(since)}, to ${recent(until)}`;
  const within = (why: Staying['why'], where: string[], says: (isOne: boolean) => string, many = where.length) => of(why) ? [`${counted(of(why))}${where.length ? ` in ${folders(where, many)}` : ''}: ${says(many < 2)}`] : [];
  const more = of('moved') - Math.min(moved.length, 3);
  return [
    first,
    ...is === 'person' ? [`The cards are in ${cards.map(plain).join(' and ')}`] : [],
    ...within('claimed', claimed, (isOne) => isOne ? 'two cards claim it. Take it off one of them.' : 'two cards claim each of them. Take each off one card.'),
    ...within('unsure', unsure, (isOne) => `a card may claim ${isOne ? 'it' : 'them'}, and nobody can tell. A card cannot be read, or a place on it cannot be looked up.`),
    ...within('gone', gone?.folders ?? [], (isOne) => `${isOne ? 'the folder is' : 'these folders are'} gone, so nobody can tell whose ${of('gone') === 1 ? 'it is' : 'they are'}.`, gone?.many),
    ...within('no-area', ofNoArea, (isOne) => `no card names ${isOne ? 'it' : 'them'}. Say on a card whose ${isOne ? 'it is' : 'they are'}.`),
    ...moved.slice(0, 3).map(({ from, to, since, until }) => `1 went from ${plain(from)} to ${plain(to)}. What was said in it ${during(since, until)}, may belong to either.`),
    ...more > 0 ? [moved.length ? `${counted(more)} more went from one project to another like that.` : `${counted(more)} went from one project to another. What was said meanwhile may belong to either.`] : [],
    ...of('no-folder') ? [`${counted(of('no-folder'))} without a folder.`] : [],
    ...is === 'person' ? [`Say whose ${all === 1 ? 'it is, or leave it' : 'they are, or leave them'} here for good: records open waiting`] : [],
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

const UNREAD: Record<Extract<Health, { why: 'unread' }>['how'], (on: string, since?: string) => string[]> = {
  changed: (on, since) => [`T3 on ${on} has another form${since === undefined ? '' : ` since ${since}`}, and Records Room cannot read it.`, STILL, newest(on)],
  busy: (on, since) => [`Another program ${since === undefined ? `holds the files of T3 on ${on}` : `has held the files of T3 on ${on} since ${since}`}, and Records Room cannot read them.`, STILL, `Close that program. If nobody knows which one it is, start ${on} anew.`],
  unreadable: (on, since) => [since === undefined ? `The files of T3 on ${on} cannot be read.` : `The files of T3 on ${on} have been unreadable since ${since}.`, STILL, 'Look whether T3 itself still opens here.'],
  missing: (on, since) => [`The files of T3 on ${on} are gone.${since === undefined ? '' : ` They were last there ${since}.`}`, 'What came in before that stays whole. If T3 has moved its folder, put it back.'],
};

/** How it is here, what is wrong, or what the person has to do, as its lines. `on` is this computer, and `store` the one of the archive. `cards`: the folders in which the person finds the cards. */
export function healthLines(one: Health, on: string, store: string, now: string, zone: string, cards = ['~/.oma/areas']): string[] {
  const [here, there, recent] = [plain(on), plain(store), recentIn(now, zone)];
  const broken = ([first, ...more]: string[]) => [`Broken. ${first}`, ...more];
  switch (one.why) {
    case 'works': return [one.last === undefined ? `Works. Nothing was brought to ${there} yet.` : `Works. Brought to ${there} last: ${recent(one.last)}.`, ...one.away === undefined ? [] : [`${there} has not answered since ${recent(one.away)}. What is said here waits.`]];
    case 'new': return ['Records Room has just started here. Ask the same again in a minute.'];
    case 'silent': return broken([`Records Room on ${here} does not answer.${one.since === undefined ? '' : ` It was last at work ${recent(one.since)}.`}`, STILL, ...startsAgain(here)]);
    case 'unread': return broken(UNREAD[one.how](here, one.since === undefined ? undefined : recent(one.since)));
    case 'cuts': return broken([`T3 on ${here} cuts long results and names no file for the rest, so only their beginning comes in.`, `${STAYS} Bring T3 here up to date, to 0.1.18 or later.`, `If it is, ${newest(here).replace('Bring', 'bring')}`]);
    case 'deletes': return broken([`T3 on ${here} is set to delete old commands and their results. What is not in the archive by then is lost.`, `${STAYS} Switch it off in the settings of T3.`]);
    case 'clock-off': return broken([`The clocks of ${here} and ${there} are more than 5 minutes apart, so ${there} takes nothing from ${here}.`, 'Set the one that is wrong. What is said here waits until then.']);
    case 'takes nothing': return broken([`${there} has taken nothing in since ${recent(one.since)}. What was said since waits here.`, one.isOwn ? 'Look whether the disk here is full.' : 'Type there: records check. If that finds nothing, look whether the disk there is full.']);
    case 'late': return broken([
      `Something from ${counted(one.conversations)} ${one.conversations === 1 ? 'conversation' : 'conversations'} has waited on ${here} since ${recent(one.since)}, although ${there} answers.`,
      `It stays here, and ${here} goes on offering it.${one.isOwn ? '' : ' Type there: records check'}`,
      one.isOwn ? `A newer release may take it. ${newest(here)}` : `If that finds nothing, a newer release may take it. ${newest(`${there} and ${here}`)}`,
    ]);
    case 'no-key': return broken([`${there} does not know this computer yet. Type there: ${one.adds}`]);
    case 'key-taken-back': return broken([`The key of this computer was taken back on ${there}. It brings nothing and reads nothing any more.`]);
    case 'stranger': return broken([`At ${plain(one.at)} another archive answers than the one that ${here} belongs to.`, `If the archive on ${there} was set up anew, type there: ${one.adds}`]);
    case 'too-old': return broken([`Records Room on ${here} is too old for the archive on ${there}. ${newest(here)}`]);
    case 'store-too-old': return broken([`The archive on ${there} is too old for Records Room on ${here}. ${newest(there)}`]);
    case 'not there': return broken([`The archive on ${here} does not answer.`, ...startsAgain(here)]);
    case 'archive gone': return broken([archiveGoneLine(one.folder)]);
    case 'stands still': return broken(['The archive stands still, because a file of its own cannot be read. Tell the person: records open.']);
    case 'unanswered': return broken(one.lines);
    case 'away': return awayLines(one, here, there, now, zone);
    case 'lost': return [`Waits for a person. There is no more room on ${here} for what the archive does not have yet.`, `From ${dayOf(one.from).replace(timesIn(zone).day(now).slice(-5), '')} on something may be lost that stands nowhere else. Make room here.`];
    case 'doubt': return doubtLines(one, here, now, zone, cards);
    case 'not let': {
      const [it, stay, its] = one.conversations === 1 ? ['it', 'conversation stays', 'its'] : ['them', 'conversations stay', 'their'];
      return [
        `Waits for a person. ${counted(one.conversations)} ${stay} on ${here}, because ${there} does not let ${here} bring ${it}.`,
        `A card here says that ${here} brings for ${its} area, and the area is the person's own.`,
        `The yes may be missing. The person gives it on ${there}: records open`,
        `If it asks for none, the card there is missing or does not name ${here}. Name ${here} there too, under agents_on.`,
      ];
    }
    case 'two take the rest': return ['Waits for a person. Two or more cards here have takes_the_rest, so none of them counts. Leave it on one.'];
    case 'older waits': return one.needs === undefined ? [
      'Waits for a person. Nothing comes in from the older archive, because what has to stay free for it is no number.',
      'Write how many GiB that are, such as 45, alone into ~/.oma/records-room/config/older-floor.txt',
    ] : [
      `Waits for a person. Nothing more comes in from the older archive. ${counted(Math.floor(one.free / GIB))} GiB are free on ${here}, and it needs ${counted(Math.ceil(one.needs / GIB))}.`,
      'Make room here, and it goes on by itself.',
    ];
    case 'desk': return [
      ...one.refused ? [`Front Desk does not give its answers to ${here}. Its settings have to name ${here} under "answers".`] : [],
      ...one.waits ? [`${counted(one.waits)} ${one.waits === 1 ? 'message' : 'messages'} to the coordinator of Front Desk ${one.waits === 1 ? 'waits' : 'wait'} on ${here}: no area is named for ${one.waits === 1 ? 'it' : 'them'}, and more than one card stands here.`] : [],
    ];
    case 'kept': {
      const long = one.tooLong ? [`${counted(one.tooLong)} ${one.tooLong === 1 ? 'thing here is' : 'things here are'} too long for the archive`] : [];
      const unread = one.unread ? [`${counted(one.unread)} ${long.length ? '' : one.unread === 1 ? 'thing here ' : 'things here '}cannot be read`] : [];
      return [`${[...long, ...unread].join(', and ')}. ${one.tooLong + one.unread === 1 ? 'It did not come in.' : 'None of them came in.'}`];
    }
    case 'elsewhere': return [elsewhereLine(one.there, now, zone)];
    case 'first': return ['Waits for a person. Nobody has chosen a passphrase for this archive yet. The person chooses it first: records open'];
    case 'state': return ['Waits for a person. They see it with: records open state'];
  }
}
