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
async function server(page, { settings = {}, audio = [], slow = 0 } = {}) {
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
    if (url.pathname === '/functions/v1/tts-elevenlabs') { if (slow) await new Promise(r => setTimeout(r, slow)); store.tts.push(JSON.parse(req.postData()).text); return json(route, { audioBase64: 'AAAA', contentType: 'audio/mpeg', wordTimings: [] }) }
    if (url.pathname === '/functions/v1/r2-upload-url') { store.uploads++; return json(route, { uploadUrl: `https://${NEWBIE_HOST}/upload/${store.uploads}`, publicUrl: `https://${NEWBIE_HOST}/media/own-${store.uploads}.mp3` }) }
    if (url.pathname.startsWith('/upload/')) return route.fulfill({ status: 200, body: '', headers: CORS })
    if (url.pathname.startsWith('/media/own-')) return route.fulfill({ status: 200, contentType: 'audio/mpeg', body: '', headers: CORS })
    return route.fallback()
  })
  return store
}
const rowWords = page => page.getByTestId('ladder-row').evaluateAll(els => els.map(e => e.dataset.word))
const noScroll = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
const change = (page, w) => page.getByRole('button', { name: `Изменить ${w}` }).click() // раскрыть строку слова
const row = (page, w) => page.locator(`[data-testid="ladder-row"][data-word="${w}"]`)
// снимок всей карточки: на время снимка страница растягивается по содержимому (оболочка приложения держит высоту экрана)
async function shot(page, name) {
  if (!SHOTS) return
  const tag = await page.addStyleTag({ content: 'html, body, #root { height: auto !important; overflow: visible !important; }' })
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
  await tag.evaluate(el => el.remove())
}

for (const width of [375, 320]) {
  test(`форма на ${width}, модулей нет: свои слова → уровень из словаря → озвучить → сохранить → после перезагрузки игра собирается из них`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    const session = fakeSession()
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [SESSION_KEY, JSON.stringify(session)])
    await stubNewbieBackend(page, { session, tables: { curricula: [], lessons: [] } })
    const store = await server(page, { slow: 120 })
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
    // шаг 1 сделан, сейчас шаг 2: слова не озвучены — это не «плохие слова» (красных строк нет), а несделанный шаг; сохранить нельзя
    await expect(page.getByTestId('ladder-steps')).toHaveAttribute('data-current', '2')
    await expect(page.getByTestId('ladder-step-words')).toHaveAttribute('data-state', 'done'); await expect(page.getByTestId('ladder-step-voice')).toHaveAttribute('data-state', 'now')
    await expect(page.getByTestId('ladder-voiced')).toHaveText('озвучено 0 из 6')
    await expect(page.locator('[data-testid="ladder-row"][data-voiced="0"]')).toHaveCount(6); await expect(page.locator('.ldRowBad')).toHaveCount(0)
    await expect(page.getByTestId('ladder-block')).toContainText('Сначала шаг 2') // не озвучены — сохранить нельзя
    await expect(page.getByTestId('ladder-save')).toBeDisabled()
    await expect(page.getByTestId('ladder-voice-all')).toHaveText('🔊 Озвучить всё (осталось 6 слов)')
    expect(await page.getByTestId('ladder-voice-all').evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(40)
    await change(page, 'abandon')
    await expect(row(page, 'abandon').getByTestId('ladder-dict')).toContainText('по словарю: B1 · выбрано B2')
    await expect(row(page, 'abandon').locator('.ldOwn')).toHaveText('своё')
    await noScroll(page); await shot(page, `own-${width}-1-unvoiced`)

    // одно слово — своей кнопкой под «Изменить», остальные — «Озвучить всё»
    await change(page, 'cat')
    await page.getByRole('button', { name: 'Озвучить cat' }).click()
    await expect(page.getByTestId('ladder-progress')).toContainText(/Озвучиваю: cat… [12] из 2/)
    await expect(row(page, 'cat')).toHaveAttribute('data-voiced', '1')
    expect(store.tts).toEqual(['cat', 'кот'])
    await expect(page.getByTestId('ladder-voiced')).toHaveText('озвучено 1 из 6')
    await expect(page.getByTestId('ladder-voice-all')).toContainText('осталось 5 слов')
    await page.getByTestId('ladder-voice-all').click()
    // прогресс: слово и счётчик записей (5 слов × 2 записи), кнопки на это время нет
    await expect(page.getByTestId('ladder-progress')).toContainText(/Озвучиваю: \w+… \d+ из 10/)
    await expect(page.getByTestId('ladder-voice-all')).toHaveCount(0)
    await expect(page.getByTestId('ladder-progress')).toContainText(/Озвучиваю: (house|weather|journey)… [5-8] из 10/, { timeout: 20_000 }); await shot(page, `own-${width}-1b-voicing`)
    await expect(page.locator('[data-testid="ladder-row"][data-voiced="1"]')).toHaveCount(6, { timeout: 20_000 })
    await expect(page.getByTestId('ladder-progress')).toHaveCount(0)
    await expect(page.getByTestId('ladder-voice-all')).toHaveCount(0); await expect(page.getByTestId('ladder-step-voice')).toContainText('Все слова озвучены')
    expect(store.tts).toHaveLength(12); expect(store.audio.map(r => r.key).sort()).toEqual(OWN.flatMap(([w, t]) => [w, ruKey(t)]).sort())
    await expect(page.getByTestId('ladder-steps')).toHaveAttribute('data-current', '3'); await expect(page.getByTestId('ladder-block')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Послушать dog', exact: true })).toBeEnabled() // одна кнопка: слово и перевод подряд
    await change(page, 'dog')
    await expect(page.getByRole('button', { name: 'Послушать перевод dog' })).toBeVisible()
    await noScroll(page); await shot(page, `own-${width}-2-voiced`)

    await page.getByTestId('ladder-save').click()
    await expect(page.getByTestId('ladder-msg')).toContainText('Сохранено')
    await expect(page.getByTestId('ladder-now')).toContainText('по своей лесенке: 6 слов')
    expect(store.settings.intro_ladder).toEqual({ v: 2, words: OWN.map(([word, translation, level]) => ({ word, level: word === 'abandon' ? 'B2' : level, moduleId: null, translation })) })

    await page.reload()
    await expect(page.getByTestId('ladder-now')).toContainText('по своей лесенке: 6 слов', { timeout: 30_000 })
    expect(await rowWords(page)).toEqual(OWN.map(x => x[0]))
    await expect(page.locator('[data-testid="ladder-row"][data-voiced="1"]')).toHaveCount(6)
    await expect(page.getByTestId('ladder-steps')).toHaveAttribute('data-current', '0')
    expect(store.tts).toHaveLength(12) // повторно ничего не озвучивается
    const game = await page.evaluate(() => window.__introReady())
    expect(game).toMatchObject({ ok: true, source: 'setting', plan: true, dropped: [] })
    expect(game.planWords).toEqual(OWN.map(x => x[0])); expect(game.ladder.at(-1)).toEqual(['abandon', 'B2'])
    await noScroll(page); await shot(page, `own-${width}-3-saved`)
  })
}

for (const width of [375, 320]) {
  test(`главный путь на ${width}: готовый набор → три шага по порядку (слова ✓ → озвучить всё с прогрессом → сохранить) → игра идёт по набору`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    await stubNewbieBackend(page, { tables: { curricula: [], lessons: [] } })
    const store = await server(page, { slow: 150 })
    await page.goto('/_stand/ladder/index.html')
    const start = page.getByTestId('ladder-start')
    await expect(start).toBeVisible({ timeout: 30_000 })
    await expect(start.getByRole('button').first()).toHaveText('Взять готовый набор (8 слов)')
    await expect(start.getByTestId('ladder-use-auto')).toBeDisabled() // фраз нет — автоподбору не из чего, и это написано
    await expect(start).toContainText('Пока недоступно')
    for (const b of await start.getByRole('button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(40)
    await noScroll(page); await shot(page, `steps-${width}-a-start`)

    await page.getByTestId('ladder-use-preset').click()
    const steps = page.getByTestId('ladder-steps')
    await expect(page.getByTestId('ladder-row')).toHaveCount(8)
    await expect(steps).toHaveAttribute('data-current', '2') // слов 8 — шаг 1 сделан сразу
    await expect(page.getByTestId('ladder-step-words')).toHaveAttribute('data-state', 'done'); await expect(page.getByTestId('ladder-count')).toHaveText('8 из 6–8')
    await expect(page.getByTestId('ladder-step-save')).toHaveAttribute('data-state', 'wait'); await expect(page.getByTestId('ladder-save')).toBeDisabled()
    await expect(page.getByTestId('ladder-voice-all')).toHaveText('🔊 Озвучить всё (осталось 8 слов)')
    await expect(page.locator('.ldRowBad')).toHaveCount(0); await expect(page.getByTestId('ladder-row-edit')).toHaveCount(0)
    await expect(page.getByTestId('ladder-now')).toHaveText('Игра-знакомство пока не собирается — пройди три шага ниже.')
    await expect(page.getByTestId('ladder-full')).toBeVisible(); await expect(page.getByTestId('ladder-own-open')).toHaveCount(0) // слов 8 — добавлять некуда
    for (const b of await page.getByTestId('ladder-card').getByRole('button').all()) expect((await b.boundingBox()).height, await b.textContent()).toBeGreaterThanOrEqual(40)
    await noScroll(page); await shot(page, `steps-${width}-b-preset`)

    await page.getByTestId('ladder-voice-all').click()
    await expect(page.getByTestId('ladder-progress')).toContainText(/Озвучиваю: (bridge|forest)… [3-6] из 16/, { timeout: 20_000 })
    await expect(steps).toHaveAttribute('data-current', '2'); await expect(page.getByTestId('ladder-save')).toBeDisabled()
    await noScroll(page); await shot(page, `steps-${width}-c-voicing`)
    await expect(page.getByTestId('ladder-voiced')).toHaveText('озвучено 8 из 8', { timeout: 30_000 })
    await expect(steps).toHaveAttribute('data-current', '3')
    await expect(page.getByTestId('ladder-step-voice')).toHaveAttribute('data-state', 'done'); await expect(page.getByTestId('ladder-step-save')).toHaveAttribute('data-state', 'now')
    await expect(page.getByTestId('ladder-voice-all')).toHaveCount(0); await expect(page.getByTestId('ladder-save')).toBeEnabled()
    expect(store.tts).toHaveLength(16)
    await noScroll(page); await shot(page, `steps-${width}-d-voiced`)

    await change(page, 'pillow')
    await expect(page.getByTestId('ladder-row-edit')).toHaveCount(1)
    await expect(page.getByRole('group', { name: 'Уровень слова pillow' }).getByRole('button', { name: 'B1' })).toHaveAttribute('aria-pressed', 'true')
    for (const b of await page.getByTestId('ladder-row-edit').getByRole('button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(40)
    await noScroll(page); await shot(page, `steps-${width}-e-edit`)
    await page.getByRole('button', { name: 'Изменить pillow' }).click() // «Свернуть»
    await expect(page.getByTestId('ladder-row-edit')).toHaveCount(0)

    await page.getByTestId('ladder-save').click()
    await expect(page.getByTestId('ladder-saved')).toHaveText('✓ Сохранено')
    await expect(steps).toHaveAttribute('data-current', '0'); await expect(page.getByTestId('ladder-now')).toContainText('по своей лесенке: 8 слов')
    const game = await page.evaluate(() => window.__introReady())
    expect(game).toMatchObject({ ok: true, source: 'setting', plan: true, dropped: [] }); expect(game.planWords).toHaveLength(8)
    await noScroll(page); await shot(page, `steps-${width}-f-saved`)
  })
}

test('озвучка не удалась (функция озвучки вернула ошибку): причина видна у слова, сохранить нельзя, слово на месте', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await stubNewbieBackend(page, { tables: { curricula: [], lessons: [] } })
  await server(page, { settings: { intro_ladder: { v: 2, words: OWN.map(([word, translation, level]) => ({ word, translation, level })) } }, audio: OWN.slice(1).flatMap(([w, t]) => [w, ruKey(t)]) })
  await page.route(new RegExp(`^https://${NEWBIE_HOST.replaceAll('.', '\\.')}/functions/v1/tts-elevenlabs`), route => json(route, { error: 'закончились кредиты' })) // функция озвучки вернула ошибку (ответ 200: «ловец багов» стенда не считает это сбоем сети)
  await page.goto('/_stand/ladder/index.html')
  await expect(page.getByTestId('ladder-now')).toContainText('В своей лесенке годных слов меньше шести', { timeout: 30_000 })
  // от займа кредитов отказались (вопрос браузера закрыт) — ошибка одной строкой в шаге 2 и у слова; кнопка «Озвучить всё» остаётся
  await expect(page.getByTestId('ladder-steps')).toHaveAttribute('data-current', '2')
  await page.getByTestId('ladder-voice-all').click()
  await expect(page.getByTestId('ladder-voice-error')).toHaveText('Не озвучилось: cat. Закончились кредиты ElevenLabs. Пополни их или согласись занять у Мии — и нажми ещё раз.')
  await expect(row(page, 'cat')).toContainText('Не получилось озвучить')
  await expect(page.getByTestId('ladder-voice-all')).toContainText('осталось 1 слово'); await expect(page.getByTestId('ladder-save')).toBeDisabled()
  await change(page, 'cat')
  await page.getByRole('button', { name: 'Озвучить cat' }).click() // и кнопка одного слова даёт ту же причину
  await expect(row(page, 'cat')).toContainText('Не получилось озвучить')
  await expect(page.getByTestId('ladder-row')).toHaveCount(6)
})

test('кончились кредиты Пита, владелец согласился занять у Мии: упавшее слово озвучивается повтором, шаг 2 закрывается', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await stubNewbieBackend(page, { tables: { curricula: [], lessons: [] } })
  const store = await server(page, { settings: { intro_ladder: { v: 2, words: OWN.map(([word, translation, level]) => ({ word, translation, level })) } }, audio: OWN.slice(1).flatMap(([w, t]) => [w, ruKey(t)]) })
  let calls = 0
  await page.route(new RegExp(`^https://${NEWBIE_HOST.replaceAll('.', '\\.')}/functions/v1/tts-elevenlabs`), route => (route.request().method() === 'POST' && calls++ < 2 ? json(route, { error: 'закончились кредиты' }) : route.fallback()))
  const asked = []
  page.on('dialog', d => { asked.push(d.message()); d.accept() })
  await page.goto('/_stand/ladder/index.html')
  await expect(page.getByTestId('ladder-voice-all')).toContainText('осталось 1 слово', { timeout: 30_000 })
  await page.getByTestId('ladder-voice-all').click()
  await expect(row(page, 'cat')).toHaveAttribute('data-voiced', '1', { timeout: 20_000 })
  expect(asked.join(' ')).toContain('Занять у аккаунта Мии')
  expect(store.tts).toEqual(['cat', 'кот'])
  await expect(page.getByTestId('ladder-voice-error')).toHaveCount(0); await expect(page.getByTestId('ladder-step-voice')).toContainText('Все слова озвучены')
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
