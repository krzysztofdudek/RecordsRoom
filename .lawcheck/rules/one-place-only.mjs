import { ONE_PLACE, PACKAGES } from './lib/allowed.mjs';
import { isOwn, sourcesOf, textIn, walk } from './lib/tree.mjs';

const NAMED = ['identifier', 'property_identifier', 'shorthand_property_identifier', 'shorthand_property_identifier_pattern', 'string_fragment'];
const allows = (where, path) => where.some((start) => path.startsWith(start));

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const out = new Map();
  for (const { node } of walk(root)) {
    if (!NAMED.includes(node.type)) continue;
    const found = ONE_PLACE.find(({ find, where }) => find.test(text(node)) && !allows(where, file.path));
    if (found) out.set(`${node.line} ${found.name}`, { line: node.line, message: `has ${found.name}, ${text(node).trim().slice(0, 30)}; ${found.where.length ? `it stands only in ${found.where.join(', ')}` : 'nothing here may use it'}, because ${found.why}` });
  }
  const strangers = (await sourcesOf(file)).filter(({ name }) => name && !isOwn(name) && !name.startsWith('node:') && !file.path.startsWith(PACKAGES[name.split('/')[0]] ?? '\0'));
  return [...out.values(), ...strangers.map(({ line, name }) => ({ line, message: `imports the package ${name}; a release holds only ${Object.keys(PACKAGES).join(', ')}, each in its one adapter` }))];
}
