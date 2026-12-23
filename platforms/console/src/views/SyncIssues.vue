<template>
  <div class="desktop-container">
    <p class="mb-6 text-sm text-neutral-600 dark:text-neutral-400">
      The server did not accept these changes. Your version is kept here until you decide.
    </p>

    <div v-if="issues.length === 0" class="card p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
      Nothing needs attention.
    </div>

    <ul v-else class="space-y-4">
      <li v-for="issue in issues" :key="issue.key" class="card p-5">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="font-semibold text-neutral-900 dark:text-neutral-100 break-words">{{ describe(issue) }}</div>
            <div class="text-sm text-neutral-600 dark:text-neutral-400">{{ issue.reason }}</div>
            <div class="text-xs text-neutral-500 dark:text-neutral-400">{{ formatTime(issue.created_at) }}</div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="act(() => SyncRepository.discardIssue(issue.key))">
              {{ issue.server ? "Keep server's version" : 'Discard my change' }}
            </button>
            <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="act(() => SyncRepository.retryIssue(issue.key))">
              {{ issue.status === 'conflict' ? 'Use my version' : 'Try again' }}
            </button>
          </div>
        </div>

        <div v-if="issue.changes.length" class="mt-4 overflow-x-auto">
          <table class="data-table w-full text-sm">
            <thead><tr><th>Field</th><th>Mine</th><th>Server</th></tr></thead>
            <tbody>
              <tr v-for="change in issue.changes" :key="change.field">
                <td>{{ change.field }}</td>
                <td class="break-words">{{ change.mine }}</td>
                <td class="break-words">{{ change.server }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import dayjs from 'dayjs'
import { SyncRepository } from '../repositories/SyncRepository'
import { SyncService } from '../services/SyncService'
import { useSync } from '../composables/useSync'

const issues = ref([])
const busy = ref(false)
const { syncTrigger } = useSync()

const INTERNAL_FIELDS = new Set(['id', 'org_id', 'version', 'base_version', 'sync_status', 'updated_at', 'server_updated_at', 'last_device_id', 'client_request_id'])

const label = (name) => {
  const words = name.replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}
const show = (value) => {
  if (value === undefined || value === null || value === '') return '—'
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}
const describe = (issue) => {
  const { record } = issue
  const name = record.name || record.item_name || record.batch_name
  return name ? `${label(issue.table)}: ${name}` : label(issue.table)
}
const formatTime = (iso) => dayjs(iso).format('MMM D, YYYY h:mm A')

const differences = ({ record, server }) => {
  if (!server) return []
  return [...new Set([...Object.keys(record), ...Object.keys(server)])]
    .filter((field) => !INTERNAL_FIELDS.has(field) && show(record[field]) !== show(server[field]))
    .map((field) => ({ field: label(field), mine: show(record[field]), server: show(server[field]) }))
}

const load = async () => {
  issues.value = (await SyncRepository.getIssues()).map((issue) => ({ ...issue, changes: differences(issue) }))
}

const act = async (action) => {
  busy.value = true
  try {
    await action()
    await SyncService.sync()
    await load()
  } finally {
    busy.value = false
  }
}

onMounted(load)
watch(syncTrigger, load)
</script>
