// What a packed release says of itself in `release.json`, which of two is older, and what the older one cannot read.

export type Release = {
  version: string;
  sum: string;
  model: { name: string; size: number; sum: string };
  forms?: Forms;
  /** The commit it was packed from, and when that was made, in seconds. */
  commit?: { id: string; time: number };
  /** Why there is none. */
  noCommit?: string;
};
/** The forms in which a release writes: the files of the records, the index of words, what is counted for the search by meaning, and the attachments. */
export type Forms = { records: number; index: number; meaning: number; files?: number };

/** Those of 0.1.0, which did not write them down. */
const FIRST: Forms = { records: 1, index: 2, meaning: 1, files: 1 };

/** By the number, and within one number by the time of the commit. One without a commit counts as older than any with one. */
export function isOlder(one: Release, than: Release) {
  const [a, b] = [one, than].map(({ version }) => version.split('.').map(Number)) as [number[], number[]];
  for (let at = 0; at < Math.max(a.length, b.length); at++) if ((a[at] ?? 0) !== (b[at] ?? 0)) return (a[at] ?? 0) < (b[at] ?? 0);
  return (one.commit?.time ?? -1) < (than.commit?.time ?? -1);
}

export const called = ({ version, commit }: Release) => `${version} ${commit ? `of commit ${commit.id.slice(0, 7)}` : 'without a commit'}`;

/** What `to` cannot go on with once `from` ran on the computer of the archive, a sentence each. */
export function lost(from: Release, to: Release) {
  const [had, has, name] = [from.forms ?? FIRST, to.forms ?? FIRST, to.version];
  return [
    ...had.records > has.records ? [`What ${from.version} wrote in a newer form of the records ${name} cannot read, and it takes those files for damaged.`] : [],
    ...had.index > has.index ? [`${name} cannot read the index of ${from.version} and makes its own anew, and until then answers look at a part only.`] : [],
    ...(had.files ?? 1) > (has.files ?? 1) ? [
      `${name} does not know the pictures that ${from.version} made smaller. They stay where they are, and no copy that ${name} makes has them.`,
      `After a while such a copy takes the place of the last one of ${from.version}. Go back only for a short time, and meanwhile do not type: records open copies accept`,
    ] : [],
    ...had.meaning !== has.meaning || from.model.sum !== to.model.sum ? [`${name} counts everything for the search by meaning anew, which takes days with a large archive.`] : [],
  ];
}
