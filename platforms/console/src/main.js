import { createApp } from 'vue'
import { createHead } from '@vueuse/head'
import './style.css'
import App from './App.vue'
import router from './router'
import { importLegacyDatabase } from './db'

const app = createApp(App)
app.use(createHead())
app.use(router)

importLegacyDatabase(localStorage.getItem('orgId'))
  .catch((e) => console.error('Could not bring over data from the previous version', e))
  .finally(() => app.mount('#app'))
