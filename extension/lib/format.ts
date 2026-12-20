const STORE_NAMES: Record<string, string> = { zara: 'Zara', hm: 'H&M', myntra: 'Myntra', uniqlo: 'Uniqlo' };

export function storeName(store: string): string {
  return STORE_NAMES[store] ?? store.charAt(0).toUpperCase() + store.slice(1);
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
