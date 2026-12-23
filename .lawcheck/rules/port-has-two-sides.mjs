// Judges a port, an adapter, a contract and the simulator's real sides, each by what the others must hold. Where they lie: PLACES in lib/project.mjs.
import { REAL_ONLY } from './lib/allowed.mjs';
import { PLACES, TYPES } from './lib/project.mjs';
import { child, takenFrom, textIn, walk } from './lib/tree.mjs';

const placeOf = (part, port) => Object.entries(port).reduce((place, [name, value]) => place.replace(`<${name}>`, value), PLACES[part]);
const portOf = (id) => { const [side, part, port] = id.split('/'); return { side, part, port }; };

/** The side, the part and the port in a path, or nothing when it lies elsewhere. */
function portIn(place, path) {
  const pattern = place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/<(\w+)>/g, '(?<$1>[^/]+)');
  return new RegExp(`^${pattern}${place.endsWith('/') ? '' : '$'}`).exec(path)?.groups;
}

function ofPort(port, id, repo) {
  const [real, simulated, contract] = ['real', 'simulated', 'contract'].map((part) => placeOf(part, port));
  const out = [];
  if (!TYPES.adapters.flatMap((type) => repo.filesOf(type)).some((path) => path.startsWith(real))) out.push(`has no real side in ${real}`);
  if (Object.hasOwn(REAL_ONLY, id)) return REAL_ONLY[id]?.trim() ? out : [...out, 'is on the real-only list without a reason'];
  if (!repo.filesOf(TYPES.simulatedSide).includes(simulated)) out.push(`has no simulated side ${simulated}`);
  if (!repo.filesOf(TYPES.contract).includes(contract)) out.push(`has no contract ${contract}`);
  return out;
}

async function ofContract(file, port) {
  const { root } = await file.tree();
  const text = textIn(file);
  const calls = [...walk(root)].filter(({ node }) => node.type === 'call_expression').map(({ node }) => {
    const given = child(node, 'arguments')?.children.filter((one) => one.named) ?? [];
    return { called: text(child(node, 'function')), side: text(given[0]).slice(1, -1), names: new Set(given.slice(1).flatMap((one) => [...walk(one)]).filter(({ node: one }) => one.type === 'identifier').map(({ node: one }) => text(one))) };
  });
  const out = calls.some(({ called }) => /^(test|it)$/.test(called)) ? [] : ['has a contract with no test in it'];
  const sides = await Promise.all(['simulated', 'real'].map(async (side) => ({ side, path: placeOf(side, port), taken: await takenFrom(file, (path) => path.startsWith(placeOf(side, port))) })));
  for (const [{ side, path, taken }, against] of [sides, sides.toReversed()]) {
    const mine = calls.filter((one) => one.called === 'contract' && one.side === side);
    if (!taken.length || !mine.length) out.push(`has a contract that does not run contract('${side}', …) on ${path}`);
    else if (mine.every(({ names }) => !taken.some((name) => names.has(name)) && against.taken.some((name) => names.has(name)))) out.push(`has a contract that says '${side}' and runs ${against.path}`);
  }
  return out;
}

/** The simulator's file of real sides holds no other than those on the list. */
async function ofRealOnly(file) {
  const listed = Object.keys(REAL_ONLY).map((id) => placeOf('real', portOf(id)));
  return ((await file.uses()).uses ?? []).filter((use) => use.kind === 'file' && TYPES.adapters.includes(use.type) && !listed.some((path) => use.file.startsWith(path)))
    .map((use) => ({ line: use.line, message: `takes ${use.file}, and its port is not on the REAL_ONLY list` }));
}

export async function check({ files: [file], repo }) {
  if (file.type === TYPES.realOnly) return ofRealOnly(file);
  const part = file.type === TYPES.contract ? 'contract' : file.type === TYPES.port ? 'port' : 'real';
  const port = portIn(PLACES[part], file.path);
  if (!port) return [{ message: `does not lie at ${PLACES[part]}, so nobody can tell whose it is` }];
  const id = `${port.side}/${port.part}/${port.port}`;
  const found = part === 'contract' ? await ofContract(file, port)
    : part === 'port' ? ofPort(port, id, repo)
      : repo.filesOf(TYPES.port).includes(placeOf('port', port)) ? [] : ['does not exist; an adapter is named after its port'];
  return found.map((message) => ({ message: `the port ${id} ${message}` }));
}
