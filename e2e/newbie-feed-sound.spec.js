import { test, expect } from './fixtures.js'
import { prepareNewbie } from './helpers/newbieSteps.js'
import { curricula, SESSION_KEY, fakeSession } from './helpers/newbieBackend.js'
import { stubIntroModules } from './helpers/introStubs.js'
import { pitSlide, pitLine, openFeed, toPit, nextSlide } from './helpers/introSteps.js'
import { INTRO_LINES, FEED_LINES_OF } from '../src/features/pitrace/intro/introLines.js'
import { demoOfficeScene } from '../src/features/scene/v2/demoScenes.js'

// Звук ленты — один переключатель (проект newbie — «iPhone»: аудио сцен жестом на видео не открывается). Жалобы владельца v3.3.619:
// «Пит сказал "Привет" и зациклено завис», «иконка "Включить звук" всё равно висит на слайде Пита и на слайде с двумя котами».
// Здесь: сбои звука второй реплики (сцена идёт дальше), включение звука чипом на самом слайде Пита при прерванном прогреве,
// общий звук ролик ↔ слайд-сцена, и кнопка «📤 лог» админа в режиме «я новенький».
test.use({ viewport: { width: 375, height: 812 } })

const VOICE = 'https://pub-e2etest.r2.dev/intro/'
const voiced = q => {
  if (!q.includes('rotate_cat_lines')) return []
  const lines = Object.fromEntries(Object.values(FEED_LINES_OF).flat().map(id => { const text = INTRO_LINES.find(l => l.id === id).text; return [id, { text, url: `${VOICE}${id}.wav`, duration: 1, words: text.split(' ').map((w, i, a) => ({ w, t: i / a.length, e: (i + 0.8) / a.length })) }] }))
  return { value: { lines } }
}
const wav = () => { const n = 8000, b = Buffer.alloc(44 + n, 128); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b }
const routeVoice = page => page.route(/pub-e2etest\.r2\.dev/, r => r.fulfill({ status: 200, contentType: 'audio/wav', body: wav(), headers: { 'access-control-allow-origin': '*' } }))
// Шпион play(): что запускали со звуком. Реплики — всё, что не ролик пула и не прогрев тишиной. window.__break(n, how) — сломать n-й по счёту
// РАЗНЫЙ файл реплики: 'hang' — play() не отвечает и событий нет; 'reject' — NotAllowedError
const spy = () => {
  window.__aud = []; window.__lines = []; window.__bad = null; window.__quietFail = null
  window.__break = (n, how) => { window.__bad = { n, how } }
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function () {
    const src = this.src || this.currentSrc, pool = this.classList.contains('poolVideo'), quiet = src.startsWith('data:')
    if (quiet && window.__quietFail && this.tagName === window.__quietFail.tag) return Promise.reject(new DOMException('x', window.__quietFail.name))
    if (!pool && !quiet && !this.muted) {
      if (!window.__lines.includes(src)) window.__lines.push(src)
      window.__aud.push({ el: this, tag: this.tagName, line: window.__lines.indexOf(src) })
      const bad = window.__bad
      if (bad && window.__lines.indexOf(src) === bad.n) return bad.how === 'hang' ? new Promise(() => {}) : Promise.reject(new DOMException('no gesture', 'NotAllowedError'))
    }
    return play.call(this)
  }
}
const plays = page => page.evaluate(() => window.__aud.map(a => `${a.tag}:${a.line}`))
const status = page => pitSlide(page).locator('.scn').getAttribute('data-status')
const chipOn = page => page.locator('.feedSlideWrapActive .feedSoundChip', { hasText: 'Включить звук' })
const sceneSlide = page => page.locator('.feedSlideWrapActive .feedSlide:not(.introSelfie) .slideSceneRoot')
const VIDEO_ON = '.feedSlideWrapActive video.poolVideo'

async function pit(page, { stub = {} } = {}) {
  await page.addInitScript(k => localStorage.setItem(k, '0'), 'pithy_weak_device_v6')
  await page.addInitScript(spy)
  await routeVoice(page)
  await prepareNewbie(page, { stub: { ...stub, tables: { app_settings: voiced, ...stub.tables } } })
  await stubIntroModules(page, { mistakes: ['keep'] })
  await openFeed(page)
}

test('вторая реплика не стартует (play() не отвечает): субтитр, сторож, третья реплика звучит; первая не повторяется', async ({ page }) => {
  await pit(page)
  await page.evaluate(() => window.__break(1, 'hang'))
  await chipOn(page).click() // звук ленты включают на ролике
  await toPit(page)
  await expect.poll(() => plays(page), { timeout: 15_000 }).toContain('VIDEO:0')
  await expect(pitSlide(page).locator('.feedSoundChip')).toBeHidden()
  await expect.poll(() => plays(page), { timeout: 10_000 }).toContain('VIDEO:1')
  await expect(pitSlide(page), 'звук второй реплики не пошёл — она идёт субтитром').toHaveAttribute('data-subs', '1', { timeout: 4000 })
  await expect(pitLine(page).first()).toHaveText('Я Пит.')
  await expect.poll(() => plays(page), { timeout: 15_000, message: 'сцена ушла на третью реплику — со звуком' }).toContain('VIDEO:2')
  await expect(pitSlide(page)).toHaveAttribute('data-subs', '0')
  await expect.poll(() => status(page), { timeout: 15_000 }).toBe('ended')
  const all = await plays(page)
  expect(all.filter(p => p.endsWith(':0')).length, 'первая реплика прозвучала ровно один раз').toBe(1)
  await expect(pitSlide(page).locator('.feedSoundChip'), 'это не отказ браузера — чип не появился').toBeHidden()
})

test('вторая реплика отклонена браузером (NotAllowedError): сцена не стоит — субтитры и чип; тап по чипу включает звук, дальше без чипа', async ({ page }) => {
  await pit(page)
  await page.evaluate(() => window.__break(1, 'reject'))
  await chipOn(page).click()
  await toPit(page)
  await expect.poll(() => plays(page), { timeout: 15_000 }).toContain('VIDEO:1')
  const chip = pitSlide(page).locator('.feedSoundChip')
  await expect(chip, 'браузер отказал — только теперь чип').toBeVisible({ timeout: 5000 })
  await expect(pitSlide(page)).toHaveAttribute('data-subs', '1')
  const seen = new Set()
  for (let i = 0; i < 24; i++) { seen.add(await pitLine(page).first().textContent().catch(() => '')); await page.waitForTimeout(250) }
  expect(seen.size, 'без звука реплики идут дальше субтитрами, а не стоят на первой').toBeGreaterThan(1)
  await page.evaluate(() => { window.__bad = null })
  await chip.click()
  await expect.poll(async () => (await plays(page)).filter(p => p.startsWith('AUDIO')).length, { timeout: 15_000, message: 'после тапа звук идёт через общий <audio> сцен' }).toBeGreaterThan(0)
  await expect(chip).toBeHidden()
  await expect.poll(() => status(page), { timeout: 20_000 }).toBe('ended')
})

test('звук включают чипом НА слайде Пита, прогрев тишиной прерван (как на iPhone): все три реплики звучат по разу, чип не возвращается', async ({ page }) => {
  await pit(page)
  await toPit(page)
  await expect(pitSlide(page)).toHaveAttribute('data-voiced', '1', { timeout: 8000 })
  const chip = pitSlide(page).locator('.feedSoundChip')
  await expect(chip).toBeVisible({ timeout: 8000 })
  await page.evaluate(() => { window.__quietFail = { tag: 'VIDEO', name: 'NotSupportedError' } }) // запасной <video> «не умеет» файл тишины
  await chip.click()
  await expect.poll(() => status(page), { timeout: 20_000, message: 'со звуком сцена доигрывает один раз' }).toBe('ended')
  const all = await plays(page)
  for (const n of [0, 1, 2]) expect(all.filter(p => p.endsWith(`:${n}`)).length, `реплика ${n + 1} звучала`).toBeGreaterThan(0)
  expect(all.filter(p => p.endsWith(':1')).length, 'вторая — один раз').toBe(1)
  expect(all.filter(p => p.endsWith(':0')).length, '«Привет» не повторяется по кругу').toBeLessThanOrEqual(2) // первый запуск мог быть оборван рестартом «звук включили»
  await expect(chip, 'чип «Включить звук» после включения не висит').toBeHidden()
  await expect(pitSlide(page)).toHaveAttribute('data-subs', '0')
})

const sceneRow = { id: 'sc-e2e', updated_at: '2026-12-01T00:00:00Z', scene: { ...demoOfficeScene, timeline: demoOfficeScene.timeline.slice(0, 3).map((l, i) => ({ ...l, audioUrl: `${VOICE}scene-${i}.wav` })) } }
const withScenes = { curricula: curricula.map((m, i) => (i % 2 ? { ...m, scene_id: 'sc-e2e' } : m)), scenes: [sceneRow] }
async function until(page, loc, max = 8) {
  for (let i = 0; i < max; i++) { if (await loc.count()) return; await nextSlide(page) }
  await expect(loc).toBeVisible({ timeout: 5000 })
}

test('звук включён на ролике → на слайде-сцене (два кота) чипа нет и реплика звучит; слайд Пита — тоже', async ({ page }) => {
  await pit(page, { stub: { tables: withScenes } })
  await until(page, page.locator(VIDEO_ON))
  await chipOn(page).click()
  await until(page, sceneSlide(page))
  await expect(sceneSlide(page).locator('.scn--live')).toBeVisible({ timeout: 8000 })
  await expect.poll(() => plays(page), { timeout: 15_000, message: 'реплика сцены звучит без тапа по ней' }).not.toEqual([])
  await expect(chipOn(page), 'звук уже включён — чипа на слайде-сцене нет').toHaveCount(0)
  const n = (await plays(page)).length
  await until(page, pitSlide(page))
  await expect.poll(async () => (await plays(page)).length, { timeout: 15_000, message: 'и Пит звучит' }).toBeGreaterThan(n)
  await expect(pitSlide(page).locator('.feedSoundChip')).toBeHidden()
})

test('звук включён на слайде-сцене → ролики со звуком, чип нигде не висит', async ({ page }) => {
  await pit(page, { stub: { tables: withScenes } })
  await until(page, sceneSlide(page))
  await expect(chipOn(page)).toBeVisible({ timeout: 8000 })
  await chipOn(page).click()
  await expect.poll(() => plays(page), { timeout: 15_000 }).not.toEqual([])
  await expect(chipOn(page)).toHaveCount(0)
  await until(page, page.locator(VIDEO_ON))
  await expect.poll(() => page.locator(VIDEO_ON).evaluate(v => !v.muted && !v.paused), { timeout: 8000, message: 'ролик играет со звуком' }).toBe(true)
  await expect(chipOn(page)).toHaveCount(0)
})

test('«📤 лог»: админ в режиме «я новенький» видит кнопку на слайде Пита и отправляет журнал; обычный новичок её не видит', async ({ page, browser }) => {
  const session = fakeSession()
  // режим «я новенький» читает хранилище под приставкой nb: (newbieSim.js) — служебные флаги стенда кладём и туда
  await page.addInitScript(([k, v]) => {
    localStorage.setItem(k, v); localStorage.setItem('pithy_newbie_sim_v1', '1')
    for (const [key, val] of [['pithy_install_dismissed', '1'], ['pithy_vosk_bg_stop_v1', '1'], ['pithy_prompt_group_v1', JSON.stringify({ group: 'prompts', share: 10, id: 'e2e-newbie' })]]) localStorage.setItem(`nb:${key}`, val)
  }, [SESSION_KEY, JSON.stringify(session)])
  let sent = null
  await pit(page, { stub: { session, tables: { user_profiles: { id: session.user.id, is_admin: true, xp: 0, energy: 5 } } } })
  await page.route(/\/functions\/v1\/send-log/, r => { sent = r.request().postDataJSON(); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, paths: sent.files.map(f => f.name) }), headers: { 'access-control-allow-origin': '*' } }) })
  await chipOn(page).click()
  await toPit(page)
  const btn = page.getByTestId('persona-log')
  await expect(btn).toBeVisible({ timeout: 10_000 })
  await expect.poll(() => plays(page), { timeout: 15_000 }).not.toEqual([])
  const box = await btn.boundingBox()
  for (const sel of ['[data-testid="intro-play"]', '[data-testid="intro-later"]', '.shellV2Nav']) {
    const b = await page.locator(sel).first().boundingBox()
    if (b) expect(box.y + box.height <= b.y || b.y + b.height <= box.y || box.x + box.width <= b.x, `кнопка лога не перекрывает ${sel}`).toBe(true)
  }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/log-btn-375.png` })
  await btn.click()
  await page.locator('.sendLogPop textarea').fill('Пит завис')
  await page.locator('.sendLogPop').getByRole('button', { name: /Отправить/ }).click()
  await expect.poll(() => sent?.files?.length ?? 0, { timeout: 10_000 }).toBeGreaterThan(1)
  const text = sent.files.map(f => f.text).join('\n')
  expect(sent.files[0].text).toContain('Пит завис')
  expect(text, 'в журнале — слайд Пита').toMatch(/слайд Пита: на экране \(intro-pit-invite\), озвучено 3 из 3 реплик/)
  expect(text).toMatch(/слайд Пита: реплика 1\/3/)
  expect(text, 'и состояние общего звука ленты').toMatch(/звук ленты: ВКЛЮЧЁН жестом/)
  expect(text).toMatch(/голос слайдов-сцен: открыт жестом/)
  expect(sent.files.some(f => /pithy-feed-sound/.test(f.name)), 'файл состояния звука ленты приложен').toBe(true)

  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } }), guest = await ctx.newPage()
  await guest.addInitScript(() => localStorage.setItem('pithy_newbie_sim_v1', '1')) // даже с флагом в хранилище — не админ
  await prepareNewbie(guest)
  await stubIntroModules(guest, { mistakes: ['keep'] })
  await openFeed(guest)
  await guest.waitForTimeout(1500)
  await expect(guest.getByTestId('persona-log')).toHaveCount(0)
  await ctx.close()
})
