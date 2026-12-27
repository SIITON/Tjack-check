import { createApp } from 'vue'
import App from './App.vue'
import { error } from './api.js'
import '@fontsource-variable/manrope'
import './style.css'
import './training.css'
const app = createApp(App)
app.config.errorHandler = (e) => {
  if (!error.value) error.value = e.message
}
app.mount('#app')
