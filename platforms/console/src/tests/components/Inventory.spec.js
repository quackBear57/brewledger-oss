import { expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import Inventory from '../../views/Inventory.vue'

vi.mock('../../repositories/ItemRepository', () => ({ ItemRepository: { getAll: vi.fn().mockResolvedValue([
  { id: 'malt-0001', name: 'Malt', category: 'Malt / Grain', unit: 'kg' }, { id: 'hops-0001', name: 'Hops', category: 'Hops', unit: 'g' }
]) } }))
vi.mock('../../repositories/LocationRepository', () => ({ LocationRepository: { getAll: vi.fn().mockResolvedValue([{ id: 'l', name: 'Cold store' }]) } }))
vi.mock('../../repositories/LedgerRepository', () => ({ LedgerRepository: { getAllOnhand: vi.fn().mockResolvedValue([{ item_id: 'malt-0001', location_id: 'l', quantity: 5 }]) } }))
vi.mock('../../repositories/ParLevelRepository', () => ({ ParLevelRepository: { getAll: vi.fn().mockResolvedValue([]) } }))

it('starts with the item name and opens a row from anywhere in it, or from its arrow', async () => {
  const wrapper = mount(Inventory, { global: { stubs: { RouterLink: true } } })
  await flushPromises()
  const headings = wrapper.findAll('thead th').map(th => th.text())
  expect(headings[0]).toBe('Item Name')
  expect(headings).not.toContain('ID')
  expect(headings).not.toContain('Type')

  const row = (name) => wrapper.findAll('tbody tr').find(tr => tr.text().includes(name))
  const open = () => wrapper.text().includes('Cold store')
  await row('Malt').findAll('td')[4].trigger('click')
  expect(open()).toBe(true)
  await row('Malt').find('button').trigger('click')
  expect(open()).toBe(false)

  await row('Hops').trigger('click')
  expect(wrapper.text()).not.toContain('By location')
})
