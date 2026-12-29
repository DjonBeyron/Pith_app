import { test, expect } from './fixtures.js'
import { stubNewbieBackend, NEWBIE_HOST, SESSION_KEY, fakeSession } from './helpers/newbieBackend.js'
import { stubIntroModules } from './helpers/introStubs.js'
import { INTRO_TEXTS } from '../src/shared/lib/intro/introTexts.js'

// Свои слова в лесенке первой игры (решение владельца 2026-12-29): набор не зависит от модулей.
//  1) форма (стенд _stand/ladder/index.html), модулей НЕТ: «+ Своё слово» → уровень подставился из словаря → «Озвучить всё»
//     (ElevenLabs, R2 и библиотека слов — заглушка сервера) → сохранить → перезагрузить → игра собирается из этих слов;
//  2) приложение, модулей НЕТ, лесенка из своих слов: приглашение показывается, после игры с ошибками Пит не говорит ни «положил»,
//     ни «ошибок не было», в память ничего не легло. Саму игру здесь заменяет заглушка слоя; настоящую игру на своих словах
//     проходит стенд _stand/race/intro.html?ladder=own (shoot-intro.mjs).
const SHOTS = process.env.SHOTS
const OWN = [['cat', 'кот', 'A1'], ['dog', 'собака', 'A1'], ['house', 'дом', 'A1'], ['weather', 'погода', 'A1'], ['journey', 'поездка', 'A2'], ['abandon', 'бросать', 'B1']]
const HOST = new RegExp(`^https://${NEWBIE_HOST.replaceAll('.', '\\.')}/`)
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
const json = (route, payload) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload), headers: CORS })
const ruKey = t => `ru:${t}`

// Сервер в памяти: настройки приложения, библиотека озвучки (чтение и запись), функции «озвучить» и «дать адрес загрузки»
async function server(page, { settings = {}, audio = [] } = {}) {
  const store = { settings, audio: audio.map(key => ({ key, lang: 'en', url: `https://${NEWBIE_HOST}/media/own-${encodeURIComponent(key)}.mp3` })), tts: [], uploads: 0 }
  await page.route(HOST, async route => {
    const req = route.request(), url = new URL(req.url()), method = req.method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (url.pathname === '/rest/v1/app_settings') {
      const key = /key=eq\.([a-z0-9_]+)/.exec(decodeURIComponent(url.search))?.[1]
      if (method === 'GET') return json(route, key && store.settings[key] !== undefined ? [{ value: store.settings[key] }] : [])
      const b = JSON.parse(req.postData()); store.settings[b.key] = b.value
      return json(route, [{ key: b.key }])
    }
    if (url.pathname === '/rest/v1/word_audio') {
      if (method === 'GET') return json(route, store.audio)
      const row = JSON.parse(req.postData()); store.audio = [...store.audio.filter(r => r.key !== row.key), row]
      return json(route, row) // upsert(...).select().single() — одна строка
    }
    if (url.pathname === '/functions/v1/tts-elevenlabs') { store.tts.push(JSON.parse(req.postData()).text); return json(route, { audioBase64: 'AAAA', contentType: 'audio/mpeg', wordTimings: [] }) }
    if (url.pathname === '/functions/v1/r2-upload-url') { store.uploads++; return json(route, { uploadUrl: `https://${NEWBIE_HOST}/upload/${store.uploads}`, publicUrl: `https://${NEWBIE_HOST}/media/own-${store.uploads}.mp3` }) }
    if (url.pathname.startsWith('/upload/')) return route.fulfill({ status: 200, body: '', headers: CORS })
    if (url.pathname.startsWith('/media/own-')) return route.fulfill({ status: 200, contentType: 'audio/mpeg', body: '', headers: CORS })
    return route.fallback()
  })
  return store
}
const rowWords = page => page.getByTestId('ladder-row').evaluateAll(els => els.map(e => e.dataset.word))
const noScroll = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) : null)

for (const width of [375, 320]) {
  test(`форма на ${width}, модулей нет: свои слова → уровень из словаря → озвучить → сохранить → после перезагрузки игра собирается из них`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    const session = fakeSession()
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [SESSION_KEY, JSON.stringify(session)])
    await stubNewbieBackend(page, { session, tables: { curricula: [], lessons: [] } })
    const store = await server(page)
    await page.goto('/_stand/ladder/index.html')
    await expect(page.getByTestId('ladder-now')).toContainText('Годных слов меньше шести', { timeout: 30_000 }) // модулей нет — автоподбору не из чего
    await page.getByRole('button', { name: 'Собрать с пустого списка' }).click()
    await page.getByTestId('ladder-own-open').click()

    // уровень: подсказка словаря, её можно поменять; слова нет в словаре — выбрать самому
    await page.getByLabel('Своё слово', { exact: true }).fill('Journeys')
    await expect(page.getByTestId('ladder-own-hint')).toContainText('По словарю это A2')
    await page.getByLabel('Своё слово', { exact: true }).fill('zzzqq')
    await expect(page.getByTestId('ladder-own-hint')).toContainText('в словаре не найден — выбери сам')
    await page.getByLabel('Перевод своего слова').fill('нечто')
    await page.getByTestId('ladder-own-add').click()
    await expect(page.getByTestId('ladder-own-error')).toContainText('Выбери уровень')
    await expect(page.getByTestId('ladder-row')).toHaveCount(0)

    for (const [word, tr, level] of OWN) {
      await page.getByLabel('Своё слово', { exact: true }).fill(word)
      await page.getByLabel('Перевод своего слова').fill(tr)
      await expect(page.getByRole('group', { name: 'Уровень своего слова' }).getByRole('button', { name: level })).toHaveAttribute('aria-pressed', 'true') // из словаря
      if (word === 'abandon') await page.getByRole('group', { name: 'Уровень своего слова' }).getByRole('button', { name: 'B2' }).click() // подсказку можно поменять
      await page.getByTestId('ladder-own-add').click()
    }
    expect(await rowWords(page)).toEqual(OWN.map(x => x[0]))
    await expect(page.locator('.ldOwn')).toHaveCount(6)
    await expect(page.getByTestId('ladder-block')).toContainText('игра не возьмёт') // не озвучены — сохранить нельзя
    await expect(page.getByTestId('ladder-save')).toBeDisabled()
    await expect(page.locator('[data-testid="ladder-row"][data-word="abandon"]').getByTestId('ladder-dict')).toContainText('по словарю: B1 · выбрано B2')
    await noScroll(page); await shot(page, `own-${width}-1-unvoiced`)

    // одно слово — своей кнопкой, остальные — «Озвучить всё»
    await page.getByRole('button', { name: 'Озвучить cat' }).click()
    await expect(page.locator('[data-testid="ladder-row"][data-word="cat"]').getByTestId('ladder-voice')).toHaveAttribute('data-voiced', '1')
    expect(store.tts).toEqual(['cat', 'кот'])
    await expect(page.getByTestId('ladder-voice-all')).toContainText('(10)')
    await page.getByTestId('ladder-voice-all').click()
    await expect(page.locator('[data-testid="ladder-voice"][data-voiced="1"]')).toHaveCount(6, { timeout: 20_000 })
    await expect(page.getByTestId('ladder-voice-all')).toHaveCount(0)
    expect(store.tts).toHaveLength(12); expect(store.audio.map(r => r.key).sort()).toEqual(OWN.flatMap(([w, t]) => [w, ruKey(t)]).sort())
    await expect(page.getByTestId('ladder-block')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Послушать перевод dog' })).toBeVisible()
    await noScroll(page); await shot(page, `own-${width}-2-voiced`)

    await page.getByTestId('ladder-save').click()
    await expect(page.getByTestId('ladder-msg')).toContainText('Сохранено')
    await expect(page.getByTestId('ladder-now')).toContainText('по своей лесенке: 6 слов')
    expect(store.settings.intro_ladder).toEqual({ v: 2, words: OWN.map(([word, translation, level]) => ({ word, level: word === 'abandon' ? 'B2' : level, moduleId: null, translation })) })

    await page.reload()
    await expect(page.getByTestId('ladder-now')).toContainText('по своей лесенке: 6 слов', { timeout: 30_000 })
    expect(await rowWords(page)).toEqual(OWN.map(x => x[0]))
    await expect(page.locator('[data-testid="ladder-voice"][data-voiced="1"]')).toHaveCount(6)
    expect(store.tts).toHaveLength(12) // повторно ничего не озвучивается
    const game = await page.evaluate(() => window.__introReady())
    expect(game).toMatchObject({ ok: true, source: 'setting', plan: true, dropped: [] })
    expect(game.planWords).toEqual(OWN.map(x => x[0])); expect(game.ladder.at(-1)).toEqual(['abandon', 'B2'])
    await noScroll(page); await shot(page, `own-${width}-3-saved`)
  })
}

test('озвучка не удалась (функция озвучки вернула ошибку): причина видна у слова, сохранить нельзя, слово на месте', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await stubNewbieBackend(page, { tables: { curricula: [], lessons: [] } })
  await server(page, { settings: { intro_ladder: { v: 2, words: OWN.map(([word, translation, level]) => ({ word, translation, level })) } }, audio: OWN.slice(1).flatMap(([w, t]) => [w, ruKey(t)]) })
  await page.route(new RegExp(`^https://${NEWBIE_HOST.replaceAll('.', '\\.')}/functions/v1/tts-elevenlabs`), route => json(route, { error: 'закончились кредиты' })) // функция озвучки вернула ошибку (ответ 200: «ловец багов» стенда не считает это сбоем сети)
  await page.goto('/_stand/ladder/index.html')
  await expect(page.getByTestId('ladder-now')).toContainText('В своей лесенке годных слов меньше шести', { timeout: 30_000 })
  await page.getByRole('button', { name: 'Озвучить cat' }).click()
  await expect(page.locator('[data-testid="ladder-row"][data-word="cat"]')).toContainText('Не получилось озвучить')
  await expect(page.getByTestId('ladder-row')).toHaveCount(6)
})

test('приложение без модулей, лесенка из своих слов: Пит зовёт играть; ошибки в своих словах — в память ничего, текст Пита нейтральный', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const calls = await stubNewbieBackend(page, { tables: { curricula: [], lessons: [] } })
  await server(page, { settings: { intro_ladder: { v: 2, words: OWN.map(([word, translation, level]) => ({ word, translation, level })) } }, audio: OWN.flatMap(([w, t]) => [w, ruKey(t)]) })
  await stubIntroModules(page, { ready: false }) // проверка «игра собирается» — настоящая (introReady), слой игры — заглушка
  const words = OWN.map(([word, translation, level], i) => ({ word, translation, level, step: 1, moduleId: null, lessonId: null, a: i < 2 ? 'wrong' : 'ok', b: 'ok', acc: i < 2 ? 40 : 95 }))
  await page.addInitScript(o => { window.__introOutcome = o }, { v: 1, mode: 'tap', tapA: true, tapB: true, xp: 20, signal: { type: 'intro', obs: [] }, metrics: {}, words, mistakes: words.slice(0, 2) })
  await page.goto('/')
  const invite = page.locator('.promptSheet--intro')
  await expect(invite).toContainText(INTRO_TEXTS.invite, { timeout: 30_000 })
  await invite.getByRole('button', { name: INTRO_TEXTS.play }).click()
  await page.getByTestId('fake-intro-play').click()
  const story = page.getByTestId('intro-story')
  await expect(story).toBeVisible({ timeout: 8000 })
  for (let i = 0; i < 8 && !(await page.getByTestId('intro-story-cta').count()); i++) { await story.getByRole('button', { name: 'Дальше' }).click(); await page.waitForTimeout(150) }
  await expect(story).toContainText(INTRO_TEXTS.mistakesOwn)
  await expect(story).not.toContainText('положил'); await expect(story).not.toContainText('Ошибок в игре не было')
  await shot(page, 'own-app-story')
  const mem = await page.evaluate(() => Object.keys(localStorage).filter(k => /guest/i.test(k)).map(k => [k, localStorage.getItem(k)]))
  expect(JSON.stringify(mem)).not.toMatch(/"cat"|"dog"/) // память гостя: своих слов в ней нет
  expect(calls.log.filter(c => /memory_seed_word/.test(c.path))).toHaveLength(0)
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem('pithy_intro_v1')))).result.seeded).toEqual([])
})
