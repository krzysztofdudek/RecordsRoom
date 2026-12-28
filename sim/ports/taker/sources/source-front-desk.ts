import type { SourceFrontDesk } from '../../../../src/taker/sources/ports/source-front-desk.ts';

/** A computer's Front Desk. Without `answers` it has no command. `says`: this in place of what it prints, `silent` when it gives nothing, and `refused` when the desk says no. `asked` is from which moments it was asked. */
export type DeskThere = { answers?: Record<string, unknown>[]; wentBack?: string; says?: unknown; asked: string[] };

export const frontDeskOf = (there: DeskThere): SourceFrontDesk => ({
  answers: async (since) => {
    if (!there.answers && there.says === undefined) return 'missing';
    there.asked.push(since);
    if (there.says !== undefined) return structuredClone(there.says);
    const answers = there.answers!.filter((one) => [one.at, (one.ended as { at?: string } | null)?.at].some((at) => Date.parse(String(at)) >= Date.parse(since)));
    return structuredClone({ form: 1, ...there.wentBack === undefined ? {} : { went_back: { at: there.wentBack, copy: there.wentBack } }, answers, keys: null, more: false });
  },
});
