import { deskPlace } from '../../../both/conversations/offers.ts';
import { fieldsOf, fromJson } from '../../../both/json.ts';

/** An answer as it goes to the archive. `area` is the one that Front Desk names, for words to the coordinator beside whom they are to, and an older desk names none for those. `text` is the same whichever computer asked and when. */
export type DeskAnswer = { id: string; place: string; at: string; area?: string; project?: string; version: string; text: string; isOpen: boolean };
/** One that was taken back before its agent had it: only its name is left, and since when. */
export type DeskStub = { id: string; ended: Ended };
type Ended = { at: string; why: string };
/** `wentBack`: when the desk last went back to a copy. `unread`: so many cannot be read in this form. */
export type DeskAnswers = { wentBack?: string; answers: DeskAnswer[]; stubs: DeskStub[]; unread: number };

const isText = (one: unknown): one is string => typeof one === 'string' && one !== '';
const isTime = (one: unknown): one is string => isText(one) && !Number.isNaN(Date.parse(one));
/** So that of two ends the later one counts, and each of them counts before none. */
const versionOf = (ended: Ended | undefined) => ended ? `${Date.parse(ended.at)}` : '0';

/** The same answer once it has ended. */
export const endedAs = (text: string, ended: Ended) => ({ version: versionOf(ended), text: JSON.stringify({ ...fieldsOf(fromJson(text)), ended }) });

function answerFrom(one: unknown): DeskAnswer | DeskStub | undefined {
  const { mark: id, person, at, question, to, proof, ended } = fieldsOf(one);
  const place = deskPlace(id);
  const { at: over, why } = fieldsOf(ended);
  const end = isTime(over) && isText(why) ? { at: over, why } : undefined;
  if (place === undefined || ended !== null && !end) return undefined;
  if (proof === null) return end && { id: id as string, ended: end };
  const { text: given, signed } = fieldsOf(proof);
  const { words, area } = fieldsOf(given);
  const { project, shown } = fieldsOf(question);
  const whose = isText(area) ? area : fieldsOf(to).area;
  if (!isText(person) || !isTime(at) || typeof given !== 'object' || given === null || words !== null && typeof words !== 'string' || question !== null && !isText(fieldsOf(shown).text)) return undefined;
  // What stands beside, such as who used it or what a copy of the desk held, changes while the answer does not.
  const text = JSON.stringify({ mark: id, person, at, question, ...to === undefined ? {} : { to }, proof: { text: given, signed }, ...end ? { ended: end } : {} });
  return { id: id as string, place, at, ...isText(whose) ? { area: whose } : {}, ...isText(project) ? { project } : {}, version: versionOf(end), text, isOpen: !end };
}

/** What `front-desk answers --json` printed, or nothing when it is of no form that is known here. Fields that nobody knows are passed over. */
export function answersFrom(said: unknown): DeskAnswers | undefined {
  const { form, answers, went_back: back } = fieldsOf(said);
  if (form !== 1 || !Array.isArray(answers)) return undefined;
  const { at: wentBack } = fieldsOf(back);
  const out: DeskAnswers = { ...isText(wentBack) ? { wentBack } : {}, answers: [], stubs: [], unread: 0 };
  for (const one of answers.map(answerFrom)) {
    if (!one) out.unread += 1;
    else if ('ended' in one) out.stubs.push(one);
    else out.answers.push(one);
  }
  return out;
}
