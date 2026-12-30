/** Recipe ingredients by addition time; those without one come last. */
export function sortIngredients(items) {
  const time = (item) => (item.addition_time || '').trim()
  return [...items].sort((a, b) => {
    if (!time(a) || !time(b)) return !time(a) - !time(b)
    return time(a).localeCompare(time(b), undefined, { numeric: true, sensitivity: 'base' })
  })
}
