import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, promises, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { newFolders, repositoriesOn } from '../../../../sim/ports/both/areas/repositories.ts';
import { repositoriesIn } from '../../../../src/both/areas/adapters/repositories/git-files.ts';
import type { Repositories } from '../../../../src/both/areas/ports/repositories.ts';

const PLANS = 'https://git.halden.example/lena/plans';
const EASELS = 'git@git.studio.example:easels.git';
/** Where repositories begin on this disk, below its home or beside it, and the folders that are there besides. */
const REPOSITORIES: Record<string, string[] | 'closed'> = { 'ada': [EASELS], 'ada/plans': [PLANS, EASELS], 'ada/plans/easels': [EASELS], 'ada/closed': 'closed', 'ada/closed/roses': [], 'ada/new': [], 'beside': [PLANS], 'round/in': [] };
const THERE = ['ada/plans/shelves/left', 'ada/plans/easels/oak', 'ada/closed/shelves', 'ada/roses', 'beside/shelves', 'beside/copy/shelves', 'copies/plans/easels', 'copies/easels/oak', 'round/shelves'];
/** Worktrees, each with the repository that it was made from. */
const WORKTREES: Record<string, string> = { 'copies/plans': 'ada/plans', 'copies/closed': 'ada/closed', 'copies/easels': 'ada/plans/easels', 'beside/copy': 'ada/plans', 'round': 'round/in' };
const FOUND: [string, string, { root: string; addresses: string[]; around?: { root: string; addresses: string[] }[]; also?: string[] } | string][] = [
  ['the root of a repository', 'ada/plans', { root: 'ada/plans', addresses: [PLANS, EASELS] }],
  ['a folder in a repository', 'ada/plans/shelves/left', { root: 'ada/plans', addresses: [PLANS, EASELS] }],
  ['a folder in a repository that lies in another', 'ada/plans/easels/oak', { root: 'ada/plans/easels', addresses: [EASELS], around: [{ root: 'ada/plans', addresses: [PLANS, EASELS] }] }],
  ['a repository without an address', 'ada/new', { root: 'ada/new', addresses: [] }],
  ['a repository that lies beside the home', 'beside/shelves', { root: 'beside', addresses: [PLANS] }],
  ['a folder in no repository, though the home is one', 'ada/roses', 'none'],
  ['the home, which is a repository', 'ada', 'none'],
  ['a repository that nobody can read', 'ada/closed/shelves', 'unknown'],
  ['a repository in one that nobody can read', 'ada/closed/roses', 'unknown'],
  ['a folder in a worktree, which stands in its repository too', 'copies/plans/easels', { root: 'copies/plans', addresses: [PLANS, EASELS], around: [{ root: 'ada/plans', addresses: [PLANS, EASELS] }], also: ['ada/plans/easels'] }],
  ['a worktree of a repository that lies in another', 'copies/easels/oak', { root: 'copies/easels', addresses: [EASELS], around: [{ root: 'ada/plans/easels', addresses: [EASELS] }, { root: 'ada/plans', addresses: [PLANS, EASELS] }], also: ['ada/plans/easels/oak'] }],
  ['a worktree that lies in another repository', 'beside/copy/shelves', { root: 'beside/copy', addresses: [PLANS, EASELS], around: [{ root: 'beside', addresses: [PLANS] }, { root: 'ada/plans', addresses: [PLANS, EASELS] }], also: ['ada/plans/shelves'] }],
  ['a worktree around the repository that it was made from', 'round/shelves', { root: 'round', addresses: [], around: [{ root: 'round/in', addresses: [] }], also: ['round/in/shelves'] }],
  ['a worktree of a repository that nobody can read', 'copies/closed', 'unknown'],
  ['a folder that is gone', 'ada/copies/plans', 'gone'],
  ['a folder that is gone in a repository that is there', 'ada/plans/old/shelves', 'gone'],
];
const GONE = ['ada/copies', 'ada/plans/old'];

function contract(side: string, make: () => { at: string; repositories: Repositories }) {
  const { at, repositories } = make();
  for (const [what, folder, found] of FOUND) {
    test(`${side} repositories: ${what}`, async () => {
      assert.deepEqual(await repositories.of(join(at, folder)), typeof found === 'string' ? found : { ...found, root: join(at, found.root), ...found.around ? { around: found.around.map((one) => ({ ...one, root: join(at, one.root) })) } : {}, ...found.also ? { also: found.also.map((one) => join(at, one)) } : {} });
    });
  }
  test(`${side} repositories: a folder without its whole way is one of which nobody can tell`, async () => {
    assert.equal(await repositories.of('plans'), 'unknown');
  });
}
contract('simulated', () => {
  const folders = newFolders();
  for (const [root, addresses] of Object.entries(REPOSITORIES)) folders.repositories.set(`/${root}`, addresses);
  for (const [root, main] of Object.entries(WORKTREES)) folders.worktrees.set(`/${root}`, `/${main}`);
  for (const one of GONE) folders.gone.add(`/${one}`);
  return { at: '/', repositories: repositoriesOn(folders, '/ada') };
});

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'repositories-')));
after(() => rmSync(scratch, { recursive: true, force: true }));
const written = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const settings = (addresses: string[]) => `[core]\n\tbare = false\n${addresses.map((one, at) => `[remote "r${at}"]\n\turl = ${one}\n`).join('')}`;
const newDisk = () => mkdtempSync(join(scratch, 'disk-'));
contract('real', () => {
  const at = newDisk();
  for (const [root, addresses] of Object.entries(REPOSITORIES)) written(join(at, root, '.git/config'), addresses === 'closed' ? '[core\n' : settings(addresses));
  for (const one of THERE) mkdirSync(join(at, one), { recursive: true });
  for (const [root, main] of Object.entries(WORKTREES)) {
    const its = join(at, main, '.git/worktrees/copy');
    written(join(its, 'commondir'), '../..\n');
    written(join(at, root, '.git'), `gitdir: ${its}\n`);
  }
  return { at, repositories: repositoriesIn([join(at, 'ada')], false) };
});

test('real repositories: what Git made is read as Git made it, in a worktree and in a submodule too', async () => {
  const [at, home] = [newDisk(), newDisk()];
  const git = (...given: string[]) => execFileSync('git', ['-c', 'user.name=Ada', '-c', 'user.email=ada@halden.example', '-c', 'protocol.file.allow=always', ...given], { cwd: at, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home, GIT_CONFIG_NOSYSTEM: '1' }, input: '', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
  git('init', '-q', 'plans');
  const inPlans = (...given: string[]) => git('-C', 'plans', ...given);
  inPlans('remote', 'add', 'origin', PLANS);
  inPlans('remote', 'add', 'an"odd"#name;', EASELS);
  inPlans('remote', 'set-url', '--push', 'origin', 'ssh://git@mill.example:2222/plans; "all" #1');
  const first = inPlans('commit-tree', '-m', 'Count the shelves', inPlans('mktree'));
  inPlans('update-ref', 'refs/heads/first', first);
  inPlans('worktree', 'add', '-q', '--detach', '../copy', first);
  inPlans('submodule', '--quiet', 'add', '-b', 'first', join(at, 'plans'), 'parts');
  const { of } = repositoriesIn([], false);
  const addresses = [PLANS, 'ssh://git@mill.example:2222/plans; "all" #1', EASELS].toSorted();
  const found = async (folder: string) => {
    const said = await of(join(at, folder));
    return typeof said === 'string' ? said : { ...said, addresses: said.addresses.toSorted(), ...said.around ? { around: said.around.map((one) => ({ ...one, addresses: one.addresses.toSorted() })) } : {} };
  };
  assert.match(readFileSync(join(at, 'copy/.git'), 'utf8'), /^gitdir: /);
  assert.match(readFileSync(join(at, 'plans/parts/.git'), 'utf8'), /^gitdir: \.\./);
  const plans = { root: join(at, 'plans'), addresses };
  assert.deepEqual([await found('plans'), await found('copy'), await found('plans/parts')], [plans, { root: join(at, 'copy'), addresses, around: [plans], also: [join(at, 'plans')] }, { root: join(at, 'plans/parts'), addresses: [join(at, 'plans')], around: [plans] }]);
  // Settings that hold for one worktree alone.
  inPlans('config', 'extensions.worktreeConfig', 'true');
  git('-C', 'copy', 'config', '--worktree', 'remote.mine.url', 'https://git.halden.example/ada/plans');
  assert.deepEqual([await found('plans'), await found('copy')], [plans, { root: join(at, 'copy'), addresses: [...addresses, 'https://git.halden.example/ada/plans'].toSorted(), around: [plans], also: [join(at, 'plans')] }]);
  // A folder that is in the worktree alone, one that stands in a repository inside it, and a worktree of a repository without files of its own.
  mkdirSync(join(at, 'copy/easels/oak'), { recursive: true });
  git('init', '-q', 'copy/roses');
  git('clone', '-q', '--bare', 'plans', 'bare/plans.git');
  git('-C', 'bare/plans.git', 'worktree', 'add', '-q', '--detach', '../../bare-copy', first);
  assert.deepEqual([(await found('copy/easels/oak')), (await found('copy/roses')), (await found('bare-copy'))].map((one) => typeof one === 'string' ? one : [one.root, one.also]), [[join(at, 'copy'), [join(at, 'plans/easels/oak')]], [join(at, 'copy/roses'), [join(at, 'plans/roses')]], [join(at, 'bare-copy'), [join(at, 'bare/plans.git')]]]);
  // Whoever moves the repository without Git leaves a worktree of which nobody can tell.
  renameSync(join(at, 'plans'), join(at, 'moved'));
  assert.deepEqual([await found('copy/easels'), await found('copy/roses')], ['unknown', 'unknown']);
});

/** The settings of a repository, and the addresses in them. */
const SETTINGS: [string, string, string[] | 'unknown'][] = [
  ['nothing', '', []],
  ['capitals, and an entry behind its section', `[Remote "one"] URL=${PLANS}\r\n[REMOTE "two"]\r\n  PushUrl = ${EASELS}\r\n`, [PLANS, EASELS]],
  ['remarks and an old form of a section', `\ufeff# url = one\n[remote.one] ; two\nurl = ${PLANS} # three\nfetch\n;`, [PLANS]],
  ['a value in quotes, and one over two lines', `[remote "one"]\nurl = "${PLANS}"\nurl = git@git.studio.example:\\\neasels.git`, [PLANS, EASELS]],
  ['an address in another section', `[submodule "one"]\nurl = ${PLANS}\n[branch "remote"]\nremote = ${PLANS}\n[remotes]\nurl = ${PLANS}\n`, []],
  ['a name of a remote that holds a bracket', `[remote "a]\\"b"]\nurl = ${PLANS}\n`, [PLANS]],
  ['an address that is empty', '[remote "one"]\nurl =\nurl\n', []],
  ['another file that is read too', `[remote "one"]\nurl = ${PLANS}\n[include]\npath = more\n`, 'unknown'],
  ['another file that is read at times', `[includeIf "gitdir:~/work/"]\npath = more\n[remote "one"]\nurl = ${PLANS}\n`, 'unknown'],
  ['another beginning for addresses', `[url "${PLANS}"]\ninsteadOf = plans\n[remote "one"]\nurl = plans\n`, 'unknown'],
  ['half a section', `[remote "one"]\nurl = ${PLANS}\n[remote "tw`, 'unknown'],
  ['an entry before any section', `url = ${PLANS}\n`, 'unknown'],
  ['a quote without an end', `[remote "one"]\nurl = "${PLANS}\n`, 'unknown'],
  ['what is longer than any settings', `#${'x'.repeat(1024 * 1024)}\n`, 'unknown'],
];
for (const [what, text, addresses] of SETTINGS) {
  test(`real repositories: settings with ${what}`, async () => {
    const root = newDisk();
    written(join(root, '.git/config'), text);
    assert.deepEqual(await repositoriesIn([], false).of(root), addresses === 'unknown' ? addresses : { root, addresses });
  });
}

test('real repositories: a repository is there and cannot be read, so nobody can tell, and the one around it says nothing', async () => {
  const at = newDisk();
  written(join(at, '.git/config'), settings([PLANS]));
  const { of } = repositoriesIn([], false);
  const inner = (name: string, does: (git: string) => void) => {
    mkdirSync(join(at, name));
    does(join(at, name, '.git'));
    return of(join(at, name));
  };
  const all = [
    inner('empty', (git) => mkdirSync(git)),
    inner('leads nowhere', (git) => symlinkSync(join(at, 'nowhere'), git)),
    inner('its worktree went', (git) => writeFileSync(git, `gitdir: ${join(at, 'nowhere')}\n`)),
    inner('says nothing', (git) => writeFileSync(git, 'plans\n')),
    inner('a pipe', (git) => execFileSync('mkfifo', [git])),
    inner('settings that are a pipe', (git) => { mkdirSync(git); execFileSync('mkfifo', [join(git, 'config')]); }),
    inner('shut', (git) => { written(join(git, 'config'), settings([])); chmodSync(join(git, 'config'), 0); }),
  ];
  assert.deepEqual(await Promise.all(all), all.map(() => 'unknown'));
  mkdirSync(join(at, 'locked/in'), { recursive: true });
  chmodSync(join(at, 'locked'), 0);
  try {
    assert.equal(await of(join(at, 'locked/in')), 'unknown');
  } finally {
    chmodSync(join(at, 'locked'), 0o700);
  }
  assert.deepEqual(await inner('a link to one that can', (git) => symlinkSync(join(at, '.git'), git)), { root: join(at, 'a link to one that can'), addresses: [PLANS], around: [{ root: at, addresses: [PLANS] }] });
});

test('real repositories: on a Mac nothing is looked at where macOS would first ask the person, also when Git leads there', async (t) => {
  const at = newDisk();
  const hers = '/Users/alice/Documents/plans';
  written(join(at, 'copy/.git'), `gitdir: ${hers}/.git/worktrees/copy\n`);
  written(join(at, 'linked/.git/config'), settings([PLANS]));
  written(join(at, 'plans/.git/config'), settings([PLANS]));
  const asked: string[] = [];
  for (const name of ['lstat', 'stat', 'realpath', 'open'] as const) {
    const does = promises[name] as (...given: unknown[]) => Promise<unknown>;
    t.mock.method(promises, name, async (path: string, ...more: unknown[]) => {
      asked.push(path);
      return name === 'realpath' && path === join(at, 'linked/.git') ? `${hers}/.git` : does(path, ...more);
    });
  }
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  const { of } = repositoriesIn([], true);
  assert.deepEqual([await of(hers), await of('/Volumes/Blue/plans'), await of(join(at, 'copy')), await of(join(at, 'linked'))], Array(4).fill('unknown'));
  assert.deepEqual(asked.filter((one) => /^\/(Users|Volumes)/.test(one)), []);
  assert.deepEqual(await of(join(at, 'plans')), { root: join(at, 'plans'), addresses: [PLANS] });
  assert.equal(await repositoriesIn([], false).of(hers), 'gone');
});
