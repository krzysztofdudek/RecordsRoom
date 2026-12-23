import { RECORD_TABLES, TYPES } from './lib/project.mjs';
import { textIn, walk } from './lib/tree.mjs';

const CHANGES = /\b(delete\s+from|update\s+(?:or\s+\w+\s+)?["'`\w.]+\s+set|drop\s+(?:table|index)|alter\s+table|insert\s+or\s+replace|replace\s+into|do\s+update)\b/i;
/** A change of the records from outside their own folder. */
const OF_RECORDS = new RegExp(`\\b(delete\\s+from|update|drop\\s+table|alter\\s+table|replace\\s+into|insert\\s+into)\\s+["'\`]?(\\w+\\.)?(${RECORD_TABLES.join('|')})\\b`, 'i');
/** What changes a file where it stands, a copy over it too. A new file takes its place by a rename. */
const IN_PLACE = /^(truncate|ftruncate|write|writev|writeFile|appendFile|createWriteStream|copyFile|cp)(Sync)?$/;

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const own = file.type === TYPES.record;
  return [...walk(root)].flatMap(({ node }) => {
    if (own && /identifier/.test(node.type) && IN_PLACE.test(text(node))) return [{ line: node.line, message: `uses ${text(node)} on the records; write a new file and put it in the old one's place` }];
    if (!['string', 'template_string'].includes(node.type)) return [];
    const [found] = (own ? CHANGES : OF_RECORDS).exec(text(node).replace(/\\[nrt]/g, ' ')) ?? [];
    return found ? [{ line: node.line, message: `"${found.replace(/\s+/g, ' ')}" changes records in place; write a new file without what goes and put it in the old one's place` }] : [];
  });
}
