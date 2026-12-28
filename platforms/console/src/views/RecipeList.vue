<template>
  <div class="desktop-container">
    <div class="console-page-header">
      <div></div>
      <router-link to="/recipes/add" class="btn btn-primary inline-flex items-center gap-2 shrink-0">
        + New Recipe
      </router-link>
    </div>

    <div v-if="loading" class="card p-12 text-center">
      <p class="text-neutral-500 dark:text-neutral-400">Loading...</p>
    </div>

    <div v-else-if="recipes.length === 0" class="card console-empty">
      <p class="text-neutral-500 dark:text-neutral-400 mb-4">No recipes yet.</p>
      <router-link to="/recipes/add" class="btn btn-primary">Create first recipe</router-link>
    </div>

    <div v-else class="card overflow-hidden">
      <div class="card-header flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-bold text-neutral-900 dark:text-neutral-100 heading-refined">Recipes</h2>
        <div class="flex flex-wrap gap-2">
          <input
            v-model="search"
            type="text"
            placeholder="Search recipes..."
            aria-label="Search recipes"
            class="input !w-64 max-w-full"
          />
          <select v-if="styles.length" v-model="styleFilter" class="input !w-48 max-w-full" aria-label="Filter by style">
            <option value="">All styles</option>
            <option v-for="style in styles" :key="style" :value="style">{{ style }}</option>
          </select>
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="data-table w-full">
          <thead>
            <tr>
              <th :aria-sort="ariaSort('name')"><button type="button" class="inline-flex items-center gap-1" @click="setSort('name')">Name<span aria-hidden="true">{{ sortIcon('name') }}</span></button></th>
              <th :aria-sort="ariaSort('style')"><button type="button" class="inline-flex items-center gap-1" @click="setSort('style')">Style<span aria-hidden="true">{{ sortIcon('style') }}</span></button></th>
              <th :aria-sort="ariaSort('abv')"><button type="button" class="inline-flex items-center gap-1" @click="setSort('abv')">ABV<span aria-hidden="true">{{ sortIcon('abv') }}</span></button></th>
              <th>Description</th>
              <th>Base volume</th>
              <th>Ingredients</th>
              <th class="w-32 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="group in groups" :key="group.id">
              <tr v-if="group.versions.length > 1" class="border-b border-neutral-200 dark:border-neutral-700">
                <td class="font-semibold text-neutral-900 dark:text-neutral-100">
                  <button type="button" class="inline-flex items-center gap-2 text-left" :aria-expanded="group.open" @click="toggle(group.id)">
                    <span aria-hidden="true">{{ group.open ? '▾' : '▸' }}</span>
                    {{ group.latest.name }}
                  </button>
                </td>
                <td class="text-neutral-600 dark:text-neutral-400">{{ styleOf(group.latest) || '—' }}</td>
                <td class="font-mono text-neutral-600 dark:text-neutral-400">{{ formatAbv(group.latest.target_abv) }}</td>
                <td colspan="4" class="text-neutral-600 dark:text-neutral-400">{{ group.versions.length }} versions, latest: {{ group.latest.version_name || 'Original' }}</td>
              </tr>
              <tr v-for="{ recipe: r, nested } in group.rows" :key="r.id" class="border-b border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                <td class="font-semibold text-neutral-900 dark:text-neutral-100" :class="{ '!pl-12': nested }">{{ nested ? r.version_name || 'Original' : recipeLabel(r) }}</td>
                <td class="text-neutral-600 dark:text-neutral-400">{{ styleOf(r) || '—' }}</td>
                <td class="font-mono text-neutral-600 dark:text-neutral-400">{{ formatAbv(r.target_abv) }}</td>
                <td class="text-neutral-600 dark:text-neutral-400 max-w-[8rem] truncate" :title="r.description">{{ r.description || '—' }}</td>
                <td class="text-neutral-600 dark:text-neutral-400">
                  <div v-if="r.base_volume != null && r.base_volume !== ''">Batch: {{ r.base_volume }} {{ r.base_volume_unit || '' }}</div>
                  <div v-else>Batch: —</div>
                  <div v-if="r.pre_boil_volume != null && r.pre_boil_volume !== ''" class="text-xs">Pre-boil: {{ r.pre_boil_volume }} {{ r.base_volume_unit || '' }}</div>
                </td>
                <td class="text-neutral-600 dark:text-neutral-400">{{ r.itemCount }} item(s)</td>
                <td class="text-right whitespace-nowrap">
                  <router-link :to="`/recipes/${r.id}/edit`" class="text-sm font-medium text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 mr-3">Edit</router-link>
                  <router-link :to="{ path: '/recipes/add', query: { from: r.id } }" class="text-sm font-medium text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 mr-3">New version</router-link>
                  <button type="button" @click="confirmDelete(r)" class="text-sm font-medium text-danger-600 dark:text-danger-400 hover:text-danger-700 dark:hover:text-danger-300">Delete</button>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Delete confirmation -->
    <div v-if="showDeleteModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-recipe-title">
      <div class="bg-white dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700 p-6 w-full max-w-sm shadow-xl">
        <h3 id="delete-recipe-title" class="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-2">Delete recipe</h3>
        <p class="text-sm text-neutral-600 dark:text-neutral-400 mb-4">Delete "{{ recipeToDelete && recipeLabel(recipeToDelete) }}"? {{ deletingOneVersion ? 'Other versions are kept. ' : '' }}This cannot be undone.</p>
        <div class="flex gap-3 justify-end">
          <button type="button" @click="showDeleteModal = false" class="btn btn-secondary">Cancel</button>
          <button type="button" @click="deleteRecipe" class="px-4 py-2 bg-danger-600 text-white rounded-lg font-semibold hover:bg-danger-700">Delete</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { formatAbv } from '../utils/abv'
import { getIngredientTotals } from '../utils/ingredientTotals'
import { ref, computed, onMounted, watch } from 'vue'
import { RecipeRepository } from '../repositories/RecipeRepository'
import { SyncService } from '../services/SyncService'
import { useSync } from '../composables/useSync'
import { familyOf, groupVersions, recipeLabel } from '../utils/recipeVersions'

const recipes = ref([])
const loading = ref(true)
const search = ref('')
const styleFilter = ref('')
const sort = ref({ key: 'name', direction: 1 })
const showDeleteModal = ref(false)
const recipeToDelete = ref(null)
const { syncTrigger } = useSync()

const styleOf = (r) => (r.style || r.beer_style || '').trim()

// One entry per style however it was capitalised
const styles = computed(() => {
  const byKey = new Map()
  for (const style of recipes.value.map(styleOf)) {
    if (style && !byKey.has(style.toLowerCase())) byKey.set(style.toLowerCase(), style)
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b))
})

const filteredRecipes = computed(() => {
  const wanted = styleFilter.value.toLowerCase()
  const inStyle = wanted ? recipes.value.filter(r => styleOf(r).toLowerCase() === wanted) : recipes.value
  if (!search.value.trim()) return inStyle
  const term = search.value.trim().toLowerCase()
  return inStyle.filter(r =>
    (r.name && recipeLabel(r).toLowerCase().includes(term)) ||
    (r.description && r.description.toLowerCase().includes(term)) ||
    ((r.style || r.beer_style) && (r.style || r.beer_style).toLowerCase().includes(term))
  )
})

const byName = (a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true })

/** Recipes without a style or ABV stay at the end in either direction. */
function compareRecipes(a, b) {
  const { key, direction } = sort.value
  if (key === 'name') return direction * byName(a, b)
  const value = (r) => (key === 'style' ? styleOf(r) : r.target_abv === '' || r.target_abv == null ? null : Number(r.target_abv))
  const [x, y] = [value(a), value(b)]
  const [noX, noY] = [x === null || x === '', y === null || y === '']
  if (noX || noY) return noX - noY || byName(a, b)
  return direction * (key === 'style' ? x.localeCompare(y) : x - y) || byName(a, b)
}

const deletingOneVersion = computed(() => {
  const recipe = recipeToDelete.value
  return !!recipe && recipes.value.some(r => r.id !== recipe.id && familyOf(r) === familyOf(recipe))
})

const toggled = ref(new Set())
function toggle(id) {
  const next = new Set(toggled.value)
  if (!next.delete(id)) next.add(id)
  toggled.value = next
}

/** Each group sorts by its latest version. Searching opens the groups, so matches are visible. */
const groups = computed(() => groupVersions(filteredRecipes.value)
  .sort((a, b) => compareRecipes(a.latest, b.latest))
  .map(group => {
    const single = group.versions.length === 1
    const open = toggled.value.has(group.id) !== !!search.value.trim()
    return { ...group, open, rows: single || open ? group.versions.map(recipe => ({ recipe, nested: !single })) : [] }
  }))

function setSort(key) {
  sort.value = { key, direction: sort.value.key === key ? -sort.value.direction : 1 }
}
const sortIcon = (key) => (sort.value.key !== key ? '' : sort.value.direction === 1 ? '↑' : '↓')
const ariaSort = (key) => (sort.value.key !== key ? 'none' : sort.value.direction === 1 ? 'ascending' : 'descending')

async function loadRecipes() {
  loading.value = true
  try {
    const data = await RecipeRepository.getAll()
    const enriched = await Promise.all(data.map(async r => {
      const items = await RecipeRepository.getItems(r.id)
      return { ...r, itemCount: getIngredientTotals(items).length }
    }))
    recipes.value = enriched
  } finally {
    loading.value = false
  }
}

onMounted(loadRecipes)
watch(syncTrigger, loadRecipes)

function confirmDelete(recipe) {
  recipeToDelete.value = recipe
  showDeleteModal.value = true
}

async function deleteRecipe() {
  if (!recipeToDelete.value) return
  try {
    await RecipeRepository.delete(recipeToDelete.value.id)
    SyncService.sync()
    await loadRecipes()
    showDeleteModal.value = false
    recipeToDelete.value = null
  } catch (e) {
    window.alert('Failed to delete recipe: ' + (e.message || 'Unknown error'))
  }
}
</script>
