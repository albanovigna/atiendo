export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOPWORDS = new Set([
  'hola',
  'buenas',
  'buen',
  'dia',
  'quiero',
  'queria',
  'queremos',
  'comprar',
  'comprame',
  'compra',
  'encargar',
  'encargame',
  'pedido',
  'llevo',
  'llevar',
  'mandame',
  'dame',
  'tenes',
  'tienen',
  'hay',
  'precio',
  'precios',
  'stock',
  'cuanto',
  'sale',
  'cuesta',
  'catalogo',
  'producto',
  'productos',
  'un',
  'una',
  'uno',
  'el',
  'la',
  'los',
  'las',
  'de',
  'del',
  'para',
  'por',
  'con',
  'me',
  'te',
  'se',
  'favor',
  'dale',
  'bueno',
  'ok',
  'si',
  'que',
  'cual',
  'como',
]);

export function meaningfulTokens(value: string): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

export function tokenMatches(haystack: string, token: string): boolean {
  if (haystack.includes(token)) return true;
  if (token.length > 3 && token.endsWith('s') && haystack.includes(token.slice(0, -1))) {
    return true;
  }
  if (token.length > 3 && haystack.includes(`${token}s`)) return true;
  return false;
}
