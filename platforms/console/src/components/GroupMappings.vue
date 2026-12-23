<template>
  <div class="bg-white dark:bg-stone-800 rounded-xl p-6 border border-neutral-200 dark:border-stone-700">
    <h3 class="text-xl font-bold text-neutral-900 dark:text-stone-100 mb-2">{{ ssoName }} groups</h3>
    <p class="text-sm text-neutral-600 dark:text-stone-400 mb-4">
      People in these groups get access to this brewery when they sign in with {{ ssoName }}. People you add yourself keep their access either way.
    </p>
    <p v-if="error" class="text-sm text-danger-600 dark:text-danger-400 mb-3" role="alert">{{ error }}</p>
    <ul v-if="mappings.length" class="divide-y divide-neutral-200 dark:divide-stone-700 mb-5">
      <li v-for="m in mappings" :key="m.group" class="flex items-center justify-between gap-3 py-2">
        <span class="font-medium text-neutral-900 dark:text-stone-100 min-w-0 truncate">{{ m.group }}</span>
        <span class="flex items-center gap-3 shrink-0">
          <select class="input !w-28 !py-1.5" :aria-label="`Role for ${m.group}`" :value="m.role" :disabled="busy" @change="changeRole(m, $event.target)">
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
          <button type="button" class="text-sm font-medium text-danger-700 dark:text-danger-300 hover:underline" :disabled="busy" @click="save('delete', m)">Remove</button>
        </span>
      </li>
    </ul>
    <form class="flex flex-wrap gap-2" @submit.prevent="add">
      <input v-model.trim="group" type="text" class="input !w-64" placeholder="Group name, exactly as in the provider" aria-label="Group name" required />
      <select v-model="role" class="input !w-28" aria-label="Role">
        <option value="user">User</option>
        <option value="admin">Admin</option>
      </select>
      <button type="submit" class="btn btn-secondary text-sm" :disabled="busy">Add group</button>
    </form>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import axios from 'axios'
import { API_BASE_URL } from '../config'

defineProps({ ssoName: { type: String, required: true } })
const emit = defineEmits(['changed'])

const URL = `${API_BASE_URL}/group-mappings`
const mappings = ref([])
const group = ref('')
const role = ref('user')
const busy = ref(false)
const error = ref('')

async function save(action, mapping) {
  busy.value = true
  error.value = ''
  const options = { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
  try {
    const { data } = action === 'load' ? await axios.get(URL, options)
      : action === 'delete' ? await axios.delete(`${URL}/${encodeURIComponent(mapping.group)}`, options)
        : await axios.put(URL, mapping, options)
    mappings.value = data.mappings
    if (action !== 'load') emit('changed')
    return true
  } catch (e) {
    error.value = e.response?.data?.error || 'Could not reach the server.'
    return false
  } finally {
    busy.value = false
  }
}

onMounted(() => save('load'))

async function add() {
  if (await save('put', { group: group.value, role: role.value })) group.value = ''
}

async function changeRole(mapping, select) {
  if (!(await save('put', { group: mapping.group, role: select.value }))) select.value = mapping.role
}
</script>
