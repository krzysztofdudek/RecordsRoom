const SPACE = /\s+|[#;].*/y;
const HEADER = /\[\s*([\w.-]+)(?:\s+"((?:[^"\\\n]|\\.)*)")?\s*\]/y;
const ENTRY = /([a-z][\w-]*)[^\S\n]*(?:=((?:"(?:[^"\\\n]|\\[^])*"|\\[^]|[^"\\#;\n])*))?(?:[#;].*)?(?:\n|$)/iy;
const valueOf = (written: string) => written.replace(/"|\\([^])/g, (_, sign?: string) => sign === undefined || sign === '\n' ? '' : sign).trim();

/**
 * All addresses of all remotes in a settings file of Git, those for pushing too, or undefined when it does not tell them all: it
 * is no such file, it has other files read, or it gives addresses another beginning.
 */
export function addressesIn(text: string): string[] | undefined {
  const said = text.replace(/^\ufeff/, '').replace(/\r\n/g, '\n');
  let at = 0;
  const next = (form: RegExp) => {
    form.lastIndex = at;
    const found = form.exec(said);
    if (found) at = form.lastIndex;
    return found;
  };
  const addresses: string[] = [];
  let section = '';
  while (at < said.length) {
    if (next(SPACE)) continue;
    const header = next(HEADER);
    if (header) {
      section = header[1]!.toLowerCase();
      if (/^(include|includeif|url)(\.|$)/.test(section)) return undefined;
      continue;
    }
    const entry = section && next(ENTRY);
    if (!entry) return undefined;
    const [, name = '', written = ''] = entry;
    const value = valueOf(written);
    if (/^remote(\.|$)/.test(section) && /^(push)?url$/i.test(name) && value) addresses.push(value);
  }
  return addresses;
}
