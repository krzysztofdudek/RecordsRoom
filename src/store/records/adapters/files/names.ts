/** What lies in a folder of attachments, by their names. */
export const SUM = /^[\da-f]{64}$/;
/** A smaller form, and the checksum of the original before that of its own. */
export const SMALLER = /^([\da-f]{64})\.([\da-f]{64})\.webp$/;
/** What is being made beside an original. No night takes it. */
export const HALF = '.new';
export const MARK = '.tried';

export const folderIn = (archive: string, area: string) => `${archive}/areas/${area}/files`;
export const halfIn = (archive: string, area: string, sum: string) => `${folderIn(archive, area)}/${sum}${HALF}`;
