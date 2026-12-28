import { ItemRepository } from '../repositories/ItemRepository'
import { LocationRepository } from '../repositories/LocationRepository'
import { LedgerRepository } from '../repositories/LedgerRepository'
import { ParLevelRepository } from '../repositories/ParLevelRepository'

/** Items below their par level, largest shortfall first. A par without a location covers all locations. */
export async function getItemsBelowPar() {
  const [items, locations, pars] = await Promise.all([
    ItemRepository.getTracked(), LocationRepository.getAll(), ParLevelRepository.getAll()
  ])
  const itemById = new Map(items.map(i => [i.id, i]))
  const locationById = new Map(locations.filter(l => !l.deleted_at).map(l => [l.id, l]))
  const rows = new Map()
  for (const par of pars) {
    const item = itemById.get(par.item_id)
    const location = par.location_id ? locationById.get(par.location_id) : null
    if (par.deleted_at || !(par.min_qty > 0) || !item || (par.location_id && !location)) continue
    const onHand = location
      ? await LedgerRepository.getOnhand(item.id, location.id)
      : await LedgerRepository.getTotalOnhand(item.id)
    if (onHand >= par.min_qty) continue
    const key = `${item.id}:${location?.id || 'all'}`
    rows.set(key, {
      key,
      name: item.name,
      unit: item.unit,
      scope: location?.name || 'All locations',
      onHand,
      par: par.min_qty,
      toOrder: Math.round((par.min_qty - onHand) * 1e6) / 1e6
    })
  }
  return [...rows.values()].sort((a, b) => b.toOrder - a.toOrder)
}
