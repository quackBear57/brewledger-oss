<template>
  <div class="bg-white dark:bg-stone-800 rounded-xl p-6 border border-neutral-200 dark:border-stone-700">
    <h3 class="text-xl font-bold text-neutral-900 dark:text-stone-100 mb-2">Menu</h3>
    <p class="text-sm text-neutral-600 dark:text-stone-400 mb-4">Untick the pages you don't use. This changes only your own menu and dashboard, on all your devices. No records are deleted.</p>
    <fieldset :disabled="saving" class="grid gap-3 sm:grid-cols-2">
      <legend class="sr-only">Pages in the menu</legend>
      <label v-for="page in HIDEABLE_PAGES" :key="page.path" class="flex items-center gap-3 text-neutral-900 dark:text-stone-100">
        <input type="checkbox" :checked="!hiddenPages.includes(page.path)" @change="toggle(page.path, $event.target)" />
        {{ page.name }}
      </label>
    </fieldset>
    <p v-if="error" class="text-sm text-danger-600 dark:text-danger-400 mt-3" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { AuthService } from '../services/AuthService'
import { useSession } from '../composables/useSession'
import { HIDEABLE_PAGES } from '../utils/hideablePages'

const { hiddenPages, refreshSession } = useSession()
const saving = ref(false)
const error = ref('')

async function toggle(path, checkbox) {
  saving.value = true
  error.value = ''
  try {
    await AuthService.saveHiddenPages(checkbox.checked ? hiddenPages.value.filter(p => p !== path) : [...hiddenPages.value, path])
    await refreshSession()
  } catch (e) {
    checkbox.checked = !checkbox.checked
    error.value = e.response?.data?.error || 'Could not save. Check your connection and try again.'
  } finally {
    saving.value = false
  }
}
</script>
