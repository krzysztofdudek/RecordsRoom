import { placesIn } from './lib/places.mjs';
import { TYPES } from './lib/project.mjs';

/** `process.env`, `process['env']`, `import.meta.env`, the module `node:process`, and `process` handed on whole. */
const ENVIRONMENT = /\bprocess\s*(\??\.\s*env\b|\[)|\bimport\.meta\.env\b|(from|import|require)\s*\(?\s*['"](node:)?process['"]|=\s*process\b(?!\s*[.?[(])|[(,]\s*process\s*[),]/;

export function check({ files: [file] }) {
  const out = placesIn(file).map(({ line, what }) => ({ line, message: `${what} could be real; use this machine, or what is reserved for examples, such as example.com and +1 202 555 0143` }));
  if (TYPES.tests.includes(file.type)) return out;
  return [...out, ...file.lines.flatMap((text, index) => ENVIRONMENT.test(text) ? [{ line: index + 1, message: 'reads the environment of this machine, where the real keys and addresses are; take the value as an argument' }] : [])];
}
