import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { joinedAs, joinedIn } from '../../../../both/line/offers.ts';
import type { OwnStore } from '../../ports/own-store.ts';

export function ownStoreIn(folder: string): OwnStore {
  const path = `${folder}/store.pem`;
  return {
    read: async () => existsSync(path) ? joinedIn(readFileSync(path, 'utf8')) : undefined,
    join: async (to) => {
      const file = openSync(`${path}.new`, 'w', 0o600);
      try {
        writeFileSync(file, joinedAs(to));
        fsyncSync(file);
      } finally {
        closeSync(file);
      }
      renameSync(`${path}.new`, path);
      const on = openSync(folder, 'r');
      try {
        fsyncSync(on);
      } finally {
        closeSync(on);
      }
    },
  };
}
