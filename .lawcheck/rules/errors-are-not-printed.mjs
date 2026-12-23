import { child, textIn, walk } from './lib/tree.mjs';

const ERROR = /^(e|err|error|fault|cause|reason)$/;
const PARTS = /^(message|stack|cause)$/;
const AROUND = ['parenthesized_expression', 'as_expression', 'satisfies_expression', 'non_null_expression'];
/** What stands under brackets and a cast, such as `(error as Error)`. */
const bare = (node) => AROUND.includes(node?.type) ? bare(node.children.find(({ named }) => named)) : node;

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const caught = new Set([...walk(root)].filter(({ node }) => node.type === 'catch_clause').map(({ node }) => text(child(node, 'parameter'))).filter(Boolean));
  const isError = (one) => { const node = bare(one); return node?.type === 'identifier' && (ERROR.test(text(node)) || caught.has(text(node))); };
  const printed = ({ node }) => (node.type === 'member_expression' && isError(child(node, 'object')) && PARTS.test(text(child(node, 'property'))))
    || (node.type === 'template_substitution' && node.children.some((one) => isError(one)))
    || (node.type === 'call_expression' && /^(String|JSON\.stringify)$/.test(text(child(node, 'function'))) && child(node, 'arguments')?.children.some((one) => isError(one)));
  return [...walk(root)].filter(printed)
    .map(({ node }) => ({ line: node.line, message: 'puts the text of an error into an answer; it may quote a file. Answer `failed`, and give the log one of its fixed lines' }));
}
