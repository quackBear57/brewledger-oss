<template>
  <div class="desktop-container">
    <div v-if="loaded && locations.length === 0" class="card console-empty">
      <i class="ri-map-pin-line console-empty-icon" aria-hidden="true"></i>
      <p class="text-neutral-500 dark:text-neutral-400 font-medium mb-3">Add a location before counting</p>
      <router-link to="/locations/add" class="btn btn-primary text-sm">Add location</router-link>
    </div>
    <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <button
        v-for="loc in locations"
        :key="loc.id"
        type="button"
        class="card p-5 flex items-center justify-between gap-3 text-left"
        @click="open(loc.id)"
      >
        <span class="font-semibold text-neutral-900 dark:text-neutral-100 min-w-0 truncate">{{ loc.name }}</span>
        <span class="text-sm font-medium text-primary-700 dark:text-primary-400 shrink-0">{{ inProgress.has(loc.id) ? 'Resume' : 'Start' }}</span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { LocationRepository } from '../repositories/LocationRepository'
import { VesselRepository } from '../repositories/VesselRepository'
import { CountSessionRepository } from '../repositories/CountSessionRepository'

const router = useRouter()
const locations = ref([])
const inProgress = ref(new Set())
const loaded = ref(false)

onMounted(async () => {
  const [all, vessels] = await Promise.all([LocationRepository.getAll(), VesselRepository.getAll()])
  // Fermenters and brite tanks are tracked by batch volume, not counted
  const tanks = new Set((vessels || []).filter(v => v.location_id && (v.type || '').toUpperCase() !== 'SERVING').map(v => v.location_id))
  locations.value = all.filter(l => !l.deleted_at && !tanks.has(l.id))
  const open = await Promise.all(locations.value.map(l => CountSessionRepository.getOpenSession(l.id)))
  inProgress.value = new Set(open.filter(Boolean).map(s => s.location_id))
  loaded.value = true
})

async function open(locationId) {
  if (!(await CountSessionRepository.getOpenSession(locationId))) {
    await CountSessionRepository.create({ location_id: locationId })
  }
  router.push(`/count/${locationId}`)
}
</script>
