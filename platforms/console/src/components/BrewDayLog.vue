<template>
  <div class="space-y-6">
    <section v-for="section in sections" :key="section.title">
      <h3 class="font-semibold text-neutral-800 dark:text-neutral-200 mb-2">{{ section.title }}</h3>
      <component :is="section.numbered ? 'ol' : 'ul'" class="divide-y divide-neutral-200 dark:divide-neutral-700">
        <li v-for="(row, index) in section.rows" :key="row.id" class="grid gap-3 py-3 lg:grid-cols-2">
          <div class="flex gap-2 min-w-0 text-sm text-neutral-700 dark:text-neutral-300">
            <span v-if="section.numbered" class="font-semibold text-neutral-500 dark:text-neutral-400">{{ index + 1 }}.</span>
            <span class="min-w-0 whitespace-pre-wrap break-words">{{ row.label }}</span>
          </div>
          <div class="space-y-2">
            <div class="flex flex-wrap gap-2">
              <input
                v-model="drafts[row.id].time"
                type="datetime-local"
                class="input !w-56 max-w-full"
                :aria-label="`Time: ${row.label}`"
                @input="edited.add(row.id)"
                @change="save(row)"
              />
              <button type="button" class="btn btn-secondary btn-sm" :aria-label="`Set time to now: ${row.label}`" @click="logNow(row)">Now</button>
            </div>
            <textarea
              v-model="drafts[row.id].notes"
              rows="1"
              class="input"
              placeholder="Notes"
              :aria-label="`Notes: ${row.label}`"
              @input="edited.add(row.id)"
              @change="save(row)"
            ></textarea>
          </div>
        </li>
      </component>
    </section>
    <p v-if="error" class="text-sm text-danger-600 dark:text-danger-400" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { BatchStepLogRepository } from '../repositories/BatchStepLogRepository'
import { SyncService } from '../services/SyncService'
import { useSync } from '../composables/useSync'

const props = defineProps({
  batchId: { type: String, required: true },
  /** [{ item_id, name, quantity, unit, addition_time }] */
  ingredients: { type: Array, default: () => [] },
  steps: { type: Array, default: () => [] }
})

const { syncTrigger } = useSync()
const logs = ref([])
const drafts = reactive({})
/** Rows being typed in; a sync must not overwrite them. */
const edited = new Set()
const error = ref('')

/** Rows are identified by their text, so reordering a recipe keeps each note with its step. */
function toRows(entries) {
  const seen = new Map()
  return entries.map(({ key, label }) => {
    const nth = (seen.get(key) || 0) + 1
    seen.set(key, nth)
    return { id: BatchStepLogRepository.idFor(props.batchId, `${key}#${nth}`), label }
  })
}

const additionRows = computed(() => toRows(props.ingredients.map(i => ({
  key: `addition:${i.item_id}:${i.addition_time || ''}`,
  label: `${i.name}${i.addition_time ? ` · ${i.addition_time}` : ''} · ${i.quantity} ${i.unit || ''}`.trim()
}))))
const stepRows = computed(() => toRows(props.steps.map(step => ({ key: `step:${step}`, label: step }))))

const sections = computed(() => {
  const current = new Set([...additionRows.value, ...stepRows.value].map(row => row.id))
  const earlier = logs.value.filter(log => !current.has(log.id) && (log.notes || log.logged_at))
  return [
    { title: 'Addition schedule', rows: additionRows.value },
    { title: 'Brewing steps', rows: stepRows.value, numbered: true },
    { title: 'Logged before the recipe changed', rows: earlier.map(({ id, label }) => ({ id, label })) }
  ].map(section => ({ ...section, rows: section.rows.filter(row => drafts[row.id]) })).filter(section => section.rows.length)
})

async function load() {
  const saved = await BatchStepLogRepository.getByBatchId(props.batchId)
  const byId = new Map(saved.map(log => [log.id, log]))
  for (const id of new Set([...additionRows.value, ...stepRows.value, ...saved].map(row => row.id))) {
    if (edited.has(id)) continue
    const log = byId.get(id)
    drafts[id] = { notes: log?.notes || '', time: log?.logged_at ? dayjs(log.logged_at).format('YYYY-MM-DDTHH:mm') : '' }
  }
  logs.value = saved
}

watch([() => props.batchId, additionRows, stepRows, syncTrigger], load, { immediate: true })

async function save(row) {
  const { notes, time } = drafts[row.id]
  edited.delete(row.id)
  error.value = ''
  try {
    await BatchStepLogRepository.save({
      id: row.id,
      batchId: props.batchId,
      label: row.label,
      notes,
      loggedAt: time ? dayjs(time).toISOString() : null
    })
    SyncService.sync()
  } catch (e) {
    edited.add(row.id)
    error.value = `Could not save: ${e.message}`
  }
}

function logNow(row) {
  drafts[row.id].time = dayjs().format('YYYY-MM-DDTHH:mm')
  save(row)
}
</script>
