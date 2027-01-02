// Прохождение игры-знакомства (первая игра «Встряхни память» нового пользователя) на стенде _stand/race/intro.html (Playwright, 375×812): голосом-заглушкой (window.__sayQueue) или тапом.
// Цель каждого шага драйвер берёт из журнала игры («[race] голос: повтор N/M слово «…» … на пилюле «…»»): голосом — «говорит» слово (проход A) или перевод (проход B), тапом — касается пилюли с этой подписью.
// MISS=2,5 — номера шагов прохода A (с нуля), на которых драйвер молчит (ошибки: две и больше — после прохода придёт Мия, её круг драйвер проходит так же); LEAVE=мс — выйти из игры через столько мс (брошенная игра).
// Запуск: npx vite --port 5497 --strictPort; PW_CHROMIUM_PATH=… ASK=voice|tap OUT=каталог node _stand/race/shoot-intro.mjs   (QUERY=доп. параметры стенда, NAME=приставка снимков)
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const BASE = process.env.BASE || 'http://127.0.0.1:5497/_stand/race/intro.html'
const OUT = process.env.OUT || '/tmp/race-intro', ASK = process.env.ASK || 'voice', NAME = process.env.NAME || `intro-${ASK}`
const PASS = new Set((process.env.PASS || '').split(',').filter(Boolean).map(Number)) // PASS=0,1 — на этих шагах драйвер отвечает «не знаю» (голосом — говорит, пальцами — выбирает пилюлю «не знаю»)
const MISS = new Set((process.env.MISS || '').split(',').filter(Boolean).map(Number)), LEAVE = Number(process.env.LEAVE || 0)
mkdirSync(OUT, { recursive: true })
const sleep = ms => new Promise(r => setTimeout(r, ms))
// Микрофон-заглушка: «речь» из файла — тон 400 мс через 100 мс тишины (а не гудки Chromium по умолчанию: короткий гудок игра честно отвергает как «голос короче слова»); какое слово «сказано», решает очередь window.__sayQueue
const voiceWav = () => { const rate = 16000, n = rate * 4, buf = Buffer.alloc(44 + n * 2); buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) buf.writeInt16LE((i % (rate * 0.5)) < rate * 0.4 ? Math.round(Math.sin(2 * Math.PI * 220 * i / rate) * 7000) : 0, 44 + i * 2); return buf }
writeFileSync(`${OUT}/mic-voice.wav`, voiceWav())
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: ['--no-sandbox', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${OUT}/mic-voice.wav`, '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['microphone'] })
await ctx.addInitScript(() => { localStorage.setItem('pithy_debug', '1'); localStorage.setItem('pithy_debug_console', '1') })
if (process.env.STRONG === '1') await ctx.addInitScript(k => localStorage.setItem(k, '0'), 'pithy_weak_device_v6') // STRONG=1 — стенд считает устройство сильным (полные эффекты, deviceTier.js)
await ctx.addInitScript(() => { window.__hudMax = 0; setInterval(() => { const n = parseInt(document.querySelector('[data-testid="wl-xp"]')?.textContent ?? '', 10) || 0; if (n > window.__hudMax) window.__hudMax = n }, 200) }) // что показывал счётчик XP игры
if (process.env.CPU) await ctx.addInitScript(() => { const f = window.__frames = []; const tick = t => { f.push(t); requestAnimationFrame(tick) }; requestAnimationFrame(tick) }) // CPU=4 — замер кадров (троттлинг CPU включается перед стартом)
const page = await ctx.newPage()
const t0 = Date.now(), log = [], steps = []
page.on('console', m => {
  const t = m.text().replace('[PLAYER] ', '')
  if (process.env.ALL === '1' || /\[race\]|\[intro\]|\[mia\]|\[boss\]|\[memory\]|\[cat\]/.test(t)) log.push(`${Date.now() - t0} ${t}`)
  const g = t.match(/\[race\] голос: повтор \d+\/\d+ слово «(.*?)», (?:перевод «(.*?)»|говорит слово «.*?»), на пилюле «(.*?)»/) // проход A: на пилюле слово, Пит говорит перевод; проход B: на пилюле перевод, Пит говорит слово
  const v = t.match(/\[race\] проход [AB]: «(.*?)» (верно|не успел)/) ?? t.match(/\[mia\].*?«(.*?)».*?(верно|не успел)/)
  if (v) for (const x of steps) if (x.word === v[1] && x.done) x.closed = true
  if (g) for (const x of steps) x.closed = true // новый шаг — прежние закрыты
  if (g) steps.push({ n: steps.length, word: g[1], tr: g[2] ?? g[3], cap: g[3], at: Date.now(), done: false })
})
page.on('pageerror', e => { console.log('PAGEERROR', e.message); log.push(`PAGEERROR ${e.message}`) })
const shots = new Set()
const shot = async name => { if (shots.has(name)) return; shots.add(name); await page.screenshot({ path: `${OUT}/${NAME}-${name}.png` }); console.log('shot', `${OUT}/${NAME}-${name}.png`) }
const popShots = async tag => { // POP=1 — кадры «пилюля лопнула»: серия снимков сразу после ответа «не знаю» (POPRATE=0.125 — анимации страницы замедлены на время съёмки)
  if (process.env.POP !== '1' || shots.has(`pop-${tag}-0`)) return
  const ok = await page.waitForFunction(() => !!document.querySelector('.wlPill[data-pop]'), null, { timeout: 4000, polling: 'raf' }).then(() => true, () => false)
  console.log(`лопание (${tag}): data-pop ${ok ? 'появился' : 'НЕ появился'}; узлов залпа: ${await page.evaluate(() => document.querySelectorAll('.wlPopFx').length)}, в залпе элементов: ${await page.evaluate(() => document.querySelector('.wlPopFx')?.childElementCount ?? 0)}`)
  for (let i = 0; i < 12 && ok; i++) { await shot(`pop-${tag}-${i}`); if (process.env.POPRATE) await sleep(300) }
  if (rateCdp) await rateCdp.send('Animation.setPlaybackRate', { playbackRate: 1 })
  await sleep(900)
  console.log(`после лопания (${tag}): узлов залпа осталось ${await page.evaluate(() => document.querySelectorAll('.wlPopFx').length)}, пилюль с data-pop ${await page.evaluate(() => document.querySelectorAll('.wlPill[data-pop]').length)}`)
}
let rateCdp = null
const slow = async () => { if (process.env.POP !== '1' || !process.env.POPRATE) return; rateCdp ??= await ctx.newCDPSession(page); await rateCdp.send('Animation.enable'); await rateCdp.send('Animation.setPlaybackRate', { playbackRate: Number(process.env.POPRATE) }) } // замедление — прямо перед ответом «не знаю»
const root = () => page.evaluate(() => { const r = document.querySelector('[data-testid="wl"]'); return r ? { act: r.dataset.act, sid: r.dataset.sid } : null })

await page.goto(`${BASE}?lines=1${process.env.QUERY ? `&${process.env.QUERY}` : ''}`)
if (process.env.FLOW === '1') { // весь сценарий: приглашение Пита в «ленте» → «Играем» → настоящая игра → вкладка «Память» и рассказ
  await page.waitForSelector('[data-testid="intro-slide"]', { timeout: 60000 }); await sleep(900); await shot('00-invite')
  console.log('до игры:', JSON.stringify(await page.evaluate(() => ({ ...window.__flow, learnBtn: !!document.querySelector('[data-testid="stand-learn"]'), memoryBtn: !!document.querySelector('[data-nav="learn"]') }))))
  await page.click('[data-testid="intro-play"]')
}
await page.waitForSelector('[data-testid="intro-begin"]:not([disabled])', { timeout: 60000 })
console.log('лесенка:', JSON.stringify(await page.evaluate(() => ({ source: window.__ready.source, words: window.__ready.ladder.map(w => `${w.text} ${w.level}`), dropped: window.__ready.dropped }))))
const TR = await page.evaluate(() => Object.fromEntries(window.__ready.ladder.map(w => [w.text, w.translation]))) // проход B голосом: на пилюле слово, говорить нужно перевод
await shot('01-sheet')
if (process.env.CPU) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU) }) }
const tBegin = await page.evaluate(() => performance.now())
await page.click('[data-testid="intro-begin"]')
await page.waitForSelector('[data-testid="race-ask-scene"]', { timeout: 10000 }); await sleep(700); await shot('02-ask')
await page.click(`[data-testid="race-ask-${ASK}"]`)
await page.waitForSelector('[data-testid="wl"]', { timeout: 15000 })
const g0 = Date.now(), tWl = await page.evaluate(() => performance.now())
await sleep(1500); await shot('03-start-line')
const passTimes = [] // когда драйвер ответил «не знаю» пальцами (часы страницы): замер кадров вокруг лопания
let passA = 0, seenSid = new Set(), left = false
const end = Date.now() + 240000
while (Date.now() < end) {
  if (await page.$('[data-testid="race-summary"]')) break
  if (await page.evaluate(() => window.__intro)) break
  const r = await root()
  if (r?.sid && !seenSid.has(r.sid)) { seenSid.add(r.sid); if (/-ann$|-rev$|-end$/.test(r.sid)) { await sleep(900); await shot(`10-stage-${r.sid}`) } }
  if (LEAVE && !left && Date.now() - g0 > LEAVE) { left = true; await shot('40-before-leave'); await page.click('[data-testid="wl-close"]'); await sleep(600); if (await page.$('[data-testid="wl-pause-exit"]')) { await shot('41-pause'); await page.click('[data-testid="wl-pause-exit"]') } continue }
  const open = ASK === 'voice' ? steps.find(s => s.done && !s.closed && !s.skip) : null // голос: микрофон-заглушка Chromium гудит с паузами, и заход, попавший в паузу, игра честно не засчитывает («голос короче слова») — повторяем слово, пока шаг не закрыт
  if (open && Date.now() - open.said > 450) { open.said = Date.now(); await page.evaluate(t => { if (!window.__sayQueue.length) window.__sayQueue.push(t) }, open.say) }
  const st = steps.find(s => !s.done)
  if (st && r && Date.now() - st.at > 700) { // новые пилюли шага уже на ленте (раньше внизу может ещё ехать чужой вариант прошлого шага с той же подписью)
    const pill = await page.evaluate(cap => { const el = [...document.querySelectorAll('.wlPill[data-held][data-cap]:not([data-fail]):not([data-lock]):not([data-rise])')].filter(e => e.getAttribute('data-cap') === cap).map(e => e.getBoundingClientRect()).sort((x, y) => x.top - y.top)[0]; return el && el.top > 60 && el.bottom < 640 ? { x: el.left + el.width / 2, y: el.top + el.height / 2 } : null }, st.cap) // самая верхняя пилюля с этой подписью — новая (ниже может ещё уезжать чужой вариант прошлого шага)
    if (pill) {
      st.done = true
      const inA = r.sid === 'sprint' || r.sid === 'catch', skip = inA && MISS.has(passA), pass = inA && PASS.has(passA) // проход знакомства один (catch); у прежних записей — проход A (sprint)
      if (inA) passA += 1
      await shot(`20-pill-${r.sid}`)
      if (skip) console.log(`шаг ${st.n} (${r.sid}): «${st.word}» — молчу (ошибка)`)
      else if (pass && ASK === 'tap') {
        let no = null; for (let i = 0; i < 25 && !no; i++) { no = await page.evaluate(() => { const el = [...document.querySelectorAll('.wlPill[data-held][data-cap="не знаю"]:not([data-fail]):not([data-pop])')].map(e => e.getBoundingClientRect()).sort((x, y) => x.top - y.top)[0]; return el && el.top > 40 && el.bottom < 700 ? { x: el.left + el.width / 2, y: el.top + el.height / 2 } : null }); if (!no) await sleep(60) } // вариант «не знаю» сдвинут по высоте — ждём, пока въедет в экран
        console.log(`шаг ${st.n}: «${st.word}» — выбираю «не знаю»${no ? '' : ' (пилюли «не знаю» НЕТ)'}`); await shot('22-pass-pill'); await slow(); passTimes.push(await page.evaluate(() => performance.now())); if (no) await page.touchscreen.tap(no.x, no.y); await popShots('tap')
      } else if (pass) { console.log(`шаг ${st.n}: «${st.word}» — говорю «не знаю»`); st.say = 'не знаю'; st.said = Date.now(); await slow(); await page.evaluate(t => window.__sayQueue.push(t), st.say); await popShots('voice') }
      else if (ASK === 'tap') await page.touchscreen.tap(pill.x, pill.y)
      else { st.say = r.act === 'catch' ? (TR[st.word] ?? st.tr).replace(/-/g, ' ') : st.word; st.said = Date.now(); await page.evaluate(t => window.__sayQueue.push(t), st.say) }
      st.skip = skip
      if (!skip) { await sleep(350); await shot(`21-answer-${r.sid}`) }
    }
  }
  await sleep(70)
}
if (process.env.FLOW !== '1' && await page.$('[data-testid="race-summary"]')) { // в сценарии (FLOW) экран итога игры закрыт окном Пита «Далее» — его ученик не видит
  await sleep(600); await shot('30-summary-hidden-while-line')
  await page.waitForFunction(() => { const el = document.querySelector('[data-testid="race-summary"]'); return el && getComputedStyle(el).opacity === '1' && getComputedStyle(el).visibility !== 'hidden' }, null, { timeout: 20000 }).catch(() => {})
  await sleep(1200); await shot('31-summary')
  console.log('итог на экране:', JSON.stringify(await page.evaluate(() => ({ phrase: !!document.querySelector('[data-testid="race-summary-phrase"]'), xp: !!document.querySelector('[data-testid="race-summary-xp"]'), buttons: [...document.querySelectorAll('[data-testid="race-summary"] button')].map(b => b.textContent.trim()) }))))
  const btn = await page.evaluateHandle(() => [...document.querySelectorAll('[data-testid="race-summary"] button')].find(b => /Дальше/.test(b.textContent)))
  if (btn.asElement()) await btn.asElement().click()
}
if (process.env.FLOW === '1') { // после реплики Пита: слой игры снят, вкладка «Память» появилась, идёт рассказ
  const tSaid = Date.now()
  await page.waitForSelector('[data-testid="intro-result"]', { timeout: 30000 }); await sleep(700); await shot('59-result')
  console.log('поверх всего — окно итога:', await page.evaluate(() => !!document.elementFromPoint(20, 20)?.closest('.introResult')), '· экран итога игры под ним:', !!(await page.$('[data-testid="race-summary"]'))) // окно итога: во вкладку ведёт только «Далее»
  console.log('окно итога:', JSON.stringify(await page.evaluate(() => ({ lines: [...document.querySelectorAll('[data-testid="intro-result"] .pitWinBubble')].map(e => e.textContent), buttons: [...document.querySelectorAll('[data-testid="intro-result"] button')].map(b => b.textContent), xp: document.querySelector('[data-testid="intro-result-xp"]')?.textContent ?? null, story: !!document.querySelector('[data-testid="intro-story"]'), step: JSON.parse(localStorage.getItem('pithy_intro_v1') || 'null')?.step }))))
  await sleep(2500); console.log('через 2,5 с окно на месте:', !!(await page.$('[data-testid="intro-result"]')), '· рассказ не открылся сам:', !(await page.$('[data-testid="intro-story"]')))
  await page.click('[data-testid="intro-result-next"]')
  await page.waitForSelector('[data-nav="learn"]', { timeout: 15000 }); await sleep(250); await shot('60-tab-pop')
  console.log('вкладка:', JSON.stringify(await page.evaluate(() => ({ ...window.__flow, story: !!window.__flow.story, pop: document.querySelector('[data-nav="learn"]').className, game: !!document.querySelector('[data-testid="wl"]'), sheet: !!document.querySelector('[data-testid="intro-sheet"]') }))))
  await page.waitForSelector('[data-testid="intro-story"]', { timeout: 15000 }); console.log('рассказ через', Date.now() - tSaid, 'мс после появления итога'); await sleep(500); await shot('61-story')
  const lines = []
  for (let i = 0; i < 8; i++) { lines.push(await page.textContent('.pitWinBubble--now')); if (await page.$('[data-testid="intro-story-cta"]')) break; await page.click('[data-testid="intro-story-next"]'); await sleep(200) }
  await shot('62-story-end'); console.log('рассказ:', JSON.stringify([...new Set(lines)]))
  await page.click('[data-testid="intro-story-cta"]'); await sleep(800); await shot('63-feed-after')
  console.log('после «В ленту»:', JSON.stringify(await page.evaluate(() => ({ ...window.__flow, learnBtn: !!document.querySelector('[data-testid="stand-learn"]'), memoryBtn: !!document.querySelector('[data-nav="learn"]'), game: !!document.querySelector('[data-testid="wl"]'), guestMemory: Object.keys(JSON.parse(localStorage.getItem('pithy_guest_memory_v1') || '{}')), seeded: JSON.parse(localStorage.getItem('pithy_intro_v1')).result?.seeded, levelAt: !!JSON.parse(localStorage.getItem('pithy_intro_v1')).result?.levelAt, levelFor: JSON.parse(localStorage.getItem('pithy_intro_v1')).result?.levelFor, level: JSON.parse(localStorage.getItem('pithy_level_v1') || 'null') }))))
}
if (process.env.CPU) { // кадры: от «Начать» до сцены, первые 10 с игры и вся игра
  const f = await page.evaluate(() => window.__frames), tEnd = await page.evaluate(() => performance.now())
  const stat = (a, b) => { const d = []; for (let i = 1; i < f.length; i++) if (f[i] >= a && f[i] <= b) d.push(f[i] - f[i - 1]); const s = [...d].sort((x, y) => x - y); return `кадров ${d.length}, средний ${(d.reduce((x, y) => x + y, 0) / (d.length || 1)).toFixed(1)} мс, 95 % ${(s[Math.floor(s.length * 0.95)] ?? 0).toFixed(1)}, макс ${(s.at(-1) ?? 0).toFixed(0)}, > 33 мс ${d.filter(x => x > 34).length}, > 50 мс ${d.filter(x => x > 51).length}` }
  console.log(`ЗАМЕР CPU ${process.env.CPU}×: от «Начать» до сцены ${Math.round(tWl - tBegin)} мс (с окном выбора режима)`)
  console.log('  старт, первые 10 с игры:', stat(tWl, tWl + 10000)); console.log('  вся игра:', stat(tWl, tEnd))
  passTimes.forEach((t, i) => console.log(`  «не знаю» № ${i + 1}, 800 мс после тапа:`, stat(t, t + 800)))
}
await sleep(2500); await shot('50-after')
const hudMax = await page.evaluate(() => window.__hudMax ?? 0) // наибольшее показание счётчика XP за игру (следит наблюдатель ниже)
const res = await page.evaluate(() => ({ intro: window.__intro, said: window.__said ?? null, state: JSON.parse(localStorage.getItem('pithy_intro_v1') || 'null'), resume: localStorage.getItem('pithy_race_resume_v1'), scroll: document.documentElement.scrollWidth }))
writeFileSync(`${OUT}/${NAME}-log.txt`, log.join('\n')); writeFileSync(`${OUT}/${NAME}-result.json`, JSON.stringify(res, null, 1))
const o = res.intro?.done
console.log('стадии:', [...seenSid].join(' → '))
console.log(`XP: счётчик игры показывал ${hudMax}, в итоге на устройстве ${res.state?.result?.xp ?? 'нет'}`)
console.log(o ? `ИТОГ: XP ${o.xp}, режим ${o.mode}, слов ${o.words.length}, ошибки: ${o.mistakes.map(w => `${w.word}(A:${w.a},B:${w.b},модуль ${w.moduleId},урок ${w.lessonId})`).join(', ') || 'нет'}; сигнал obs ${o.signal.obs.length}; метрики ${JSON.stringify(o.metrics).slice(0, 300)}` : `БЕЗ ИТОГА: ${JSON.stringify(res.intro)}`)
console.log('onSaid:', JSON.stringify(res.said))
console.log('состояние:', JSON.stringify({ step: res.state?.step, playedAt: !!res.state?.playedAt, result: !!res.state?.result }), '· точка «Продолжить игру»:', res.resume ?? 'нет', '· ширина страницы:', res.scroll)
console.log('реплики знакомства и Мия в журнале:\n' + log.filter(l => /intro_|\[intro\]|\[mia\]|Мия|итог/.test(l)).map(l => l.slice(0, 260)).join('\n'))
await ctx.close(); await browser.close()
