import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import RecipeForm from '../../views/RecipeForm.vue'
import { RecipeRepository } from '../../repositories/RecipeRepository'
import { ItemRepository } from '../../repositories/ItemRepository'
import { SyncService } from '../../services/SyncService'
import { useRoute, useRouter } from 'vue-router'

vi.mock('../../repositories/RecipeRepository', () => ({
  RecipeRepository: {
    getById: vi.fn(),
    getItems: vi.fn(),
    update: vi.fn()
  }
}))
vi.mock('../../repositories/ItemRepository', () => ({
  ItemRepository: { getAll: vi.fn() }
}))
vi.mock('../../services/SyncService', () => ({
  SyncService: { sync: vi.fn() }
}))
vi.mock('vue-router', () => ({
  useRoute: vi.fn(),
  useRouter: vi.fn()
}))

describe('RecipeForm', () => {
  let router

  beforeEach(() => {
    vi.clearAllMocks()
    router = { back: vi.fn(), replace: vi.fn() }
    useRoute.mockReturnValue({ params: { id: 'recipe-1' } })
    useRouter.mockReturnValue(router)
    ItemRepository.getAll.mockResolvedValue([
      { id: 'hops', name: 'Hops', unit: 'g' },
      { id: 'malt', name: 'Malt', unit: 'kg' }
    ])
    RecipeRepository.getById.mockResolvedValue({
      id: 'recipe-1',
      name: 'Test recipe',
      target_og: null,
      target_fg: null,
      steps: 'Mash\nBoil'
    })
    RecipeRepository.getItems.mockResolvedValue([
      { id: 'hop-60', item_id: 'hops', quantity: 1, unit: 'g', addition_time: '60 min' },
      { id: 'malt-mash', item_id: 'malt', quantity: 4, unit: 'kg', addition_time: 'Mash' },
      { id: 'hop-10', item_id: 'hops', quantity: 2, unit: 'g', addition_time: '10 min' }
    ])
    RecipeRepository.update.mockResolvedValue()
    SyncService.sync.mockResolvedValue()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('calculates ABV, edits and reorders steps, and edits ingredients', async () => {
    const wrapper = mount(RecipeForm)
    await vi.waitFor(() => expect(RecipeRepository.getItems).toHaveBeenCalled())

    expect(wrapper.findAll('button').find(button => button.text() === 'Calculate ABV').attributes('disabled')).toBeDefined()
    await wrapper.get('[aria-label="Target OG"]').setValue('1.050')
    await wrapper.get('[aria-label="Target FG"]').setValue('1.010')
    const calculateButton = wrapper.findAll('button').find(button => button.text() === 'Calculate ABV')
    expect(calculateButton.attributes('disabled')).toBeUndefined()
    await calculateButton.trigger('click')
    expect(wrapper.get('[aria-label="Target ABV"]').element.value).toBe('5.25')

    const steps = () => wrapper.findAll('textarea[aria-label^="Brewing step"]')
    await steps()[0].setValue('Mash at 66 C')
    await wrapper.get('[aria-label="Move step 1 down"]').trigger('click')
    await wrapper.findAll('button').find(button => button.text() === '+ Add step').trigger('click')
    await steps()[2].setValue('Ferment')
    await wrapper.get('[aria-label="Remove step 3"]').trigger('click')

    const itemTimingFields = wrapper.findAll('input[aria-label="Ingredient addition timing"]')
    expect(itemTimingFields.map(input => input.element.value)).toEqual(['60 min', 'Mash', '10 min'])
    const quantities = wrapper.findAll('input[aria-label^="Quantity for"]')
    await quantities[2].setValue('3')

    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(RecipeRepository.update).toHaveBeenCalled())
    const [, updatedRecipe, updatedItems] = RecipeRepository.update.mock.calls[0]
    expect(updatedRecipe.target_abv).toBe(5.25)
    expect(updatedRecipe.steps).toEqual(['Boil', 'Mash at 66 C'])
    expect(updatedItems.find(item => item.addition_time === '10 min').quantity).toBe(3)

    wrapper.unmount()
  })

  it('keeps ingredients in the chosen order, whatever their timing says', async () => {
    const wrapper = mount(RecipeForm)
    const fields = () => wrapper.findAll('input[aria-label="Ingredient addition timing"]')
    await vi.waitFor(() => expect(fields()).toHaveLength(3))
    const timings = () => fields().map(input => input.element.value)
    const move = (label) => wrapper.get(`[aria-label="${label}"]`).trigger('click')
    expect(timings()).toEqual(['60 min', 'Mash', '10 min'])

    await move('Move Malt to the start')
    expect(timings()).toEqual(['Mash', '60 min', '10 min'])
    await move('Move Malt down')
    expect(timings()).toEqual(['60 min', 'Mash', '10 min'])
    await move('Move Malt to the end')
    expect(timings()).toEqual(['60 min', '10 min', 'Mash'])
    await move('Move Malt up')
    await fields()[0].setValue('99 min')
    expect(timings()).toEqual(['99 min', 'Mash', '10 min'])
    expect(wrapper.get('[aria-label="Move Hops up"]').attributes('disabled')).toBeDefined()

    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(RecipeRepository.update).toHaveBeenCalled())
    expect(RecipeRepository.update.mock.calls[0][2].map(i => i.addition_time)).toEqual(['99 min', 'Mash', '10 min'])
    wrapper.unmount()
  })
})
