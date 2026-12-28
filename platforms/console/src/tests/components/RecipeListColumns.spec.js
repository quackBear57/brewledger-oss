import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import RecipeList from '../../views/RecipeList.vue'
import { RecipeRepository } from '../../repositories/RecipeRepository'

vi.mock('../../repositories/RecipeRepository', () => ({
  RecipeRepository: { getAll: vi.fn(), getItems: vi.fn().mockResolvedValue([]), delete: vi.fn() }
}))
vi.mock('../../services/SyncService', () => ({ SyncService: { sync: vi.fn() } }))

let wrapper
const names = () => wrapper.findAll('tbody tr').map(row => row.find('td').text())
const sortBy = (label) => wrapper.findAll('th button').find(b => b.text().startsWith(label)).trigger('click')

beforeEach(async () => {
  RecipeRepository.getAll.mockResolvedValue([
    { id: '1', name: 'Porter', style: 'Porter', target_abv: 6, target_og: 1.061 },
    { id: '2', name: 'Table', style: '', target_abv: null },
    { id: '3', name: 'Juicy', style: 'IPA', target_abv: 10.2 },
    { id: '4', name: 'Crisp', beer_style: 'ipa', target_abv: 4.5 }
  ])
  wrapper = mount(RecipeList, { global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
})

describe('recipe list columns', () => {
  it('shows style and ABV without the gravity targets', () => {
    expect(wrapper.text()).toContain('6.00%')
    expect(wrapper.text()).not.toContain('OG')
  })

  it('sorts by ABV as a number, with recipes without one last in both directions', async () => {
    await sortBy('ABV')
    expect(names()).toEqual(['Crisp', 'Porter', 'Juicy', 'Table'])
    await sortBy('ABV')
    expect(names()).toEqual(['Juicy', 'Porter', 'Crisp', 'Table'])
  })

  it('sorts by style', async () => {
    await sortBy('Style')
    expect(names()).toEqual(['Crisp', 'Juicy', 'Porter', 'Table'])
  })

  it('filters by style whatever its capitalisation', async () => {
    const filter = wrapper.find('select')
    expect(filter.findAll('option').map(o => o.text())).toEqual(['All styles', 'IPA', 'Porter'])
    await filter.setValue('IPA')
    expect(names()).toEqual(['Crisp', 'Juicy'])
  })

  it('nests versions under one row and opens them on click or search', async () => {
    RecipeRepository.getAll.mockResolvedValue([
      { id: 'a', name: 'Juicy', target_abv: 6, created_at: '2026-01-01' },
      { id: 'b', name: 'Juicy', family_id: 'a', version_name: 'v0.2', target_abv: 7, created_at: '2026-02-01' }
    ])
    wrapper = mount(RecipeList, { global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
    await flushPromises()
    expect(names()).toHaveLength(1)
    expect(wrapper.text()).toContain('2 versions')
    expect(wrapper.text()).toContain('7.00%')
    await wrapper.find('tbody button').trigger('click')
    expect(names().slice(1)).toEqual(['v0.2', 'Original'])
    await wrapper.findAll('tbody button').find(b => b.text() === 'Delete').trigger('click')
    expect(wrapper.find('[role=dialog]').text()).toContain('Delete "Juicy · v0.2"? Other versions are kept.')
    await wrapper.find('tbody button').trigger('click')
    await wrapper.find('input').setValue('v0.2')
    expect(names()).toEqual(['Juicy · v0.2'])
  })
})
