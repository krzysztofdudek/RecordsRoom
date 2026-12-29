import type { Call, SourceTools } from '../../../../src/taker/sources/ports/source-tools.ts';

/** A tool, with all that it has: its things by rising numbers, and its files by the id of the thing and their name. `step`: so many bytes of a file it gives at once, 4 when nobody says so. `torn`: its file says nothing. `says`: this in place of every answer, and `broken` when it ends instead. `cannot`: asked for one of these alone, it says that it cannot, and `ends`: over one of these it ends. `asked` is what it heard. */
export type ToolThere = { series: string; items: Record<string, unknown>[]; files: Record<string, string | Uint8Array>; older?: boolean; called?: string; step?: number; torn?: boolean; says?: unknown; cannot?: number[]; ends?: number[]; asked: Call[] };

function answerOf({ series, items, files, step = 4, cannot = [] }: ToolThere, call: Call): unknown {
  if (call.call === 'kept') return {};
  if (call.call === 'file') {
    const all = Buffer.from(files[`${call.id} ${call.version} ${call.name}`] ?? files[`${call.id} ${call.name}`] ?? '');
    return { bytes: all.subarray(call.after, call.after + step).toString('base64'), size: all.length };
  }
  if (call.most === 1 && cannot.includes(call.after + 1)) return { error: 'not now' };
  const some = items.filter(({ at }) => Number(at) > call.after).slice(0, call.most);
  return { series, items: some, up_to: Number(some.at(-1)?.at ?? call.after) };
}

export const toolsOf = (there: Map<string, ToolThere>): SourceTools => ({
  all: async () => {
    const all = [...there].toSorted(([a], [b]) => a < b ? -1 : 1);
    return { tools: all.filter(([, { torn }]) => !torn).map(([name, { older = false, called }]) => ({ name, older, ...called === undefined ? {} : { called } })), unread: all.filter(([, { torn }]) => torn).length };
  },
  ask: async (tool, call) => {
    const one = there.get(tool);
    if (!one || one.torn) return 'broken';
    one.asked.push(call);
    if (call.call === 'items' && call.most === 1 && one.ends?.includes(call.after + 1)) return 'broken';
    return structuredClone(one.says === undefined ? answerOf(one, call) : one.says);
  },
  end: async () => {},
});
