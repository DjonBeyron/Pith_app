// Прохождение настоящей игры «Встряхни память» на словах поста (стенд _stand/posts/game.html, Playwright, 375×812) тапом по пилюлям.
// Цель каждого шага драйвер берёт из журнала игры («[race] голос: повтор N/M слово «…» … на пилюле «…»») — как драйвер игры-знакомства
// (_stand/race/shoot-intro.mjs). Проверяет, чем игра поста отличается от знакомства: итог без строки XP и с кнопкой «Готово», реплика итога
// (intro_done) не звучит, счётчик XP скрыт, состояние знакомства и память на устройстве не тронуты.
// Запуск: npx vite --port 5497 --strictPort; PW_CHROMIUM_PATH=… OUT=каталог node _stand/posts/shoot-game.mjs   (MISS=2,5 — шаги прохода A с ошибкой)
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const BASE = process.env.BASE || 'http://127.0.0.1:5497/_stand/posts/game.html'
const OUT = process.env.OUT || '/tmp/post-game', MISS = new Set((process.env.MISS || '').split(',').filter(Boolean).map(Number))
mkdirSync(OUT, { recursive: true })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
await ctx.addInitScript(() => { localStorage.setItem('pithy_debug', '1'); localStorage.setItem('pithy_debug_console', '1') })
const page = await ctx.newPage()
const t0 = Date.now(), log = [], steps = [], errors = []
page.on('console', m => {
  const t = m.text().replace('[PLAYER] ', '')
  if (/\[race\]|\[intro\]|\[mia\]|\[memory\]|\[cat\]/.test(t)) log.push(`${Date.now() - t0} ${t}`)
  const g = t.match(/\[race\] голос: повтор \d+\/\d+ слово «(.*?)», (?:перевод «(.*?)»|говорит слово «.*?»), на пилюле «(.*?)»/)
  if (g) steps.push({ n: steps.length, word: g[1], cap: g[3], at: Date.now(), done: false })
})
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message) })
const shot = async name => { await page.screenshot({ path: `${OUT}/post-game-${name}.png` }); console.log('shot', `${OUT}/post-game-${name}.png`) }
const root = () => page.evaluate(() => { const r = document.querySelector('[data-testid="wl"]'); return r ? { act: r.dataset.act, sid: r.dataset.sid } : null })

await page.goto(`${BASE}?xp=1`)
await page.waitForSelector('[data-testid="post-game-begin"]:not([disabled])', { timeout: 60000 })
console.log('игра:', JSON.stringify(await page.evaluate(() => window.__game)))
await shot('01-sheet')
await page.click('[data-testid="post-game-begin"]')
await page.waitForSelector('[data-testid="race-ask-scene"]', { timeout: 10000 }); await sleep(700)
await page.click('[data-testid="race-ask-tap"]')
await page.waitForSelector('[data-testid="wl"]', { timeout: 15000 })
await sleep(1500); await shot('02-start')
console.log('счётчик XP игры:', JSON.stringify(await page.evaluate(() => { const el = document.querySelector('.wlXp'); return el ? { visibility: getComputedStyle(el).visibility } : 'нет в разметке' })))
let passA = 0, shotA = false, shotB = false
const seen = new Set(), end = Date.now() + 240000
while (Date.now() < end) {
  if (await page.$('[data-testid="race-summary"]')) break
  if (await page.evaluate(() => window.__post)) break
  const r = await root()
  if (r?.sid) seen.add(r.sid)
  const st = steps.find(s => !s.done)
  if (st && r && Date.now() - st.at > 700) {
    const pill = await page.evaluate(cap => { const el = [...document.querySelectorAll('.wlPill[data-held][data-cap]:not([data-fail]):not([data-lock]):not([data-rise])')].filter(e => e.getAttribute('data-cap') === cap).map(e => e.getBoundingClientRect()).sort((x, y) => x.top - y.top)[0]; return el && el.top > 60 && el.bottom < 640 ? { x: el.left + el.width / 2, y: el.top + el.height / 2 } : null }, st.cap)
    if (pill) {
      st.done = true
      const inA = r.sid === 'sprint', skip = inA && MISS.has(passA)
      if (inA) passA += 1
      if (inA && !shotA) { shotA = true; await shot('10-pass-a') }
      if (r.act === 'catch' && !shotB) { shotB = true; await shot('11-pass-b') }
      if (skip) console.log(`шаг ${st.n}: «${st.word}» — пропускаю (ошибка)`)
      else await page.touchscreen.tap(pill.x, pill.y)
    }
  }
  await sleep(70)
}
let summary = null
if (await page.$('[data-testid="race-summary"]')) {
  await page.waitForFunction(() => { const el = document.querySelector('[data-testid="race-summary"]'); return el && getComputedStyle(el).opacity === '1' && getComputedStyle(el).visibility !== 'hidden' }, null, { timeout: 20000 }).catch(() => {})
  await sleep(1200); await shot('30-summary')
  summary = await page.evaluate(() => ({ xpRow: !!document.querySelector('[data-testid="race-summary-xp"]'), buttons: [...document.querySelectorAll('[data-testid="race-summary"] button')].map(b => b.textContent.trim()), text: document.querySelector('[data-testid="race-summary"]').innerText.replace(/\s+/g, ' ').slice(0, 200) }))
  await page.click('[data-testid="race-done"]'); await sleep(1500)
}
const res = await page.evaluate(() => ({ post: window.__post, intro: JSON.parse(localStorage.getItem('pithy_intro_v1') || 'null'), resume: localStorage.getItem('pithy_race_resume_v1'), guestMemory: Object.keys(localStorage).filter(k => /memory|guest_words/i.test(k)), postGameClass: document.documentElement.classList.contains('postGame'), scroll: document.documentElement.scrollWidth, game: !!document.querySelector('[data-testid="wl"]') }))
writeFileSync(`${OUT}/post-game-log.txt`, log.join('\n'))
console.log('стадии:', [...seen].join(' → '), '· шагов:', steps.length, '· тапов:', steps.filter(s => s.done).length)
console.log('итог на экране:', JSON.stringify(summary))
console.log('реплики Пита в журнале:', JSON.stringify([...new Set(log.flatMap(l => l.match(/intro_\w+|race_done\w*|race_start\w*/g) ?? []))]))
console.log('после игры:', JSON.stringify(res))
console.log('ошибки страницы:', errors.length)
await ctx.close(); await browser.close()
