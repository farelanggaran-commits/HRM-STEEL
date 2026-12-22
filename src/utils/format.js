const cache = new Map();

/** Format angka gaya Indonesia (titik ribuan, koma desimal). */
export function fmt(value, digits = 0) {
  const key = digits;
  if (!cache.has(key)) {
    cache.set(
      key,
      new Intl.NumberFormat('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    );
  }
  return cache.get(key).format(Number.isFinite(value) ? value : 0);
}
