<template>
  <div class="desktop-container max-w-3xl">
    <div v-if="closed" class="card console-empty">
      <i class="ri-checkbox-circle-line console-empty-icon" aria-hidden="true"></i>
      <p class="font-semibold text-neutral-900 dark:text-neutral-100 mb-1">Count saved</p>
      <p class="text-sm text-neutral-500 dark:text-neutral-400 mb-5">
        {{ adjusted ? `${adjusted} item${adjusted === 1 ? '' : 's'} adjusted at ${locationName}` : `Stock at ${locationName} matched` }}
      </p>
      <div class="flex flex-wrap justify-center gap-2">
        <button v-if="adjusted" type="button" class="btn btn-secondary text-sm" :disabled="busy" @click="undo">Undo adjustments</button>
        <router-link to="/count" class="btn btn-primary text-sm">Count another location</router-link>
      </div>
    </div>

    <template v-else-if="session">
      <div class="card p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 class="text-lg font-bold text-neutral-900 dark:text-neutral-100 heading-refined">{{ locationName }}</h3>
        <div class="flex gap-2">
          <template v-if="variances">
            <button type="button" class="btn btn-secondary text-sm" @click="variances = null">Back</button>
            <button type="button" class="btn btn-primary text-sm" :disabled="busy" @click="finish">Save count</button>
          </template>
          <template v-else>
            <button type="button" class="btn btn-secondary text-sm" @click="cancel">Cancel count</button>
            <button type="button" class="btn btn-primary text-sm" :disabled="countedRows.length === 0" @click="variances = findVariances(countedRows)">Review</button>
          </template>
        </div>
      </div>

      <div v-if="error" class="console-error-banner mb-4" role="alert">{{ error }}</div>

      <template v-if="variances">
        <p class="text-sm text-neutral-600 dark:text-neutral-400 mb-3">
          {{ variances.length ? 'These differ from the ledger. Saving adjusts stock to your count.' : `All ${countedRows.length} counted items match the ledger.` }}
        </p>
        <div v-for="v in variances" :key="v.item.id" class="card p-4 mb-3">
          <div class="flex items-baseline justify-between gap-3 mb-3">
            <div class="min-w-0">
              <p class="font-semibold text-neutral-900 dark:text-neutral-100 truncate">{{ v.item.name }}</p>
              <p class="text-sm text-neutral-500 dark:text-neutral-400">Expected {{ v.expected }}, counted {{ v.counted }}</p>
            </div>
            <span class="font-bold shrink-0" :class="v.diff > 0 ? 'text-success-600 dark:text-success-400' : 'text-danger-600 dark:text-danger-400'">
              {{ v.diff > 0 ? '+' : '' }}{{ v.diff }} {{ v.item.unit }}
            </span>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="text-sm text-neutral-700 dark:text-neutral-300">Reason
              <select v-model="v.reason" class="input mt-1">
                <option v-for="r in REASONS" :key="r">{{ r }}</option>
              </select>
            </label>
            <label v-if="v.diff < 0" class="text-sm text-neutral-700 dark:text-neutral-300">Loss type (for TTB)
              <select v-model="v.loss_type" class="input mt-1">
                <option :value="null">Not classified</option>
                <option value="theft">Theft</option>
                <option value="spoilage">Spoilage</option>
                <option value="breakage">Breakage</option>
                <option value="other">Other</option>
              </select>
            </label>
          </div>
        </div>
      </template>

      <template v-else>
        <div class="card divide-y divide-neutral-200 dark:divide-stone-700 mb-4">
          <p v-if="rows.length === 0" class="p-5 text-sm text-neutral-500 dark:text-neutral-400">Nothing has been stocked here yet. Add the items you find.</p>
          <label v-for="row in rows" :key="row.id" class="flex items-center justify-between gap-4 p-4">
            <span class="min-w-0">
              <span class="block font-medium text-neutral-900 dark:text-neutral-100 truncate">{{ row.name }}</span>
              <span class="block text-sm text-neutral-500 dark:text-neutral-400">Expected {{ row.currentOnhand }} {{ row.unit }}</span>
            </span>
            <input v-model.number="row.counted" type="number" inputmode="decimal" min="0" step="any" class="input count-input shrink-0" placeholder="Count" />
          </label>
        </div>
        <label class="block text-sm text-neutral-700 dark:text-neutral-300">Add another item
          <select class="input mt-1" :value="''" @change="add($event.target.value); $event.target.value = ''">
            <option value="">Select item...</option>
            <option v-for="item in otherItems" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </label>
      </template>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, inject } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { LocationRepository } from '../repositories/LocationRepository'
import { ItemRepository } from '../repositories/ItemRepository'
import { LedgerRepository } from '../repositories/LedgerRepository'
import { CountSessionRepository } from '../repositories/CountSessionRepository'
import { SyncService } from '../services/SyncService'
import { findVariances, closeCount, undoCount } from '../services/CountService'

const REASONS = ['Unknown', 'Damaged', 'Expired', 'Theft', 'Found', 'Data entry error']

const router = useRouter()
const locationId = useRoute().params.locationId
const { confirm } = inject('modal')

const locationName = ref('')
const session = ref(null)
const items = ref([])
const rows = ref([])
const variances = ref(null)
const closed = ref(false)
const adjusted = ref(0)
const busy = ref(false)
const error = ref('')

const countedRows = computed(() => rows.value.filter(r => typeof r.counted === 'number' && r.counted >= 0))
const otherItems = computed(() => items.value.filter(i => !rows.value.some(r => r.id === i.id)))

onMounted(async () => {
  const [location, open, allItems, entries] = await Promise.all([
    LocationRepository.getById(locationId),
    CountSessionRepository.getOpenSession(locationId),
    ItemRepository.getTracked(),
    LedgerRepository.getEntries({ location_id: locationId })
  ])
  if (!open) return router.replace('/count')
  locationName.value = location?.name || ''
  items.value = [...allItems].sort((a, b) => a.name.localeCompare(b.name))
  const used = new Set(entries.map(e => e.item_id))
  for (const item of items.value) {
    if (used.has(item.id) || item.default_location_id === locationId) await add(item.id)
  }
  session.value = open
})

async function add(itemId) {
  const item = items.value.find(i => i.id === itemId)
  if (!item) return
  rows.value.push({ ...item, currentOnhand: await LedgerRepository.getOnhand(itemId, locationId), counted: null })
}

async function run(action) {
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}

const finish = () => run(async () => {
  await closeCount(session.value, countedRows.value, variances.value)
  adjusted.value = variances.value.length
  closed.value = true
  SyncService.sync()
})

const undo = () => confirm('Undo adjustments', 'Put stock back to what it was before this count?', () => run(async () => {
  await undoCount(session.value.id)
  SyncService.sync()
  router.push('/count')
}), 'danger', 'Undo')

const cancel = () => confirm('Cancel count', 'Your entries are discarded and stock stays as it is.', async () => {
  await CountSessionRepository.delete(session.value.id)
  SyncService.sync()
  router.push('/count')
}, 'danger', 'Discard count')
</script>

<style scoped>
.count-input { width: 7rem; font-size: 1rem; text-align: right; }
</style>
