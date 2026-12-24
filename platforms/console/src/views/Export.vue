<template>
  <div class="desktop-container grid gap-5 md:grid-cols-2">
    <div class="card p-6">
      <h3 class="text-lg font-bold text-neutral-900 dark:text-neutral-100 heading-refined mb-1">Stock on hand</h3>
      <p class="text-sm text-neutral-500 dark:text-neutral-400 mb-5">Current quantity of each item at each location.</p>
      <button type="button" class="btn btn-primary text-sm" @click="exportStock">Download CSV</button>
    </div>
    <div class="card p-6">
      <h3 class="text-lg font-bold text-neutral-900 dark:text-neutral-100 heading-refined mb-1">Ledger</h3>
      <p class="text-sm text-neutral-500 dark:text-neutral-400 mb-4">Every stock movement between two dates.</p>
      <div class="grid grid-cols-2 gap-3 mb-5">
        <label class="text-sm text-neutral-700 dark:text-neutral-300">From
          <input v-model="from" type="date" class="input mt-1" :max="to" />
        </label>
        <label class="text-sm text-neutral-700 dark:text-neutral-300">To
          <input v-model="to" type="date" class="input mt-1" :min="from" />
        </label>
      </div>
      <button type="button" class="btn btn-primary text-sm" :disabled="!from || !to" @click="exportLedger">Download CSV</button>
    </div>
    <p v-if="message" class="text-sm text-neutral-600 dark:text-neutral-400 md:col-span-2" role="status">{{ message }}</p>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import dayjs from 'dayjs'
import { db } from '../db'
import { LedgerRepository } from '../repositories/LedgerRepository'
import { toCsv, downloadCsv } from '../utils/csvExport'

const from = ref(dayjs().subtract(30, 'day').format('YYYY-MM-DD'))
const to = ref(dayjs().format('YYYY-MM-DD'))
const message = ref('')

/** Includes deleted records, because old movements still refer to them. */
const byId = async (table) => new Map((await table.toArray()).map(row => [row.id, row]))

const save = (rows, name) => {
  message.value = rows.length ? '' : 'Nothing to export.'
  if (rows.length) downloadCsv(toCsv(rows), name)
}

async function exportStock() {
  const [stock, items, locations] = await Promise.all([LedgerRepository.getAllOnhand(), byId(db.items), byId(db.locations)])
  save(stock
    .map(row => ({ row, item: items.get(row.item_id), location: locations.get(row.location_id) }))
    .filter(({ row, item, location }) => row.quantity !== 0 && item && !item.deleted_at && location && !location.deleted_at)
    .map(({ row, item, location }) => ({
      Item: item.name, Category: item.category, Unit: item.unit, Location: location.name, Quantity: row.quantity
    })), `stock_${dayjs().format('YYYY-MM-DD')}.csv`)
}

async function exportLedger() {
  const [entries, items, locations, batches] = await Promise.all([
    LedgerRepository.getEntries({
      startDate: dayjs(from.value).startOf('day').toISOString(),
      endDate: dayjs(to.value).endOf('day').toISOString()
    }), byId(db.items), byId(db.locations), byId(db.batches)
  ])
  save(entries.map(e => ({
    Date: e.created_at,
    Type: e.type,
    Item: e.item_name || items.get(e.item_id)?.name || e.item_id,
    Location: e.location_name || locations.get(e.location_id)?.name || e.location_id,
    Quantity: e.quantity,
    Unit: items.get(e.item_id)?.unit || '',
    Batch: e.batch_name || batches.get(e.batch_id)?.name || '',
    Note: e.note || ''
  })), `ledger_${from.value}_to_${to.value}.csv`)
}
</script>
