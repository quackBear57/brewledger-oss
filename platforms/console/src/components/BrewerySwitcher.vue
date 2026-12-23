<template>
  <div v-if="breweries.length > 1" class="px-2 pb-2">
    <label class="console-sidebar-group-title !px-0 block" for="brewery-switcher">Brewery</label>
    <select id="brewery-switcher" class="input !py-2" :value="session.orgId" :disabled="switching" @change="change">
      <option v-for="b in breweries" :key="b.id" :value="b.id">{{ b.name }}</option>
    </select>
    <p v-if="error" class="text-xs text-danger-600 dark:text-danger-400 mt-1" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useSession } from '../composables/useSession'
import { switchBrewery } from '../services/BreweryService'

const { session } = useSession()
const breweries = computed(() => session.value?.breweries || [])
const switching = ref(false)
const error = ref('')

async function change(event) {
  const select = event.target
  switching.value = true
  error.value = ''
  try {
    await switchBrewery(select.value)
  } catch (e) {
    error.value = e.message
    select.value = session.value.orgId
    switching.value = false
  }
}
</script>
