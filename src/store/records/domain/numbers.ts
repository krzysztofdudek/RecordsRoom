const ROW = 1000;
/** Numbers are taken in rows of a thousand, and a row is noted before it is used. After a stop the next row begins. */
export function numbersAfter(noted: number, note: (upTo: number) => void) {
  let next = noted + 1;
  let upTo = noted;
  return () => {
    if (next > upTo) {
      note(next + ROW - 1);
      upTo = next + ROW - 1;
    }
    return next++;
  };
}
