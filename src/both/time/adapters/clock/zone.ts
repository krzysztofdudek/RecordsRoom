/** The time zone in which whoever types stands, and in which `yesterday` is theirs. */
export const systemZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
