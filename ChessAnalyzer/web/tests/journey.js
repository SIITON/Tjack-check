import { chromium } from 'playwright-core'
import { readFileSync, mkdirSync } from 'node:fs'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { Store } from '../../server/src/db/store.js'
import { api } from '../../server/src/api.js'
import { Worker } from '../../server/src/queue/worker.js'
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const db = new Store()
const worker = new Worker(db)
const server = api(worker, {}, () => {
  throw Error('Live HTTP not allowed')
}).listen(0, '127.0.0.1')
await once(server, 'listening')
const host = 'http://127.0.0.1:' + server.address().port
const out = resolve('../.local/screens')
mkdirSync(out, { recursive: true })
const external = [],
  errors = []
let browser, page
async function shot(name) {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: out + '/' + name + '.png', fullPage: true })
  const width = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  assert.ok(width <= 1, name + ' overflow ' + width)
  if (!(await page.evaluate(() => !!window.axe))) await page.evaluate(axe)
  const violations = await page.evaluate(async () =>
    (await window.axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map(
      (v) => [v.id, v.nodes.length, v.nodes[0].html.slice(0, 120), v.nodes[0].failureSummary],
    ),
  )
  console.log(name, violations)
  assert.deepEqual(violations, [])
}
const button = (name) => page.getByRole('button', { name, exact: true })
async function go(path) {
  await page.goto(host + '/#/' + path)
  await page.waitForTimeout(300)
}
try {
  worker.start()
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
  page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: 'sv-SE' })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (route) => {
    if (
      route
        .request()
        .url()
        .startsWith(host + '/')
    )
      return route.continue()
    external.push(route.request().url())
    return route.abort()
  })
  await go('games')
  await page.locator('.sample').waitFor()
  await shot('desktop')
  await go('import')
  const field = page.locator('textarea')
  await field.fill('[White "Test"]\n[Black "Prov"]\n[Result "*"]\n1.e4 *')
  await button('Förhandsvisa').click()
  await page.getByText('0 av 1 godkända').waitFor()
  await field.fill(readFileSync('../tests/mate.pgn', 'utf8'))
  await button('Förhandsvisa').click()
  await button('Importera godkända').click()
  await page.getByText('Öppna →').click()
  await button('Analysera').click()
  await page.getByText('Markera som granskat').waitFor({ timeout: 60000 })
  await page.keyboard.press('ArrowRight')
  await button('Nästa').click()
  await page.getByText('Efter e5', { exact: false }).waitFor()
  await button('Fördjupa draget').click()
  await page.getByText('Djupkontroll', { exact: true }).waitFor({ timeout: 30000 })
  await button('Nästa eget drag').click()
  await page.getByRole('heading', { name: 'Tillåter matt' }).waitFor()
  const arrow = page.locator('.board-arrow g')
  assert.match(await arrow.getAttribute('transform'), /translate\(650 650\)/)
  await button('Vänd brädet').click()
  assert.match(await arrow.getAttribute('transform'), /translate\(150 150\)/)
  await button('Vänd brädet').click()
  await shot('analysis')
  await page.locator('.route.best').click()
  await button('Framåt i varianten').click()
  await shot('best')
  await page.locator('.route.danger').click()
  await button('Spela upp').click()
  await page.locator('.playback p').filter({ hasText: 'Schackmatt' }).waitFor()
  await button('Stäng variant').click()
  await button('Föregående').click()
  await button('Noteringar').click()
  await page.locator('textarea').fill('Kontrollera diagonalen')
  await page.waitForTimeout(900)
  await page.reload()
  await button('Nästa').click()
  await button('Nästa').click()
  await button('Noteringar').click()
  assert.equal(await page.locator('textarea').inputValue(), 'Kontrollera diagonalen')
  await page.setViewportSize({ width: 390, height: 844 })
  await button('Drag').click()
  await button('Nästa').click()
  await shot('phone')
  await page.locator('.route.best').click()
  await button('Framåt i varianten').click()
  await shot('phone-best')
  await button('Stäng variant').click()
  await page.getByText('Försök igen', { exact: true }).click()
  await page.getByText('Vad spelar du här?').waitFor()
  assert.equal(await page.locator('.board-arrow,.insight,.playback').count(), 0)
  await shot('practice')
  await button('g2 vit bonde').click()
  await button('g4 tom').click()
  await page.getByText('Ditt drag', { exact: false }).first().waitFor()
  await shot('answer')
  await page.locator('.practice-routes button').last().click()
  await button('Framåt i varianten').click()
  await button('Stäng variant').click()
  for (const path of ['games', 'review', 'players', 'stats', 'queue', 'settings', 'import']) {
    await go(path)
    await shot('mobile-' + path)
  }
  await go('stats')
  await button('Turneringstabell').click()
  await page.getByText('Ronder', { exact: false }).waitFor()
  await shot('standings')
  await go('players')
  await page.getByPlaceholder('Namn på Chess.com').fill('FixtureWhite')
  await button('Lägg till vän').click()
  await page.getByText('FixtureWhite', { exact: false }).first().waitFor()
  await page.reload()
  await page.getByText('FixtureWhite', { exact: false }).first().waitFor()
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  console.log('Journey complete. No external browser requests.')
} catch (e) {
  if (page) await page.screenshot({ path: out + '/error.png', fullPage: true })
  console.log(errors, external)
  throw e
} finally {
  await browser?.close()
  server.close()
  await worker.stop()
  db.close()
}
