import { expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import BatchRecipeConsume from '../../views/BatchRecipeConsume.vue'
import { LedgerRepository } from '../../repositories/LedgerRepository'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { batchId: 'b', recipeId: 'r' }, path: '' }), useRouter: () => ({ replace: vi.fn() })
}))
vi.mock('../../repositories/RecipeRepository', () => ({ RecipeRepository: {
  getById: vi.fn().mockResolvedValue({ name: 'Ale' }),
  getItems: vi.fn().mockResolvedValue([{ item_id: 'malt', quantity: 5, unit: 'kg' }, { item_id: 'water', quantity: 100, unit: 'L' }])
} }))
vi.mock('../../repositories/ItemRepository', () => ({ ItemRepository: {
  getAll: vi.fn().mockResolvedValue([{ id: 'malt', name: 'Malt' }, { id: 'water', name: 'Water', track_stock: false }])
} }))
vi.mock('../../repositories/LocationRepository', () => ({ LocationRepository: { getAll: vi.fn().mockResolvedValue([{ id: 'l', name: 'Store' }]) } }))
vi.mock('../../repositories/VesselRepository', () => ({ VesselRepository: { getAll: vi.fn().mockResolvedValue([]) } }))
vi.mock('../../repositories/BatchRepository', () => ({ BatchRepository: { getById: vi.fn().mockResolvedValue({ id: 'b' }) } }))
vi.mock('../../repositories/LedgerRepository', () => ({ LedgerRepository: {
  getAllOnhand: vi.fn().mockResolvedValue([{ item_id: 'malt', location_id: 'l', quantity: 10 }]),
  getEntries: vi.fn().mockResolvedValue([]), addEntry: vi.fn()
} }))
vi.mock('../../services/SyncService', () => ({ SyncService: { sync: vi.fn() } }))
vi.mock('../../services/BatchCostService', () => ({ BatchCostService: { computeAndStore: vi.fn() } }))

it('uses up tracked ingredients and is not held up by ones without a stock level', async () => {
  const wrapper = mount(BatchRecipeConsume)
  await flushPromises()
  expect(wrapper.text()).toContain('not taken from stock: Water')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(LedgerRepository.addEntry.mock.calls.map(([e]) => [e.item_id, e.quantity])).toEqual([['malt', -5]])
})
