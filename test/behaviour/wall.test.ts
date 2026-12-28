import assert from 'node:assert/strict';
import test from 'node:test';
import { NOT_READABLE, cardsFrom, type Why } from '../../src/both/areas/domain/card.ts';
import { areaBroughtTo, areaOf, claimantsOf, clientsFrom, clientsOf, mayBring, mayRead, whose, withGone, type MayBring, type MayRead } from '../../src/both/areas/offers.ts';
import { withFolders } from '../../src/both/areas/domain/whose.ts';
import neighbours from '../saved-messages/house-rules-0.0.5.json' with { type: 'json' };

const COMPUTERS = ['harbor', 'mill', 'kestrel', 'finch'];
const halden = (more: object = {}) => ({ area: 1, name: 'Halden', agents_on: ['mill', 'kestrel'], ...more });
const studio = (more: object = {}) => ({ area: 1, name: 'Studio', agents_on: ['harbor', 'finch'], ...more });

/** The cards as they lie on harbor. */
const read = (files: unknown[]) => cardsFrom(Object.fromEntries(files.map((card, at) => [`${at}.json`, card])), 'harbor');
const readers = (files: unknown[]) => COMPUTERS.filter((computer) => mayRead(read(files).cards, computer, 'Halden'));
const bringers = (files: unknown[], source: string) => COMPUTERS.filter((computer) => mayBring(read(files).cards, computer, 'Halden', source));

const also = (computer: string, more: object = {}) => ({ archive_also_read_by: [{ computer, because: 'The first drawings were made there.', since: '2026-12-14', ...more }] });
const READING: [string, unknown[], string[]][] = [
  ['read_by names a computer', [halden({ read_by: ['finch'] })], ['finch']],
  ['a name in read_by is a computer, also when an area has that name', [halden({ read_by: ['Studio'] }), studio()], []],
  ['read_by names the owner, and no computer', [halden({ read_by: ['owner'] })], []],
  ['archive_also_read_by names a computer that does not work there', [halden(also('finch'))], ['finch']],
  ['archive_also_read_by beside read_by', [halden({ read_by: ['mill'], ...also('finch') })], ['mill', 'finch']],
  ['a broken archive_also_read_by takes the whole card along', [halden({ read_by: ['mill'], ...also('finch', { until: '2027-01-31' }) })], []],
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
  ['a computer in archive_also_read_by brings nothing', [halden(also('finch'))], 'claude-code', ['mill', 'kestrel']],
  ['a computer in archive_also_read_by brings a source only when that is given to it', [halden(also('finch'))], 'mail', []],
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
  ['archive_also_read_by that is no list', halden({ archive_also_read_by: also('finch').archive_also_read_by[0] }), 'wrong field'],
  ['archive_also_read_by with a bare name', halden({ archive_also_read_by: ['finch'] }), 'wrong field'],
  ['a computer that reads too without a name', halden(also('')), 'wrong field'],
  ['a computer that reads too without a reason', halden(also('finch', { because: undefined })), 'wrong field'],
  ['a computer that reads too for a blank reason', halden(also('finch', { because: ' ' })), 'wrong field'],
  ['a computer that reads too without a day', halden(also('finch', { since: undefined })), 'wrong field'],
  ['a computer that reads too since a day that there is not', halden(also('finch', { since: '2026-02-30' })), 'wrong field'],
  ['a computer that reads too since a moment', halden(also('finch', { since: '2026-12-14T08:00:00Z' })), 'wrong field'],
  ['a computer that reads too with a word that nobody knows', halden(also('finch', { until: '2027-01-31' })), 'wrong field'],
  ['this computer reads too', halden(also('this computer')), 'a name nobody has'],
  ['the owner reads too', halden(also('owner')), 'a name nobody has'],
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
  ['recognise that is a list', halden({ recognise: ['returns'] }), 'wrong field'],
  ['recognise that is null', halden({ recognise: null }), 'wrong field'],
  ['folders that are no list', halden({ recognise: { folders: '/work/returns' } }), 'wrong field'],
  ['a number among the words', halden({ recognise: { words: [7] } }), 'wrong field'],
  ['an empty word', halden({ recognise: { words: [''] } }), 'wrong field'],
  ['something in recognise that nobody knows', halden({ recognise: { folders: [], except: ['/work/returns'] } }), 'wrong field'],
  ['a Workspace that is no folder', halden({ workspace_folder: ['/work'] }), 'wrong field'],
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

test('unread: a file that only holds .json in its name is a card that cannot be read, whatever stands in it, and shuts no area that has a good one', () => {
  for (const file of ['Halden.json.txt', 'Halden.JSON', 'Halden.json~', '.Halden.json.swp']) {
    const { cards, unread } = unreadOf({ [file]: halden(), 'Halden.json': halden(), 'This computer.txt': 'harbor' });
    assert.deepEqual([cards.length, unread], [1, [{ file, area: file, why: 'not readable' }]]);
  }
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

const at = (recognise?: object, more: object = {}) => ({ agents_on: ['this computer'], ...recognise ? { recognise } : {}, ...more });
/** Whose a conversation is that began in this folder on harbor, which lies in no repository, or of which nobody can tell. */
const WHOSE: [string, unknown[], string | undefined, string, 'unknown'?][] = [
  ['a folder on a card', [halden(at({ folders: ['/work/returns'] })), studio()], '/work/returns', 'Halden'],
  ['what lies below a folder on a card', [halden(at({ folders: ['/work/returns'] })), studio()], '/work/returns/shelves/left', 'Halden'],
  ['a folder with a slash at its end', [halden(at({ folders: ['/work/returns/'] })), studio()], '/work/returns/shelves', 'Halden'],
  ['the folder itself, which the card names with a slash at its end', [halden(at({ folders: ['/work/returns/'] })), studio()], '/work/returns', 'Halden'],
  ['a folder whose name only begins the same', [halden(at({ folders: ['/work/returns'] })), studio()], '/work/returns-old', 'nobody'],
  ['what lies above a folder on a card', [halden(at({ folders: ['/work/returns'] })), studio()], '/work', 'nobody'],
  ['other capitals and another spelling of a mark', [halden(at({ folders: ['/work/Caf\u00e9'] })), studio()], '/Work/cafe\u0301/plans', 'Halden'],
  ['the Workspace of an area', [halden(at(undefined, { workspace_folder: '/work/Halden' })), studio()], '/work/Halden/Topics', 'Halden'],
  ['the Workspace of one area inside a folder of another', [halden(at(undefined, { workspace_folder: '/work/Halden' })), studio(at({ folders: ['/work'] }))], '/work/Halden/Topics', 'Halden'],
  ['a word in the name of a folder', [halden(at({ words: ['Returns'] })), studio()], '/work/old-returns/plans', 'Halden'],
  ['a word over the seam of two folders', [halden(at({ words: ['k/ret'] })), studio()], '/work/returns', 'nobody'],
  ['a folder before a word', [halden(at({ words: ['returns'] })), studio(at({ folders: ['/work/returns'] }))], '/work/returns', 'Studio'],
  ['two cards of clients that name one folder', [halden(at({ folders: ['/work'] }, { kind: 'client' })), studio(at({ folders: ['/work/returns'] }, { kind: 'client' }))], '/work/returns', 'two cards'],
  ['two cards with a word that fits', [halden(at({ words: ['returns'] })), studio(at({ words: ['turn'] }))], '/work/returns', 'two cards'],
  ['two that fit on one line, and one on the next', [halden(at({ folders: ['/work'], computers: ['harbor'] })), studio(at({ folders: ['/work'] }))], '/work', 'two cards'],
  ['the only card', [halden(at())], '/anywhere', 'Halden'],
  ['the only card, and no folder', [halden(at())], undefined, 'Halden'],
  ['one of two cards, and no folder', [halden(at({ computers: ['harbor'] })), studio()], undefined, 'nobody'],
  ['a card that names this computer', [halden(at({ computers: ['this computer'] })), studio()], '/anywhere', 'Halden'],
  ['a card that names another computer', [halden(at({ computers: ['mill'] })), studio()], '/anywhere', 'nobody'],
  ['nothing that fits', [halden(at({ folders: ['/work/returns'] })), studio()], '/anywhere', 'nobody'],
  ['no card', [], '/work/returns', 'nobody'],
  ['a folder of one area while another names a repository', [halden(at({ folders: ['/work/returns'] })), studio(at({ repositories: ['studio/*'] }))], '/work/returns', 'unsure', 'unknown'],
  ['a folder of the area that names a repository itself', [halden(at({ folders: ['/work/returns'], repositories: ['halden/*'] })), studio()], '/work/returns', 'Halden', 'unknown'],
  ['a Workspace while another area names a repository', [halden(at(undefined, { workspace_folder: '/work/Halden' })), studio(at({ repositories: ['studio/*'] }))], '/work/Halden', 'Halden', 'unknown'],
  ['a folder with a star that this release cannot follow', [halden(at({ folders: ['/work/returns'] })), studio(at({ folders: ['/work/*/plans'] }))], '/work/returns', 'unsure'],
  ['the only card that can be read, beside a torn one', [halden(at()), undefined], '/anywhere', 'unsure'],
  ['the only card that can be read, beside a torn one, and no folder', [halden(at()), undefined], undefined, 'nobody'],
  ['a folder on a card beside a torn one', [halden(at({ folders: ['/work/returns'] })), undefined], '/work/returns', 'unsure'],
  ['a Workspace beside a torn card', [halden(at(undefined, { workspace_folder: '/work/Halden' })), undefined], '/work/Halden/Topics', 'Halden'],
  ['nothing that fits, beside a card that names a repository', [halden(at({ folders: ['/work/returns'] })), studio(at({ repositories: ['studio/*'] }))], '/anywhere', 'unsure', 'unknown'],
  ['a folder of one area while another names one without its whole way', [halden(at({ folders: ['/work/returns'] })), studio(at({ folders: ['studio'] }))], '/work/returns', 'unsure'],
  ['a card that names this computer while another has its Workspace somewhere', [halden(at({ computers: ['harbor'] })), studio(at(undefined, { workspace_folder: 'Studio' }))], '/anywhere', 'unsure'],
  ['a word beside a torn card', [halden(at({ words: ['returns'] })), undefined], '/work/returns', 'unsure'],
  ['a folder on no card, of which nobody can tell, beside a client\'s card', [halden(at({ computers: ['harbor'] }, { kind: 'own' })), studio()], '/anywhere', 'unsure', 'unknown'],
  ['the same without a card that names this computer', [halden(at({ folders: ['/work'] }, { kind: 'own' })), studio()], '/anywhere', 'unsure', 'unknown'],
  ['the same beside another card of the person\'s own', [halden(at({ computers: ['harbor'] }, { kind: 'own' })), studio(at(undefined, { kind: 'own' }))], '/anywhere', 'Halden', 'unknown'],
  ['a folder on the person\'s own card, of which nobody can tell', [halden(at({ folders: ['/work'] }, { kind: 'own' })), studio()], '/work/plans', 'Halden', 'unknown'],
];
/** The same for a folder with what Git says of it: the root of its repository and the addresses there, that it lies in none, that it is gone, or that nobody can tell. */
const OWN = (recognise: object, more: object = {}) => halden(at(recognise, { kind: 'own', ...more }));
const CLIENT = (recognise: object, more: object = {}) => studio(at(recognise, more));
const of = (root: string, ...addresses: string[]) => ({ root, addresses });
const LENAS = { repositories: ['git.halden.example/lena/*'] };
const MILLS = { repositories: ['git.halden.example/mill/*'] };
/** A repository in others, the innermost first. */
const inner = (one: ReturnType<typeof of>, ...around: ReturnType<typeof of>[]) => ({ ...one, around });
const EASELS = of('/work/easels', 'https://git.halden.example/mill/easels');
const PLANS = of('/work/plans', 'https://git.halden.example/lena/plans');
const BY_GIT: [string, unknown[], string, Parameters<typeof whose>[3], string][] = [
  ['a repository on a card, beside one known by words', [OWN(LENAS), CLIENT({ words: ['easels'] })], '/work/plans', of('/work/plans', 'https://git.halden.example/lena/plans.git'), 'Halden'],
  ['a word, in a repository that no card names', [OWN(LENAS), CLIENT({ words: ['easels'] })], '/work/easels', of('/work/easels', 'https://git.halden.example/mill/easels'), 'Studio'],
  ['a repository before a word', [OWN(LENAS), CLIENT({ words: ['easels'] })], '/work/easels', of('/work/easels', 'https://git.halden.example/lena/easels'), 'Halden'],
  ['a word, in no repository', [OWN(LENAS), CLIENT({ words: ['easels'] })], '/work/easels', 'none', 'Studio'],
  ['a folder on a card, beside one that names other repositories', [OWN(LENAS), CLIENT({ folders: ['/work/easels'] })], '/work/easels', 'none', 'Studio'],
  ['nothing that fits, in a repository that no card names', [OWN(LENAS), CLIENT({ folders: ['/work/easels'] })], '/work/roses', of('/work/roses', 'https://git.halden.example/mill/roses'), 'nobody'],
  ['nothing that fits, in no repository', [OWN(LENAS), CLIENT({ folders: ['/work/easels'] })], '/work/roses', 'none', 'nobody'],
  ['a repository of which nobody can tell', [OWN(LENAS), CLIENT({ folders: ['/work/easels'] })], '/work/easels', 'unknown', 'unsure'],
  ['a repository on a card beside a torn one', [OWN(LENAS), undefined], '/work/plans', of('/work/plans', 'https://git.halden.example/lena/plans'), 'unsure'],
  ['a Workspace in a repository of another area', [OWN({}, { workspace_folder: '/work/Halden' }), CLIENT({ repositories: ['git.halden.example/lena/*'] })], '/work/Halden/Topics', of('/work/Halden', 'https://git.halden.example/lena/halden'), 'Halden'],
  ['a client\'s folder in the person\'s own Workspace', [OWN({}, { workspace_folder: '/work/Halden' }), CLIENT({ folders: ['/work/Halden/easels'] })], '/work/Halden/easels', 'none', 'Halden'],
  ['a client\'s folder with a star in one of the person\'s own', [OWN({ folders: ['/work'] }), CLIENT({ folders: ['/work/*/easels'] })], '/work/plans/easels', 'none', 'unsure'],
  ['a client\'s folder in one of the person\'s own with a star', [OWN({ folders: ['/work/*/easels'] }), CLIENT({ folders: ['/work/plans/easels/oak'] })], '/work/plans/easels/oak', 'none', 'unsure'],
  ['a repository with an address of each area', [OWN(LENAS), CLIENT({ repositories: ['git.halden.example/mill/*'] })], '/work/plans', of('/work/plans', 'https://git.halden.example/lena/plans', 'https://git.halden.example/mill/plans'), 'two cards'],
  ['a repository of which one of two addresses is on a card', [OWN(LENAS), CLIENT({ words: ['easels'] })], '/work/plans', of('/work/plans', 'https://git.halden.example/wren/plans', 'https://git.halden.example/lena/plans'), 'Halden'],
  // Two cards name the place, and the narrower one is a client's.
  ['the folder of a client in a repository of the person\'s own', [OWN(LENAS), CLIENT({ folders: ['/work/plans/easels'] })], '/work/plans/easels/oak', of('/work/plans', 'https://git.halden.example/lena/plans'), 'Studio'],
  ['the same on a card that says it is a client\'s', [OWN(LENAS), CLIENT({ folders: ['/work/plans/easels'] }, { kind: 'client' })], '/work/plans/easels', of('/work/plans', 'https://git.halden.example/lena/plans'), 'Studio'],
  ['the folder of a client in a folder of the person\'s own', [OWN({ folders: ['/work'] }), CLIENT({ folders: ['/work/easels/'] })], '/work/easels', 'none', 'Studio'],
  ['a repository of a client in a folder of the person\'s own', [OWN({ folders: ['/work'] }), CLIENT({ repositories: ['git.halden.example/mill/*'] })], '/work/easels/oak', of('/work/easels', 'https://git.halden.example/mill/easels'), 'Studio'],
  ['a folder of the person\'s own in one of a client', [OWN({ folders: ['/work/plans'] }), CLIENT({ folders: ['/work'] })], '/work/plans', 'none', 'two cards'],
  ['a repository of the person\'s own in a folder of a client', [OWN(LENAS), CLIENT({ folders: ['/work'] })], '/work/plans', of('/work/plans', 'https://git.halden.example/lena/plans'), 'two cards'],
  ['a repository of the person\'s own between two folders of which a client\'s is the outer', [OWN({ folders: ['/work'], ...LENAS }), CLIENT({ folders: ['/work/easels'] })], '/work/easels/plans', of('/work/easels/plans', 'https://git.halden.example/lena/plans'), 'two cards'],
  ['the same place of a client and of the person\'s own', [OWN({ folders: ['/work/plans/'] }), CLIENT({ folders: ['/work/plans'] })], '/work/plans', 'none', 'two cards'],
  ['two of the person\'s own, one in the other', [OWN({ folders: ['/work'] }), CLIENT({ folders: ['/work/easels'] }, { kind: 'own' })], '/work/easels', 'none', 'two cards'],
  ['two clients, one in the other', [halden(at({ folders: ['/work'] })), CLIENT({ folders: ['/work/easels'] })], '/work/easels', 'none', 'two cards'],
  ['a client\'s folder in one of the person\'s own, beside a third that names it too', [OWN({ folders: ['/work'] }), CLIENT({ folders: ['/work/easels'] }), { ...studio(at({ folders: ['/work'] }, { kind: 'own' })), name: 'Garden' }], '/work/easels', 'none', 'two cards'],
  ['a client\'s folder in a repository of the person\'s own, beside a torn card', [OWN(LENAS), CLIENT({ folders: ['/work/plans/easels'] }), undefined], '/work/plans/easels', of('/work/plans', 'https://git.halden.example/lena/plans'), 'unsure'],
  // One repository in another. What stands in a client's is the client's.
  ['a repository without an address in one of a client, in a folder of the person\'s own', [OWN({ folders: ['/work'] }), CLIENT(MILLS)], '/work/easels/tool/oak', inner(of('/work/easels/tool'), EASELS), 'Studio'],
  ['a repository on no card in one of a client, in a folder of the person\'s own', [OWN({ folders: ['/work'] }), CLIENT(MILLS)], '/work/easels/tool', inner(of('/work/easels/tool', 'https://mill.example/tool'), EASELS), 'Studio'],
  ['a repository of a client two further out, beside a computer of the person\'s own', [OWN({ computers: ['harbor'] }), CLIENT(MILLS)], '/work/easels/tool/part', inner(of('/work/easels/tool/part'), of('/work/easels/tool', 'https://mill.example/tool'), EASELS), 'Studio'],
  ['a repository of the person\'s own in one of a client', [OWN(LENAS), CLIENT(MILLS)], '/work/easels/plans', inner(of('/work/easels/plans', 'https://git.halden.example/lena/plans'), EASELS), 'two cards'],
  ['a repository of a client in one of the person\'s own', [OWN(LENAS), CLIENT(MILLS)], '/work/plans/easels', inner(of('/work/plans/easels', 'https://git.halden.example/mill/easels'), of('/work/plans', 'https://git.halden.example/lena/plans')), 'Studio'],
  ['a repository of a client in one of the person\'s own, in one of the client again', [OWN(LENAS), CLIENT(MILLS)], '/work/easels/plans/oak', inner(of('/work/easels/plans/oak', 'https://git.halden.example/mill/oak'), of('/work/easels/plans', 'https://git.halden.example/lena/plans'), EASELS), 'Studio'],
  ['a repository without an address in one of the person\'s own', [OWN(LENAS), CLIENT(MILLS)], '/work/plans/tool', inner(of('/work/plans/tool'), of('/work/plans', 'https://git.halden.example/lena/plans')), 'Halden'],
  // One of the person's own around another counts only for what would else be nobody's or theirs.
  ['a repository on no card in one of the person\'s own', [OWN(LENAS), CLIENT(MILLS)], '/work/plans/tool', inner(of('/work/plans/tool', 'https://mill.example/tool'), PLANS), 'nobody'],
  ['a repository without an address in one on no card, in one of the person\'s own', [OWN(LENAS), CLIENT(MILLS)], '/work/plans/tool/part', inner(of('/work/plans/tool/part'), of('/work/plans/tool', 'https://mill.example/tool'), PLANS), 'nobody'],
  ['a repository on no card with a word of a client, in one of the person\'s own', [OWN(LENAS), CLIENT({ words: ['oakwood'] })], '/work/plans/oakwood', inner(of('/work/plans/oakwood', 'https://mill.example/oak'), PLANS), 'Studio'],
  ['a repository without an address with a word of a client, in one of the person\'s own', [OWN(LENAS), CLIENT({ words: ['oakwood'] })], '/work/plans/oakwood', inner(of('/work/plans/oakwood'), PLANS), 'Studio'],
  // A client's folder or repository that wins only because one of the person's own further out does not count.
  ['a repository without an address in one of the person\'s own, in a client\'s folder', [OWN(LENAS), CLIENT({ folders: ['/work'] })], '/work/plans/tool', inner(of('/work/plans/tool'), PLANS), 'two cards'],
  ['a repository on no card in one of the person\'s own, in one of a client', [OWN(LENAS), CLIENT(MILLS)], '/work/easels/plans/tool', inner(of('/work/easels/plans/tool', 'https://mill.example/tool'), of('/work/easels/plans', 'https://git.halden.example/lena/plans'), EASELS), 'two cards'],
  ['a repository without an address in one of the person\'s own that is a client\'s folder', [OWN(LENAS), CLIENT({ folders: ['/work/plans'] })], '/work/plans/tool', inner(of('/work/plans/tool'), PLANS), 'two cards'],
  ['a repository without an address in a client\'s folder, in one of the person\'s own', [OWN(LENAS), CLIENT({ folders: ['/work/plans/oak'] })], '/work/plans/oak/tool', inner(of('/work/plans/oak/tool'), PLANS), 'Studio'],
  ['the same in a client\'s folder, beside a torn card', [OWN(LENAS), CLIENT({ folders: ['/work'] }), undefined], '/work/plans/tool', inner(of('/work/plans/tool'), PLANS), 'unsure'],
  ['a repository without an address in one of the person\'s own, on a computer of a client', [OWN(LENAS), CLIENT({ computers: ['harbor'] })], '/work/plans/tool', inner(of('/work/plans/tool'), PLANS), 'Studio'],
  ['a repository without an address in one of the person\'s own, on a computer of another area of theirs', [OWN(LENAS), { ...studio(at({ computers: ['harbor'] }, { kind: 'own' })), name: 'Garden' }], '/work/plans/tool', inner(of('/work/plans/tool'), PLANS), 'Halden'],
  ['a folder with a word of a client in a repository of the person\'s own, and none in between', [OWN(LENAS), CLIENT({ words: ['oakwood'] })], '/work/plans/oakwood', PLANS, 'Halden'],
  ['a repository without an address, in a folder of the person\'s own', [OWN({ folders: ['/work'] }), CLIENT(MILLS)], '/work/tool', of('/work/tool'), 'Halden'],
  ['a repository in one whose address leads to a name that only ssh knows', [OWN({ folders: ['/work'] }), CLIENT(MILLS)], '/work/easels/tool', inner(of('/work/easels/tool'), of('/work/easels', 'halden:mill/easels')), 'unsure'],
  // The folder is gone, and only its name tells.
  ['a folder that is gone, whose way names a repository on a card', [OWN(LENAS), CLIENT({ words: ['easels'] })], '/ada/git.halden.example/lena/plans/shelves', 'gone', 'Halden'],
  ['a folder that is gone, below a person with a dot in the name', [OWN(LENAS), CLIENT({ words: ['easels'] })], '/disk/ada.l/repos/git.halden.example/Lena/my.plans/shelves', 'gone', 'Halden'],
  ['a folder that is gone, whose way names a repository on no card', [OWN(LENAS), CLIENT({ words: ['easels'] })], '/ada/git.halden.example/mill/easels', 'gone', 'unsure'],
  ['a folder that is gone, whose way names only a person', [OWN(LENAS), CLIENT({ words: ['easels'] })], '/ada/git.halden.example/lena', 'gone', 'unsure'],
  ['a folder that is gone, whose way says nothing', [OWN(LENAS), CLIENT({ words: ['easels'] })], '/copies/plans', 'gone', 'unsure'],
  ['a folder that is gone, in one repository inside another', [OWN(LENAS), CLIENT({ words: ['easels'] })], '/ada/git.halden.example/lena/plans/copies/git.studio.example/mill/easels', 'gone', 'unsure'],
  ['a folder that is gone, of a group of the person\'s own that holds a client\'s', [OWN({ repositories: ['git.studio.example/all/*'] }), CLIENT({ repositories: ['git.studio.example/all/mill/*'] })], '/ada/git.studio.example/all/mill/easels', 'gone', 'two cards'],
  ['a client\'s folder that is gone, in a repository of the person\'s own', [OWN(LENAS), CLIENT({ folders: ['/ada/git.halden.example/lena/plans/easels'] })], '/ada/git.halden.example/lena/plans/easels', 'gone', 'Studio'],
];
const isWord = (area: string) => ['nobody', 'two cards', 'unsure'].includes(area) ? area : { area };
for (const [what, files, folder, git, area] of BY_GIT) test(`whose, by Git: ${what}`, () => { assert.deepEqual(whose(read(files), 'harbor', [folder], git), isWord(area)); });

test('whose, by Git: an address says the same in every form that Git takes, and one that hides where it leads fits no card', () => {
  const cards = read([OWN({ repositories: ['https://Git.Halden.Example/lena/*', 'git.studio.example/plans'] }), CLIENT({ words: ['easels'] })]);
  const of = (address: string) => whose(cards, 'harbor', ['/copies/one'], { root: '/copies/one', addresses: [address] });
  for (const one of ['https://git.halden.example/lena/plans', 'https://git.halden.example/Lena/plans.git/', 'https://ada:key@git.halden.example/lena/plans', 'ssh://git@git.halden.example:22/lena/plans.git', 'git@git.halden.example:lena/plans.git', 'git@git.halden.example:/lena/plans', 'git.halden.example:lena/plans', 'git.studio.example:plans']) assert.deepEqual(of(one), { area: 'Halden' }, one);
  for (const one of ['https://git.halden.example/mill/plans', 'https://git.halden.example.example/lena/plans', 'https://mill.example/git.halden.example/lena/plans', 'git@git.halden.example:mill/plans', '/copies/git.halden.example/lena/plans', 'https://git.studio.example/plans/more']) assert.equal(of(one), 'nobody', one);
  // The settings of ssh may give any server another name, and nobody reads them here.
  for (const one of ['halden:lena/plans.git', 'ssh://mill.example/lena/plans', 'https://git.halden.example/lena/../mill/plans', 'https://git.halden.example/lena/%2e%2e/mill/plans']) assert.equal(of(one), 'unsure', one);
  const star = read([OWN({ repositories: ['*/lena/*'] }), CLIENT({ words: ['easels'] })]);
  assert.equal(whose(star, 'harbor', ['/copies/one'], { root: '/copies/one', addresses: ['halden:mill/plans'] }), 'unsure');
  const servers = read([OWN({ repositories: ['*.halden.example/lena/*'] }), CLIENT({ words: ['easels'] })]);
  assert.deepEqual(['https://git.halden.example/lena/plans', 'https://mill.example/git.halden.example/lena/plans'].map((one) => whose(servers, 'harbor', ['/copies/one'], { root: '/copies/one', addresses: [one] })), [{ area: 'Halden' }, 'nobody']);
  // A card that names the short name of a server means it.
  assert.deepEqual(whose(read([OWN({ repositories: ['halden/lena/*'] }), CLIENT({ repositories: ['git.halden.example/mill/*'] })]), 'harbor', ['/copies/one'], { root: '/copies/one', addresses: ['halden:lena/plans'] }), { area: 'Halden' });
});

test('whose: of a folder that two cards claim it is known which ones, also when one of them only keeps the other from it, and of any other nothing', () => {
  const garden = { ...CLIENT({ folders: ['/work/roses'], computers: ['harbor'] }), name: 'Garden' };
  const claims = (files: unknown[], folders: string[], git: Parameters<typeof whose>[3] = 'none') => claimantsOf(read([...files, garden]), 'harbor', folders, git).toSorted();
  assert.deepEqual(claims([OWN({ folders: ['/work/plans'] }), CLIENT({ folders: ['/work/plans'] })], ['/work/plans']), ['Halden', 'Studio']);
  assert.deepEqual(claims([OWN(LENAS), CLIENT({ folders: ['/work/plans'] })], ['/work/plans/tool'], inner(of('/work/plans/tool'), PLANS)), ['Halden', 'Studio']);
  assert.deepEqual(claims([OWN({ folders: ['/work/plans'] }), CLIENT({ folders: ['/work/easels'] })], ['/work/plans/oak', '/work/easels/oak'], 'gone'), ['Halden', 'Studio'], 'by two names');
  for (const folder of ['/work/roses', '/copies/one']) assert.deepEqual(claims([OWN({ folders: ['/work/plans'] })], [folder]), [], folder);
  assert.deepEqual(claims([OWN({ folders: ['/work/plans'] }), CLIENT({ folders: ['/work/plans'] }), undefined], ['/work/plans']), [], 'beside a torn card');
});

test('whose: a folder with two names is judged by the place where it really stands, and by both when nobody can look there', () => {
  const cards = read([OWN({ folders: ['/work', '/disk'] }), CLIENT({ folders: ['/work/easels', '/disk/easels'] })]);
  assert.deepEqual(whose(cards, 'harbor', ['/work/easels/oak', '/disk/easels/oak'], 'none'), { area: 'Studio' });
  const beside = read([OWN({ folders: ['/work/plans'], computers: ['harbor'] }), CLIENT({ folders: ['/work/easels'] })]);
  const [into, outOf] = [['/work/plans/oak', '/work/easels/oak'], ['/work/easels/ours', '/work/plans/ours']];
  assert.deepEqual([into, outOf].map((names) => whose(beside, 'harbor', names, 'none')), [{ area: 'Studio' }, { area: 'Halden' }]);
  for (const found of ['gone', 'unknown'] as const) assert.deepEqual([into, outOf].map((names) => whose(beside, 'harbor', names, found)), ['two cards', 'two cards'], found);
  assert.deepEqual(whose(beside, 'harbor', ['/copies/oak', '/work/easels/oak'], 'gone'), { area: 'Studio' });
});

/** What Git says of a folder in a worktree of the repository in the second folder. */
const copyOf = (root: string, also: string) => ({ root, addresses: ['https://git.halden.example/wren/plans'], also: [also] });
const MAC = { folders: ['/work/plans'], computers: ['harbor'] };
const BY_ITS_MAIN: [string, unknown[], string, Parameters<typeof whose>[3], string][] = [
  ['of a client\'s clone, beside its folder', [OWN(MAC), CLIENT({ folders: ['/work/easels'] })], '/copies/oak/shelves', copyOf('/copies/oak', '/work/easels/oak/shelves'), 'Studio'],
  ['of the person\'s own repository, at the folder of a client in it', [OWN(MAC), CLIENT({ folders: ['/work/plans/easels'] })], '/copies/plans/easels', copyOf('/copies/plans', '/work/plans/easels'), 'Studio'],
  ['of the person\'s own repository, beside the folder of a client in it', [OWN(MAC), CLIENT({ folders: ['/work/plans/easels'] })], '/copies/plans/shelves', copyOf('/copies/plans', '/work/plans/shelves'), 'Halden'],
  ['of a client\'s clone, in a folder of the person\'s own', [OWN(MAC), CLIENT({ folders: ['/work/easels'] })], '/work/plans/copies/oak', copyOf('/work/plans/copies/oak', '/work/easels/oak'), 'two cards'],
  ['of the person\'s own repository, in a client\'s folder', [OWN(MAC), CLIENT({ folders: ['/work/easels'] })], '/work/easels/plans', copyOf('/work/easels/plans', '/work/plans'), 'two cards'],
  ['with a word of one, of a repository with a word of the other', [OWN({ words: ['plans'] }), CLIENT({ words: ['easels'] })], '/copies/plans', copyOf('/copies/plans', '/copies/easels'), 'two cards'],
  ['of a repository without an address that lies in one of a client', [OWN({ folders: ['/copies'] }), CLIENT(MILLS)], '/copies/tool/oak', { ...inner(of('/copies/tool'), of('/work/easels/tool'), EASELS), also: ['/work/easels/tool/oak'] }, 'two cards'],
  ['with a word of a client, of a repository without an address in one of the person\'s own', [OWN(LENAS), CLIENT({ words: ['oakwood'] })], '/copies/oakwood', { ...inner(of('/copies/oakwood'), of('/work/plans/tool'), PLANS), also: ['/work/plans/tool'] }, 'Studio'],
  ['in a repository of the person\'s own, of one without an address with a word of a client', [OWN(LENAS), CLIENT({ words: ['oakwood'] })], '/work/plans/tool', { ...inner(of('/work/plans/tool'), PLANS, of('/copies/oakwood')), also: ['/copies/oakwood'] }, 'Studio'],
  ['of a repository without an address in one of the person\'s own, with no word', [OWN(LENAS), CLIENT({ words: ['oakwood'] })], '/copies/tool', { ...inner(of('/copies/tool'), of('/work/plans/tool'), PLANS), also: ['/work/plans/tool'] }, 'Halden'],
  ['of the same, in a folder on no card', [OWN(MAC), CLIENT(MILLS)], '/copies/tool/oak', { ...inner(of('/copies/tool'), of('/work/easels/tool'), EASELS), also: ['/work/easels/tool/oak'] }, 'Studio'],
  ['of the person\'s own repository, at a repository of a client in it', [OWN(LENAS), CLIENT(MILLS)], '/copies/plans/easels', { ...inner(of('/copies/plans/easels', 'https://git.halden.example/mill/easels'), of('/copies/plans', 'https://git.halden.example/lena/plans'), of('/work/plans', 'https://git.halden.example/lena/plans')), also: ['/work/plans/easels'] }, 'Studio'],
];
for (const [what, files, folder, git, area] of BY_ITS_MAIN) test(`whose: a worktree ${what}`, () => { assert.deepEqual(whose(read(files), 'harbor', [folder], git), isWord(area)); });

const said = (all: ReturnType<typeof read>, folder: string, found: 'none' | 'gone' = 'none') => whose(all, 'harbor', [folder], found);
test('whose: a client\'s card that was taken away goes on naming its places until a card of its name stands again, and the only one that stands takes no place of it', () => {
  const [own, hers] = [OWN(MAC), CLIENT({ folders: ['/work/plans/easels'] })];
  const clients = clientsOf(read([own, hers]), []);
  assert.deepEqual(clients.map(({ name }) => name), ['Studio']);
  const without = withGone(read([own]), clientsFrom(JSON.parse(JSON.stringify(clients))));
  assert.deepEqual([said(without, '/work/plans/easels'), said(without, '/work/plans'), said(without, '/anywhere'), said(without, '/copies/oak', 'gone')], [{ area: 'Studio' }, { area: 'Halden' }, { area: 'Halden' }, 'unsure']);
  assert.deepEqual(said(withGone(read([OWN({ folders: ['/work/plans'] })]), clients), '/anywhere'), { area: 'Halden' });
  assert.equal(mayBring(without.cards, 'harbor', 'Studio', 't3'), null);
  assert.deepEqual(clientsOf(read([own]), clients), clients);
  // The person says otherwise.
  const other = read([own, CLIENT({ folders: ['/work/roses'] })]);
  assert.deepEqual([said(withGone(other, clients), '/work/plans/easels'), clientsOf(other, clients).flatMap(({ shows }) => shows.folders)], [{ area: 'Halden' }, ['/work/roses']]);
  assert.deepEqual(clientsOf(read([own, CLIENT({}, { kind: 'own' })]), clients), []);
  assert.deepEqual([undefined, 'Studio', [null, { name: 'Studio' }, { name: 'Studio', shows: { folders: '/work' } }]].map(clientsFrom), [[], [], []]);
});
for (const [what, files, folder, area, found = 'none'] of WHOSE) test(`whose: ${what}`, () => { assert.deepEqual(whose(read(files), 'harbor', folder === undefined ? undefined : [folder], found), isWord(area)); });

type Place = { path: string; addresses?: string[] };
type Asked = Place & { cards: (keyof typeof neighbours.cards)[]; computer?: string; leads_to?: string; whose: string | null; by: string; agents_work_on_it_here?: boolean; ssh?: object; inside?: Place[] };
/** Where the taker keeps something in for a reason that House Rules leaves to the person, or to the place where a thing goes. */
const KEPT_IN: [string, (one: Asked) => boolean, string, number][] = [
  ['a card cannot be read, and may claim it too', ({ cards }) => cards.some((one) => /unreadable/.test(one)), 'unsure', 6],
  ['nobody here asks the settings of ssh where a short name leads', ({ ssh }) => ssh !== undefined, 'unsure', 3],
  ['an address leads elsewhere than it reads', ({ addresses }) => addresses?.some((one) => one.includes('..')) ?? false, 'unsure', 1],
  ['a folder with a star has no certain place', ({ cards }) => cards.some((one) => /star/.test(one)), 'unsure', 1],
  ['a client\'s folder wins only because the person\'s own repository around it does not count, so House Rules asks before it leaves', ({ by, inside = [] }) => by === 'folder' && inside.some(({ path, addresses = [] }) => path.startsWith('~/Saltmere/') && addresses.some((one) => one.includes('ida-morrow'))), 'two cards', 1],
];
const ON = 'Laptop';
/** What was asked about counts as the folder of a conversation. A repository begins beside the file that names it. */
function askedHere({ cards, computer = ON, path, leads_to = path, addresses, inside = [] }: Asked) {
  const at = (one: string) => one.replace('~', '/ada');
  const all = withFolders(cardsFrom(Object.fromEntries(cards.map((one, n) => [`${n}.json`, neighbours.cards[one]])), computer), '/ada', (one) => [one]);
  const roots = [{ path, addresses }, ...inside].flatMap((one) => one.addresses ? [{ root: at(one.path).replace(/\/[^/]*$/, ''), addresses: one.addresses }] : []);
  const [nearest, ...around] = roots.filter(({ root }) => `${at(leads_to)}/`.startsWith(`${root}/`)).toSorted((a, b) => b.root.length - a.root.length);
  return { all: all.cards, said: whose(all, computer, [at(path), at(leads_to)], nearest ? { ...nearest, around } : 'none') };
}
/** Their file, with the one letter that is not of the English alphabet written by its number. */
test('whose: each question of House Rules has their answer, but for what the taker keeps in', () => {
  const asked = neighbours.questions as Asked[];
  const kept = KEPT_IN.map(() => 0);
  for (const [n, one] of asked.entries()) {
    const { all, said } = askedHere(one);
    const why = KEPT_IN.findIndex(([, is]) => is(one));
    if (why >= 0) kept[why]! += 1;
    assert.deepEqual(said, isWord(KEPT_IN[why]?.[2] ?? one.whose ?? (one.by === 'two cards' ? 'two cards' : 'nobody')), `${n}: ${one.path}`);
    // `here: holds` says that this computer only keeps what is the area's. It keeps no conversation from its archive.
    if (one.agents_work_on_it_here !== undefined && !one.cards.includes('Theatre, only kept')) assert.equal(mayBring(all, one.computer ?? ON, one.whose!, 't3') !== null, one.agents_work_on_it_here, `${n}: ${one.path}`);
  }
  assert.deepEqual([asked.length, kept], [108, KEPT_IN.map(([, , , times]) => times)]);
});
