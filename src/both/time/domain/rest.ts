/** After a step that began at one moment and ended at another: as long as it took and no longer than `most` ms, so that others get half of the disk, and a busy computer more. Somebody may have set the clock meanwhile. */
export const restAfter = (began: string, ended: string, most: number) => Math.min(Math.max(Date.parse(ended) - Date.parse(began), 0), most);
