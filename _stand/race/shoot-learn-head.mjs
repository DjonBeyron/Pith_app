// Снимки шапки «Моей памяти» (Playwright): главная кнопка «Повторить» и строка игры во всех состояниях, 375×812 и 320×568; проверка горизонтального скролла.
// Запуск: npx vite --port 5412 --strictPort; PW_CHROMIUM_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome OUT=/tmp/learn-head node _stand/race/shoot-learn-head.mjs
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const OUT = process.env.OUT || '/tmp/learn-head', BASE = process.env.BASE || 'http://localhost:5412/_stand/race/learn-head.html'
mkdirSync(OUT, { recursive: true })
const SHOTS = [['due-game', 'state=due'], ['game-only', 'state=sleep'], ['few-words', 'state=few'], ['few-unvoiced', 'state=few&unvoiced=1'], ['admin', 'state=few&admin=1&unvoiced=1'], ['admin-due', 'state=due&admin=1'], ['resume', 'state=resume']]
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: ['--no-sandbox'] })
let bad = 0
for (const [w, h] of [[375, 812], [320, 568]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
  for (const [name, q] of SHOTS) {
    const page = await ctx.newPage()
    page.on('pageerror', e => { bad++; console.log('PAGEERROR', name, e.message) })
    await page.goto(`${BASE}?${q}`)
    await page.waitForSelector('.lrMain', { timeout: 30000 })
    await page.waitForTimeout(900)
    const info = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, text: document.querySelector('.lrMain').innerText.replace(/\s+/g, ' '), cta: document.querySelectorAll('.lrCta').length, launch: document.querySelectorAll('[data-testid="race-launch"],[data-testid="race-resume"]').length, say: document.querySelectorAll('[data-testid="say-aloud-launch"]').length,
      ctaH: document.querySelector('.lrCta')?.getBoundingClientRect().height ?? 0, rowH: document.querySelector('.rcAltBtn')?.getBoundingClientRect().height ?? 0, ctaFont: document.querySelector('.lrCta') ? getComputedStyle(document.querySelector('.lrCta')).fontSize : '', rowFont: document.querySelector('.rcAltBtn') ? getComputedStyle(document.querySelector('.rcAltBtn')).fontSize : '' }))
    if (info.sw > w) { bad++; console.log('СКРОЛЛ', name, w, info.sw) }
    console.log(`${w} ${name}: ${JSON.stringify(info)}`)
    await page.screenshot({ path: `${OUT}/learn-${name}-${w}.png` })
    if (name === 'resume' && w === 375) {
      await page.click('[data-testid="race-resume"]')
      await page.waitForSelector('[data-testid="race-sheet"]', { timeout: 30000 })
      await page.waitForTimeout(600)
      console.log('слой продолжения:', (await page.textContent('[data-testid="race-sheet"]')).replace(/\s+/g, ' ').slice(0, 260))
      await page.screenshot({ path: `${OUT}/learn-resume-sheet-${w}.png` })
    }
    await page.close()
  }
  await ctx.close()
}
console.log('проблем:', bad)
await browser.close()
