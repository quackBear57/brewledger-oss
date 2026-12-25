/** Recipe items summed per ingredient and unit, whatever their addition time. */
export function getIngredientTotals(items) {
  const totals = new Map()
  for (const item of items) {
    const key = `${item.item_id}::${item.unit || ''}`
    const total = totals.get(key) || { item_id: item.item_id, unit: item.unit || '', quantity: 0 }
    total.quantity += Number(item.quantity) || 0
    totals.set(key, total)
  }
  return [...totals.values()]
}
