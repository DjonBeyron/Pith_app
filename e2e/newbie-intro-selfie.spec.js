import { test, expect } from './fixtures.js'
import { prepareNewbie } from './helpers/newbieSteps.js'
import { stubIntroModules } from './helpers/introStubs.js'
import { pitSlide, pitLine, anyPitSlide, openFeed, toPit, nextSlide } from './helpers/introSteps.js'
import { INTRO_LINES, FEED_LINES_OF } from '../src/features/pitrace/intro/introLines.js'

// Слайд Пита — ролик: живая сцена штатного плеера сцен ленты (Пит-блогер крупно говорит в камеру). Проверяем, что слайд ЖИВОЙ
// (рот, лицо и реплики меняются), что голос — реплики каталога «Знакомство» по правилам сцен ленты, и цену слайда.
// SHOTS=каталог — серия кадров во время реплики (посмотреть глазами).
test.use({ viewport: { width: 375, height: 812 } })

const SHOTS = process.env.SHOTS
const WEAK_KEY = 'pithy_weak_device_v6' // shared/lib/deviceTier.js: '0' — обычное устройство, '1' — слабое (lite)
const VOICE = 'https://pub-e2etest.r2.dev/intro/'
const voiced = q => {
  if (!q.includes('rotate_cat_lines')) return []
  const lines = Object.fromEntries(FEED_LINES_OF.invite.map(id => { const text = INTRO_LINES.find(l => l.id === id).text; return [id, { text, url: `${VOICE}${id}.wav`, duration: 1, words: text.split(' ').map((w, i, a) => ({ w, t: i / a.length, e: (i + 0.8) / a.length })) }] }))
  return { value: { lines } }
}
// Тихий WAV на 1 с (8 кГц, моно, 8 бит) — «файл озвучки»
const wav = () => { const n = 8000, b = Buffer.alloc(44 + n, 128); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b }
const spyAudio = () => {
  window.__aud = []
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function () { if (this.tagName === 'AUDIO') window.__aud.push({ el: this, muted: this.muted || this.volume === 0 }); return play.call(this) }
}
const audible = page => page.evaluate(() => window.__aud.filter(a => !a.muted).length)
const sounding = page => page.evaluate(() => window.__aud.filter(a => !a.el.paused && !a.el.muted && a.el.volume > 0).length)
const face = page => pitSlide(page).locator('.scn [data-skin="kit"]').getAttribute('data-face')
const mouth = page => pitSlide(page).locator('.scn [data-skin="kit"] .mm').first().getAttribute('d')

test('обычное устройство: слайд живой — рот, лицо и реплики меняются, idle-анимации в бюджете; ушли — сцена заморожена', async ({ page }) => {
  await page.addInitScript(k => localStorage.setItem(k, '0'), WEAK_KEY)
  await prepareNewbie(page)
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
  await toPit(page)
  await expect(pitSlide(page).locator('.scn--live')).toBeVisible({ timeout: 8000 })
  await expect(pitSlide(page)).toHaveAttribute('data-voiced', '0')
  await expect(pitSlide(page).locator('.feedSoundChip')).toBeHidden() // озвучки нет — включать нечего
  const seen = { mouth: new Set(), face: new Set(), line: new Set() }
  for (let i = 0; i < 16; i++) {
    seen.mouth.add(await mouth(page)); seen.face.add(await face(page)); seen.line.add(await pitLine(page).first().textContent().catch(() => ''))
    if (SHOTS && i % 2 === 0) await page.screenshot({ path: `${SHOTS}/live-${i / 2}.png` })
    await page.waitForTimeout(250)
  }
  expect(seen.mouth.size, 'рот меняет форму').toBeGreaterThan(1)
  expect(seen.face.size, 'лицо меняется от реплики к реплике').toBeGreaterThan(1)
  expect(seen.line.size, 'реплики идут по времени и без звука').toBeGreaterThan(1)
  const live = await pitSlide(page).evaluate(el => { const scn = el.querySelector('.scn'); const inf = scn.getAnimations({ subtree: true }).filter(a => a.effect?.getComputedTiming().iterations === Infinity); return { scenes: document.querySelectorAll('.scn--live').length, nodes: scn.querySelectorAll('*').length, idle: inf.length, names: [...new Set(inf.map(a => a.animationName))] } })
  console.log('ЦЕНА слайда Пита (живой, обычное устройство):', JSON.stringify(live))
  expect(live.scenes).toBe(1); expect(live.nodes).toBeLessThanOrEqual(250); expect(live.idle).toBeGreaterThan(0); expect(live.idle).toBeLessThanOrEqual(9)
  await nextSlide(page)
  await page.waitForTimeout(400)
  const idle = await anyPitSlide(page).evaluate(el => ({ live: el.querySelectorAll('.scn--live').length, nodes: el.querySelectorAll('*').length, anims: el.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length }))
  console.log('ЦЕНА слайда Пита (неактивный):', JSON.stringify(idle))
  expect(idle.live, 'сосед — статичный кадр, режиссёра нет').toBe(0); expect(idle.anims, 'анимаций у неактивного слайда').toBe(0)
  const m = await anyPitSlide(page).locator('.scn [data-skin="kit"] .mm').first().getAttribute('d')
  await page.waitForTimeout(700)
  expect(await anyPitSlide(page).locator('.scn [data-skin="kit"] .mm').first().getAttribute('d'), 'за кадром рот не двигается').toBe(m)
})

test('озвучено: звук выключен — чип «Включить звук», тап — Пит говорит файлами каталога; ушли со слайда — звук стоп', async ({ page }) => {
  await page.addInitScript(spyAudio)
  const asked = []
  await page.route(/pub-e2etest\.r2\.dev/, r => { asked.push(new URL(r.request().url()).pathname); return r.fulfill({ status: 200, contentType: 'audio/wav', body: wav(), headers: { 'access-control-allow-origin': '*' } }) })
  await prepareNewbie(page, { stub: { tables: { app_settings: voiced } } })
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
  await toPit(page)
  await expect(pitSlide(page)).toHaveAttribute('data-voiced', '1', { timeout: 8000 })
  const chip = pitSlide(page).locator('.feedSoundChip')
  await expect(chip).toBeVisible({ timeout: 8000 })
  expect(await audible(page), 'без включённого звука слайд не звучит').toBe(0)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/sound-chip-375.png` })
  await chip.click()
  await expect.poll(() => audible(page), { timeout: 15_000, message: 'после «Включить звук» реплика играет со звуком' }).toBeGreaterThan(0)
  expect(asked.some(p => p.includes('intro_invite')), 'файл реплики каталога запрошен').toBe(true)
  await nextSlide(page)
  await expect.poll(() => sounding(page), { timeout: 5000, message: 'ушли со слайда — звук остановлен' }).toBe(0)
})

test('слабое устройство: сцена в lite — idle-анимаций нет, реплики и рот идут; сосед — замороженный кадр', async ({ page }) => {
  await page.addInitScript(k => localStorage.setItem(k, '1'), WEAK_KEY)
  await prepareNewbie(page)
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
  await toPit(page)
  await expect(pitSlide(page).locator('.scn--lite')).toBeVisible({ timeout: 8000 })
  const seen = new Set()
  for (let i = 0; i < 12; i++) { seen.add(await pitLine(page).first().textContent().catch(() => '')); await page.waitForTimeout(250) }
  expect(seen.size, 'реплики идут и на слабом устройстве').toBeGreaterThan(1)
  const cost = await pitSlide(page).evaluate(el => { const scn = el.querySelector('.scn'); return { nodes: scn.querySelectorAll('*').length, idle: scn.getAnimations({ subtree: true }).filter(a => a.effect?.getComputedTiming().iterations === Infinity).length } })
  console.log('ЦЕНА слайда Пита (живой, слабое устройство):', JSON.stringify(cost))
  expect(cost.idle).toBe(0); expect(cost.nodes).toBeLessThanOrEqual(250)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/weak-375.png` })
})
