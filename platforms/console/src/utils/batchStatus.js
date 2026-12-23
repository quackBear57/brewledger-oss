/** A planned batch reserves a vessel on paper; it does not occupy it. */
export function isPlannedBatch(batch) {
  return !!batch && (batch.status || 'PLANNED').toUpperCase() === 'PLANNED'
}
