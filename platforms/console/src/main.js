import { createApp } from 'vue'
import { createHead } from '@vueuse/head'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import 'remixicon/fonts/remixicon.css'
import './style.css'
import App from './App.vue'
import router from './router'
import { importLegacyDatabase } from './db'

// Signing in, out or switching brewery in one tab applies to all of them
window.addEventListener('storage', ({ key, oldValue, newValue }) => {
  if ((key === 'orgId' || key === 'userId') && oldValue !== newValue) window.location.reload()
})

const app = createApp(App)
app.use(createHead())
app.use(router)

importLegacyDatabase(localStorage.getItem('orgId'))
  .catch((e) => console.error('Could not bring over data from the previous version', e))
  .finally(() => app.mount('#app'))
