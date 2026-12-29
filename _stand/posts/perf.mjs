// Замер постов ленты на стенде _stand/posts/perf.html: 60 копий слайда поста, CPU 4× (эмуляция Galaxy A50, см. CLAUDE.md → «Целевые
// устройства»). Считает: узлы DOM (всего и на пост), живые анимации (document.getAnimations()), время монтирования, смену поста на
// экране, кадры прокрутки (доля кадров дольше 16,7 / 50 мс), слушатели событий и загруженные картинки.
// Запуск: npx vite --port 5497 --strictPort; PW_CHROMIUM_PATH=… node _stand/posts/perf.mjs   (RATE=4 — замедление CPU, N=60)
import { chromium } from '@playwright/test'
const BASE = process.env.BASE || 'http://127.0.0.1:5497/_stand/posts/perf.html', RATE = Number(process.env.RATE || 4), N = Number(process.env.N || 60)
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: ['--no-sandbox'] })
for (const mode of ['live', 'all']) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page)
  await page.goto(`${BASE}?n=1&mode=${mode}`); await page.waitForSelector('[data-testid="post-slide"]') // прогрев: модули Vite в кэше
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE })
  await page.goto(`${BASE}?n=${N}&mode=${mode}`); await page.waitForSelector('[data-testid="post-slide"]')
  await page.waitForTimeout(1500)
  const dom = await page.evaluate(() => {
    const posts = [...document.querySelectorAll('[data-testid="post-slide"]')], per = posts.map(p => p.querySelectorAll('*').length + 1).sort((a, b) => a - b)
    return { mount: window.__mount, posts: posts.length, nodes: document.querySelectorAll('#list *').length, perMin: per[0], perMax: per.at(-1), anims: document.getAnimations().length, imgs: document.images.length, imgsLoaded: [...document.images].filter(i => i.complete && i.naturalWidth > 0).length, audio: document.querySelectorAll('audio, video').length }
  })
  const listeners = (await cdp.send('Runtime.evaluate', { expression: 'document.querySelectorAll("#list *").length' })) && await page.evaluate(() => [...document.querySelectorAll('#list *')].filter(el => el.onscroll).length)
  const swap = mode === 'live' ? await page.evaluate(async () => { const out = []; for (let i = 1; i <= 10; i++) { const t = performance.now(); window.__setActive(i); out.push(performance.now() - t); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))) } out.sort((a, b) => a - b); return { med: Math.round(out[5] * 10) / 10, max: Math.round(out.at(-1) * 10) / 10 } }) : null
  // прокрутка: 3 с программного скролла по ленте, длительность кадров по requestAnimationFrame (в стенде, не в приложении)
  const frames = await page.evaluate(() => new Promise(done => {
    const el = document.getElementById('list'); el.style.scrollSnapType = 'none'; el.scrollTop = 0
    const d = []; let last = performance.now(); const t0 = last
    const step = now => { d.push(now - last); last = now; el.scrollTop += 24; if (now - t0 < 3000) requestAnimationFrame(step); else { d.shift(); d.sort((a, b) => a - b); done({ frames: d.length, med: Math.round(d[d.length >> 1] * 10) / 10, p95: Math.round(d[Math.floor(d.length * 0.95)] * 10) / 10, max: Math.round(d.at(-1) * 10) / 10, over17: d.filter(x => x > 17.5).length, over50: d.filter(x => x > 50).length }) } }
    requestAnimationFrame(step)
  }))
  console.log(`режим ${mode}, CPU ${RATE}×, копий ${N}:`, JSON.stringify({ ...dom, scrollListeners: listeners, swap, scroll: frames }))
  await ctx.close()
}
await browser.close()
