/** One line of a copy: where it begins, its length without the end of the line, and where the next one begins. Without a text it is longer than any message. One between two ends of a line has the length 0, and is no line of a conversation. */
export type Line = { from: number; length: number; next: number; text?: string };

/** Takes the bytes behind a place as they come and gives the lines that are whole. `rest` is what no end of a line came for. No more of a line is held than `most` bytes, and nothing of the bytes themselves. */
export function linesFrom(start: number, most: number) {
  const signs = new TextDecoder('utf-8', { ignoreBOM: true });
  let text = '';
  let from = start;
  let length = 0;
  const line = (next: number): Line => {
    text += signs.decode();
    const one = { from, length, next, ...length > most ? {} : { text } };
    text = '';
    from = next;
    length = 0;
    return one;
  };
  const hold = (part: Uint8Array) => {
    length += part.length;
    text = length > most ? '' : text + signs.decode(part, { stream: true });
  };
  return {
    take: (bytes: Uint8Array): Line[] => {
      const lines: Line[] = [];
      for (let at = 0; ;) {
        const end = bytes.indexOf(10, at);
        hold(bytes.subarray(at, end < 0 ? bytes.length : end));
        if (end < 0) return lines;
        lines.push(line(from + length + 1));
        at = end + 1;
      }
    },
    rest: () => length ? [line(from + length)] : [],
  };
}
