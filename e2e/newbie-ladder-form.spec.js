import { test, expect } from './fixtures.js'
import { stubNewbieBackend, NEWBIE_HOST } from './helpers/newbieBackend.js'
import { rowWords, noScroll, change, shot as shotAll, openWords, openMore } from './helpers/ladderServer.js'

// Форма «Лесенка первой игры» (Админ → «Запуск», admin/ladder/) на стенде _stand/ladder/index.html: карточка настоящая, запросы
// настоящие, сервер — заглушка (модули, уроки, озвучка, app_settings в памяти). Проверяем путь владельца: открыть → взять автоподбор
// за основу → поменять порядок и уровень → сохранить → перезагрузить: лесенка та же, и игра-знакомство (introReady) собирается из неё.
const WORDS = ['meet', 'nice', 'thank', 'where', 'good', 'morning', 'later', 'water', 'window', 'travel']
const mod = (i, w, extra = {}) => ({ id: `lf-m${i}`, title: `Phrase ${i + 1} with ${w}`, title_translation: '', published: true, preview_only: false, created_at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(), difficulty_admin: (i % 3) + 1, lesson_ids: [`lf-s${i}`, `lf-l-${w}`, `lf-f${i}`], word_translations: [{ w, t: `пер-${w}` }], ...extra })
const curricula = [...WORDS.map((w, i) => mod(i, w)), mod(20, 'silent'), mod(21, 'naked', { word_translations: [] })]
const lessons = [...WORDS, 'silent', 'naked'].map(w => ({ id: `lf-l-${w}`, title: w, deck: null }))
const wordAudio = [...WORDS.flatMap(w => [w, `ru:пер-${w}`]), 'silent'].map(key => ({ key, lang: 'en', url: `https://${NEWBIE_HOST}/media/a.mp3` }))

async function open(page, store) {
  const calls = await stubNewbieBackend(page, { tables: { curricula, lessons, word_audio: wordAudio } })
  // app_settings — в памяти: читается одна строка по ключу, запись возвращает ключ (как .select('key'))
  await page.route(new RegExp(`^https://${NEWBIE_HOST.replaceAll('.', '\\.')}/rest/v1/app_settings`), async route => {
    const req = route.request(), key = /key=eq\.([a-z0-9_]+)/.exec(decodeURIComponent(req.url()))?.[1]
    let payload = []
    if (req.method() === 'GET') payload = key && store[key] !== undefined ? [{ value: store[key] }] : []
    else if (req.method() === 'POST') { const b = JSON.parse(req.postData()); store[b.key] = b.value; store.writes = (store.writes ?? 0) + 1; payload = [{ key: b.key }] }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload), headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
  })
  await page.goto('/_stand/ladder/index.html')
  await expect(page.getByTestId('ladder-now')).toBeVisible({ timeout: 30_000 })
  return calls
}
const shot = (page, name) => shotAll(page, name)

for (const width of [375, 320, 1280]) {
  test(`путь владельца на ${width}: автоподбор за основу → порядок и уровень → сохранить → после перезагрузки та же лесенка, игра собирается из неё`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    const store = {}
    await open(page, store)
    await expect(page.getByTestId('ladder-now')).toHaveText('✓ Готова: игра сама подобрала 10 слов из твоих фраз')
    await expect(page.getByTestId('ladder-row')).toHaveCount(0); await openWords(page) // слова свёрнуты под «Слова ▾»
    const auto = await rowWords(page)
    expect(auto).toHaveLength(10) // на стенде годных слов десять (потолок лесенки — 15)
    const last = auto.at(-1)
    expect((await page.evaluate(() => window.__introReady())).source).toBe('auto')
    await noScroll(page); await shot(page, `ladder-${width}-1-auto`)

    // начало: на виду одна кнопка — готовый набор; автоподбор и пустой список — в «Ещё действия»
    await expect(page.getByTestId('ladder-head').getByRole('button')).toHaveText('Взять готовый набор (15 слов)') // одно действие на виду
    await openMore(page); await page.getByTestId('ladder-use-auto').click()
    await expect(page.getByTestId('ladder-count')).toContainText('10 из 6–15')
    // слова из фраз уже озвучены: шаги 1 и 2 сделаны, сейчас — «Сохранить»; кнопки озвучки нет
    await expect(page.getByTestId('ladder-steps')).toHaveAttribute('data-current', '3')
    await expect(page.getByTestId('ladder-step-voice')).toHaveAttribute('data-state', 'done'); await expect(page.getByTestId('ladder-voice-all')).toHaveCount(0)
    await expect(page.getByRole('group', { name: `Уровень слова ${auto[1]}` })).toHaveCount(0) // правка спрятана под «Изменить»
    await expect(page.getByTestId('ladder-save')).toBeEnabled() // своей лесенки ещё нет — автоподбор можно сохранить как свою
    await expect(page.getByTestId('ladder-warning')).toContainText('нет слов уровня B2') // автоподбор даёт уровни только до B1
    // порядок: второе слово — наверх; уровень: последнему — B2
    await change(page, auto[1])
    await page.getByRole('button', { name: `Поднять ${auto[1]} выше` }).click()
    await change(page, last)
    await expect(page.getByTestId('ladder-row-edit')).toHaveCount(1) // раскрыта одна строка
    await page.getByRole('group', { name: `Уровень слова ${last}` }).getByRole('button', { name: 'B2' }).click()
    const want = [auto[1], auto[0], ...auto.slice(2)]
    expect(await rowWords(page)).toEqual(want)
    await expect(page.getByTestId('ladder-now')).toHaveText('Шаг 3 из 3 · осталось сохранить')
    await expect(page.getByTestId('ladder-warning')).not.toContainText('нет слов уровня B2') // B2 появился — этой подсказки больше нет
    await noScroll(page); await shot(page, `ladder-${width}-2-edit`)

    // убрать пять слов — сохранить нельзя, объяснение; добавить обратно через поиск
    for (const w of want.slice(2, 7)) { await change(page, w); await page.getByRole('button', { name: `Убрать ${w}` }).click() }
    await expect(page.getByTestId('ladder-steps')).toHaveAttribute('data-current', '1')
    await expect(page.getByTestId('ladder-count')).toContainText('5 из 6–15'); await expect(page.getByTestId('ladder-note')).toHaveText('Добавь ещё 1 слово.')
    await expect(page.getByTestId('ladder-now')).toHaveText('Шаг 1 из 3 · слов 5, нужно 6–15')
    await expect(page.getByTestId('ladder-save')).toHaveCount(0) // сохранить нельзя: кнопки «Сохранить» нет, главная — «+ Добавить слова»
    await page.getByTestId('ladder-do-more').click()
    await page.getByTestId('ladder-add').click()
    await expect(page.locator('[data-testid="ladder-cand"][data-word="silent"]')).toBeDisabled() // негодное взять нельзя, причина видна
    await expect(page.locator('[data-testid="ladder-cand"][data-word="silent"]')).toContainText('перевод не озвучен голосом Пита')
    await expect(page.locator('[data-testid="ladder-cand"][data-word="naked"]')).toContainText('нет перевода')
    await noScroll(page); await shot(page, `ladder-${width}-3-picker`)
    await page.getByLabel('Поиск слова').fill(want[2])
    await page.locator(`[data-testid="ladder-cand"][data-word="${want[2]}"]`).click()
    await expect(page.getByTestId('ladder-save')).toBeEnabled()
    const final = [...want.slice(0, 2), ...want.slice(7), want[2]]
    expect(await rowWords(page)).toEqual(final)

    await page.getByTestId('ladder-save').click()
    await expect(page.getByTestId('ladder-now')).toHaveText('Готова: 6 слов. Для точной оценки уровня нужно 15 — по три на ступень, от «с нуля» до B2'); await expect(page.getByTestId('ladder-msg')).toHaveCount(0)
    await expect(page.getByTestId('ladder-steps')).toHaveAttribute('data-current', '0'); await expect(page.getByTestId('ladder-save')).toHaveCount(0)
    expect(store.intro_ladder.words.map(w => w.word)).toEqual(final)
    await noScroll(page); await shot(page, `ladder-${width}-4-saved`)

    await page.reload()
    await expect(page.getByTestId('ladder-now')).toHaveText('Готова: 6 слов. Для точной оценки уровня нужно 15 — по три на ступень, от «с нуля» до B2', { timeout: 30_000 })
    await openWords(page)
    expect(await rowWords(page)).toEqual(final)
    await change(page, last)
    await expect(page.getByRole('group', { name: `Уровень слова ${last}` }).getByRole('button', { name: 'B2' })).toHaveAttribute('aria-pressed', 'true')
    const game = await page.evaluate(() => window.__introReady())
    expect(game).toMatchObject({ ok: true, source: 'setting', plan: true })
    expect(game.ladder.map(x => x[0])).toEqual(final); expect(game.planWords).toEqual(final)
    expect(game.ladder.find(x => x[0] === last)[1]).toBe('B2')
  })
}

test('несохранённые правки переживают перезагрузку; «Вернуть автоподбор» спрашивает и убирает свою лесенку', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const store = { intro_ladder: { v: 1, words: WORDS.slice(0, 6).map(w => ({ word: w, level: 'A1' })) } }
  await open(page, store)
  await expect(page.getByTestId('ladder-now')).toHaveText('Готова: 6 слов. Для точной оценки уровня нужно 15 — по три на ступень, от «с нуля» до B2')
  await openWords(page)
  await change(page, 'meet'); await page.getByRole('button', { name: 'Убрать meet' }).click()
  page.once('dialog', d => d.accept()) // браузер переспрашивает про несохранённое
  await page.reload()
  await expect(page.getByTestId('ladder-restored')).toBeVisible({ timeout: 30_000 })
  await openWords(page)
  expect(await rowWords(page)).toEqual(WORDS.slice(1, 6))
  await openMore(page)
  expect(store.writes ?? 0).toBe(0)

  page.once('dialog', d => d.dismiss()) // «Вернуть автоподбор» → Отмена: ничего не меняется
  await page.getByTestId('ladder-reset').click()
  expect(store.writes ?? 0).toBe(0)
  page.once('dialog', d => d.accept())
  await page.getByTestId('ladder-reset').click()
  await expect(page.getByTestId('ladder-msg')).toContainText('Своя лесенка убрана')
  await expect(page.getByTestId('ladder-now')).toContainText('игра сама подобрала')
  expect(store.intro_ladder).toEqual({ v: 1, words: [] })
  expect((await page.evaluate(() => window.__introReady())).source).toBe('auto')
})

test('сервер не подтвердил запись — ошибка видна, правки на месте', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await open(page, {})
  await page.route(new RegExp(`^https://${NEWBIE_HOST.replaceAll('.', '\\.')}/rest/v1/app_settings`), route => (route.request().method() === 'POST' ? route.fulfill({ status: 200, contentType: 'application/json', body: '[]', headers: { 'access-control-allow-origin': '*' } }) : route.fallback()))
  await openMore(page); await page.getByTestId('ladder-use-auto').click()
  await page.getByTestId('ladder-save').click()
  await expect(page.getByTestId('ladder-msg')).toContainText('Не сохранилось')
  await openWords(page)
  await expect(page.getByTestId('ladder-row')).toHaveCount(10)
  await expect(page.getByTestId('ladder-save')).toBeEnabled()
})

test('короткая лесенка (6 слов): жёлтая строка и главная кнопка «Дополнить до 15 слов» — слова владельца на месте, дальше озвучить и сохранить', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const mine = WORDS.slice(0, 6)
  const store = { intro_ladder: { v: 1, words: mine.map(w => ({ word: w, level: 'A1' })) } }
  await open(page, store)
  const head = page.getByTestId('ladder-head')
  await expect(head).toHaveAttribute('data-tone', 'warn') // жёлтая, не красная: игра работает
  await expect(page.getByTestId('ladder-now')).toHaveText('Готова: 6 слов. Для точной оценки уровня нужно 15 — по три на ступень, от «с нуля» до B2')
  await expect(page.getByTestId('ladder-fill')).toHaveText('Дополнить до 15 слов'); await expect(page.getByTestId('ladder-fill')).toHaveClass(/primaryBtn/) // главное действие
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="ladder-now"]')).color)).not.toBe('rgb(248, 113, 113)')
  await noScroll(page); await shot(page, 'ladder-375-fill-a-short')

  await page.getByTestId('ladder-fill').click()
  await expect(page.getByTestId('ladder-row')).toHaveCount(15)
  const words = await rowWords(page)
  expect(words.filter(w => mine.includes(w))).toEqual(mine) // свои слова не тронуты и идут в прежнем порядке
  expect(words.slice(0, 3)).toEqual(['hello', 'cat', 'dog']) // ступень «с нуля» — первой
  await expect(page.getByTestId('ladder-now')).toContainText('Шаг 2 из 3') // дальше — «Озвучить всё» → «Сохранить»
  await expect(page.getByTestId('ladder-voice-all')).toBeVisible()
  expect(store.writes ?? 0).toBe(0) // само ничего не сохраняет
  await noScroll(page); await shot(page, 'ladder-375-fill-b-filled')
})
