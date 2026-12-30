/**
 * Recipe ingredients in the order chosen on the recipe page. Recipes saved before there was a
 * choice have no positions, and go by addition time with untimed ingredients last.
 */
export function sortIngredients(items) {
  if (items.every(item => Number.isInteger(item.position))) {
    return [...items].sort((a, b) => a.position - b.position)
  }
  const time = (item) => (item.addition_time || '').trim()
  return [...items].sort((a, b) => {
    if (!time(a) || !time(b)) return !time(a) - !time(b)
    return time(a).localeCompare(time(b), undefined, { numeric: true, sensitivity: 'base' })
  })
}
