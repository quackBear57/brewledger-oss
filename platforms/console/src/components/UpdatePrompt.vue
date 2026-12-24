<template>
  <div v-if="needRefresh" class="update-prompt" role="status">
    <p class="text-sm font-medium text-neutral-900 dark:text-neutral-100">A new version is ready.</p>
    <div class="flex gap-2">
      <button type="button" class="btn btn-secondary text-sm" @click="needRefresh = false">Later</button>
      <button type="button" class="btn btn-primary text-sm" @click="updateServiceWorker()">Reload</button>
    </div>
  </div>
</template>

<script setup>
import { useRegisterSW } from 'virtual:pwa-register/vue'

const HOUR = 60 * 60 * 1000
const { needRefresh, updateServiceWorker } = useRegisterSW({
  onRegisteredSW(_url, registration) {
    // An installed app can stay open for days, so look for updates while it runs
    if (registration) setInterval(() => { if (navigator.onLine) registration.update().catch(() => {}) }, HOUR)
  },
  onRegisterError: (error) => console.warn('Offline support is unavailable', error)
})
</script>

<style scoped>
.update-prompt {
  position: fixed;
  right: 1rem;
  bottom: calc(1rem + var(--bottom-nav-height, 0px));
  z-index: 45;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.25rem;
  max-width: calc(100vw - 2rem);
  padding: 0.875rem 1rem;
  background: var(--bg-elevated);
  border: 1px solid var(--border-medium);
  border-radius: 0.75rem;
  box-shadow: var(--shadow-lg);
}
</style>
