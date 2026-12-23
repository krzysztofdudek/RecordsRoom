import { textIn, walk } from './lib/tree.mjs';

/** Whoever wrote it, a title, a name, a key or a text from outside travels as { outside: '…' }. */
const WRAPPED = 'outside';

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const taken = ({ node, parent }) => text(node) === WRAPPED && (
    (node.type === 'property_identifier' && parent?.type === 'member_expression')
    || (node.type === 'shorthand_property_identifier_pattern')
    || (node.type === 'property_identifier' && parent?.type === 'pair_pattern')
    || (node.type === 'string_fragment' && parent?.field === 'index'));
  return [...walk(root)].filter(taken)
    .map(({ node }) => ({ line: node.line, message: 'takes words from outside out of their wrapping; hand them on as they are, and quote() of src/both/answers/wording/fence.ts puts them between the marks' }));
}
