<template>
  <div class="desktop-container">
    <nav class="mb-6" aria-label="Breadcrumb">
      <router-link to="/recipes" class="inline-flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400 hover:text-primary-600 dark:hover:text-primary-400 transition-colors">
        <span aria-hidden="true">←</span> Recipes
      </router-link>
    </nav>

    <div class="mb-8">
      <h1 class="text-3xl font-bold text-neutral-900 dark:text-neutral-100 mb-2 heading-refined">{{ isEdit ? 'Edit recipe' : source ? 'New version' : 'New recipe' }}</h1>
    </div>

    <form @submit.prevent="save" class="space-y-6">
      <div class="bg-white dark:bg-neutral-800 p-6 rounded-xl border border-neutral-200 dark:border-neutral-700 space-y-5">
        <div>
          <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Name</label>
          <input v-model="form.name" type="text" required class="w-full max-w-md px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="e.g. IPA #7" />
        </div>
        <div>
          <label for="recipe-version" class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Version</label>
          <input id="recipe-version" v-model.trim="form.version_name" type="text" class="w-full max-w-xs px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="Optional, e.g. v0.2" />
          <p v-if="source" class="mt-1 text-sm text-neutral-600 dark:text-neutral-400">Copied from {{ recipeLabel(source) }}, which stays as it is.</p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-md">
          <div>
            <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Base volume</label>
            <input v-model.number="form.base_volume" type="number" step="any" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="e.g. 10" />
          </div>
          <div>
            <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Unit</label>
            <input v-model="form.base_volume_unit" type="text" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="bbl" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
          <div>
            <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Beer style</label>
            <input v-model="form.style" type="text" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="e.g. Pale Ale, Wheat, IPA" />
          </div>
          <div>
            <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Pre-boil volume</label>
            <div class="flex gap-2">
              <input v-model.number="form.pre_boil_volume" type="number" min="0" step="any" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="Optional" />
              <span class="self-center text-sm text-neutral-500 dark:text-neutral-400">{{ form.base_volume_unit || 'volume unit' }}</span>
            </div>
          </div>
          <div>
            <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Target OG</label>
            <input v-model.number="form.target_og" type="number" min="0" step="0.001" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="e.g. 1.050" aria-label="Target OG" />
          </div>
          <div>
            <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Target FG</label>
            <input v-model.number="form.target_fg" type="number" min="0" step="0.001" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="e.g. 1.010" aria-label="Target FG" />
          </div>
          <div>
            <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Target ABV (%)</label>
            <div class="flex gap-2">
              <input v-model.number="form.target_abv" type="number" min="0" step="0.01" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="e.g. 5.25" aria-label="Target ABV" />
              <button type="button" @click="calculateTargetAbv" :disabled="!canCalculateTargetAbv" class="btn btn-secondary text-sm whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed">Calculate ABV</button>
            </div>
            <p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">Uses (OG − FG) × 131.25.</p>
          </div>
        </div>

        <div>
          <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Description</label>
          <textarea v-model="form.description" class="w-full max-w-md px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none text-sm" rows="2" placeholder="Optional notes..."></textarea>
        </div>
        <div>
          <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Brewing steps</label>
          <div class="space-y-3">
            <div v-for="(step, index) in form.steps" :key="index" class="flex items-start gap-2">
              <span class="pt-3 text-sm font-semibold text-neutral-500 dark:text-neutral-400">{{ index + 1 }}.</span>
              <textarea v-model="form.steps[index]" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none text-sm" rows="2" :aria-label="`Brewing step ${index + 1}`" :placeholder="`Describe step ${index + 1}...`"></textarea>
              <div class="flex shrink-0 flex-col gap-1">
                <button type="button" @click="moveStep(index, -1)" :disabled="index === 0" class="btn btn-secondary px-2 py-1 disabled:opacity-40" :aria-label="`Move step ${index + 1} up`">↑</button>
                <button type="button" @click="moveStep(index, 1)" :disabled="index === form.steps.length - 1" class="btn btn-secondary px-2 py-1 disabled:opacity-40" :aria-label="`Move step ${index + 1} down`">↓</button>
                <button type="button" @click="removeStep(index)" class="btn btn-secondary px-2 py-1 text-danger-600 dark:text-danger-400" :aria-label="`Remove step ${index + 1}`">×</button>
              </div>
            </div>
            <p v-if="form.steps.length === 0" class="text-sm text-neutral-500 dark:text-neutral-400">No steps added.</p>
            <button type="button" @click="addStep" class="btn btn-secondary text-sm">+ Add step</button>
          </div>
        </div>
      </div>

      <div class="bg-white dark:bg-neutral-800 p-6 rounded-xl border border-neutral-200 dark:border-neutral-700">
        <div class="flex justify-between items-center mb-4">
          <h2 class="text-lg font-bold text-neutral-900 dark:text-neutral-100">Ingredients</h2>
          <button type="button" @click="openItemModal" class="btn btn-secondary text-sm">
            + Add ingredient
          </button>
        </div>

        <div v-if="form.items.length === 0" class="py-6 text-center text-neutral-500 dark:text-neutral-400 text-sm border border-dashed border-neutral-200 dark:border-neutral-600 rounded-lg bg-neutral-50 dark:bg-neutral-900/50">
          No ingredients added
        </div>

        <div v-else class="overflow-x-auto">
          <table class="data-table w-full max-w-3xl">
            <thead>
              <tr>
                <th>Item</th>
                <th>Quantity</th>
                <th>Unit</th>
                <th>Addition</th>
                <th>Order</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, index) in form.items" :key="index" class="border-b border-neutral-200 dark:border-neutral-700">
                <td>
                  <select v-model="item.item_id" class="w-full min-w-32 px-2 py-1 border border-neutral-300 dark:border-neutral-600 rounded bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100">
                    <option v-if="!allItems.some(available => available.id === item.item_id)" :value="item.item_id">{{ getItemName(item.item_id) }}</option>
                    <option v-for="available in availableItems" :key="available.id" :value="available.id">{{ available.name }}</option>
                  </select>
                </td>
                <td><input v-model.number="item.quantity" type="number" min="0" step="any" class="w-24 px-2 py-1 border border-neutral-300 dark:border-neutral-600 rounded bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100" :aria-label="`Quantity for ${getItemName(item.item_id)}`" /></td>
                <td><input v-model="item.unit" type="text" class="w-20 px-2 py-1 border border-neutral-300 dark:border-neutral-600 rounded bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100" aria-label="Ingredient unit" /></td>
                <td><input v-model="item.addition_time" type="text" class="w-32 px-2 py-1 border border-neutral-300 dark:border-neutral-600 rounded bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100" aria-label="Ingredient addition timing" /></td>
                <td>
                  <div class="flex gap-1">
                    <button type="button" @click="moveItem(index, 0)" :disabled="index === 0" class="btn btn-secondary !px-2 !py-1 disabled:opacity-40" :aria-label="`Move ${getItemName(item.item_id)} to the start`" title="Move to the start">⇤</button>
                    <button type="button" @click="moveItem(index, index - 1)" :disabled="index === 0" class="btn btn-secondary !px-2 !py-1 disabled:opacity-40" :aria-label="`Move ${getItemName(item.item_id)} up`" title="Move up">↑</button>
                    <button type="button" @click="moveItem(index, index + 1)" :disabled="index === form.items.length - 1" class="btn btn-secondary !px-2 !py-1 disabled:opacity-40" :aria-label="`Move ${getItemName(item.item_id)} down`" title="Move down">↓</button>
                    <button type="button" @click="moveItem(index, form.items.length - 1)" :disabled="index === form.items.length - 1" class="btn btn-secondary !px-2 !py-1 disabled:opacity-40" :aria-label="`Move ${getItemName(item.item_id)} to the end`" title="Move to the end">⇥</button>
                    <button type="button" @click="removeItem(index)" class="btn btn-secondary !px-2 !py-1 text-danger-600 dark:text-danger-400" :aria-label="`Remove ${getItemName(item.item_id)}`" title="Remove">×</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <div class="mt-4 max-w-lg">
            <h3 class="text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Ingredient totals</h3>
            <ul class="space-y-1 text-sm text-neutral-600 dark:text-neutral-400">
              <li v-for="total in ingredientTotals" :key="`${total.item_id}-${total.unit}`" class="flex justify-between gap-4">
                <span>{{ getItemName(total.item_id) }}</span>
                <span class="font-mono">{{ total.quantity }} {{ total.unit }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div class="flex gap-4">
        <button type="submit" class="btn btn-primary">{{ isEdit ? 'Update recipe' : 'Create recipe' }}</button>
        <button type="button" @click="$router.back()" class="btn btn-secondary">Cancel</button>
      </div>
    </form>

    <!-- Add ingredient modal -->
    <div v-if="showItemModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-labelledby="add-ingredient-title">
      <div class="bg-white dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700 p-6 w-full max-w-md shadow-xl">
        <h3 id="add-ingredient-title" class="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">Add ingredient</h3>

        <div class="space-y-4">
          <div>
            <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Item</label>
            <select v-model="newItem.item_id" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none">
              <option value="" disabled>Select item...</option>
              <option v-for="item in availableItems" :key="item.id" :value="item.id">{{ item.name }}</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Quantity</label>
            <input v-model.number="newItem.quantity" type="number" step="any" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="e.g. 5.25" />
          </div>
          <div>
            <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Unit</label>
            <input v-model="newItem.unit" type="text" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="e.g. lb" />
          </div>
          <div>
            <label class="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Addition timing</label>
            <input v-model="newItem.addition_time" type="text" class="w-full px-4 py-3 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 focus:ring-2 focus:ring-primary-500 outline-none" placeholder="e.g. 60 min boil, whirlpool, dry hop" />
          </div>
        </div>

        <div class="flex gap-3 justify-end mt-6">
          <button type="button" @click="showItemModal = false" class="btn btn-secondary">Cancel</button>
          <button type="button" @click="addItem" class="btn btn-primary">Add</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { calculateAbv } from '../utils/abv'
import { getIngredientTotals } from '../utils/ingredientTotals'
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { RecipeRepository } from '../repositories/RecipeRepository'
import { ItemRepository } from '../repositories/ItemRepository'
import { SyncService } from '../services/SyncService'
import { familyOf, recipeLabel } from '../utils/recipeVersions'

const route = useRoute()
const router = useRouter()
const isEdit = computed(() => !!route.params.id)

const allItems = ref([])
const showItemModal = ref(false)

/** The recipe a new version is being made from. */
const source = ref(null)

const form = reactive({
  name: '',
  version_name: '',
  base_volume: null,
  base_volume_unit: '',
  pre_boil_volume: null,
  style: '',
  target_og: null,
  target_fg: null,
  target_abv: null,
  description: '',
  steps: [],
  items: []
})

const newItem = reactive({
  item_id: '',
  quantity: '',
  unit: '',
  addition_time: ''
})

const ingredientTotals = computed(() => getIngredientTotals(form.items))

const canCalculateTargetAbv = computed(() => {
  const og = Number(form.target_og)
  const fg = Number(form.target_fg)
  return form.target_og !== null && form.target_og !== '' && form.target_fg !== null && form.target_fg !== '' &&
    Number.isFinite(og) && Number.isFinite(fg) && og >= fg && fg >= 0
})

function calculateTargetAbv() {
  if (canCalculateTargetAbv.value) {
    form.target_abv = calculateAbv(form.target_og, form.target_fg)
  }
}

function addStep() {
  form.steps.push('')
}

function removeStep(index) {
  form.steps.splice(index, 1)
}

function moveStep(index, direction) {
  const target = index + direction
  if (target < 0 || target >= form.steps.length) return
  const [step] = form.steps.splice(index, 1)
  form.steps.splice(target, 0, step)
}

const availableItems = computed(() => {
  return [...(allItems.value || [])].filter(i => !i.deleted_at).sort((a, b) => (a.name || '').localeCompare(b.name || ''))
})

function getItemName(id) {
  const item = allItems.value.find(i => i.id === id)
  return item ? item.name : 'Unknown item'
}

watch(() => newItem.item_id, (id) => {
  if (id) {
    const item = allItems.value.find(i => i.id === id)
    if (item && item.unit) newItem.unit = item.unit
  }
})

function openItemModal() {
  newItem.item_id = ''
  newItem.quantity = ''
  newItem.unit = ''
  newItem.addition_time = ''
  showItemModal.value = true
}

function addItem() {
  if (newItem.item_id && newItem.quantity !== '' && newItem.quantity != null) {
    form.items.push({ item_id: newItem.item_id, quantity: newItem.quantity, unit: newItem.unit || '', addition_time: newItem.addition_time.trim() })
    showItemModal.value = false
  }
}

function moveItem(from, to) {
  form.items.splice(to, 0, ...form.items.splice(from, 1))
}

function removeItem(index) {
  form.items.splice(index, 1)
}

onMounted(async () => {
  allItems.value = await ItemRepository.getAll()

  const recipeId = route.params.id || route.query?.from
  if (recipeId) {
    const recipe = await RecipeRepository.getById(recipeId)
    if (recipe) {
      form.name = recipe.name ?? ''
      form.version_name = recipe.version_name ?? ''
      if (!isEdit.value) {
        source.value = recipe
        form.version_name = `v${(await RecipeRepository.getFamily(recipe.id)).length + 1}`
      }
      form.base_volume = recipe.base_volume ?? null
      form.base_volume_unit = recipe.base_volume_unit ?? ''
      form.pre_boil_volume = recipe.pre_boil_volume ?? null
      form.style = recipe.style ?? recipe.beer_style ?? ''
      form.target_og = recipe.target_og ?? null
      form.target_fg = recipe.target_fg ?? null
      form.target_abv = recipe.target_abv ?? null
      form.description = recipe.description ?? ''
      form.steps = Array.isArray(recipe.steps)
        ? [...recipe.steps]
        : (recipe.steps || '').split(/\r?\n/).filter(step => step.length > 0)
      const items = await RecipeRepository.getItems(recipe.id)
      form.items = items.map(i => ({
        item_id: i.item_id,
        quantity: i.quantity,
        unit: i.unit ?? '',
        addition_time: i.addition_time ?? ''
      }))
    }
  }
})

async function save() {
  if (form.items.length === 0 && !window.confirm('This recipe has no ingredients. Save anyway?')) return

  try {
    if (isEdit.value) {
      await RecipeRepository.update(route.params.id, {
        name: form.name,
        version_name: form.version_name,
        base_volume: form.base_volume,
        base_volume_unit: form.base_volume_unit,
        pre_boil_volume: form.pre_boil_volume,
        style: form.style,
        target_og: form.target_og,
        target_fg: form.target_fg,
        target_abv: form.target_abv,
        description: form.description,
        steps: form.steps
      }, form.items)
    } else {
      await RecipeRepository.create({
        name: form.name,
        version_name: form.version_name,
        ...(source.value ? { family_id: familyOf(source.value) } : {}),
        base_volume: form.base_volume,
        base_volume_unit: form.base_volume_unit,
        pre_boil_volume: form.pre_boil_volume,
        style: form.style,
        target_og: form.target_og,
        target_fg: form.target_fg,
        target_abv: form.target_abv,
        description: form.description,
        steps: form.steps
      }, form.items)
    }
    SyncService.sync()
    router.replace('/recipes')
  } catch (e) {
    window.alert('Failed to save recipe: ' + (e.message || 'Unknown error'))
  }
}
</script>
