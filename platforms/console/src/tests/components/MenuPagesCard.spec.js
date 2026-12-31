import { expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import axios from 'axios'
import MenuPagesCard from '../../components/MenuPagesCard.vue'
import { AuthService } from '../../services/AuthService'
import { useSession } from '../../composables/useSession'

vi.mock('axios')

it('saves hidden pages, and puts the tick back when saving fails', async () => {
  localStorage.setItem('token', 't')
  const { hiddenPages, refreshSession } = useSession()
  await refreshSession()
  const wrapper = mount(MenuPagesCard)
  const count = wrapper.find('input')
  expect(count.element.checked).toBe(true)

  axios.put.mockResolvedValueOnce({})
  await count.setValue(false)
  await flushPromises()
  expect(axios.put.mock.calls[0][1]).toEqual({ hiddenPages: ['/count'] })
  expect(hiddenPages.value).toEqual(['/count'])

  axios.put.mockRejectedValueOnce(new Error('offline'))
  await count.setValue(true)
  await flushPromises()
  expect(count.element.checked).toBe(false)
  expect(hiddenPages.value).toEqual(['/count'])
  expect(wrapper.find('[role=alert]').exists()).toBe(true)
})

it('is not undone by a sign-in check that started before the save', async () => {
  localStorage.setItem('token', 't')
  let answer
  axios.get.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
  const checking = AuthService.checkAuth()
  axios.put.mockResolvedValueOnce({})
  await AuthService.saveHiddenPages(['/losses'])
  answer({ data: { orgId: 'o', userId: 'u', orgName: 'Brewery', hiddenPages: [] } })
  await checking
  expect((await AuthService.getSession()).hiddenPages).toEqual(['/losses'])

  axios.put.mockResolvedValueOnce({})
  const storing = AuthService.setSession({ token: 't', orgId: 'o', userId: 'u', orgName: 'Brewery', hiddenPages: [] })
  await AuthService.saveHiddenPages(['/export'])
  await storing
  expect((await AuthService.getSession()).hiddenPages).toEqual(['/export'])

  axios.get.mockResolvedValueOnce({ data: { orgId: 'o', userId: 'u', orgName: 'Brewery', hiddenPages: ['/count'] } })
  await AuthService.checkAuth()
  expect((await AuthService.getSession()).hiddenPages).toEqual(['/count'])
})
