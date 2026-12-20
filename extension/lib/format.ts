const STORE_NAMES: Record<string, string> = { zara: 'Zara', hm: 'H&M', myntra: 'Myntra', uniqlo: 'Uniqlo' };

export function storeName(store: string): string {
  return STORE_NAMES[store] ?? store.charAt(0).toUpperCase() + store.slice(1);
}

/** Zara writes titles in capitals ("REVERSIBLE FAUX FUR BOMBER JACKET"); show those in sentence case. */
export function displayTitle(title: string): string {
  const letters = title.replace(/[^A-Za-z]/g, '');
  if (letters.length < 4 || letters !== letters.toUpperCase()) return title;
  const lower = title.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function formatPrice(amount: string, currency?: string): string {
  const value = Number(amount);
  if (!currency || Number.isNaN(value)) return currency ? `${amount} ${currency}` : amount;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value);
  } catch {
    return `${amount} ${currency}`;
  }
}
