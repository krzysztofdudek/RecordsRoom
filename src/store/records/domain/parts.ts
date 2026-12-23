/** The last part of each week, and the highest number that is known to have been in it. The disk may lose it meanwhile. */
export function lastParts() {
  const last = new Map<string, { part: number; number: number }>();
  const of = (area: string, week: string) => last.get(`${area} ${week}`) ?? { part: 0, number: 0 };
  return {
    of,
    /** `name` is that of a file, such as `2026-12-14.1`. */
    saw: (area: string, name: string, number: number) => {
      const [week = '', given] = name.split('.');
      const part = Number(given);
      const known = of(area, week);
      if (part >= known.part) last.set(`${area} ${week}`, { part, number: part > known.part ? number : Math.max(number, known.number) });
    },
  };
}
