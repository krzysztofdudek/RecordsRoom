import { KNOWN_PLACES } from './allowed.mjs';

// Reserved for examples: the names below, 192.0.2.*, 198.51.100.*, 203.0.113.* and +1 XXX 555 01XX. www.w3.org names a format, not a place.
const NAMES = /(^|\.)(example\.(com|net|org)|example|test|invalid|localhost)$|^www\.w3\.org$/i;
const NUMBERS = /^(127\.0\.0\.1|0\.0\.0\.0|\[::1\]|192\.0\.2\.\d+|198\.51\.100\.\d+|203\.0\.113\.\d+)$/;
const PICTURE = /\.(png|jpe?g|webp|gif|svg)$/i;
const PATTERNS = [
  /\b[a-z][a-z\d+.-]*:\/\/(?:[^\s'"`/@]*@)?(\[[^\]]+\]|[\w.-]+)/gi,
  /[\w.+-]+@([\w-]+(?:\.[\w-]+)*\.[a-z][\w-]*)/gi,
  /['"`]((?:[\w-]+\.)+(?:com|net|org|eu|cloud|dev|app))(?::\d+)?['"`/]/gi,
  /(?:^|[\s'"`@/(])((?:[\w-]+\.)+(?:local|lan|home|internal|ts\.net))\b(?!\/share)/gi,
  /(?<![\d./])(\d{1,3}(?:\.\d{1,3}){3})(?![\d.])/g,
];
const PHONE = /\+\d[\d ()-]{7,}\d/g;
/** The people of the invented world, and names that stand for anybody. */
const HOME = /(?:\/(?:Users|home)\/|\\Users\\)(?!(?:alice|you|name|user)\b)[\w.-]+/gi;

/** The list itself names each of them. */
const LIST = '.lawcheck/rules/lib/allowed.mjs';
const isKnown = (place, path) => {
  const { why, where = [''] } = KNOWN_PLACES[place] ?? {};
  return !!why?.trim() && [LIST, ...where].some((beginning) => path.startsWith(beginning));
};

/** Every address, telephone number and home folder of a file that could be somebody's: { line, what }. */
export const placesIn = (file) => file.lines.flatMap((text, index) => [
  ...PATTERNS.flatMap((pattern) => [...text.matchAll(pattern)].filter(([whole, place]) => !NAMES.test(place) && !NUMBERS.test(place) && !PICTURE.test(whole) && !isKnown(place, file.path)).map(([whole]) => whole)),
  ...[...text.matchAll(PHONE)].map(([number]) => number).filter((number) => !/^\+1\d{3}55501\d\d$/.test(number.replace(/[ ()-]/g, ''))),
  ...[...text.matchAll(HOME)].map(([home]) => home),
].map((what) => ({ line: index + 1, what })));
