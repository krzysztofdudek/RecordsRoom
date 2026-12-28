import { partOf } from './lib/project.mjs';
import { child, textIn, walk } from './lib/tree.mjs';

const WALL = 'both/areas';
/** The fields of a card that say who may read, bring or keep an area. In a card's own spelling they count everywhere, else only on a card. */
const FIELDS = /^(read_by|archive_also_read_by|agents_on|works_for)$/;
const ON_A_CARD = /^(readBy|agentsOn|worksFor|holds|here|sources)$/;
/** The two leaves, and a card that nobody looked at. */
const LEAVE = /\bas\s+(unknown\s+as\s+)?(May(Read|Bring)|Cards?)$/;
const ASKED = /(^|\.)(computer|area)$/;

export async function check({ files: [file] }) {
  if (partOf(file.path) === WALL) return [];
  const { root } = await file.tree();
  const text = textIn(file);
  return [...walk(root)].flatMap(({ node, parent }) => {
    const said = text(node);
    const ofACard = parent?.type === 'member_expression' && /card/i.test(text(child(parent, 'object')));
    if (/identifier|string_fragment/.test(node.type) && (FIELDS.test(said) || (ON_A_CARD.test(said) && ofACard))) return [{ line: node.line, message: `reads ${said} of a card; ask mayRead or mayBring of src/both/areas/offers.ts, which say no when nobody said yes` }];
    if (node.type === 'as_expression' && LEAVE.test(said)) return [{ line: node.line, message: 'makes its own leave or card; only src/both/areas/ gives one, with mayRead, mayBring and cardFrom' }];
    const cases = node.type === 'switch_statement' && ASKED.test(text(child(node, 'value')).slice(1, -1).trim()) && [...walk(node)].some(({ node: one }) => one.type === 'switch_case' && child(one, 'value')?.type === 'string');
    if (cases) return [{ line: node.line, message: 'decides by a name, case by case; a card says who may, and mayRead or mayBring reads it' }];
    const called = node.type === 'call_expression' ? child(node, 'function') : undefined;
    const listed = called?.type === 'member_expression' && /^(includes|has|indexOf)$/.test(text(child(called, 'property'))) && [...walk(child(called, 'object'))].some(({ node: one }) => one.type === 'string')
      && child(node, 'arguments')?.children.some((one) => ASKED.test(text(one)));
    if (listed) return [{ line: node.line, message: `decides by a list of names, ${said.slice(0, 60)}; a card says who may, and mayRead or mayBring reads it` }];
    if (node.type !== 'binary_expression' || !/^[!=]==?$/.test(text(child(node, 'operator')))) return [];
    const [left, right] = [child(node, 'left'), child(node, 'right')];
    const named = [[left, right], [right, left]].some(([asked, word]) => ASKED.test(text(asked)) && word?.type === 'string' && text(word).length > 2);
    return named ? [{ line: node.line, message: `decides by a name, ${said.slice(0, 60)}; a card says who may, and mayRead or mayBring reads it` }] : [];
  });
}
