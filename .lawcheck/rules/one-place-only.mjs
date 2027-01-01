import { ONE_PLACE, PACKAGES } from './lib/allowed.mjs';
import { child, isOwn, sourcesOf, textIn, walk } from './lib/tree.mjs';

const NAMED = ['identifier', 'property_identifier', 'shorthand_property_identifier', 'shorthand_property_identifier_pattern', 'string_fragment'];
const allows = (where, path) => where.some((start) => path.startsWith(start));
const NAMES_A_HOST = ['string', 'template_string', 'identifier', 'member_expression', 'call_expression'];

/** `pdfjs-dist` of `pdfjs-dist/legacy/build/pdf.mjs`, and both parts of `@owner/package/file.js`. */
const packageOf = (name) => name.split('/').slice(0, name.startsWith('@') ? 2 : 1).join('/');

const given = (list) => list?.children.filter((one) => one.named && one.type !== 'comment') ?? [];

/** A server that is told only its port listens at every address of the machine. */
function listensEverywhere(node, text) {
  if (node.type !== 'call_expression' || !/\.listen$/.test(text(child(node, 'function')))) return false;
  const [first, second] = given(child(node, 'arguments'));
  if (first?.type === 'object') return !/\b(host|path)\b/.test(text(first));
  if (first?.type === 'string') return /^.\d*.$/.test(text(first));
  const said = second ? text(second) : '';
  return !NAMES_A_HOST.includes(second?.type) || (second.type === 'string' ? said.length < 3 : !/host|address/i.test(said));
}

/** `execve` puts whatever it names in the place of this program, so it may name only this Node, and at the end the script that runs now. The options between them are not looked at. */
function startsItself(node, text) {
  if (node.type !== 'call_expression' || text(child(node, 'function')) !== 'process.execve') return false;
  const [program, all] = given(child(node, 'arguments'));
  return text(program) === 'process.execPath' && all?.type === 'array' && text(given(all).at(-1)) === '...process.argv.slice(1)';
}

/** Whoever sets `execPath` says what every later start of this Node starts. Reading it is fine. */
function setsItsNode(node, text) {
  if (/assignment_expression$/.test(node.type)) return /\bexecPath\b/.test(text(child(node, 'left')));
  return text(node) === 'execPath' && (['string_fragment', 'shorthand_property_identifier'].includes(node.type) || node.field === 'key');
}

/** `{ env: … }` gives an environment away. `process.env`, `{ env }` and `const { env: mine } = process` do not. */
const givesAway = (node, parent) => node.type === 'property_identifier' && node.field === 'key' && parent?.type === 'pair';

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const out = new Map();
  const itself = new Set([...walk(root)].filter(({ node }) => startsItself(node, text)).map(({ node }) => child(node, 'function').end));
  for (const { node, parent } of walk(root)) {
    if (listensEverywhere(node, text)) out.set(`${node.line} listen`, { line: node.line, message: "listens at every address of the machine, because it names no host; write listen(port, '127.0.0.1'), and for a socket file listen({ path })" });
    if (setsItsNode(node, text)) out.set(`${node.line} execPath`, { line: node.line, message: 'sets execPath, so what starts this Node anew could start another program; only read it' });
    if (!NAMED.includes(node.type)) continue;
    if (text(node) === 'execve' && !itself.has(node.end)) out.set(`${node.line} execve`, { line: node.line, message: 'may put another program or another script in the place of this one; write process.execve(process.execPath, [process.execPath, …, ...process.argv.slice(1)], …)' });
    const found = ONE_PLACE.find(({ find, where, given = [] }) => find.test(text(node)) && !allows(where, file.path) && !(givesAway(node, parent) && allows(given, file.path)));
    if (found) out.set(`${node.line} ${found.name}`, { line: node.line, message: `has ${found.name}, ${text(node).trim().slice(0, 30)}; ${found.where.length ? `it stands only in ${found.where.join(', ')}` : 'nothing here may use it'}${found.given ? `, and as { ${text(node)}: … } for a program that is started in ${found.given.join(', ')}` : ''}, because ${found.why}` });
  }
  const strangers = (await sourcesOf(file)).filter(({ name }) => name && !isOwn(name) && !name.startsWith('node:') && !file.path.startsWith(PACKAGES[packageOf(name)] ?? '\0'));
  return [...out.values(), ...strangers.map(({ line, name }) => ({ line, message: `imports the package ${name}; a release holds only ${Object.keys(PACKAGES).join(', ')}, each in its one adapter` }))];
}
