import { child, sourcesOf, textIn, walk } from './tree.mjs';

const TIMERS = new Set(['setTimeout', 'setInterval', 'setImmediate', 'Atomics']);
const CHANCE = new Set(['randomUUID', 'randomBytes', 'randomInt', 'getRandomValues']);
const NAMED = new Set(['identifier', 'property_identifier', 'shorthand_property_identifier', 'shorthand_property_identifier_pattern']);
/** What each may do without reading the clock or rolling a die. */
const RECKONS = { Date: (name) => ['parse', 'UTC'].includes(name), Math: (name) => name !== 'random', Temporal: (name) => name !== 'Now' };

/** What asks the machine for its own day. The day is the asker's, wherever the store is. */
const OWN_DAY = /^(toLocale(Date|Time)?String|toDateString|toTimeString|get(FullYear|Month|Date|Day|Hours|Minutes)|getTimezoneOffset|resolvedOptions)$/;

/** Whether `Date`, `Math` or `Temporal` is read here, rolled, or passed on under another name. Reckoning with it is fine. */
function reads(node, parent, text) {
  if (parent?.type === 'member_expression' && node.field === 'object') return !RECKONS[text(node)](text(child(parent, 'property')));
  if (/type_identifier|type_annotation/.test(parent?.type)) return false;
  if (text(node) !== 'Date') return true;
  if (parent?.type === 'new_expression') return !child(parent, 'arguments')?.children.some((one) => one.named);
  return parent?.type !== 'binary_expression';
}

/** Every place of a file that starts a timer, reads the clock or rolls a die: { line, kind, what }. `isFine`: this name of a timer may stand there. */
export async function timeIn(file, isFine = () => false) {
  const { root } = await file.tree();
  const text = textIn(file);
  const out = new Map();
  const say = (line, kind, what) => out.set(line, { line, kind, what });
  for (const { line, name } of await sourcesOf(file)) if (name && /^(node:)?timers(\/promises)?$/.test(name)) say(line, 'timer', `imports ${name}`);
  for (const { node, parent } of walk(root)) {
    if (['new_expression', 'call_expression'].includes(node.type) && /\bIntl\.DateTimeFormat$/.test(text(child(node, 'constructor') ?? child(node, 'function')))) {
      const [, how] = child(node, 'arguments')?.children.filter((one) => one.named) ?? [];
      if (!how || (how.type === 'object' && !/\btimeZone\b|\.\.\./.test(text(how)))) say(node.line, 'clock', 'takes the day of this machine, because DateTimeFormat was given no timeZone');
    }
    if (!NAMED.has(node.type) || isFine(node, text)) continue;
    const name = text(node);
    // A socket has a `setTimeout` of its own. The machine's comes alone or from `window`.
    const owner = parent?.type === 'member_expression' && node.field === 'property' ? text(child(parent, 'object')) : undefined;
    if (TIMERS.has(name) && (node.type !== 'property_identifier' || ['window', 'self'].includes(owner) || parent?.type === 'pair_pattern')) say(node.line, 'timer', `uses ${name}`);
    else if (CHANCE.has(name)) say(node.line, 'chance', `uses ${name}`);
    else if (node.type === 'property_identifier' && OWN_DAY.test(name)) say(node.line, 'clock', `asks the machine for its own day with ${name}`);
    else if (name === 'hrtime') say(node.line, 'clock', 'uses hrtime');
    else if (node.type !== 'identifier') continue;
    else if (name === 'performance' && parent?.type === 'member_expression') say(node.line, 'clock', 'uses performance');
    else if (Object.hasOwn(RECKONS, name) && reads(node, parent, text)) say(node.line, name === 'Math' ? 'chance' : 'clock', `reads ${text(parent).split('\n')[0].slice(0, 40)}`);
    // The machine as one object hides which of its names is taken.
    else if (['globalThis', 'global'].includes(name) || (['window', 'self'].includes(name) && parent?.type === 'subscript_expression')) say(node.line, 'clock', `takes something from ${name}`);
  }
  return [...out.values()];
}
