import assert from 'node:assert/strict';
import test from 'node:test';
import { NOT_READABLE, cardsFrom, type Why } from '../../src/both/areas/domain/card.ts';
import { areaBroughtTo, areaOf, mayBring, mayRead, type MayBring, type MayRead } from '../../src/both/areas/offers.ts';

const COMPUTERS = ['harbor', 'mill', 'kestrel', 'finch'];
const halden = (more: object = {}) => ({ area: 1, name: 'Halden', agents_on: ['mill', 'kestrel'], ...more });
const studio = (more: object = {}) => ({ area: 1, name: 'Studio', agents_on: ['harbor', 'finch'], ...more });

/** The cards as they lie on harbor. */
const read = (files: unknown[]) => cardsFrom(Object.fromEntries(files.map((card, at) => [`${at}.json`, card])), 'harbor');
const readers = (files: unknown[]) => COMPUTERS.filter((computer) => mayRead(read(files).cards, computer, 'Halden'));
const bringers = (files: unknown[], source: string) => COMPUTERS.filter((computer) => mayBring(read(files).cards, computer, 'Halden', source));

const READING: [string, unknown[], string[]][] = [
  ['read_by names a computer', [halden({ read_by: ['finch'] })], ['finch']],
  ['a name in read_by is a computer, also when an area has that name', [halden({ read_by: ['Studio'] }), studio()], []],
  ['read_by names the owner, and no computer', [halden({ read_by: ['owner'] })], []],
  ['no read_by: only the person', [halden()], []],
  ['this computer on a card written by hand may read', [halden({ agents_on: ['this computer'] })], ['harbor']],
  ['this computer in sources gives no reading', [halden({ sources: [{ kind: 'mail', on: 'this computer' }] })], []],
  ['this computer written by its name in agents_on may not', [halden({ agents_on: ['harbor'] })], []],
  ['a card of form 2', [halden({ area: 2, read_by: ['mill'] })], []],
  ['a form written as text', [halden({ area: '1', read_by: ['mill'] })], []],
  ['a torn card', [undefined], []],
  ['two cards for one area', [halden({ read_by: ['mill'] }), halden({ read_by: ['finch'] })], []],
  ['a card of form 2 beside a good one of its area', [halden({ read_by: ['finch'] }), halden({ area: 2 })], []],
  ['a card with a broken read_by beside a good one of its area', [halden({ read_by: ['finch'] }), halden({ read_by: 'mill' })], []],
  ['a torn file beside a good one', [undefined, halden({ read_by: ['mill'] })], ['mill']],
  ['a newer card of another area beside a good one', [halden({ read_by: ['mill'] }), studio({ area: 2 })], ['mill']],
];
for (const [what, files, allowed] of READING) test(`reading: ${what}`, () => { assert.deepEqual(readers(files), allowed); });

const mail = (on: string) => ({ kind: 'mail', on });
const BRINGING: [string, unknown[], string, string[]][] = [
  ['conversations come from each computer in agents_on', [halden({ read_by: ['finch'] })], 'claude-code', ['mill', 'kestrel']],
  ['a source the card gives to another computer', [halden({ sources: [mail('finch')] })], 'mail', ['finch']],
  ['a source the card gives to this computer', [halden({ sources: [mail('this computer')] })], 'mail', ['harbor']],
  ['a source the card names no computer for', [halden({ sources: [mail('mill')] })], 'workspace', []],
  ['a source nobody has heard of', [halden()], 'telepathy', []],
  ['documents come from each computer in agents_on', [halden()], 'documents', ['mill', 'kestrel']],
  ['documents narrowed to one computer', [halden({ sources: [{ kind: 'documents', on: 'kestrel' }] })], 'documents', ['kestrel']],
  ['what the assistant was told comes from the computer named for it', [halden({ sources: [{ kind: 'assistant', on: 'finch' }] })], 'assistant', ['finch']],
  ['an older archive comes from nobody when no computer is named', [halden()], 'older', []],
  ['an older archive comes from the computer named for it', [halden({ sources: [{ kind: 'older', on: 'mill' }] })], 'older', ['mill']],
  ['two computers for one source', [halden({ sources: [mail('mill'), mail('kestrel')] })], 'mail', []],
  ['this computer brings conversations', [halden({ agents_on: ['this computer'] })], 't3', ['harbor']],
  ['a card that also names one computer for conversations narrows them', [halden({ sources: [{ kind: 'codex', on: 'mill' }] })], 'codex', ['mill']],
  ['sources does not let a computer bring conversations where no agent works', [halden({ sources: [{ kind: 'codex', on: 'finch' }] })], 'codex', []],
  ['a kind nobody knows is taken from nobody', [halden({ sources: [{ kind: 'whiteboard', on: 'mill' }] })], 'whiteboard', []],
  ['the rest of a card with such a kind holds', [halden({ sources: [{ kind: 'whiteboard', on: 'mill' }, mail('finch')] })], 'mail', ['finch']],
  ['a card of form 2', [halden({ area: 2 })], 'claude-code', []],
  ['a torn file beside a good one', [undefined, halden()], 'copilot', ['mill', 'kestrel']],
];
for (const [what, files, source, allowed] of BRINGING) test(`bringing: ${what}`, () => { assert.deepEqual(bringers(files, source), allowed); });

const UNREAD: [string, unknown, Why][] = [
  ['no JSON', undefined, 'torn'],
  ['a file that could not be opened', NOT_READABLE, 'not readable'],
  ['form 2', halden({ area: 2 }), 'newer form'],
  ['form as text', halden({ area: '1' }), 'wrong field'],
  ['no form', halden({ area: undefined }), 'wrong field'],
  ['no object', 'mill', 'wrong field'],
  ['null', null, 'wrong field'],
  ['no name', halden({ name: '' }), 'wrong field'],
  ['read_by that is no list', halden({ read_by: 'mill' }), 'wrong field'],
  ['read_by with a number in it', halden({ read_by: ['mill', 7] }), 'wrong field'],
  ['agents_on that is no list', halden({ agents_on: 'mill' }), 'wrong field'],
  ['sources that is no list', halden({ sources: mail('mill') }), 'wrong field'],
  ['null in sources', halden({ sources: [null] }), 'wrong field'],
  ['a source without a computer', halden({ sources: [{ kind: 'mail' }] }), 'wrong field'],
  ['a kind that is a number', halden({ sources: [{ kind: 7, on: 'mill' }] }), 'wrong field'],
  ['a card called owner', halden({ name: 'owner' }), 'a name nobody has'],
  ['a card called this computer', halden({ name: 'this computer' }), 'a name nobody has'],
  ['this computer in read_by', halden({ read_by: ['this computer'] }), 'a name nobody has'],
  ['owner in agents_on', halden({ agents_on: ['owner'] }), 'a name nobody has'],
  ['owner as the computer of a source', halden({ sources: [mail('owner')] }), 'a name nobody has'],
];
for (const [what, card, why] of UNREAD) test(`unread: ${what}`, () => { assert.deepEqual(read([card]).unread.map((one) => [one.file, one.why]), [['0.json', why]]); });

const unreadOf = (files: Record<string, unknown>) => cardsFrom(files, 'harbor');

test('unread: two cards that can both be read are two cards for one area', () => {
  assert.deepEqual(unreadOf({ 'Halden.json': halden(), 'Halden 2.json': halden() }), {
    cards: [],
    unread: [{ file: 'Halden.json', area: 'Halden', why: 'two cards for one area' }, { file: 'Halden 2.json', area: 'Halden', why: 'two cards for one area' }],
    unknown: [],
  });
});

test('unread: a torn file shuts the area it is named after, and a good card for it does not count', () => {
  assert.deepEqual(unreadOf({ 'Halden.json': undefined, 'Returns.json': halden({ read_by: ['mill'] }) }), { cards: [], unread: [{ file: 'Halden.json', area: 'Halden', why: 'torn' }], unknown: [] });
});

test('unread: a card that names its area shuts that one, whatever its file is called', () => {
  assert.deepEqual(unreadOf({ 'Studio.json': halden({ area: 2 }), 'Halden.json': halden() }), { cards: [], unread: [{ file: 'Studio.json', area: 'Halden', why: 'newer form' }], unknown: [] });
});

test('a kind nobody knows is told beside the card, which holds', () => {
  const { cards, unread, unknown } = unreadOf({ 'Halden.json': halden({ read_by: ['mill'], sources: [{ kind: 'Codex', on: 'mill' }] }) });
  assert.deepEqual([cards.map(({ name, sources }) => [name, sources]), unread, unknown], [[['Halden', [{ kind: 'Codex', on: 'mill' }]]], [], [{ file: 'Halden.json', area: 'Halden', kind: 'Codex' }]]);
});

test('a name in read_by lets the computer of that name read', () => {
  assert.ok(mayRead(read([halden({ read_by: ['Studio'] }), studio()]).cards, 'Studio', 'Halden'));
});

test('an area without a card and the person get nothing', () => {
  const { cards } = read([halden({ read_by: ['mill', 'owner'] })]);
  assert.equal(mayRead(cards, 'mill', 'Studio'), null);
  assert.equal(mayBring(cards, 'mill', 'Studio', 'claude-code'), null);
  assert.equal(mayRead(cards, 'owner', 'Halden'), null);
});

const { cards } = read([halden({ read_by: ['mill'] })]);

test('a leave holds nothing anybody can read or change, and the wall says which area it is for', () => {
  const [reading, bringing] = [mayRead(cards, 'mill', 'Halden')!, mayBring(cards, 'mill', 'Halden', 't3')!];
  assert.deepEqual([reading, Object.isFrozen(reading), areaOf(reading), areaBroughtTo(bringing)], [{}, true, 'Halden', 'Halden']);
});

test('what the wall did not give is a fault, and one kind of leave is not the other', () => {
  const [reading, bringing] = [mayRead(cards, 'mill', 'Halden')!, mayBring(cards, 'mill', 'Halden', 't3')!];
  const forged = { name: 'Fault', message: 'a leave that the wall did not give' };
  assert.throws(() => areaOf({ ...reading }), forged);
  assert.throws(() => areaOf(bringing as unknown as MayRead), forged);
  assert.throws(() => areaBroughtTo(reading as unknown as MayBring), forged);
});
