import { test, expect } from './fixtures.js'
import { prepareNewbie } from './helpers/newbieSteps.js'
import { stubIntroModules } from './helpers/introStubs.js'
import { pitSlide, anyPitSlide, openFeed, toPit, nextSlide } from './helpers/introSteps.js'
import { INTRO_LINES } from '../src/features/pitrace/intro/introLines.js'

// Слайд Пита — «селфи»: Пит во весь экран, приглашение фразой, голос — реплика каталога «Знакомство» по правилам ленты
// (звук выключен — чип «Включить звук»; включили — звучит; ушли со слайда — стоп; не озвучено — просто текст).
// Звук заменён записывающей заглушкой Audio: проверяем, что и когда приложение запускает и останавливает.
test.use({ viewport: { width: 375, height: 812 } })

const SHOTS = process.env.SHOTS
const VOICE = 'https://voice.test/intro_invite.mp3'
const text = INTRO_LINES.find(l => l.id === 'intro_invite').text
const voicedSettings = q => (q.includes('rotate_cat_lines') ? { value: { intro_invite: { text, url: VOICE, voicedText: text, duration: 6 } } } : [])

const fakeAudio = () => {
  window.__aud = []
  window.Audio = class {
    constructor(url) { this.src = url ?? ''; this.paused = true }
    play() { window.__aud.push(['play', this.src]); this.paused = false; setTimeout(() => this.onplaying?.(), 0); return Promise.resolve() }
    pause() { if (!this.paused) window.__aud.push(['pause', this.src]); this.paused = true; this.onpause?.() }
    load() {}
    addEventListener() {}
    removeEventListener() {}
  }
}
const voiceLog = page => page.evaluate(url => window.__aud.filter(e => e[1] === url).map(e => e[0]), VOICE)

test('озвучено: звук выключен — чип «Включить звук», тап — Пит говорит; ушли со слайда — стоп; неактивный слайд ничего не крутит', async ({ page }) => {
  await page.addInitScript(fakeAudio)
  await prepareNewbie(page, { stub: { tables: { app_settings: voicedSettings } } })
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
  await toPit(page)
  const chip = pitSlide(page).getByTestId('intro-sound')
  await expect(chip).toBeVisible({ timeout: 8000 })
  expect(await voiceLog(page), 'без включённого звука слайд молчит').toEqual([])
  const c = await chip.boundingBox(), t = await pitSlide(page).getByTestId('intro-slide-text').boundingBox()
  expect(c.y + c.height, 'чип звука не лежит на тексте').toBeLessThan(t.y)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/v3-pit-sound-chip-375.png` })
  await chip.click()
  await expect.poll(() => voiceLog(page)).toContain('play')
  await expect(chip).toHaveCount(0)
  await nextSlide(page)
  await expect.poll(async () => (await voiceLog(page)).at(-1), { message: 'ушли со слайда — звук остановлен' }).toBe('pause')
  const idle = await anyPitSlide(page).evaluate(el => ({ nodes: el.querySelectorAll('*').length, anims: el.getAnimations({ subtree: true }).length }))
  console.log('ЦЕНА слайда Пита (неактивный):', JSON.stringify(idle))
  expect(idle.anims, 'анимаций у неактивного слайда Пита').toBe(0)
  expect(idle.nodes).toBeLessThan(250)
  const plays = (await voiceLog(page)).filter(e => e === 'play').length
  await page.waitForTimeout(600)
  expect((await voiceLog(page)).filter(e => e === 'play').length, 'за кадром слайд не звучит').toBe(plays)
})

test('не озвучено: чипа звука нет, слайд — просто текст и кнопки', async ({ page }) => {
  await page.addInitScript(fakeAudio)
  await prepareNewbie(page)
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
  await toPit(page)
  await expect(pitSlide(page).getByTestId('intro-pit')).toBeVisible()
  await page.waitForTimeout(800)
  await expect(pitSlide(page).getByTestId('intro-sound')).toHaveCount(0)
  await expect(pitSlide(page).getByTestId('intro-play')).toBeVisible()
  expect(await page.evaluate(() => window.__aud.filter(e => e[1].includes('intro')).length)).toBe(0)
})

test('обычное устройство: пока звучит приглашение, у Пита двигается рот; звук остановлен — рот закрыт, таймера нет', async ({ page }) => {
  await page.addInitScript(fakeAudio)
  await page.addInitScript(k => localStorage.setItem(k, '0'), 'pithy_weak_device_v6')
  await prepareNewbie(page, { stub: { tables: { app_settings: voicedSettings } } })
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
  await toPit(page)
  const mouth = () => pitSlide(page).locator('[data-testid="intro-pit"] .mm').getAttribute('d')
  const closed = await mouth()
  await pitSlide(page).getByTestId('intro-sound').click()
  const seen = new Set()
  for (let i = 0; i < 12; i++) { seen.add(await mouth()); await page.waitForTimeout(70) }
  expect(seen.size, 'рот меняет форму, пока идёт звук').toBeGreaterThan(1)
  expect(await pitSlide(page).getByTestId('intro-pit').evaluate(el => el.getAnimations({ subtree: true }).length), 'CSS-анимаций у Пита нет и при речи').toBe(0)
  await nextSlide(page)
  await page.waitForTimeout(300)
  const after = await anyPitSlide(page).locator('[data-testid="intro-pit"] .mm').getAttribute('d')
  expect(after, 'рот закрыт').toBe(closed)
  await page.waitForTimeout(400)
  expect(await anyPitSlide(page).locator('[data-testid="intro-pit"] .mm').getAttribute('d')).toBe(closed)
})
