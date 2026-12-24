import axios from 'axios'
import { API_BASE_URL } from '../config'
import { AuthService } from './AuthService'
import { SyncService } from './SyncService'

async function post(path, body) {
  try {
    const { data } = await axios.post(`${API_BASE_URL}${path}`, body, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
    })
    return data
  } catch (e) {
    throw new Error(e.response?.data?.error || 'Could not reach the server. Switching breweries needs a connection.')
  }
}

/**
 * Open another of the user's breweries. Each has its own data on the device, so anything unsent
 * here stays here and is sent the next time this brewery is open.
 */
export async function switchBrewery(orgId) {
  await SyncService.sync()
  const session = await post('/session/switch', { orgId })
  SyncService.stopSyncLoop()
  await AuthService.setSession(session)
  // A full load, so no screen keeps the previous brewery's records
  window.location.href = '/dashboard'
}

export async function createBrewery(name) {
  const { orgId } = await post('/orgs', { name })
  await switchBrewery(orgId)
}
