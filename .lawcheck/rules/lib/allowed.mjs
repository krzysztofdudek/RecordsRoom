// The exceptions of the law. Each one lets something through, so each is a decision of the person who owns the project.

/** What the inner rings may import from outside the repository, as 'module': [names]. Each of them only reckons with what it is given. */
export const PURE = {
  'node:crypto': ['createHash', 'createHmac', 'createPublicKey', 'createPrivateKey', 'sign', 'verify', 'timingSafeEqual'],
  'node:path': ['basename', 'dirname', 'extname', 'isAbsolute', 'join', 'normalize', 'posix', 'relative', 'sep', 'win32'],
};

/** What a test of behaviour may import from outside the repository. */
export const TEST_PACKAGES = ['node:test', 'node:assert', 'node:assert/strict'];

/**
 * Ports with no simulated side, as '<side>/<part>/<port>': 'why its real side does no harm in a simulator'. The simulator
 * takes the real one, through sim/real-only.ts.
 */
export const REAL_ONLY = {
  'store/search/index': 'SQLite in memory reaches nothing outside, and a second search engine would find other words than the real one',
  'store/search/index-writing': 'fills the index in memory that store/search/index reads',
};

/** What the domain and the use cases may throw, with the end of the path of the file it is taken from: a fault, which only a defect can cause. */
export const THROWN = { fault: 'both/faults/offers.ts' };

/** Words of the simulator's kind that mean something in the product, as 'demo': 'the visit where a tool is shown'. */
export const OWN_WORDS = {};

/**
 * What stands in one place only, as { name, find, where, why }. `find` looks at the names, the words in quotes and the modules
 * of a file of src/, and `where` holds the beginnings of the paths that may have it. In `given` it may stand only as a name in
 * an object, `{ env: … }`: such a file hands it to a program that it starts, and reads nothing from its own.
 */
export const ONE_PLACE = [
  { name: 'a pragma', find: /^\s*pragma\b|;\s*pragma\b/i, where: ['src/both/database.ts'], why: 'the settings of a database decide whether a deleted text is gone' },
  { name: 'the log of the machine', find: /^(console|stderr)$/, where: ['src/both/faults/adapters/log/'], why: 'no deletion reaches it, so it gets the fixed lines of the port log' },
  { name: 'the temporary folder of the system', find: /^(tmpdir|mkdtemp|mkdtempSync)$|^\/tmp\b/, where: [], why: 'no deletion reaches it; use a folder of our own' },
  { name: 'a call to somewhere else', find: /^(fetch|node:https?|node:net|node:tls|node:dgram)$/, where: ['src/both/line/adapters/store-line/', 'src/store/doors/', 'src/store/search/adapters/meaning-model/', 'src/taker/doors/', 'src/asker/asking/adapters/own-taker/', 'src/asker/updating/adapters/releases/'], why: 'the store fetches the model for the search by meaning and calls nobody else, a taker calls only the store, and records fetches nothing but the newest release' },
  { name: 'a line that takes any key', find: /^rejectUnauthorized$/, where: ['src/store/doors/computers.ts'], why: 'whoever answers would pass for the store. The door may, because it compares the key itself' },
  { name: 'the environment', find: /^env$/, where: ['src/both/line/adapters/helper-lines/', 'src/both/limits.ts', 'src/store/programs/reader.ts', 'src/asker/asking/adapters/caller/'], given: ['src/taker/sources/adapters/source-tools/programs.ts'], why: 'every program of the person can read it, so no passphrase and no key comes from there. The store hands a reader its area in it, `records` finds its conversation there, and a program that starts itself anew sets there what the C library reads only at a start. The taker starts tools that are not ours, and gives each an environment with HOME and a fixed PATH alone, so that nothing of its own reaches them' },
  { name: 'a program put in the place of this one', find: /^execve$/, where: ['src/both/limits.ts'], why: 'it would run under the name of ours, and nobody would see it' },
  { name: 'a folder of the profile', find: /(^|\/)\.oma(\/|$)/, where: ['src/both/places.ts'], why: 'a program that looks in another folder than the rest finds nothing there and begins anew' },
  { name: 'every address of the machine', find: /^(0\.0\.0\.0|::)$/, where: [], why: 'the store listens only at addresses that somebody named' },
];

/** Packages that ship, as 'package': 'the only folder that may import it'. Of one with an owner the whole name, `@owner/package`. */
export const PACKAGES = {
  'pdfjs-dist': 'src/taker/documents/adapters/document-text/',
  '@jsquash/webp': 'src/store/records/adapters/smaller/',
};

/**
 * Real places the repository knows by name, as 'host': { why, where }. `why` says why somebody has to name it, and `where` holds
 * the beginnings of the paths that may. Without `where` every file may.
 */
export const KNOWN_PLACES = {
  'github.com': { why: 'where this project and its neighbours are published' },
  'huggingface.co': { why: 'where the store fetches the model for the search by meaning, once', where: ['src/store/search/adapters/meaning-model/'] },
  'nodejs.org': { why: 'where the script that packs a release takes Node', where: ['install/'] },
};

/** The only places for words in another language, as 'path': 'why'. */
export const OTHER_LANGUAGE = {
  'sim/worlds/polish.ts': 'invented texts, with which the tests try the search in Polish',
  'src/store/records/domain/id-numbers/poland.ts': 'the words that stand beside an ID number in a Polish letter: data, and nothing that anybody reads',
  'src/store/search/domain/languages.ts': 'the little words, endings and forms by which the search knows a language: data, and nothing that anybody reads',
};
