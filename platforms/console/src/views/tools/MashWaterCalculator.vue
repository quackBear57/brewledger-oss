<template>
  <div class="max-w-2xl">
    <div class="rounded-xl border-2 border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900/80 p-6 sm:p-8">
      <h1 class="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">Mash Water Calculator</h1>
      <p class="text-slate-600 dark:text-neutral-400 mb-6">Work out how much strike water to use and how hot it should be.</p>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label for="mash-units" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Units</label>
          <select id="mash-units" v-model="units" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500">
            <option value="us">US (lb, gal, °F)</option>
            <option value="metric">Metric (kg, L, °C)</option>
          </select>
        </div>
        <div>
          <label for="mash-from" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Work from</label>
          <select id="mash-from" v-model="from" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500">
            <option value="volume">Mash water volume</option>
            <option value="ratio">Water-to-grist ratio</option>
          </select>
        </div>
        <div>
          <label for="mash-grain" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Dry grain weight ({{ us ? 'lb' : 'kg' }})</label>
          <input id="mash-grain" v-model.number="form.grainWeight" type="number" step="any" :placeholder="us ? 'e.g. 15.3' : 'e.g. 7'" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500" />
        </div>
        <div v-if="from === 'volume'">
          <label for="mash-volume" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Mash water volume ({{ us ? 'gal' : 'L' }})</label>
          <input id="mash-volume" v-model.number="form.waterVolume" type="number" step="any" :placeholder="us ? 'e.g. 7.5' : 'e.g. 28'" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500" />
        </div>
        <div v-else>
          <label for="mash-ratio" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Water-to-grist ratio ({{ us ? 'qt/lb' : 'L/kg' }})</label>
          <input id="mash-ratio" v-model.number="form.ratio" type="number" step="any" :placeholder="us ? 'e.g. 1.5' : 'e.g. 3'" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500" />
        </div>
        <div>
          <label for="mash-grain-temp" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Dry grain temperature ({{ degrees }})</label>
          <input id="mash-grain-temp" v-model.number="form.grainTemp" type="number" step="any" :placeholder="us ? 'e.g. 70' : 'e.g. 21'" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500" />
        </div>
        <div>
          <label for="mash-target" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Target mash temperature ({{ degrees }})</label>
          <input id="mash-target" v-model.number="form.mashTemp" type="number" step="any" :placeholder="us ? 'e.g. 152' : 'e.g. 67'" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500" />
        </div>
        <div>
          <label for="mash-loss" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Heat lost to the mash tun ({{ degrees }})</label>
          <input id="mash-loss" v-model.number="form.heatLoss" type="number" step="any" :placeholder="us ? 'e.g. 2' : 'e.g. 1'" class="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500" />
        </div>
      </div>

      <p v-if="problem" class="mt-6 text-sm text-red-700 dark:text-red-400" role="alert">{{ problem }}</p>
      <dl v-else class="mt-6 grid gap-4 sm:grid-cols-2" aria-live="polite">
        <div>
          <dt class="text-sm text-slate-600 dark:text-neutral-400">Strike water temperature</dt>
          <dd class="text-3xl font-bold text-amber-700 dark:text-amber-400">{{ result ? `${result.temperature.toFixed(1)} ${degrees}` : '—' }}</dd>
        </div>
        <div>
          <dt class="text-sm text-slate-600 dark:text-neutral-400">Strike water volume</dt>
          <dd class="text-3xl font-bold text-slate-900 dark:text-slate-100">{{ result ? `${result.volume.toFixed(2)} ${us ? 'gal' : 'L'}` : '—' }}</dd>
        </div>
      </dl>
      <p v-if="result && !problem" class="mt-4 text-sm text-slate-600 dark:text-neutral-400">
        Water-to-grist: {{ result.volumeRatio.toFixed(2) }} {{ us ? 'qt/lb' : 'L/kg' }} by volume, {{ result.weightRatio.toFixed(2) }} by weight (R)<template v-if="us">. Volume in quarts: {{ (result.volume * 4).toFixed(1) }}</template>.
      </p>
      <p class="mt-6 text-sm text-slate-600 dark:text-neutral-400">
        Strike temperature = (0.4 ÷ R) × (T2 − T1) + T2, where T1 is the grain temperature and T2 is the target plus heat lost to the tun. Water density is taken as {{ us ? '2.055 lb/qt' : '0.985 kg/L' }}.
      </p>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { MASH_UNITS, strikeWater } from '../../utils/mash'

const units = ref('us')
const from = ref('volume')
const empty = { grainWeight: '', waterVolume: '', ratio: '', grainTemp: '', mashTemp: '', heatLoss: '' }
const form = reactive({ ...empty })
const us = computed(() => units.value === 'us')
const degrees = computed(() => (us.value ? '°F' : '°C'))

watch(units, () => Object.assign(form, empty))

const values = computed(() => {
  const water = from.value === 'volume' ? { waterVolume: form.waterVolume } : { ratio: form.ratio }
  const needed = { grainWeight: form.grainWeight, grainTemp: form.grainTemp, mashTemp: form.mashTemp, ...water }
  if (Object.values(needed).some(value => typeof value !== 'number')) return null
  return { units: units.value, heatLoss: form.heatLoss || 0, ...needed }
})
const result = computed(() => (values.value && !(values.value.grainWeight <= 0 || (values.value.waterVolume ?? values.value.ratio) <= 0) ? strikeWater(values.value) : null))
const problem = computed(() => {
  if (!values.value) return ''
  if (!result.value) return 'Grain weight and water must be more than zero.'
  if (values.value.grainTemp >= values.value.mashTemp) return 'The target mash temperature must be higher than the grain temperature.'
  if (result.value.temperature >= MASH_UNITS[units.value].boiling) return 'This needs water at or above boiling. Use more water or warmer grain.'
  return ''
})
</script>
