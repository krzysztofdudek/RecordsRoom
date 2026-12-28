/** The fields of a line are parted by a tab, and the lines by an end of line. Such a sign in a field stands as in JSON. */
const inField = (text: string) => /[\p{Cc}]/u.test(text) ? text.replace(/[\p{Cc}]/gu, (sign) => `\\u${sign.codePointAt(0)!.toString(16).padStart(4, '0')}`) : text;
export const lineFrom = (...fields: (string | undefined)[]) => fields.map((one) => inField(one ?? '')).join('\t');
/** A field that the line does not have is empty. */
export const fieldsIn = (line: string): (n: number) => string => { const all = line.split('\t'); return (n) => all[n] ?? ''; };

/** The lines that stand together because they begin with the same two fields, the kind and the name of a thing. */
export function* byThing(lines: Iterable<string>): Generator<{ thing: string; lines: string[] }> {
  let group: { thing: string; lines: string[] } | undefined;
  for (const line of lines) {
    const thing = line.slice(0, line.indexOf('\t', line.indexOf('\t') + 1) + 1 || undefined);
    if (group?.thing !== thing) {
      if (group) yield group;
      group = { thing, lines: [] };
    }
    group.lines.push(line);
  }
  if (group) yield group;
}
