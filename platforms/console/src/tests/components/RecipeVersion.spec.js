import { expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { useRoute, useRouter } from 'vue-router'
import RecipeForm from '../../views/RecipeForm.vue'
import { RecipeRepository } from '../../repositories/RecipeRepository'

vi.mock('../../repositories/RecipeRepository', () => ({
  RecipeRepository: { getById: vi.fn(), getItems: vi.fn(), getFamily: vi.fn(), create: vi.fn(), update: vi.fn() }
}))
vi.mock('../../repositories/ItemRepository', () => ({
  ItemRepository: { getAll: vi.fn().mockResolvedValue([{ id: 'malt', name: 'Malt' }]) }
}))
vi.mock('../../services/SyncService', () => ({ SyncService: { sync: vi.fn() } }))
vi.mock('vue-router', () => ({ useRoute: vi.fn(), useRouter: vi.fn() }))

it('saves a new version as its own recipe in the same family', async () => {
  useRoute.mockReturnValue({ params: {}, query: { from: 'v2' } })
  useRouter.mockReturnValue({ replace: vi.fn() })
  RecipeRepository.getById.mockResolvedValue({ id: 'v2', family_id: 'v1', name: 'Juicy', version_name: 'v2', steps: ['Mash'] })
  RecipeRepository.getItems.mockResolvedValue([{ item_id: 'malt', quantity: 4, unit: 'kg' }])
  RecipeRepository.getFamily.mockResolvedValue([{ id: 'v1' }, { id: 'v2' }])

  const wrapper = mount(RecipeForm, { global: { stubs: { RouterLink: true }, mocks: { $router: {} } } })
  await flushPromises()
  await wrapper.find('form').trigger('submit')
  await flushPromises()

  expect(RecipeRepository.update).not.toHaveBeenCalled()
  const [recipe, items] = RecipeRepository.create.mock.calls[0]
  expect(recipe).toMatchObject({ name: 'Juicy', version_name: 'v3', family_id: 'v1', steps: ['Mash'] })
  expect(items).toHaveLength(1)
})
