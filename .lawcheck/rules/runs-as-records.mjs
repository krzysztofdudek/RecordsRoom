/** A unit of systemd or a list of launchd without a user runs as the administrator, and only the script that brings in a release may. */
const START = /ExecStart=\s*(\S+)|<key>ProgramArguments<\/key>\s*<array>\s*<string>([^<]+)/;
const USER = /^\s*User=\s*(\S+)|<key>UserName<\/key>\s*<string>([^<]+)/m;

export function check({ files: [file] }) {
  const [start, unit, list] = START.exec(file.text) ?? [];
  const program = unit ?? list;
  if (!start) return [];
  const [, one, two] = USER.exec(file.text) ?? [];
  const user = one ?? two;
  if (user ? user === 'records' : /\/install\/update$/.test(program)) return [];
  return [{ message: `starts ${program} as ${user ?? 'the administrator'}; what a release brings runs as records` }];
}
