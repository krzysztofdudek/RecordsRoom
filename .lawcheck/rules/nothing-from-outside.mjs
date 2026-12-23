import { PURE } from './lib/allowed.mjs';
import { isOwn, namesFromOutside, outsideNamesOf, sourcesOf } from './lib/tree.mjs';

export async function check({ files: [file] }) {
  const computed = (await sourcesOf(file)).filter(({ name }) => name === null);
  const taken = (await sourcesOf(file)).filter(({ name }) => name && !isOwn(name) && !PURE[name]);
  const more = (await namesFromOutside(file)).filter(({ module, name }) => PURE[module] && !PURE[module].includes(name));
  return [
    ...computed.map(({ line }) => ({ line, message: 'imports a module by a computed name; name it, so the law can see where it leads' })),
    ...taken.map(({ line, name }) => ({ line, message: `imports ${name}; put it behind a port, and import it in the port's adapter` })),
    ...more.map(({ line, module, name }) => ({ line, message: `takes ${name === '*' ? 'all' : name} of ${module}; by name you may take ${PURE[module].join(', ')}` })),
    ...(await outsideNamesOf(file)).map(({ line, name }) => ({ line, message: `reaches ${name}; take what you need from a port or an argument` })),
  ];
}
