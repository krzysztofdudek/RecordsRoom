import { readFileSync } from 'node:fs';

const KEYS = ['rules', 'types', 'why', 'status', 'context', 'companion', 'about', 'paths', 'content', 'may_use', 'waivers'];

export function check() {
  const document = readFileSync('docs/architecture.md', 'utf8');
  const ids = readFileSync('.lawcheck/law.yaml', 'utf8').matchAll(/^ +["']?([a-z0-9_-]+)["']?:(?=\s*(?:$|[#{&]))/gm);
  return [...ids]
    .map(([, id]) => id)
    .filter((id) => !KEYS.includes(id) && !document.includes(`\`${id}\``))
    .map((id) => ({ message: `docs/architecture.md does not name \`${id}\`` }));
}
