/** Estimated ABV (%) from original and final gravity, to two decimals. */
export function calculateAbv(og, fg) {
  return Number(((Number(og) - Number(fg)) * 131.25).toFixed(2))
}

export function formatAbv(abv) {
  if (abv === null || abv === undefined || abv === '' || !Number.isFinite(Number(abv))) return '—'
  return `${Number(abv).toFixed(2)}%`
}

/** Closer for strong beers, where the simple formula reads low. */
export function calculateAbvAlternate(og, fg) {
  return Number(((76.08 * (og - fg) / (1.775 - og)) * (fg / 0.794)).toFixed(2))
}

/** Specific gravity from degrees Plato. */
export function platoToGravity(plato) {
  return 1 + plato / (258.6 - (plato / 258.2) * 227.1)
}

/** Share of the extract that fermented, as a percentage. */
export function apparentAttenuation(og, fg) {
  return Number((((og - fg) / (og - 1)) * 100).toFixed(1))
}
