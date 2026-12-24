<template>
  <div class="desktop-container">
    <div class="card overflow-hidden">
      <div class="card-header flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="text-lg font-bold text-neutral-900 dark:text-neutral-100 heading-refined mb-1">Below par</h3>
          <p class="text-xs text-neutral-500 dark:text-neutral-400">Stock under the minimum you set</p>
        </div>
        <div class="flex gap-2">
          <router-link to="/par-levels" class="btn btn-secondary text-sm">Set par levels</router-link>
          <button type="button" class="btn btn-primary text-sm" :disabled="rows.length === 0" @click="exportCsv">Export CSV</button>
        </div>
      </div>

      <div v-if="loading" class="console-empty text-sm text-neutral-500 dark:text-neutral-400">Loading...</div>
      <div v-else-if="rows.length === 0" class="console-empty">
        <i class="ri-checkbox-circle-line console-empty-icon" aria-hidden="true"></i>
        <p class="text-neutral-500 dark:text-neutral-400 font-medium">Nothing is below par</p>
      </div>
      <ul v-else class="divide-y divide-neutral-200 dark:divide-stone-700">
        <li v-for="row in rows" :key="row.key" class="flex items-center justify-between gap-4 px-4 sm:px-6 py-4">
          <div class="min-w-0">
            <p class="font-semibold text-neutral-900 dark:text-neutral-100 truncate">{{ row.name }}</p>
            <p class="text-sm text-neutral-500 dark:text-neutral-400">{{ row.scope }} · {{ row.onHand }} of {{ row.par }} {{ row.unit }}</p>
          </div>
          <div class="text-right shrink-0">
            <p class="text-xs text-neutral-500 dark:text-neutral-400">To order</p>
            <p class="font-bold text-danger-600 dark:text-danger-400">{{ row.toOrder }} {{ row.unit }}</p>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import { getItemsBelowPar } from '../services/StockLevelService'
import { useSync } from '../composables/useSync'
import { toCsv, downloadCsv } from '../utils/csvExport'

const rows = ref([])
const loading = ref(true)
const { syncTrigger } = useSync()

const load = async () => {
  rows.value = await getItemsBelowPar()
  loading.value = false
}
onMounted(load)
watch(syncTrigger, load)

const exportCsv = () => downloadCsv(toCsv(rows.value.map(r => ({
  Item: r.name, Location: r.scope, 'On hand': r.onHand, 'Par level': r.par, 'To order': r.toOrder, Unit: r.unit
}))), `reorder_${new Date().toISOString().slice(0, 10)}.csv`)
</script>
