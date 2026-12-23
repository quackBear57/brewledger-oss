import { ref } from 'vue'

const persisted = ref(false)
const usageMb = ref(null)
const installPrompt = ref(null)

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    installPrompt.value = event
  })
  window.addEventListener('appinstalled', () => {
    installPrompt.value = null
    requestPersistence()
  })
}

/** Ask the browser not to clear this app's data when the device runs low on space. */
export async function requestPersistence() {
  if (!navigator.storage?.persist) return
  persisted.value = await navigator.storage.persisted() || await navigator.storage.persist()
}

async function refresh() {
  if (!navigator.storage?.estimate) return
  persisted.value = await navigator.storage.persisted()
  usageMb.value = (await navigator.storage.estimate()).usage / 1024 / 1024
}

async function install() {
  const event = installPrompt.value
  installPrompt.value = null
  await event?.prompt()
}

export function useDeviceStorage() {
  return { persisted, usageMb, installPrompt, refresh, install }
}
