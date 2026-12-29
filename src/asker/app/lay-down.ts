import { laidLines } from '../../both/answers/offers.ts';
import type { Answer } from '../../both/line/offers.ts';
import { layDown, type NewFile } from '../asking/offers.ts';

/** What `records read <key> --into <file>` does and prints. */
export const makeLayDown = ({ records, file }: { records: (question: object) => Promise<Answer>; file: NewFile }) => async (key: string, path: string): Promise<{ came: 'done' | 'not-done'; lines: string[] }> => {
  const what = await layDown({ ask: records, file }, key, path);
  if ('answer' in what) return { came: 'not-done', lines: what.answer.lines };
  return { came: what.laid === 'whole' ? 'done' : 'not-done', lines: laidLines(what) };
};
