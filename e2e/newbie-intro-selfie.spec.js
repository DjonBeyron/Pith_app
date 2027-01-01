import { test, expect } from './fixtures.js'
import { prepareNewbie } from './helpers/newbieSteps.js'
import { stubIntroModules } from './helpers/introStubs.js'
import { pitSlide, pitLine, anyPitSlide, openFeed, toPit, nextSlide } from './helpers/introSteps.js'
import { INTRO_LINES, FEED_LINES_OF } from '../src/features/pitrace/intro/introLines.js'

// Слайд Пита — ролик: живая сцена штатного плеера сцен ленты. Проверяем звук (проект newbie — «iPhone»: аудио сцен жестом на видео
// не открывается, как на настоящем iOS), правило «рот двигается только под звук», субтитры только без звука, один круг со звуком и цену слайда.
// SHOTS=каталог — серия кадров во время реплики (посмотреть глазами).
test.use({ viewport: { width: 375, height: 812 } })

const SHOTS = process.env.SHOTS
const WEAK_KEY = 'pithy_weak_device_v6' // shared/lib/deviceTier.js: '0' — обычное устройство, '1' — слабое (lite)
const VOICE = 'https://pub-e2etest.r2.dev/intro/'
const voiced = q => {
  if (!q.includes('rotate_cat_lines')) return []
  const lines = Object.fromEntries(Object.values(FEED_LINES_OF).flat().map(id => { const text = INTRO_LINES.find(l => l.id === id).text; return [id, { text, url: `${VOICE}${id}.wav`, duration: 1, words: text.split(' ').map((w, i, a) => ({ w, t: i / a.length, e: (i + 0.8) / a.length })) }] }))
  return { value: { lines } }
}
// Тихий WAV на 1 с (8 кГц, моно, 8 бит) — «файл озвучки»
const wav = () => { const n = 8000, b = Buffer.alloc(44 + n, 128); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b }
const spyAudio = () => {
  window.__aud = []
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function () { window.__aud.push({ el: this, tag: this.tagName, muted: this.muted || this.volume === 0, src: this.src || this.currentSrc }); return play.call(this) }
}
// Запуски со звуком именно реплик Пита: файл каталога по ссылке или blob подкачки (видео ленты и прогрев тишиной сюда не попадают)
const voicePlays = page => page.evaluate(() => window.__aud.filter(a => !a.muted && (/intro_/.test(a.src) || a.src.startsWith('blob:'))).map(a => a.tag))
const audible = async page => (await voicePlays(page)).length
const sounding = page => page.evaluate(() => window.__aud.filter(a => !a.el.paused && !a.el.muted && a.el.volume > 0 && (/intro_/.test(a.el.currentSrc) || a.el.currentSrc.startsWith('blob:'))).length)
const routeVoice = (page, asked = []) => page.route(/pub-e2etest\.r2\.dev/, r => { asked.push(new URL(r.request().url()).pathname); return r.fulfill({ status: 200, contentType: 'audio/wav', body: wav(), headers: { 'access-control-allow-origin': '*' } }) })
const endless = page => pitSlide(page).evaluate(el => el.getAnimations({ subtree: true }).filter(a => a.effect?.getComputedTiming().iterations === Infinity && a.playState === 'running').map(a => a.animationName))
const status = page => pitSlide(page).locator('.scn').getAttribute('data-status')
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null)
const face = page => pitSlide(page).locator('.scn [data-skin="kit"]').getAttribute('data-face')
// Форма рта, которую ставит липсинк (mouthDriver.setMouth): closed — рот закрыт; рисунок закрытого рта при этом зависит от эмоции
const mouth = page => pitSlide(page).locator('.scn [data-skin="kit"]').evaluate(el => `${el.getAttribute('data-mouth') ?? 'closed'}/${el.getAttribute('data-vis') ?? ''}`)

test('не озвучено: субтитры по кругу, рот закрыт и неподвижен, Пит живёт (idle в бюджете); ушли — всё заморожено', async ({ page }) => {
  await page.addInitScript(k => localStorage.setItem(k, '0'), WEAK_KEY)
  await prepareNewbie(page)
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
  await toPit(page)
  await expect(pitSlide(page).locator('.scn--live')).toBeVisible({ timeout: 8000 })
  await expect(pitSlide(page)).toHaveAttribute('data-voiced', '0')
  await expect(pitSlide(page)).toHaveAttribute('data-subs', '1')
  await expect(pitSlide(page).locator('.feedSoundChip')).toBeHidden() // озвучки нет — включать нечего
  await expect(pitLine(page).first()).toBeVisible()
  const seen = { mouth: new Set(), face: new Set(), line: [] }
  for (let i = 0; i < 40; i++) {
    seen.mouth.add(await mouth(page)); seen.face.add(await face(page)); seen.line.push(await pitLine(page).first().textContent().catch(() => ''))
    if (i === 6) await shot(page, 'nosound-subs-375')
    await page.waitForTimeout(250)
  }
  expect(seen.mouth.size, 'в тишине рот не двигается').toBe(1)
  expect(seen.face.size, 'лицо меняется от реплики к реплике').toBeGreaterThan(1)
  const first = seen.line[0], back = seen.line.findIndex((t, i) => i > 0 && t === first && seen.line[i - 1] !== first)
  expect(new Set(seen.line).size, 'реплики идут по времени и без звука').toBeGreaterThan(1)
  expect(back, 'без звука сцена идёт по кругу').toBeGreaterThan(0)
  const names = await endless(page)
  const live = await pitSlide(page).evaluate(el => ({ scenes: document.querySelectorAll('.scn--live').length, nodes: el.querySelectorAll('.scn *').length, all: el.querySelectorAll('*').length }))
  console.log('ЦЕНА слайда Пита (живой, обычное устройство):', JSON.stringify(live), 'бесконечные:', names.join(','))
  expect(live.scenes).toBe(1); expect(live.nodes).toBeLessThanOrEqual(250); expect(names.length).toBeGreaterThan(0); expect(names.length).toBeLessThanOrEqual(9)
  expect(names.filter(n => n === 'introBeltRun').length, 'конвейер — одна анимация на всю ленту').toBe(1)
  await nextSlide(page)
  await page.waitForTimeout(400)
  const idle = await anyPitSlide(page).evaluate(el => ({ live: el.querySelectorAll('.scn--live').length, nodes: el.querySelectorAll('*').length, anims: el.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length }))
  console.log('ЦЕНА слайда Пита (неактивный):', JSON.stringify(idle))
  expect(idle.live, 'сосед — статичный кадр, режиссёра нет').toBe(0); expect(idle.anims, 'анимаций у неактивного слайда').toBe(0)
})

test('озвучено, звук ленты включён на ВИДЕО (iPhone): на слайде Пита звук идёт сам, субтитров нет, рот под звук; один раз — потом Пит молча живёт', async ({ page }) => {
  await page.addInitScript(k => localStorage.setItem(k, '0'), WEAK_KEY)
  await page.addInitScript(spyAudio)
  const asked = []
  await routeVoice(page, asked)
  await prepareNewbie(page, { stub: { tables: { app_settings: voiced } } })
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
  await page.locator('.feedSlideWrapActive .feedSoundChip').click() // звук ленты включают на ролике, а не на слайде Пита
  await toPit(page)
  await expect(pitSlide(page)).toHaveAttribute('data-voiced', '1', { timeout: 8000 })
  await expect.poll(() => audible(page), { timeout: 15_000, message: 'реплика играет со звуком без тапа по слайду' }).toBeGreaterThan(0)
  expect(asked.some(p => p.includes('intro_invite_hi')), 'файл первой реплики каталога запрошен').toBe(true)
  await expect(pitSlide(page)).toHaveAttribute('data-subs', '0')
  await expect(pitLine(page)).toBeHidden() // звук идёт — субтитров нет
  await expect(pitSlide(page).locator('.feedSoundChip')).toBeHidden()
  const talk = new Set()
  for (let i = 0; i < 6; i++) { talk.add(await mouth(page)); await shot(page, `sound-talk-${i}`); await page.waitForTimeout(170) }
  expect(talk.size, 'под звук рот двигается').toBeGreaterThan(1)
  await expect.poll(() => status(page), { timeout: 15_000, message: 'со звуком сцена доигрывает и останавливается' }).toBe('ended')
  const plays = await audible(page)
  expect(plays, 'прозвучали все три реплики').toBe(3)
  const after = new Set(), blink = new Set()
  for (let i = 0; i < 12; i++) {
    after.add(await mouth(page)); blink.add(await pitSlide(page).locator('.scn .cat-eyes').first().evaluate(el => getComputedStyle(el).transform))
    if (i % 3 === 0) await shot(page, `sound-after-${i / 3}`)
    await page.waitForTimeout(250)
  }
  expect(after.size, 'после реплики рот закрыт и неподвижен').toBe(1)
  expect(await audible(page), 'по кругу со звуком не повторяет').toBe(plays)
  expect(await status(page)).toBe('ended')
  const names = await endless(page)
  expect(names.length, 'Пит после реплики живёт: idle-анимации идут').toBeGreaterThan(2); expect(names.length).toBeLessThanOrEqual(9)
  await expect(pitLine(page)).toBeHidden()
  await nextSlide(page)
  await expect.poll(() => sounding(page), { timeout: 5000 }).toBe(0)
  await page.keyboard.press('ArrowUp') // назад на слайд Пита (он уже «вернуться можно» — свои реплики)
  await expect(pitSlide(page)).toBeVisible()
  await expect.poll(() => audible(page), { timeout: 15_000, message: 'новый заход на слайд — реплика звучит снова' }).toBeGreaterThan(plays)
})

test('озвучено, звук выключен: субтитры и чип «Включить звук», рот закрыт; тап по чипу — Пит говорит файлами каталога; ушли — звук стоп', async ({ page }) => {
  await page.addInitScript(spyAudio)
  const asked = []
  await routeVoice(page, asked)
  await prepareNewbie(page, { stub: { tables: { app_settings: voiced } } })
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
  await toPit(page)
  await expect(pitSlide(page)).toHaveAttribute('data-voiced', '1', { timeout: 8000 })
  const chip = pitSlide(page).locator('.feedSoundChip')
  await expect(chip).toBeVisible({ timeout: 8000 })
  await expect(pitSlide(page)).toHaveAttribute('data-subs', '1')
  await expect(pitLine(page).first()).toBeVisible()
  const quiet = new Set()
  for (let i = 0; i < 10; i++) { quiet.add(await mouth(page)); await page.waitForTimeout(200) }
  expect(quiet.size, 'звук выключен — рот не двигается, хотя файл идёт приглушённым').toBe(1)
  expect(await audible(page), 'без включённого звука слайд не звучит').toBe(0)
  await shot(page, 'sound-chip-375')
  await chip.click()
  await expect.poll(() => audible(page), { timeout: 15_000, message: 'после «Включить звук» реплика играет со звуком' }).toBeGreaterThan(0)
  await expect(pitSlide(page)).toHaveAttribute('data-subs', '0')
  expect(asked.some(p => p.includes('intro_invite')), 'файл реплики каталога запрошен').toBe(true)
  await nextSlide(page)
  await expect.poll(() => sounding(page), { timeout: 5000, message: 'ушли со слайда — звук остановлен' }).toBe(0)
})

test('слабое устройство: ни одной бесконечной анимации на слайде (Пит и конвейер — статичный кадр), реплики идут субтитрами', async ({ page }) => {
  await page.addInitScript(k => localStorage.setItem(k, '1'), WEAK_KEY)
  await prepareNewbie(page)
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
  await toPit(page)
  await expect(pitSlide(page).locator('.scn--lite')).toBeVisible({ timeout: 8000 })
  const seen = new Set()
  for (let i = 0; i < 12; i++) { seen.add(await pitLine(page).first().textContent().catch(() => '')); await page.waitForTimeout(250) }
  expect(seen.size, 'реплики идут и на слабом устройстве').toBeGreaterThan(1)
  const names = await endless(page)
  const nodes = await pitSlide(page).evaluate(el => el.querySelectorAll('.scn *').length)
  console.log('ЦЕНА слайда Пита (живой, слабое устройство):', JSON.stringify({ nodes, endless: names }))
  expect(names, 'на слабом устройстве бесконечных анимаций нет').toEqual([]); expect(nodes).toBeLessThanOrEqual(250)
  await shot(page, 'weak-375')
})

test('iPhone отказал запасному элементу в автозапуске: слайд не молчит загадочно — субтитры, рот закрыт, чип «Включить звук»; тап — звук', async ({ page }) => {
  await page.addInitScript(spyAudio)
  await page.addInitScript(() => { // как настоящий отказ iOS: <video> с репликой без жеста не запускается
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () { return this.tagName === 'VIDEO' && !this.muted && (/intro_/.test(this.src) || this.src.startsWith('blob:')) ? Promise.reject(new DOMException('no gesture', 'NotAllowedError')) : play.call(this) }
  })
  await routeVoice(page)
  await prepareNewbie(page, { stub: { tables: { app_settings: voiced } } })
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
  await page.locator('.feedSlideWrapActive .feedSoundChip').click()
  await toPit(page)
  await expect(pitSlide(page)).toHaveAttribute('data-voiced', '1', { timeout: 8000 })
  const chip = pitSlide(page).locator('.feedSoundChip')
  await expect(chip, 'звук не пошёл — слайд просит жест').toBeVisible({ timeout: 10_000 })
  await expect(pitSlide(page)).toHaveAttribute('data-subs', '1')
  await expect(pitLine(page).first()).toBeVisible()
  const quiet = new Set()
  for (let i = 0; i < 8; i++) { quiet.add(await mouth(page)); await page.waitForTimeout(200) }
  expect(quiet.size, 'звука нет — рот не двигается').toBe(1)
  await chip.click()
  await expect.poll(async () => (await voicePlays(page)).filter(t => t === 'AUDIO').length, { timeout: 15_000, message: 'после тапа реплика звучит через общий <audio> сцен' }).toBeGreaterThan(0)
  await expect(pitSlide(page)).toHaveAttribute('data-subs', '0')
})
