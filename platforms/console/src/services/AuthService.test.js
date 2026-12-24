import { describe, it, expect, beforeEach, vi } from 'vitest'
import axios from 'axios'
import { AuthService } from './AuthService'

vi.mock('axios')

describe('checking a sign-in', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    localStorage.setItem('token', 't')
    localStorage.setItem('orgId', 'org')
    localStorage.setItem('userId', 'user')
  })

  it.each([
    ['offline', {}],
    ['the server has a problem', { response: { status: 500 } }],
  ])('stays signed in when %s', async (_name, error) => {
    axios.get.mockRejectedValue(error)
    await AuthService.checkAuth()
    expect(localStorage.getItem('token')).toBe('t')
  })

  it('ends when the server refuses the token', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}) // jsdom cannot navigate
    axios.get.mockRejectedValue({ response: { status: 401 } })
    await AuthService.checkAuth()
    expect(localStorage.getItem('token')).toBeNull()
  })

  it('does not end a newer sign-in because of an old token', async () => {
    await AuthService.endSession('older')
    expect(localStorage.getItem('token')).toBe('t')
  })

  it('picks up a changed role', async () => {
    axios.get.mockResolvedValue({ data: { orgId: 'org', userId: 'user', orgName: 'Brewery', role: 'admin' } })
    await AuthService.checkAuth()
    expect(localStorage.getItem('userRole')).toBe('admin')
    expect(localStorage.getItem('token')).toBe('t')
  })
})
