// Проверка входа в игру из «Моей памяти» (Playwright, 375×812): слой запуска → «Начать» → попап → «Пальцами» → сцена игры.
// Запуск: npx vite --port 5411 --strictPort; PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node _stand/race/shoot-learn.mjs (OUT=/tmp/race-learn, ADMIN=1, FEW=1)
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const OUT = process.env.OUT || '/tmp/race-learn'
const q = [process.env.ADMIN === '1' ? 'admin=1' : '', process.env.FEW === '1' ? 'few=1' : ''].filter(Boolean).join('&')
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['microphone'] })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message) })
await page.goto(`${process.env.BASE || 'http://localhost:5411/_stand/race/learn.html'}?${q}`)
await page.waitForSelector('[data-testid="race-sheet"]', { timeout: 30000 })
await page.waitForTimeout(800)
console.log('слой:', (await page.textContent('[data-testid="race-sheet"]')).replace(/\s+/g, ' ').slice(0, 220))
console.log('ширина страницы:', await page.evaluate(() => document.documentElement.scrollWidth))
await page.screenshot({ path: `${OUT}/sheet.png` })
if (await page.$('[data-testid="race-begin"]')) {
  await page.waitForSelector('[data-testid="race-begin"]:not([disabled])', { timeout: 30000 })
  await page.click('[data-testid="race-begin"]')
  await page.waitForSelector('[data-testid="race-ask-scene"]', { timeout: 10000 })
  await page.screenshot({ path: `${OUT}/ask.png` })
  await page.click('[data-testid="race-ask-tap"]')
  await page.waitForSelector('[data-testid="wl"]', { timeout: 10000 })
  await page.waitForTimeout(6000)
  await page.screenshot({ path: `${OUT}/game.png` })
  console.log('игра открыта')
}
console.log('ошибок страницы:', errors.length)
await browser.close()
