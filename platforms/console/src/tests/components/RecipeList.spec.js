import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import RecipeList from '../../views/RecipeList.vue'
import { RecipeRepository } from '../../repositories/RecipeRepository'

vi.mock('../../repositories/RecipeRepository', () => ({
  RecipeRepository: { getAll: vi.fn(), getItems: vi.fn(), delete: vi.fn() }
}))
vi.mock('../../services/SyncService', () => ({
  SyncService: { sync: vi.fn() }
}))

const mountList = async (items) => {
  RecipeRepository.getAll.mockResolvedValue([{ id: 'recipe-1', name: 'Pale ale' }])
  RecipeRepository.getItems.mockResolvedValue(items)
  const wrapper = mount(RecipeList, {
    global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } }
  })
  await flushPromises()
  return wrapper
}

describe('RecipeList', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('counts an ingredient once when it is added at different times', async () => {
    const wrapper = await mountList([
      { item_id: 'hops', quantity: 1, unit: 'g', addition_time: '60 min' },
      { item_id: 'hops', quantity: 2, unit: 'g', addition_time: '10 min' },
      { item_id: 'malt', quantity: 4, unit: 'kg', addition_time: 'Mash' }
    ])
    expect(wrapper.text()).toContain('2 item(s)')
  })

  it('counts the same rows as the ingredient totals, one per unit', async () => {
    const wrapper = await mountList([
      { item_id: 'hops', quantity: 1, unit: 'g', addition_time: '60 min' },
      { item_id: 'hops', quantity: 1, unit: 'oz', addition_time: '60 min' }
    ])
    expect(wrapper.text()).toContain('2 item(s)')
  })

  it('shows zero for a recipe without ingredients', async () => {
    const wrapper = await mountList([])
    expect(wrapper.text()).toContain('0 item(s)')
  })
})
