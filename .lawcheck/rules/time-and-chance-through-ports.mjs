// A deadline of a request, AbortSignal.timeout, is no reading of the clock and stays allowed in an adapter.
import { timeIn } from './lib/time.mjs';
import { child, textIn, walk } from './lib/tree.mjs';

/** Node runs a `setImmediate` once no promise can go on, so the simulated world learns from it that it is at rest. No time is in it. This function of this file may, and nothing else. */
const RESTS = { path: 'sim/world.ts', name: 'rest' };

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const rest = file.path === RESTS.path ? [...walk(root)].find(({ node }) => node.type === 'variable_declarator' && text(child(node, 'name')) === RESTS.name)?.node : undefined;
  const isRest = (node) => rest !== undefined && text(node) === 'setImmediate' && node.start > rest.start && node.end < rest.end;
  return (await timeIn(file, isRest)).map(({ line, what }) => ({ line, message: `${what}; ask the clock, ids or random port` }));
}
