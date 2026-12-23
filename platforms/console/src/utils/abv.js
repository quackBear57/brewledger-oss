/** Estimated ABV (%) from original and final gravity, to two decimals. */
export function calculateAbv(og, fg) {
  return Number(((Number(og) - Number(fg)) * 131.25).toFixed(2))
}

export function formatAbv(abv) {
  if (abv === null || abv === undefined || abv === '' || !Number.isFinite(Number(abv))) return '—'
  return `${Number(abv).toFixed(2)}%`
}
