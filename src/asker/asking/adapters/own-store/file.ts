import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import { joinedAs, joinedIn } from '../../../../both/line/offers.ts';
import type { OwnStore } from '../../ports/own-store.ts';

/** Which release lies in this folder: a packed one says it in `release.json`, and the source in `package.json`. */
export function releaseIn(root: string) {
  const file = existsSync(`${root}/release.json`) ? 'release.json' : 'package.json';
  const { version, sum, commit } = fieldsOf(fromJson(readFileSync(`${root}/${file}`, 'utf8')));
  const id = commit === undefined ? undefined : fieldsOf(commit).id;
  return { version: String(version), ...typeof sum === 'string' ? { sum } : {}, ...typeof id === 'string' ? { commit: id } : {} };
}

/** `named`: the folder of the archive, when a setting says which. */
export function ownStoreIn(folder: string, named?: string): OwnStore {
  const path = `${folder}/store.pem`;
  const read = async () => existsSync(path) ? joinedIn(readFileSync(path, 'utf8')) : undefined;
  return {
    read,
    gone: async () => {
      const its = await read();
      return its && !('on' in its) && named !== undefined && !existsSync(`${named}/key.pem`) ? named : undefined;
    },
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
