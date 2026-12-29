// Проверка выхода посреди игры «Встряхни память» (Playwright, 375×812) на стенде _stand/race/learn.html: игра пальцами идёт сама (пилюли уходят промахом), драйвер выходит
// рано (EARLY=1: в первые секунды — меньше 30 %, ничего не пишется) или после WAIT мс, затем читает журнал «[memory] выход…» и точку «Продолжить игру» в localStorage.
// Запуск: npx vite --port 5412 --strictPort; PW_CHROMIUM_PATH=… node _stand/race/shoot-leave.mjs   (WAIT=90000, EARLY=1, OUT=/tmp/race-leave)
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const OUT = process.env.OUT || '/tmp/race-leave', WAIT = Number(process.env.WAIT || 90000), EARLY = process.env.EARLY === '1'
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['microphone'] })
await ctx.addInitScript(() => { localStorage.setItem('pithy_debug', '1'); localStorage.setItem('pithy_debug_console', '1') })
const page = await ctx.newPage()
const log = []
page.on('console', m => { const t = m.text(); if (/\[memory\]|\[race\] (раунд|проход)|\[plan\]/.test(t)) log.push(t.replace('[PLAYER] ', '')) })
page.on('pageerror', e => console.log('PAGEERROR', e.message))
await page.goto(process.env.BASE || 'http://localhost:5412/_stand/race/learn.html')
await page.waitForSelector('[data-testid="race-begin"]:not([disabled])', { timeout: 60000 })
await page.click('[data-testid="race-begin"]')
await page.waitForSelector('[data-testid="race-ask-scene"]', { timeout: 10000 })
await page.click('[data-testid="race-ask-tap"]')
await page.waitForSelector('[data-testid="wl"]', { timeout: 10000 })
await page.waitForTimeout(EARLY ? 9000 : WAIT)
const back = await page.$('[data-testid="wl-close"]')
console.log('кнопка выхода:', !!back)
if (back) await back.click()
await page.waitForTimeout(600)
if (await page.$('[data-testid="wl-pause-exit"]')) await page.click('[data-testid="wl-pause-exit"]')
await page.waitForTimeout(2500)
const point = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('pithy_race_resume_v1')) } catch { return null } })
console.log(log.join('\n'))
console.log('закрыт слой:', await page.evaluate(() => window.__closed), '· точка:', point ? JSON.stringify({ who: point.who, day: point.day, stage: point.stage, share: Math.round(point.share * 100), sent: point.sent }) : 'нет')
await page.screenshot({ path: `${OUT}/leave.png` })
await browser.close()
