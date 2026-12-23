// What the rules have to know of this project.

/** The types of law.yaml that a rule asks for by name. Lawcheck stops a rule that asks for a type the law does not have. */
export const TYPES = {
  composition: 'composition',
  port: 'port',
  adapters: ['adapter', 'adapter-of-records', 'adapter-of-a-source', 'adapter-of-time-and-chance'],
  simulatedSide: 'simulated-side',
  contract: 'contract',
  simulator: 'simulator',
  realOnly: 'real-only',
  record: 'adapter-of-records',
  database: 'database',
  /** Only these may read the environment. Any other type under invented-only is the simulator. */
  tests: ['behaviour-test', 'contract', 'whole-test', 'driver', 'on-demand', 'saved-world', 'saved-messages'],
};

/** Where the four parts of a port lie. A place that ends with a slash is a folder. */
export const PLACES = {
  port: 'src/<side>/<part>/ports/<port>.ts',
  real: 'src/<side>/<part>/adapters/<port>/',
  simulated: 'sim/ports/<side>/<part>/<port>.ts',
  contract: 'test/contracts/<side>/<part>/<port>.test.ts',
};

/** The program that strangers can call, with its composition and its doors. */
export const AT_THE_NETWORK = /^src\/store\/(app\/store\.ts|programs\/store\.ts|doors\/computers\.ts)$/;
/** The tables that hold the records. */
export const RECORD_TABLES = ['pieces', 'blocks'];

/** `store`, `taker`, `asker`, or `both`: the first folder under src/. */
export const sideOf = (path) => /^src\/([^/]+)\//.exec(path)?.[1];
/** `store/records`: a part of the product with all its layers. The doors and programs of a side are no part. */
export const partOf = (path) => { const [, side, name] = /^src\/([^/]+)\/([^/]+)\//.exec(path) ?? []; return name && !['app', 'doors', 'programs'].includes(name) ? `${side}/${name}` : undefined; };
