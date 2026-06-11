const SERIES_SUFFIX = /-(EQ|BE|BL|BZ|SM|ST)$/i;

export function normalizeSymbol(raw: string): string {
  return raw.trim().toUpperCase().replace(SERIES_SUFFIX, '');
}

export function symbolsMatch(a: string, b: string): boolean {
  return normalizeSymbol(a) === normalizeSymbol(b);
}
