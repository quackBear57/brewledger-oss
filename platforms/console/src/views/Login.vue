<template>
  <div class="min-h-screen flex flex-col items-center justify-center p-4 bg-neutral-50 dark:bg-stone-950">
    <!-- Brand Header -->
    <div class="mb-6 text-center">
      <img src="/logo.png" alt="BrewLedger" class="w-20 h-20 object-contain mx-auto mb-3" />
      <h1 class="text-2xl font-bold text-neutral-900 dark:text-neutral-50 mb-1">BrewLedger Console</h1>
      <p class="text-neutral-600 dark:text-stone-400">Sign in to continue</p>
    </div>

    <!-- Login Card -->
    <div class="w-full max-w-sm bg-white dark:bg-stone-800 border border-neutral-200 dark:border-stone-700 rounded-lg shadow-sm">
      <!-- Card Header -->
      <div class="p-4 border-b border-neutral-100 dark:border-stone-700">
        <h2 class="text-lg font-bold text-neutral-900 dark:text-neutral-50">Sign In</h2>
      </div>

      <!-- Form -->
      <div class="p-4">
        <div v-if="error" role="alert" class="mb-4 bg-danger-50 dark:bg-danger-900/30 border border-danger-200 dark:border-danger-700 rounded-md p-3 text-danger-700 dark:text-danger-300 text-sm">
          {{ error }}
        </div>
        <div v-else-if="expired" class="mb-4 bg-warning-50 dark:bg-warning-900/30 border border-warning-200 dark:border-warning-700 rounded-md p-3 text-warning-800 dark:text-warning-200 text-sm">
          Please sign in again. Anything you entered is still on this device and will be sent.
        </div>
        <a
          v-if="ssoName"
          :href="ssoUrl"
          class="block w-full text-center bg-primary-600 hover:bg-primary-700 text-white py-2.5 rounded-md font-bold text-sm"
        >{{ finishing ? 'Signing in...' : `Sign in with ${ssoName}` }}</a>
        <p v-if="ssoName && passwordLogin" class="my-4 text-center text-sm text-neutral-500 dark:text-stone-400">or use your password</p>

        <form v-if="passwordLogin" @submit.prevent="login" class="space-y-4">
          <!-- Email Field -->
          <div class="space-y-2">
            <label class="block text-sm font-medium text-neutral-700 dark:text-stone-300">Email</label>
            <input 
              v-model="email" 
              type="email" 
              required 
              class="w-full px-3 py-2 border border-neutral-200 dark:border-stone-700 rounded-md bg-white dark:bg-stone-800 text-neutral-900 dark:text-neutral-50 placeholder-neutral-400 dark:placeholder-neutral-500 focus:ring-1 focus:ring-primary-500 focus:border-primary-500 outline-none"
              placeholder="you@brewery.com" 
            />
          </div>

          <!-- Password Field -->
          <div class="space-y-2">
            <label class="block text-sm font-medium text-neutral-700 dark:text-stone-300">Password</label>
            <input 
              v-model="password" 
              type="password" 
              required 
              class="w-full px-3 py-2 border border-neutral-200 dark:border-stone-700 rounded-md bg-white dark:bg-stone-800 text-neutral-900 dark:text-neutral-50 placeholder-neutral-400 dark:placeholder-neutral-500 focus:ring-1 focus:ring-primary-500 focus:border-primary-500 outline-none"
              placeholder="••••••••" 
            />
            <div class="flex justify-end">
              <router-link to="/forgot-password" class="text-sm text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300">Forgot password?</router-link>
            </div>
          </div>

          <!-- Submit Button -->
          <button 
            type="submit" 
            :disabled="loading" 
            class="w-full bg-primary-600 hover:bg-primary-700 text-white py-2.5 rounded-md font-bold text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span v-if="loading" class="flex items-center justify-center gap-2">
              <span class="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
              Signing In...
            </span>
            <span v-else>Sign In</span>
          </button>
        </form>

        <!-- Registration Link -->
        <div v-if="passwordLogin" class="mt-4 pt-4 border-t border-neutral-100 dark:border-stone-700 text-center">
          <p class="text-sm text-neutral-600 dark:text-stone-400 mb-2">No account?</p>
          <router-link to="/register" class="text-primary-600 dark:text-primary-400 font-medium hover:text-primary-700 dark:hover:text-primary-300">
            Create organization
          </router-link>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div class="mt-6 text-center">
      <p class="text-xs text-neutral-400 dark:text-stone-500">© 2024 BrewLedger Console</p>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import axios from 'axios';
import { AuthService } from '../services/AuthService';
import { SyncService } from '../services/SyncService';
import { useSession } from '../composables/useSession';
import { API_BASE_URL, getRuntimeConfig } from '../config';

const router = useRouter();
const { query } = useRoute();
const expired = 'expired' in query;

const SSO_ERRORS = {
  unavailable: 'The sign-in service cannot be reached right now. Try again in a moment.',
  expired: 'That took too long. Try signing in again.',
  denied: 'Sign-in was cancelled or refused.',
  no_access: 'You are signed in, but none of your groups has access to a brewery. Ask an admin to add you.',
  email_unverified: 'There is already an account with your email address, but the sign-in service has not verified that the address is yours. Ask your administrator.'
};
const ssoName = ref(null);
const passwordLogin = ref(true);
const finishing = ref('sso' in query);
// After signing out, ask who is signing in; on a shared tablet it may be someone else
const ssoUrl = computed(() => `${API_BASE_URL}/auth/oidc/login${sessionStorage.getItem('signedOut') ? '?ask=1' : ''}`);

const open = async (session) => {
  await setSession({ ...session, deviceId: await AuthService.getDeviceId() });
  sessionStorage.removeItem('signedOut');
  SyncService.sync();
  router.push('/dashboard');
};
const { setSession } = useSession();
const email = ref('');
const password = ref('');
const error = ref(query.sso_error ? SSO_ERRORS[query.sso_error] || 'Sign-in failed. Try again, or ask your administrator.' : '');
const loading = ref(false);

const login = async () => {
  loading.value = true;
  error.value = '';
  
  try {
    const res = await axios.post(`${API_BASE_URL}/auth/login`, {
      email: email.value,
      password: password.value
    });

    await open(res.data);
  } catch (e) {
    error.value = e.response?.data?.error || (e.response ? 'Login failed' : 'Could not reach the server. You need a connection to sign in.');
  } finally {
    loading.value = false;
  }
};

onMounted(async () => {
  try {
    const config = await getRuntimeConfig();
    ssoName.value = config.ssoName || null;
    passwordLogin.value = config.passwordLogin !== false;
  } catch (e) {
    console.warn('Could not load sign-in options', e);
  }
  if (!finishing.value) return;
  try {
    await open((await axios.post(`${API_BASE_URL}/auth/oidc/session`)).data);
  } catch (e) {
    error.value = e.response?.data?.error || 'Could not reach the server. Try again.';
  } finally {
    finishing.value = false;
  }
});
</script>
