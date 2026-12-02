import { meaningfulTokens, normalizeText, tokenMatches } from '../shared/text.js';
import type { Product } from './product.js';

export function searchCatalog(products: Product[], query: string, limit = 8): Product[] {
  const active = products.filter((product) => product.active);
  const tokens = meaningfulTokens(query);
  const exactSku = normalizeText(query).replace(/\s+/g, '');
  if (tokens.length === 0) {
    const skuHit = active.find((product) => normalizeText(product.sku) === exactSku);
    return skuHit ? [skuHit] : active.slice(0, limit);
  }

  const ranked = active
    .map((product) => {
      const haystack = normalizeText(`${product.name} ${product.sku} ${product.description}`);
      const sku = normalizeText(product.sku);
      const matched = tokens.filter((token) => tokenMatches(haystack, token)).length;
      const exact = sku === exactSku || normalizeText(product.name) === normalizeText(query) ? 2 : 0;
      return { product, matched, exact };
    })
    .filter((entry) => entry.exact > 0 || entry.matched === tokens.length)
    .sort((a, b) => b.exact - a.exact || b.matched - a.matched || a.product.name.localeCompare(b.product.name, 'es'));

  return ranked.slice(0, limit).map((entry) => entry.product);
}

export function resolveProduct(products: Product[], query: string): { kind: 'one'; product: Product } | { kind: 'none' } | { kind: 'many'; products: Product[] } {
  const matches = searchCatalog(products, query);
  if (matches.length === 0) return { kind: 'none' };
  const normalized = normalizeText(query);
  const exact = matches.find(
    (product) => normalizeText(product.sku) === normalized || normalizeText(product.name) === normalized,
  );
  if (exact) return { kind: 'one', product: exact };
  if (matches.length === 1) return { kind: 'one', product: matches[0] };
  return { kind: 'many', products: matches };
}
