/** How files are called that hold a key or a password, whatever stands in them. */
const NAMES = [
  /^\.env(\..+)?$|\.env$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)/i,
  /\.(pem|key|p12|pfx|jks|keystore|kdbx?|ppk|gpg|ovpn)$/i,
  /^\.?_?(netrc|npmrc|pypirc|pgpass|htpasswd|git-credentials)$/i,
  /^(.*[-_. ])?(passwords?|passwd|secrets?|credentials?|token|api[-_ ]?keys?)(\.[a-z0-9]+)?$/i,
];
const FOLDERS = /\/(\.ssh|\.gnupg|\.aws|\.azure|\.kube|\.docker|\.password-store|Keychains|\.config\/(gh|gcloud))\//i;
/** What stands in a key, or in front of one. */
const HELD = /-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY|PuTTY-User-Key-File-|AGE-SECRET-KEY-1|\bgh[pousr]_[A-Za-z0-9]{36}|\bgithub_pat_\w{40}|\bsk-[\w-]{40}|\bAKIA[A-Z0-9]{16}\b|\bxox[abeprs]-[\w-]{20}|\bAIza[\w-]{35}|\bglpat-[\w-]{20}/;
/** More than the longest of these has, so that none is missed where one piece ends and the next begins. */
export const LONGEST_SIGN = 100;

/** `path` may be a name alone. */
export const isCalledLikeKey = (path: string) => NAMES.some((one) => one.test(path.slice(path.lastIndexOf('/') + 1))) || FOLDERS.test(path);
/** `first`: it is the beginning of the file. A file of nothing but settings, one of them a password, is one. */
export function holdsKey(text: string, first: boolean) {
  if (HELD.test(text)) return true;
  const lines = first ? text.split('\n').filter((line) => line.trim() && !line.startsWith('#')) : [];
  return lines.length > 0 && lines.every((line) => /^(export )?\w+=/.test(line)) && lines.some((line) => /^(export )?\w*(PASSWORD|PASSWD|SECRET|TOKEN|KEY)=./i.test(line));
}
