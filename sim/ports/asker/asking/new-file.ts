import type { NewFile } from '../../../../src/asker/asking/ports/new-file.ts';

/** The files that were written, by their paths. A path in a folder called `nowhere` cannot be written. */
export const newFileOn = (files: Record<string, Uint8Array>): NewFile => ({
  make: async (path) => {
    if (files[path]) return 'there';
    if (path.includes('nowhere/')) return 'no folder';
    files[path] = new Uint8Array();
    return {
      put: async (bytes) => {
        files[path] = Buffer.concat([files[path]!, bytes]);
        return true;
      },
      end: async (isWhole) => { if (!isWhole) delete files[path]; },
    };
  },
});
