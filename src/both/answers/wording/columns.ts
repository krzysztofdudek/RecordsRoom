/** Rows with their columns below each other. */
export function inColumns(rows: string[][]) {
  const wide = (rows[0] ?? []).map((_, n) => Math.max(...rows.map((row) => row[n]!.length)) + 3);
  return rows.map((row) => row.map((one, n) => one.padEnd(wide[n]!)).join('').trimEnd());
}
