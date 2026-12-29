import { closeSync, openSync, rmSync, writeSync } from 'node:fs';
import type { NewFile } from '../../ports/new-file.ts';

const NOWHERE = ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'EROFS', 'ELOOP', 'ENAMETOOLONG', 'EISDIR'];
const FULL = ['ENOSPC', 'EDQUOT', 'EFBIG'];
const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';

export const newFileHere = (): NewFile => ({
  make: async (path) => {
    let file: number;
    try {
      file = openSync(path, 'wx', 0o600);
    } catch (error) {
      if (codeOf(error) === 'EEXIST') return 'there';
      if (!NOWHERE.includes(codeOf(error))) throw error;
      return 'no folder';
    }
    return {
      put: async (bytes) => {
        try {
          for (let at = 0; at < bytes.length;) at += writeSync(file, bytes, at);
          return true;
        } catch (error) {
          if (!FULL.includes(codeOf(error))) throw error;
          return false;
        }
      },
      end: async (isWhole) => {
        closeSync(file);
        if (!isWhole) rmSync(path);
      },
    };
  },
});
