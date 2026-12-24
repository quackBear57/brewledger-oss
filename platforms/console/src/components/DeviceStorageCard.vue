<template>
  <div class="bg-white dark:bg-stone-800 rounded-xl p-6 border border-neutral-200 dark:border-stone-700">
    <h3 class="text-xl font-bold text-neutral-900 dark:text-stone-100 mb-2">This device</h3>
    <p class="text-sm text-neutral-600 dark:text-stone-400 mb-4">Your brewery's data is kept on this device, so you can keep working without a connection.</p>
    <dl class="text-sm grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-neutral-700 dark:text-stone-300 mb-5">
      <dt class="text-neutral-500 dark:text-stone-400">Waiting to send</dt>
      <dd>{{ pendingCount }}</dd>
      <dt class="text-neutral-500 dark:text-stone-400">Last synced</dt>
      <dd>{{ lastSyncTimestamp ? new Date(lastSyncTimestamp).toLocaleString() : 'Not since opening the app' }}</dd>
      <template v-if="usageMb !== null">
        <dt class="text-neutral-500 dark:text-stone-400">Space used</dt>
        <dd>{{ usageMb.toFixed(1) }} MB</dd>
      </template>
      <dt class="text-neutral-500 dark:text-stone-400">Storage</dt>
      <dd>{{ persisted ? 'Protected from automatic clean-up' : 'The browser may clear it when space runs low. Installing the app helps.' }}</dd>
    </dl>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="btn btn-secondary text-sm" :disabled="isSyncing" @click="SyncService.sync()">{{ isSyncing ? 'Syncing...' : 'Sync now' }}</button>
      <button v-if="installPrompt" type="button" class="btn btn-primary text-sm" @click="install">Install app</button>
    </div>
    <p v-if="needsIosSteps" class="text-sm text-neutral-600 dark:text-stone-400 mt-4">To install on iPhone or iPad, open this page in Safari, tap Share, then Add to Home Screen. Data syncs only while the app is open.</p>
  </div>
</template>

<script setup>
import { onMounted } from 'vue'
import { SyncService } from '../services/SyncService'
import { useSync } from '../composables/useSync'
import { useDeviceStorage } from '../composables/useDeviceStorage'

const { isSyncing, pendingCount, lastSyncTimestamp } = useSync()
const { persisted, usageMb, installPrompt, refresh, install } = useDeviceStorage()

const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const needsIosSteps = isIos && !window.matchMedia('(display-mode: standalone)').matches

onMounted(refresh)
</script>
