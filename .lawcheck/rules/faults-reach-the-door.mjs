import { child, textIn, walk } from './lib/tree.mjs';

/** An object with an empty list in it says that there is nothing, just as an empty list does. */
const EMPTY = /^(\[\s*\]|\(?\{\s*\}\)?|\(?\{[^{}]*:\s*\[\s*\][^{}]*\}\)?|''|""|``|null|undefined|false|0)$/;

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const named = (node) => (child(node, 'arguments')?.children ?? []).filter((one) => one.named && one.type !== 'comment');
  /** What a handler gives in place of the answer: its returned values, or its body when that is a value itself. */
  const gives = (node) => [...walk(node)].filter(({ node: one }) => one.type === 'return_statement').map(({ node: one }) => text(one.children.find((part) => part.named))).concat(node.type === 'arrow_function' && child(node, 'body')?.type !== 'statement_block' ? [text(child(node, 'body'))] : []);
  const throws = (node) => [...walk(node)].some(({ node: one }) => one.type === 'throw_statement');
  const says = (node) => [...walk(node)].some(({ node: one }) => one.type === 'comment');
  /** No hole is a handler that throws again, one with a name, and one that says in a comment what it expects and gives no empty answer. */
  const isHole = (node) => !['identifier', 'member_expression'].includes(node.type) && !throws(node) && (!says(node) || gives(node).some((one) => EMPTY.test(one)));
  return [...walk(root)].flatMap(({ node }) => {
    if (node.type === 'catch_clause') return isHole(node) ? [node] : [];
    if (node.type !== 'call_expression') return [];
    const called = text(child(node, 'function'));
    const handler = /\.catch$/.test(called) ? named(node)[0] : /\.then$/.test(called) ? named(node)[1] : undefined;
    return handler && isHole(handler) ? [handler] : [];
  }).map((node) => ({ line: node.line, message: 'swallows everything, a fault and a damaged file too; throw what you do not expect. An empty answer in its place says that there is nothing' }));
}
