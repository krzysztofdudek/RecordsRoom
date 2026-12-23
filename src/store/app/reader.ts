/** `area` is the one this program was started for. Whatever a question names, it answers for that one. */
export const makeReader = (area: string) => async (_question: unknown) => ({ area });
