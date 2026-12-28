import type { Reason } from '../domain/answer.ts';
import { plain } from './fence.ts';
import { timesIn } from './times.ts';

function because(why: Reason, zone: string) {
  const { full } = timesIn(zone);
  switch (why.reason) {
    case 'store-away': return `the archive cannot be reached${why.since === undefined ? '' : ` since ${full(why.since)}`}.`;
    case 'late': return 'the archive did not answer in time. Ask the same again, it goes on looking.';
    case 'not-set-up': return 'the person has not set the archive up yet. Tell them: records open.';
    case 'broken': return 'the archive stands still, because a file of its own cannot be read. Tell the person: records open.';
    case 'no-index': return `the index is being made for the first time, ${why.done}% is done.`;
    case 'area-unknown': return why.isNew ? 'Records Room has just started here. Ask the same again in a minute.' : why.given ? 'this conversation was given to another area. Ask again in two minutes. If this line comes back, this computer may not ask there.' : why.isUnread ? 'T3 on this computer cannot be read, so it is not known which area this conversation belongs to. After an hour at the latest, records check says why.' : 'it is not known which area this conversation belongs to. The person names its folder on a card.';
    case 'not-allowed': return `this computer may not read the archive of ${plain(why.area)}. The card of ${plain(why.area)} says which may, and a computer that is new on it waits until the person says yes: records open.`;
    case 'no-key': return 'this computer has no key to the archive.';
    case 'key-taken-back': return `the key of this computer was taken back on ${full(why.at)}.`;
    case 'not-noted': return 'the archive could not write down what it gives to whom, and gives nothing without that.';
    case 'too-old': return why.on === undefined ? 'Records Room on this computer is too old for the archive. Type here: records update.' : `the archive on ${plain(why.on)} is too old for Records Room here. Type there: records update.`;
    case 'failed': return why.here ? 'Records Room on this computer does not answer.' : 'something in the archive failed, also at the second try.';
  }
}
/** An answer that is none, as data and as its line. */
export const nobody = (why: Reason, zone = 'UTC') => ({ looked: 'nobody' as const, ...why, lines: [`Nobody could look: ${because(why, zone)} This does not mean there is nothing.`] });
/** The same for a word of the person, who looked for nothing. */
export function unanswered(why: Reason, zone: string) {
  const line = because(why, zone);
  return { ...why, lines: [`${line[0]!.toUpperCase()}${line.slice(1)}`] };
}
