import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import BrewDayLog from '../../components/BrewDayLog.vue'
import { db } from '../../db'
import { incrementSyncTrigger } from '../../composables/useSync'

vi.mock('../../services/SyncService', () => ({ SyncService: { sync: vi.fn() } }))
vi.mock('../../services/AuthService', () => ({ AuthService: { getSession: vi.fn().mockResolvedValue({ orgId: 'org' }) } }))

const settle = async () => { await flushPromises(); await new Promise(r => setTimeout(r, 20)); await flushPromises() }
const open = async (props) => {
  const wrapper = mount(BrewDayLog, { props: { batchId: 'b1', ...props } })
  await settle()
  return wrapper
}
const note = async (wrapper, index, text) => {
  await wrapper.findAll('textarea')[index].setValue(text)
  await wrapper.findAll('textarea')[index].trigger('change')
  await settle()
}

beforeEach(async () => { await db.delete(); await db.open() })

describe('BrewDayLog', () => {
  it('saves a note and time per step and shows them again', async () => {
    const steps = ['Mash\nat 66 C', 'Boil']
    const wrapper = await open({ steps, ingredients: [{ item_id: 'h', name: 'Citra', quantity: 50, unit: 'g', addition_time: '10 min' }] })
    expect(wrapper.text()).toContain('Citra · 10 min · 50 g')
    await note(wrapper, 1, 'Hit 65 C')
    await wrapper.findAll('button')[2].trigger('click')
    await settle()

    const logs = await db.batch_step_logs.toArray()
    expect(logs).toHaveLength(2)
    expect(logs.find(l => l.label === 'Boil').logged_at).toBeTruthy()
    expect(logs[0]).toMatchObject({ org_id: 'org', batch_id: 'b1', sync_status: 'pending' })
    const again = await open({ steps })
    expect(again.findAll('textarea')[0].element.value).toBe('Hit 65 C')
    expect(again.findAll('input')[1].element.value).toMatch(/^\d{4}-/)
  })

  it('keeps notes with their step when the recipe changes, and keeps notes of removed steps', async () => {
    const wrapper = await open({ steps: ['Mash', 'Boil'] })
    await note(wrapper, 0, 'mash note')
    await note(wrapper, 1, 'boil note')
    await wrapper.setProps({ steps: ['Boil', 'Chill'] })
    await settle()
    expect(wrapper.findAll('textarea').map(t => t.element.value)).toEqual(['boil note', '', 'mash note'])
    expect(wrapper.text()).toContain('Logged before the recipe changed')
  })

  it('tells repeated steps apart', async () => {
    const wrapper = await open({ steps: ['Stir', 'Stir'] })
    await note(wrapper, 1, 'second')
    expect(wrapper.findAll('textarea').map(t => t.element.value)).toEqual(['', 'second'])
  })

  it('does not overwrite text being typed when a sync finishes', async () => {
    const wrapper = await open({ steps: ['Mash'] })
    const field = wrapper.find('textarea')
    field.element.value = 'half a sent'
    await field.trigger('input')
    incrementSyncTrigger()
    await settle()
    expect(field.element.value).toBe('half a sent')
  })
})
