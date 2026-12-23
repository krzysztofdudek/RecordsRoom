import { child, textIn, walk } from './lib/tree.mjs';

const JSON_FILE = 'src/both/json.ts';
const SILENCED = /@ts-(ignore|nocheck|expect-error)/;
const NEVER = /\bas\s+never$|^<\s*never\s*>/;

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  return [...walk(root)].flatMap(({ node }) => {
    if (node.type === 'predefined_type' && text(node) === 'any') return [{ line: node.line, message: 'says any, which fits everywhere, also where only a leave of the wall may stand; say unknown, or what it is' }];
    if (['as_expression', 'type_assertion'].includes(node.type) && NEVER.test(text(node))) return [{ line: node.line, message: 'says as never, which fits everywhere, also where only a leave of the wall may stand' }];
    if (node.type === 'comment' && SILENCED.test(text(node))) return [{ line: node.line, message: 'silences the type check, and the wall rests on it' }];
    const called = node.type === 'call_expression' ? child(node, 'function') : undefined;
    const reads = called && (text(called) === 'JSON.parse' || (called.type === 'member_expression' && text(child(called, 'property')) === 'json'));
    return reads && file.path !== JSON_FILE ? [{ line: node.line, message: `reads JSON as something that fits everywhere; fromJson of ${JSON_FILE} gives it as unknown` }] : [];
  });
}
