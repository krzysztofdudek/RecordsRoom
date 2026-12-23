import { TEST_PACKAGES } from './lib/allowed.mjs';
import { isOwn, outsideNamesOf, sourcesOf } from './lib/tree.mjs';

const WHERE = 'A test of the real thing belongs in test/contracts, test/programs or test/wall';

export async function check({ files: [file] }) {
  const imports = (await sourcesOf(file)).filter(({ name }) => name === null || (!isOwn(name) && !TEST_PACKAGES.includes(name)));
  return [
    ...imports.map(({ line, name }) => ({ line, message: `imports ${name ?? 'a module by a computed name'}; a test of behaviour needs nothing from outside. ${WHERE}` })),
    ...(await outsideNamesOf(file)).filter(({ name }) => name !== 'console').map(({ line, name }) => ({ line, message: `reaches ${name}. ${WHERE}` })),
  ];
}
