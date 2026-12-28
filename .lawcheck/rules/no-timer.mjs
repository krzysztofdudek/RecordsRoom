/** Nothing in install/ starts by the clock. A release comes in when somebody asks for it, and the programs look at their own clock. */
const CLOCK = /^\s*\[Timer\]|^\s*On(Calendar|ActiveSec|BootSec|StartupSec|UnitActiveSec|UnitInactiveSec)\s*=|<key>Start(Interval|CalendarInterval)<\/key>|\bsystemd-run\b.*\s--on-[a-z]+|\bcrontab\b|\/etc\/cron/m;

export function check({ files: [file] }) {
  const [found] = CLOCK.exec(file.text) ?? [];
  if (!found && !file.path.endsWith('.timer')) return [];
  return [{ line: found ? file.text.slice(0, file.text.indexOf(found)).split('\n').length + (found.match(/^\s*\n/) ? 1 : 0) : 1, message: `starts by the clock${found ? ` (${found.trim()})` : ''}; a release comes in only when somebody types records update` }];
}
