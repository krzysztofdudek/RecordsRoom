import assert from 'node:assert/strict';
import test from 'node:test';
import { APART, BECOMES, CUT_TOO_SHORT, EVERY_ENDING, PAIRS, STANDS_FOR, WITH_MARKS } from '../../sim/worlds/polish.ts';
import { excerptOf } from '../../src/store/search/domain/excerpt.ts';
import { formsOf } from '../../src/store/search/domain/forms.ts';
import { askedFrom, holdsAll, queryFrom } from '../../src/store/search/domain/question.ts';
import { plain, wordsOf } from '../../src/store/search/domain/words.ts';

/** Whether a question for the one finds a text with the other, by the forms alone. */
const meets = (asked: string, there: string) => {
  const [stem = ''] = wordsOf(there);
  const [own = '', ...others] = formsOf(asked);
  return stem === own || others.includes(stem) || own.length > 2 && stem.startsWith(own);
};
const finds = (asked: string, there: string) => holdsAll(wordsOf(there), queryFrom(asked));
const both = (pairs: [string, string][]) => pairs.flatMap(([a, b]) => [[a, b], [b, a]] as [string, string][]);

test('a text becomes stems without capitals and marks, single letters where nothing is written between words, and a word for each picture', () => {
  for (const [text, words] of BECOMES) assert.deepEqual(wordsOf(text), words, text);
});

test('a stem has three letters at least, and a word that is one already stays', () => {
  assert.deepEqual(['shelves', 'ona', 'to', 'depot', 'kawa'].flatMap(wordsOf), ['shelves', 'ona', 'to', 'depot', 'kaw']);
});

test('of a row of letters longer than any word only the beginning counts, however long it is, and what stands behind it is read', () => {
  assert.deepEqual(wordsOf(`${'b'.repeat(16 * 1024 * 1024)} depot`), ['b'.repeat(128), 'depot']);
  assert.deepEqual(wordsOf(`${'b'.repeat(300)}\u6771${'c'.repeat(128)}`), ['b'.repeat(128), '\u6771', 'c'.repeat(128)]);
});

test('a word of a question stands for its stems, its own first', () => {
  for (const [word, stems] of STANDS_FOR) assert.deepEqual(formsOf(word), stems, word);
});

test('two forms of a word find each other, whichever is asked for', () => {
  assert.deepEqual(both(PAIRS).filter(([a, b]) => !meets(a, b)), []);
  assert.ok(PAIRS.filter(([a, b]) => wordsOf(a).join() === wordsOf(b).join()).length < PAIRS.length / 2, 'most of them have two stems, or they prove nothing');
});

test('words that only look alike do not meet, and a number stands for itself', () => {
  assert.deepEqual(both(APART).filter(([a, b]) => meets(a, b) || finds(a, b)), []);
  assert.deepEqual([formsOf('2026'), formsOf('b2b'), formsOf('to')], [['2026'], ['b2b'], ['to']]);
});

test('a word of every day is found in every form it has, asked for in any other, with its marks and without them', () => {
  const missed = EVERY_ENDING.flatMap((row) => row.flatMap((asked) => row.flatMap((there) => [asked, plain(asked)].filter((one) => !finds(one, there)).map((one) => `${one} in ${there}`))));
  assert.deepEqual(missed, []);
  assert.ok(EVERY_ENDING.length > 50);
});

test('a word whose vowel changes with its ending is found when it is typed with its marks', () => {
  assert.deepEqual(both(WITH_MARKS).filter(([a, b]) => !finds(a, b)), []);
});

test('no word is cut to one that stands in nearly every text, and none of the two finds the other', () => {
  const pairs: [string, string][] = [
    ['area', 'are'], ['allow', 'all'], ['ready', 'read'], ['many', 'man'], ['note', 'not'], ['paste', 'past'], ['party', 'part'], ['here', 'her'], ['they', 'the'], ['theme', 'them'], ['every', 'ever'], ['done', 'don'], ...CUT_TOO_SHORT,
  ];
  assert.deepEqual(both(pairs).filter(([a, b]) => finds(a, b)), []);
  assert.notDeepEqual(wordsOf('date'), wordsOf('data'));
  assert.deepEqual([finds('read', 'reads'), finds('parts', 'part'), finds('allow', 'allowed'), finds('notes', 'note'), finds('parties', 'party')], Array(5).fill(true));
});

test('an English word whose end changes is found in each of its forms', () => {
  const rows = [['shelf', 'shelves'], ['knife', 'knives'], ['use', 'uses', 'used', 'using'], ['make', 'makes', 'making', 'made'], ['write', 'writes', 'writing', 'wrote', 'written'], ['run', 'runs', 'running', 'ran'], ['take', 'takes', 'taking', 'took'], ['give', 'giving', 'gave']];
  assert.deepEqual(rows.flatMap((row) => row.flatMap((a) => row.filter((b) => !finds(a, b)).map((b) => `${a} in ${b}`))), []);
});

test('what one writes together and another apart is found, whichever is asked for', () => {
  const pairs: [string, string][] = [['email', 'e-mail'], ['emails', 'E-mail'], ['v2', '2'], ['V13', 'v13']];
  assert.deepEqual(both(pairs).filter(([a, b]) => !finds(a, b)), []);
  for (const part of ['label', 'printer', 'makeLabelPrinter', 'makelabelprinter']) assert.ok(finds(part, 'makeLabelPrinter'), part);
  assert.deepEqual([finds('office', 'o\ufb03ce'), finds('refund', 're\u00adfund'), finds('re\u00adfund', 'refund')], [true, true, true]);
  assert.deepEqual([wordsOf('go-live'), wordsOf('kNxQ')], [['go', 'liv'], ['knxq']], 'the rest stays as it was');
});

test('an English word is not taken for a Polish verb', () => {
  const pairs: [string, string][] = [['topic', 'top'], ['until', 'unt'], ['detail', 'detach'], ['model', 'moderator'], ['refund', 'refuse'], ['email', 'emanate']];
  assert.deepEqual(pairs.filter(([a, b]) => finds(a, b)), []);
});

test('refunds finds refund, and the other way round', () => {
  assert.deepEqual([finds('refunds', 'refund'), finds('refund', 'refunds'), finds('Refunds', 'refunded')], [true, true, true]);
});

test('a question with too many words is refused before the rest of it is looked at', () => {
  const words = Array.from({ length: 20_000 }, (_, n) => Array.from({ length: 50 }, (_, m) => `word${n}x${m}`).join(' '));
  let looked = 0;
  Object.defineProperty(words, 2, { get: () => { looked += 1; return 'audit'; } });
  assert.deepEqual([askedFrom({ words }, { zone: 'UTC', day: '2026-12-15' }), looked], [{ refused: 'too many words' }, 0]);
});

const long = `${'The shelves stand in rows. '.repeat(60)}The refund needs the audit first. ${'Then the shelves again. '.repeat(60)}`;
const around = (text: string, ...words: string[]) => excerptOf(text, words.flatMap(queryFrom));
test('a long text is shown where the words meet, in 600 characters and between words, and says what it left out', () => {
  const { text, before, after } = around(long, 'refunds', 'audit');
  assert.match(text, /^(The|shelves|stand|in|rows\.) .*The refund needs the audit first\./);
  assert.ok(text.length <= 600 && text.length > 500 && /[\s.]$/.test(text), text);
  assert.deepEqual([before, after], [true, true]);
});
test('a short text is shown whole, and of a long one without the words the beginning', () => {
  assert.deepEqual(around('The refund.', 'audit'), { text: 'The refund.' });
  const { text, before, after } = around(long, 'forklift');
  assert.ok(long.startsWith(text) && text.length > 500);
  assert.deepEqual([before, after], [undefined, true]);
});
test('a row of letters of any length is no trouble for the excerpt, and what stands behind it is shown', () => {
  const { text } = around(`${'b'.repeat(12 * 1024 * 1024)} the audit`, 'audit');
  assert.ok(text.endsWith('the audit') && text.length <= 600);
});
test('the words are shown where they stand in another form of writing', () => {
  for (const [asked, there] of [['email', 'e-mail'], ['printer', 'makeLabelPrinter'], ['office', 'o\ufb03ce'], ['refund', 're\u00adfund']] as const) {
    assert.ok(around(`${'The shelves. '.repeat(100)}${there} ${'The shelves. '.repeat(100)}`, asked).text.includes(there), there);
  }
});
test('no picture is cut in half where a text has no spaces', () => {
  const { text } = around(`${'\ud83d\ude80'.repeat(400)}audit${'\ud83d\ude80'.repeat(400)}`, 'audit');
  assert.ok(text.isWellFormed() && text.includes('audit') && text.length <= 600);
});
