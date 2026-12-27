import { createApp } from 'vue'
import App from './App.vue'
import { error } from './api.js'
import '@fontsource-variable/manrope'
import './style.css'
import './training.css'
import { t, tr } from './i18n.js'
const app = createApp(App)
app.config.globalProperties.$t = t
app.config.globalProperties.$tr = tr
app.config.errorHandler = (e) => {
  if (!error.value) error.value = e.message
}
app.mount('#app')
