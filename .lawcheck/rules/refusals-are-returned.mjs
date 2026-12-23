import { THROWN } from './lib/allowed.mjs';
import { child, takenFrom, textIn, walk } from './lib/tree.mjs';

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const all = [...walk(root)].map(({ node }) => node);
  const kinds = new Set((await Promise.all(Object.entries(THROWN).map(async ([name, path]) => (await takenFrom(file, (one) => one.endsWith(path))).includes(name) ? [name] : []))).flat());
  /** A catch may throw on what it did not expect. */
  const again = new Set(all.filter(({ type }) => type === 'catch_clause').flatMap((node) => [...walk(node)].map(({ node: one }) => one).filter((one) => one.type === 'throw_statement' && text(one.children.find(({ named }) => named)) === text(child(node, 'parameter')))));
  const mayThrow = (node) => { const thrown = node.children.find(({ named }) => named); return again.has(node) || (thrown && kinds.has(text(child(thrown, 'function') ?? child(thrown, 'constructor')))); };
  const says = (node) => {
    if (node.type === 'throw_statement') return mayThrow(node) ? '' : 'throws; return a named refusal, or throw fault(…) when only a defect can lead here';
    return node.type === 'call_expression' && text(child(node, 'function')) === 'Promise.reject' ? 'rejects; return a named refusal' : '';
  };
  return all.map((node) => ({ line: node.line, message: says(node) })).filter(({ message }) => message);
}
