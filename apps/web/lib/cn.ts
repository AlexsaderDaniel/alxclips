/** Junta nomes de classe ignorando valores falsos. */
export const cn = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(" ");
