/** Escape PostgREST ilike wildcards so user input is matched literally. */
export function escapeLike(value: string): string {
  return value.replace(/[%_,]/g, (m) => `\\${m}`);
}
