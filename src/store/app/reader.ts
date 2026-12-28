import { answer, type Index } from '../search/offers.ts';

/** `area` is the one this program was started for. Whatever a question names, it answers for that one. */
export const makeReader = (area: string, index: Index) => async (question: unknown) => ({ area, ...await answer(index, question) });
