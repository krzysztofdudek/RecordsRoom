import { child, textIn, walk } from './lib/tree.mjs';

/** What a `catch` is given counts under any name, and so does a value that nobody has looked at, for a failure may be handed on as one. */
const ERROR = /^(e|err|error|fault)$/;
const PARTS = /^(message|stack|cause|toString)$/;
const TAKEN = /\b(message|stack|cause)\b/;
const AROUND = ['parenthesized_expression', 'as_expression', 'satisfies_expression', 'non_null_expression'];
/** What stands under brackets and a cast, such as `(error as Error)`. */
const bare = (node) => AROUND.includes(node?.type) ? bare(node.children.find(({ named }) => named)) : node;

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const all = [...walk(root)];
  /** The first name of the function that `.catch(…)` or the second place of `.then(…, …)` is given. */
  const handed = ({ node }) => {
    const called = node.type === 'call_expression' ? text(child(node, 'function')) : '';
    const given = child(node, 'arguments')?.children.filter((one) => one.named) ?? [];
    const handler = /\.catch$/.test(called) ? given[0] : /\.then$/.test(called) ? given[1] : undefined;
    const names = handler && (child(handler, 'parameter') ?? child(handler, 'parameters'));
    return names ? text([...walk(names)].map(({ node: one }) => one).find((one) => one.type === 'identifier')) : '';
  };
  /** Of `Promise.allSettled` the reason is the error, and it fits everywhere. */
  const settles = /\ballSettled\b/.test(file.text);
  const caught = new Set([...all.filter(({ node }) => node.type === 'catch_clause').map(({ node }) => text(child(node, 'parameter'))), ...all.map(handed), settles ? 'reason' : ''].filter(Boolean));
  const among = (names) => (one) => {
    const node = bare(one);
    return (node?.type === 'identifier' && (ERROR.test(text(node)) || names.has(text(node)))) || (settles && node?.type === 'member_expression' && text(child(node, 'property')) === 'reason');
  };
  const isError = among(caught);
  const takesApart = (node) => (node.type === 'variable_declarator' && child(node, 'name')?.type === 'object_pattern' && isError(child(node, 'value')) && TAKEN.test(text(child(node, 'name'))))
    || (node.type === 'catch_clause' && child(node, 'parameter')?.type === 'object_pattern' && TAKEN.test(text(child(node, 'parameter'))));
  const printed = (is, turned) => ({ node }) => (node.type === 'member_expression' && is(child(node, 'object')) && PARTS.test(text(child(node, 'property'))))
    || (node.type === 'template_substitution' && node.children.some((one) => is(one)))
    || (node.type === 'binary_expression' && text(child(node, 'operator')) === '+' && [child(node, 'left'), child(node, 'right')].some((one) => is(one)))
    || (node.type === 'call_expression' && turned.test(text(child(node, 'function'))) && child(node, 'arguments')?.children.some((one) => is(one)));
  /** Only in the function that is given it, and not as JSON, for that is how a door hands on an answer. */
  const unknowns = all.flatMap(({ node }) => {
    const names = (child(node, 'parameters')?.children ?? []).filter((one) => child(one, 'type') && /^:\s*unknown$/.test(text(child(one, 'type')))).map((one) => text(child(one, 'pattern')));
    return names.length ? [...walk(node)].filter(printed(among(new Set(names)), /^String$/)) : [];
  });
  const handedOn = ({ node }) => settles && node.type === 'pair' && isError(child(node, 'value')) && bare(child(node, 'value')).type === 'member_expression';
  const lines = new Set([...all.filter((one) => takesApart(one.node) || printed(isError, /^(String|JSON\.stringify)$/)(one) || handedOn(one)), ...unknowns].map(({ node }) => node.line));
  return [...lines].map((line) => ({ line, message: 'puts the text of an error, or of a value nobody has looked at, into an answer; it may quote a file. Answer `failed`, and give the log one of its fixed lines' }));
}
