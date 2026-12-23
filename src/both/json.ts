/** Reads JSON as a value nobody has vouched for, or `undefined` when it is none. Whoever takes it says what it has to be. */
export function fromJson(text: string): unknown {
  try { return JSON.parse(text); } catch (error) { if (error instanceof SyntaxError) return undefined; throw error; }
}
/** The fields of such a value, each one unknown still. What is no object has none. */
export const fieldsOf = (said: unknown): Record<string, unknown> => typeof said === 'object' && !Array.isArray(said) ? { ...said } : {};
