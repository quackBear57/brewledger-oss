<template>
  <div class="max-w-2xl">
    <div class="rounded-xl border-2 border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900/80 p-6 sm:p-8">
      <h1 class="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">ABV Calculator</h1>
      <p class="text-slate-600 dark:text-neutral-400 mb-6">Estimate alcohol by volume from original and final gravity.</p>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label for="abv-unit" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Gravity unit</label>
          <select id="abv-unit" v-model="unit" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500">
            <option value="sg">Specific gravity</option>
            <option value="plato">Degrees Plato</option>
          </select>
        </div>
        <div>
          <label for="abv-formula" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Formula</label>
          <select id="abv-formula" v-model="formula" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500">
            <option value="standard">Standard</option>
            <option value="alternate">Alternate (stronger beers)</option>
          </select>
        </div>
        <div>
          <label for="abv-og" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Original gravity</label>
          <input id="abv-og" v-model.number="og" type="number" min="0" :step="unit === 'sg' ? 0.001 : 0.1" :placeholder="unit === 'sg' ? 'e.g. 1.050' : 'e.g. 12.4'" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500" />
        </div>
        <div>
          <label for="abv-fg" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Final gravity</label>
          <input id="abv-fg" v-model.number="fg" type="number" :step="unit === 'sg' ? 0.001 : 0.1" :placeholder="unit === 'sg' ? 'e.g. 1.010' : 'e.g. 2.6'" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500" />
        </div>
      </div>

      <p v-if="problem" class="mt-6 text-sm text-red-700 dark:text-red-400" role="alert">{{ problem }}</p>
      <dl v-else class="mt-6 grid gap-4 sm:grid-cols-2" aria-live="polite">
        <div>
          <dt class="text-sm text-slate-600 dark:text-neutral-400">ABV</dt>
          <dd class="text-3xl font-bold text-amber-700 dark:text-amber-400">{{ result ? formatAbv(result.abv) : '—' }}</dd>
        </div>
        <div>
          <dt class="text-sm text-slate-600 dark:text-neutral-400">Apparent attenuation</dt>
          <dd class="text-3xl font-bold text-slate-900 dark:text-slate-100">{{ result ? `${result.attenuation}%` : '—' }}</dd>
        </div>
      </dl>
      <p class="mt-6 text-sm text-slate-600 dark:text-neutral-400">
        {{ formula === 'standard' ? 'ABV = (OG − FG) × 131.25. Recipes use this formula.' : 'ABV = 76.08 × (OG − FG) ÷ (1.775 − OG) × FG ÷ 0.794' }}
      </p>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { apparentAttenuation, calculateAbv, calculateAbvAlternate, formatAbv, platoToGravity } from '../../utils/abv'

const unit = ref('sg')
const formula = ref('standard')
const og = ref('')
const fg = ref('')

watch(unit, () => { og.value = ''; fg.value = '' })

const gravities = computed(() => {
  if (typeof og.value !== 'number' || typeof fg.value !== 'number') return null
  return unit.value === 'sg' ? [og.value, fg.value] : [platoToGravity(og.value), platoToGravity(fg.value)]
})
const problem = computed(() => {
  if (!gravities.value) return ''
  const [original, final] = gravities.value
  if (original <= 1 || original > 1.2 || final < 0.98) return `Check the values: ${unit.value === 'sg' ? 'specific gravity is usually between 0.990 and 1.150' : 'degrees Plato are usually between -2 and 35'}.`
  return final > original ? 'Final gravity cannot be higher than original gravity.' : ''
})
const result = computed(() => {
  if (!gravities.value || problem.value) return null
  const [original, final] = gravities.value
  return {
    abv: (formula.value === 'standard' ? calculateAbv : calculateAbvAlternate)(original, final),
    attenuation: apparentAttenuation(original, final)
  }
})
</script>
