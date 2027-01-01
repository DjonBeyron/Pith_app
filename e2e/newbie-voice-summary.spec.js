import { test, expect } from './fixtures.js'
import { stubNewbieBackend, NEWBIE_HOST } from './helpers/newbieBackend.js'
import { server, noScroll, shot, ruKey } from './helpers/ladderServer.js'
import { CAT_LINES } from '../src/features/player/modules/rotate-phone/wordLaneCatLines.js'

// Админ → «Голос»: сводка «Что не озвучено» (стенд _stand/voice/index.html: настоящая вкладка, сервер — заглушка). Недостающее в трёх
// разделах → одна строка с суммой → список по разделам → «Озвучить недостающие» в одном разделе → счёт уменьшился ровно на него →
// «Открыть раздел» ведёт в блок этой вкладки или в другую вкладку админки.
const MISSING = ['intro_invite_hi', 'intro_story_3', 'intro_story_4a'] // лента: 1, после игры: 2
const cat = () => Object.fromEntries(CAT_LINES.filter(l => !MISSING.includes(l.id)).map(l => [l.id, { text: l.text, tts: l.tts, url: `https://${NEWBIE_HOST}/media/own-line.mp3`, duration: 2 }])) // один файл на все реплики: стенд игры на этой вкладке греет звук, и сотня пустых файлов заглушки, обработанных одной пачкой, даёт ложное «Maximum update depth»
const ladder = { v: 2, words: [{ word: 'cat', translation: 'кошка', level: 'A0' }, { word: 'water', translation: 'вода', level: 'A1' }] }
const need = async (page, id) => Number(await page.getByTestId(`vs-${id}`).getAttribute('data-need'))
// Озвучка реплик меряет длину записи — нужен настоящий звук: полсекунды тишины (WAV 8 кГц, моно, 8 бит)
const WAV = (() => { const n = 4000, b = Buffer.alloc(44 + n, 128); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b.toString('base64') })()
const realTts = (page, store) => page.route(new RegExp(`^https://${NEWBIE_HOST.replaceAll('.', '\\.')}/functions/v1/tts-elevenlabs`), async route => {
  if (route.request().method() === 'OPTIONS') return route.fallback()
  store.tts.push(JSON.parse(route.request().postData()).text)
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ audioBase64: WAV, contentType: 'audio/wav', wordTimings: [] }), headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
})
// Фоновая загрузка распознавания речи стенду не нужна
const quiet = page => page.addInitScript(() => localStorage.setItem('pithy_vosk_bg_stop_v1', '1'))
const total = async page => Number(await page.getByTestId('voice-summary').getAttribute('data-need'))

for (const width of [375, 320]) {
  test(`сводка «Что не озвучено» на ${width}: сумма → разделы → озвучить один → счёт меньше → «Открыть раздел»`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    await stubNewbieBackend(page)
    const store = await server(page, { settings: { rotate_cat_lines: cat(), intro_ladder: ladder }, audio: ['cat', ruKey('кошка'), 'water'], slow: 40 })
    await quiet(page)
    await realTts(page, store)
    await page.goto('/_stand/voice/index.html')

    const sum = page.getByTestId('voice-summary')
    await expect(sum).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('voice-summary-line')).toContainText('Не озвучено:', { timeout: 30_000 })
    await expect(page.getByTestId('race-voice-toggle')).toContainText('озвучено', { timeout: 30_000 }) // таблица Пита досчитала план игры — её число уже в сводке
    await page.waitForTimeout(600)
    const before = await total(page)
    await expect(page.getByTestId('voice-summary-line')).toHaveText(new RegExp(`^Не озвучено: ${before}.* — показать$`))
    await expect(page.getByTestId('voice-summary-list')).toHaveCount(0) // свёрнута: одна строка
    await noScroll(page); await shot(page, `voice-${width}-a-closed`, { full: false })

    await page.getByTestId('voice-summary-toggle').click()
    const ids = await page.locator('[data-testid="voice-summary-list"] > li').evaluateAll(els => els.map(e => e.dataset.testid))
    expect(ids).toEqual(['vs-intro-feed', 'vs-intro-game', 'vs-intro-after', 'vs-ladder', 'vs-race-pit', 'vs-race-mia', 'vs-race-plan', 'vs-race-words', 'vs-posts', 'vs-finals'])
    expect(await need(page, 'intro-feed')).toBe(1); expect(await need(page, 'intro-after')).toBe(2); expect(await need(page, 'ladder')).toBe(1)
    expect(await need(page, 'intro-game')).toBe(0)
    await expect(page.getByTestId('vs-intro-after-count')).toHaveText('озвучено 15 из 17')
    await expect(page.getByTestId('vs-ladder-count')).toHaveText('озвучено 3 из 4')
    let all = 0; for (const id of ids) all += Number(await page.getByTestId(id).getAttribute('data-need'))
    expect(all).toBe(before) // строка сверху — сумма разделов
    // числа сводки и самих блоков ниже не расходятся: реплики Пита + фразы, смыслы и переводы плана = «НЕ озвучено» в блоке Пита
    const pitBlock = await page.getByTestId('race-voice-toggle').innerText()
    const pitMissing = Number(/НЕ озвучено (\d+)/.exec(pitBlock)?.[1] ?? 0)
    expect(await need(page, 'race-pit') + await need(page, 'race-plan')).toBe(pitMissing)
    await expect(page.getByTestId('vs-intro-game-voice')).toHaveCount(0) // где всё озвучено, кнопки «озвучить» нет
    await expect(page.getByTestId('vs-intro-after-voice')).toHaveText('Озвучить недостающие (2)')
    for (const b of await sum.getByRole('button').all()) { const box = await b.boundingBox(); expect(box.height, await b.textContent()).toBeGreaterThanOrEqual(40) }
    await noScroll(page); if (process.env.SHOTS) await sum.screenshot({ path: `${process.env.SHOTS}/voice-${width}-b-open.png` })

    // озвучить один раздел: уходит ровно две реплики, счёт раздела — 0, сумма меньше на 2, остальные разделы не тронуты
    await page.getByTestId('vs-intro-after-voice').click()
    await expect.poll(() => need(page, 'intro-after'), { timeout: 30_000 }).toBe(0)
    await expect(page.getByTestId('vs-intro-after-count')).toHaveText('озвучено 17 из 17')
    expect([...new Set(store.tts)]).toEqual(['Новые слова попадают сюда из ленты, из уроков и роликов, которые ты смотришь.', 'Ленте нужно немного времени, чтобы подстроиться под тебя.']) // ушли ровно две недостающие реплики (по нескольку дублей)
    expect(await total(page)).toBe(before - 2); expect(await need(page, 'intro-feed')).toBe(1); expect(await need(page, 'ladder')).toBe(1)
    await expect(page.getByTestId('vs-intro-after-error')).toHaveCount(0)

    // слова лесенки озвучиваются в общую библиотеку слов
    await page.getByTestId('vs-ladder-voice').click()
    await expect.poll(() => need(page, 'ladder'), { timeout: 30_000 }).toBe(0)
    expect(store.audio.map(r => r.key)).toContain(ruKey('вода')); expect(await total(page)).toBe(before - 3)

    // «Открыть раздел»: блок этой вкладки раскрывается; раздел другой вкладки — переход туда
    await expect(page.getByTestId('rv-intro-feed-toggle')).toHaveAttribute('aria-expanded', 'false')
    await page.getByTestId('vs-intro-feed-open').click()
    await expect(page.getByTestId('rv-intro-feed-toggle')).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByTestId('rv-intro-feed-toggle')).toBeInViewport()
    await page.getByTestId('vs-ladder-open').click(); expect(await page.evaluate(() => window.__sub)).toBe('launch')
    await page.getByTestId('vs-posts-open').click(); expect(await page.evaluate(() => window.__sub)).toBe('posts')
    await noScroll(page)
  })
}

test('три блока «Знакомство» по ходу ученика: лента → первая игра → после игры; следом «Встряхни память»', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await stubNewbieBackend(page)
  await server(page, { settings: { rotate_cat_lines: cat(), intro_ladder: ladder }, audio: [] })
  await quiet(page)
  await page.goto('/_stand/voice/index.html')
  await expect(page.getByTestId('rv-intro-after-toggle')).toBeVisible({ timeout: 30_000 })
  const order = await page.locator('[data-testid$="-toggle"]').evaluateAll(els => els.map(e => e.dataset.testid))
  const at = id => order.indexOf(id)
  expect(at('voice-summary-toggle')).toBe(0)
  expect(at('rv-intro-feed-toggle')).toBeLessThan(at('rv-intro-game-toggle')); expect(at('rv-intro-game-toggle')).toBeLessThan(at('rv-intro-after-toggle'))
  expect(at('rv-intro-after-toggle')).toBeLessThan(at('race-voice-toggle')); expect(at('race-voice-toggle')).toBeLessThan(at('mia-voice-toggle'))
  await expect(page.getByTestId('rv-intro-feed-toggle')).toContainText('Знакомство → приглашение в ленте')
  await expect(page.getByTestId('rv-intro-game-toggle')).toContainText('Знакомство → первая игра')
  await expect(page.getByTestId('rv-intro-after-toggle')).toContainText('Знакомство → после игры')
  await expect(page.getByTestId('race-voice-toggle')).toContainText('Встряхни память → реплики Пита')
  await shot(page, 'voice-375-c-blocks', { full: false })
  await page.getByTestId('rv-intro-after-toggle').click()
  await expect(page.locator('[data-testid="rv-row-intro_story_1a"]')).toBeVisible()
  await expect(page.locator('[data-testid="rv-row-intro_aborted_b"]')).toBeVisible()
  await noScroll(page); await page.getByTestId('rv-intro-after-toggle').scrollIntoViewIfNeeded(); await shot(page, 'voice-375-d-after-open', { full: false })
})
