/** Pictures, sound, films, archives and drawings. */
const KINDS = /^(image|audio|video)\/|^application\/(ogg|mp4|(x-)?(zip|zip-compressed|gzip|tar|gtar|compressed-tar|7z-compressed|rar|rar-compressed|bzip2?|xz|zstd)|vnd\.rar|(x-)?(acad|autocad|dwg|dxf|photoshop))$/;
/** T3 0.1.18 and the browsers go by the ending: a program in TypeScript has that of a film, and a list of films is a text. */
const TEXTS_ALL_THE_SAME = /^video\/(mp2t|vnd\.dlna\.mpeg-tts)$|mpegurl$/;
/** What a browser says of a file that it does not know, as most of them do of a drawing. */
const SAYS_NOTHING = ['', 'application/octet-stream'];
const ENDINGS = /\.(png|jpe?g|gif|webp|heic|heif|avif|tiff?|bmp|mp4|m4v|mov|mkv|webm|avi|mp3|m4a|wav|flac|ogg|opus|aac|zip|gz|tgz|tar|7z|rar|bz2|xz|zst|dwg|dxf|psd|xcf|sketch|fig|blend|skp)$/i;

/** Whether no words to read stand in a file. Whatever is in doubt may hold some. */
export function isWordless(kind: unknown, name: unknown): boolean {
  if (typeof kind !== 'string') return false;
  const [its = ''] = kind.toLowerCase().split(';').map((one) => one.trim());
  if (SAYS_NOTHING.includes(its)) return typeof name === 'string' && ENDINGS.test(name);
  return KINDS.test(its) && !TEXTS_ALL_THE_SAME.test(its);
}
