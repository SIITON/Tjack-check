import { Store } from './db/store.js'
import { api } from './api.js'
import { Worker } from './queue/worker.js'
const db = new Store(process.env.DATA_DIR || './data')
const worker = new Worker(db)
const port = Number(process.env.PORT || 8080)
const server = api(worker).listen(
  port,
  process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1',
  () => console.log('Efterdrag · ' + port),
)
const daily = setInterval(() => db.backup(), 86400000)
worker.start()
let closing = false
async function close() {
  if (closing) return
  closing = true
  clearInterval(daily)
  await Promise.all([new Promise((resolve) => server.close(resolve)), worker.stop()])
  db.close()
}
process.on('SIGINT', close)
process.on('SIGTERM', close)
