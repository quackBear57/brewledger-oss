<template>
  <div class="p-3 pb-20">
    <h1 class="text-xl font-bold text-gray-900 dark:text-gray-50 mb-3">{{ isEdit ? 'Edit recipe' : 'New recipe' }}</h1>

    <form @submit.prevent="save" class="space-y-3">
      <!-- Basic Info -->
      <div class="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-gray-700 space-y-2">
        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Name</label>
          <input v-model="form.name" type="text" required class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 focus:ring-1 focus:ring-pink-500 focus:border-pink-500" placeholder="e.g. IPA #7" />
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Base volume</label>
            <input v-model.number="form.base_volume" type="number" step="any" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 focus:ring-1 focus:ring-pink-500 focus:border-pink-500" placeholder="e.g. 10" />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Unit</label>
            <input v-model="form.base_volume_unit" type="text" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 focus:ring-1 focus:ring-pink-500 focus:border-pink-500" placeholder="bbl">
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Beer style</label>
            <input v-model="form.style" type="text" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 focus:ring-1 focus:ring-pink-500 focus:border-pink-500" placeholder="e.g. Pale Ale, Wheat, IPA" />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Pre-boil volume</label>
            <div class="flex items-center gap-1">
              <input v-model.number="form.pre_boil_volume" type="number" min="0" step="any" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 focus:ring-1 focus:ring-pink-500 focus:border-pink-500" placeholder="Optional" />
              <span class="text-xs text-gray-500 dark:text-gray-400">{{ form.base_volume_unit || 'unit' }}</span>
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Target OG</label>
            <input v-model.number="form.target_og" type="number" min="0" step="0.001" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 focus:ring-1 focus:ring-pink-500 focus:border-pink-500" placeholder="e.g. 1.050" aria-label="Target OG" />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Target FG</label>
            <input v-model.number="form.target_fg" type="number" min="0" step="0.001" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 focus:ring-1 focus:ring-pink-500 focus:border-pink-500" placeholder="e.g. 1.010" aria-label="Target FG" />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Target ABV (%)</label>
            <div class="flex gap-1">
              <input v-model.number="form.target_abv" type="number" min="0" step="0.1" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 focus:ring-1 focus:ring-pink-500 focus:border-pink-500" placeholder="e.g. 5.2" aria-label="Target ABV" />
              <button type="button" @click="calculateTargetAbv" :disabled="!canCalculateTargetAbv" class="px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded text-xs font-bold whitespace-nowrap disabled:opacity-50">Calculate ABV</button>
            </div>
            <p class="mt-1 text-[11px] text-gray-500 dark:text-gray-400">Uses (OG − FG) × 131.25.</p>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Description</label>
          <textarea v-model="form.description" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 focus:ring-1 focus:ring-pink-500 focus:border-pink-500 text-sm" rows="2" placeholder="Optional notes..."></textarea>
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Brewing steps</label>
          <div class="space-y-2">
            <div v-for="(step, index) in form.steps" :key="index" class="p-2 border border-gray-200 dark:border-gray-700 rounded-md">
              <div class="flex items-center justify-between mb-1">
                <span class="text-xs font-bold text-gray-500 dark:text-gray-400">Step {{ index + 1 }}</span>
                <div class="flex gap-1">
                  <button type="button" @click="moveStep(index, -1)" :disabled="index === 0" class="px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-xs disabled:opacity-40" :aria-label="`Move step ${index + 1} up`">↑</button>
                  <button type="button" @click="moveStep(index, 1)" :disabled="index === form.steps.length - 1" class="px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-xs disabled:opacity-40" :aria-label="`Move step ${index + 1} down`">↓</button>
                  <button type="button" @click="removeStep(index)" class="px-2 py-1 bg-red-50 dark:bg-red-900/30 text-red-600 rounded text-xs" :aria-label="`Remove step ${index + 1}`">×</button>
                </div>
              </div>
              <textarea v-model="form.steps[index]" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 focus:ring-1 focus:ring-pink-500 focus:border-pink-500 text-sm" rows="2" :aria-label="`Brewing step ${index + 1}`" :placeholder="`Describe step ${index + 1}...`"></textarea>
            </div>
            <p v-if="form.steps.length === 0" class="text-xs text-gray-500 dark:text-gray-400">No steps added.</p>
            <button type="button" @click="addStep" class="w-full py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-md font-bold text-sm">+ Add step</button>
          </div>
        </div>
      </div>

      <!-- Ingredients -->
      <div class="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-gray-700">
        <div class="flex justify-between items-center mb-2">
          <h2 class="text-sm font-bold text-gray-900 dark:text-gray-50">Ingredients</h2>
          <button type="button" @click="openItemModal" class="text-xs bg-pink-50 dark:bg-pink-900/30 text-pink-700 px-2 py-1 rounded-md font-bold hover:bg-pink-100">
            + Add item
          </button>
        </div>

        <div v-if="form.items.length === 0" class="text-center py-4 text-gray-400 dark:text-gray-300 text-sm bg-gray-50 dark:bg-gray-900 rounded-md border border-dashed border-gray-200 dark:border-gray-600">
          No ingredients added
        </div>

        <div v-else class="space-y-2">
          <div v-for="entry in sortedItems" :key="entry.index" class="space-y-2 p-2 bg-white dark:bg-gray-800 rounded-md border border-gray-200 dark:border-gray-700">
            <div class="flex items-center justify-between gap-2">
              <select v-model="form.items[entry.index].item_id" class="min-w-0 flex-1 p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 dark:text-white text-sm" aria-label="Ingredient item">
                <option v-if="!allItems.some(available => available.id === form.items[entry.index].item_id)" :value="form.items[entry.index].item_id">{{ getItemName(form.items[entry.index].item_id) }}</option>
                <option v-for="available in availableItems" :key="available.id" :value="available.id">{{ available.name }}</option>
              </select>
              <button type="button" @click="removeItem(entry.index)" class="w-8 h-8 shrink-0 bg-red-50 dark:bg-red-900/30 text-red-500 rounded text-sm hover:bg-red-100" :aria-label="`Remove ${getItemName(form.items[entry.index].item_id)}`">×</button>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <label class="text-[11px] text-gray-500 dark:text-gray-400">Quantity
                <input v-model.number="form.items[entry.index].quantity" type="number" min="0" step="any" class="w-full mt-1 p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 dark:text-white text-sm" :aria-label="`Quantity for ${getItemName(form.items[entry.index].item_id)}`" />
              </label>
              <label class="text-[11px] text-gray-500 dark:text-gray-400">Unit
                <input v-model="form.items[entry.index].unit" type="text" class="w-full mt-1 p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 dark:text-white text-sm" aria-label="Ingredient unit" />
              </label>
              <label class="col-span-2 text-[11px] text-gray-500 dark:text-gray-400">Addition timing
                <input v-model="form.items[entry.index].addition_time" type="text" class="w-full mt-1 p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 dark:text-white text-sm" placeholder="e.g. 60 min boil, whirlpool, dry hop" aria-label="Ingredient addition timing" />
              </label>
            </div>
          </div>
        </div>
        <div v-if="ingredientTotals.length" class="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
          <h3 class="text-xs font-bold text-gray-700 dark:text-gray-200 mb-2">Ingredient totals</h3>
          <div v-for="total in ingredientTotals" :key="`${total.item_id}-${total.unit}`" class="flex justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
            <span>{{ getItemName(total.item_id) }}</span>
            <span class="font-mono">{{ total.quantity }} {{ total.unit }}</span>
          </div>
        </div>
      </div>

      <!-- Actions -->
      <div class="flex justify-end gap-2 pt-1">
        <button type="button" @click="$router.back()" class="px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 rounded-md font-bold text-sm">
          Cancel
        </button>
        <button type="submit" class="flex-1 px-4 py-2 bg-pink-600 text-white rounded-md hover:bg-pink-700 font-bold text-sm">
          {{ isEdit ? 'Update recipe' : 'Create recipe' }}
        </button>
      </div>
    </form>

    <!-- Add Item Modal -->
    <div v-if="showItemModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div class="bg-white dark:bg-gray-800 rounded-md p-4 w-full max-w-sm max-h-[80vh] overflow-y-auto">
        <h3 class="text-base font-bold mb-4 text-gray-900 dark:text-gray-50">Add ingredient</h3>
        
        <div class="mb-3">
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Item</label>
          <div class="relative">
            <select v-model="newItem.item_id" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 dark:text-white focus:ring-1 focus:ring-pink-500 focus:border-pink-500 text-sm">
              <option value="" disabled>Select item...</option>
              <option v-for="item in availableItems" :key="item.id" :value="item.id">
                {{ item.name }}
              </option>
            </select>
            <div class="absolute inset-y-0 right-2 flex items-center pointer-events-none text-gray-500 dark:text-gray-400 text-sm">▼</div>
          </div>
        </div>

        <div class="mb-3">
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Quantity</label>
          <input v-model.number="newItem.quantity" type="number" step="any" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 dark:text-white focus:ring-1 focus:ring-pink-500 focus:border-pink-500 text-sm" placeholder="e.g. 5.25" />
        </div>

        <div class="mb-4">
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Unit</label>
          <input v-model="newItem.unit" type="text" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 dark:text-white focus:ring-1 focus:ring-pink-500 focus:border-pink-500 text-sm" placeholder="e.g. lb" />
        </div>
        <div class="mb-4">
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Addition timing</label>
          <input v-model="newItem.addition_time" type="text" class="w-full p-2 border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 dark:text-white focus:ring-1 focus:ring-pink-500 focus:border-pink-500 text-sm" placeholder="e.g. 60 min boil, whirlpool, dry hop" />
        </div>

        <div class="flex gap-2">
          <button type="button" @click="showItemModal = false" class="flex-1 px-3 py-2 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-md font-bold text-sm hover:bg-gray-200">
            Cancel
          </button>
          <button type="button" @click="addItem" class="flex-1 px-3 py-2 bg-pink-600 text-white rounded-md font-bold text-sm hover:bg-pink-700">
            Add
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, reactive, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { RecipeRepository } from '../repositories/RecipeRepository';
import { ItemRepository } from '../repositories/ItemRepository';
import { SyncService } from '../services/SyncService';

const route = useRoute();
const router = useRouter();
const isEdit = computed(() => route.params.id !== undefined);

const allItems = ref([]);
const showItemModal = ref(false);

const form = reactive({
  name: '',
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
});

const newItem = reactive({
  item_id: '',
  quantity: '',
  unit: '',
  addition_time: ''
});

const ingredientTotals = computed(() => {
  const totals = new Map();
  for (const item of form.items) {
    const key = `${item.item_id}::${item.unit || ''}`;
    const total = totals.get(key) || { item_id: item.item_id, unit: item.unit || '', quantity: 0 };
    total.quantity += Number(item.quantity) || 0;
    totals.set(key, total);
  }
  return [...totals.values()];
});

const sortedItems = computed(() => form.items
  .map((item, index) => ({ item, index }))
  .sort((a, b) => {
    const timeA = (a.item.addition_time || '').trim();
    const timeB = (b.item.addition_time || '').trim();
    if (!timeA) return timeB ? 1 : a.index - b.index;
    if (!timeB) return -1;
    return timeA.localeCompare(timeB, undefined, { numeric: true, sensitivity: 'base' }) || a.index - b.index;
  }));

const canCalculateTargetAbv = computed(() => {
  const og = Number(form.target_og);
  const fg = Number(form.target_fg);
  return form.target_og !== null && form.target_og !== '' && form.target_fg !== null && form.target_fg !== '' &&
    Number.isFinite(og) && Number.isFinite(fg) && og >= fg && fg >= 0;
});

const calculateTargetAbv = () => {
  if (canCalculateTargetAbv.value) {
    form.target_abv = Number(((Number(form.target_og) - Number(form.target_fg)) * 131.25).toFixed(1));
  }
};

const addStep = () => form.steps.push('');
const removeStep = (index) => form.steps.splice(index, 1);
const moveStep = (index, direction) => {
  const target = index + direction;
  if (target < 0 || target >= form.steps.length) return;
  const [step] = form.steps.splice(index, 1);
  form.steps.splice(target, 0, step);
};

// Load data
onMounted(async () => {
  allItems.value = await ItemRepository.getAll();

  if (isEdit.value) {
    const recipe = await RecipeRepository.getById(route.params.id);
    if (recipe) {
      form.name = recipe.name;
      form.base_volume = recipe.base_volume;
      form.base_volume_unit = recipe.base_volume_unit;
      form.pre_boil_volume = recipe.pre_boil_volume ?? null;
      form.style = recipe.style ?? recipe.beer_style ?? '';
      form.target_og = recipe.target_og ?? null;
      form.target_fg = recipe.target_fg ?? null;
      form.target_abv = recipe.target_abv ?? null;
      form.description = recipe.description;
      form.steps = Array.isArray(recipe.steps)
        ? [...recipe.steps]
        : (recipe.steps || '').split(/\r?\n/).filter(step => step.length > 0);
      const items = await RecipeRepository.getItems(recipe.id);
      form.items = items.map(i => ({
        item_id: i.item_id,
        quantity: i.quantity,
        unit: i.unit,
        addition_time: i.addition_time ?? ''
      }));
    }
  }
});

const availableItems = computed(() => {
  return allItems.value.sort((a, b) => a.name.localeCompare(b.name));
});

const getItemName = (id) => {
  const item = allItems.value.find(i => i.id === id);
  return item ? item.name : 'Unknown Item';
};

// Update unit when item selected
watch(() => newItem.item_id, (newId) => {
  if (newId) {
    const item = allItems.value.find(i => i.id === newId);
    if (item) newItem.unit = item.unit;
  }
});

const openItemModal = () => {
  newItem.item_id = '';
  newItem.quantity = '';
  newItem.unit = '';
  newItem.addition_time = '';
  showItemModal.value = true;
};

const addItem = () => {
  if (newItem.item_id && newItem.quantity) {
    form.items.push({ ...newItem, addition_time: newItem.addition_time.trim() });
    showItemModal.value = false;
  }
};

const removeItem = (index) => {
  form.items.splice(index, 1);
};

const save = async () => {
  if (form.items.length === 0) {
    if (!confirm('This recipe has no ingredients. Save anyway?')) return;
  }

  try {
    if (isEdit.value) {
      await RecipeRepository.update(route.params.id, {
        name: form.name,
        base_volume: form.base_volume,
        base_volume_unit: form.base_volume_unit,
        pre_boil_volume: form.pre_boil_volume,
        style: form.style,
        target_og: form.target_og,
        target_fg: form.target_fg,
        target_abv: form.target_abv,
        description: form.description,
        steps: form.steps
      }, form.items);
    } else {
      await RecipeRepository.create({
        name: form.name,
        base_volume: form.base_volume,
        base_volume_unit: form.base_volume_unit,
        pre_boil_volume: form.pre_boil_volume,
        style: form.style,
        target_og: form.target_og,
        target_fg: form.target_fg,
        target_abv: form.target_abv,
        description: form.description,
        steps: form.steps
      }, form.items);
    }
    
    await SyncService.sync();
    router.replace('/recipes');
  } catch (e) {
    alert('Failed to save recipe: ' + e.message);
  }
};
</script>
