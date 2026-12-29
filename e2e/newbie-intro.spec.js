import { test, expect } from './fixtures.js'
import { prepareNewbie, learnTab } from './helpers/newbieSteps.js'
import { SESSION_KEY, fakeSession, rpcCalls } from './helpers/newbieBackend.js'
import { stubIntroModules, shiftClock, introServer } from './helpers/introStubs.js'
import { INTRO_TEXTS } from '../src/shared/lib/intro/introTexts.js'

// Знакомство нового пользователя, этапы 3–4 (решения владельца 2026-12-28): приглашение Пита в ленте и замок → «Не сейчас» /
// повтор по расписанию → «Играем» → игра → вкладка «Память» появляется, Пит рассказывает → «В ленту». Игру заменяет заглушка
// (helpers/introStubs.js); всё остальное — настоящее приложение на заглушке бэкенда. Экран 375×812 (и 320 — отдельным тестом).
// SHOTS=каталог — снимки экрана шагов (для отчёта)
test.use({ viewport: { width: 375, height: 812 } })

const DAY = 86_400_000
const SHOTS = process.env.SHOTS
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null)
const invite = page => page.locator('.promptSheet--intro')
const learnBtn = page => page.locator('.feedSlideWrapActive .feedLearnBtn')
const story = page => page.getByTestId('intro-story')
const intro = page => page.evaluate(() => JSON.parse(localStorage.getItem('pithy_intro_v1') ?? 'null'))
const noHScroll = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
const openFeed = async page => { await page.goto('/'); await expect(page.locator('.feedSlideWrapActive')).toBeVisible({ timeout: 30_000 }) }

// Рассказ до конца кнопкой «Дальше»; → тексты всех показанных фраз
async function readStory(page) {
  const lines = []
  for (let i = 0; i < 8; i++) {
    lines.push(await story(page).locator('.memStoryLine--now').innerText())
    if (await page.getByTestId('intro-story-cta').count()) break
    await story(page).getByRole('button', { name: 'Дальше' }).click()
    await page.waitForTimeout(150)
  }
  return [...new Set(lines)]
}

test('гость, первое посещение: Пит зовёт сразу, лента под замком; «Не сейчас» снимает замок', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page)
  await openFeed(page)
  await expect(invite(page)).toContainText(INTRO_TEXTS.invite, { timeout: 15_000 })
  await expect(invite(page).getByRole('button', { name: INTRO_TEXTS.play })).toBeVisible()
  await expect(learnBtn(page)).toHaveCount(0) // входа в модуль нет
  await expect(learnTab(page)).toHaveCount(0) // вкладки «Память» нет
  await noHScroll(page)
  await shot(page, 'flow-01-invite-375')
  expect((await intro(page)).step).toBe('offered')

  await page.locator('.feedSwiper, .feedV2').first().evaluate(() => {}) // лента живая: ролики листаются и под замком
  await page.keyboard.press('ArrowDown')
  await expect(learnBtn(page)).toHaveCount(0)

  await invite(page).getByRole('button', { name: INTRO_TEXTS.later }).click()
  await expect(invite(page)).toContainText(INTRO_TEXTS.declined)
  await shot(page, 'flow-02-declined-375')
  await expect(invite(page)).toHaveCount(0, { timeout: 6000 })
  await expect(learnBtn(page)).toBeVisible() // замок снят
  expect(await intro(page)).toMatchObject({ step: 'none', declines: 1 })
  await shot(page, 'flow-03-unlocked-375')
})

test('гость: повторное приглашение на следующий день и ещё через день, потом только вручную (настройки)', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page)
  await openFeed(page)
  await invite(page).getByRole('button', { name: INTRO_TEXTS.later }).click()
  await expect(learnBtn(page)).toBeVisible()

  await test.step('тот же день, новая загрузка — Пит не зовёт', async () => {
    await page.reload()
    await expect(learnBtn(page)).toBeVisible({ timeout: 30_000 })
    await page.waitForTimeout(2500)
    await expect(invite(page)).toHaveCount(0)
  })
  await test.step('следующий день — повторное приглашение, замка нет', async () => {
    await shiftClock(page, DAY)
    await page.reload()
    await expect(invite(page)).toContainText(INTRO_TEXTS.inviteAgain, { timeout: 30_000 })
    await expect(learnBtn(page)).toBeVisible()
    await shot(page, 'flow-04-invite-again-375')
    await page.getByRole('button', { name: 'Закрыть' }).click() // крестик — тоже отказ
    await expect(invite(page)).toHaveCount(0, { timeout: 6000 })
    expect((await intro(page)).declines).toBe(2)
  })
  await test.step('ещё через день — снова; после третьего отказа Пит сам больше не зовёт', async () => {
    await page.evaluate(d => { const s = JSON.parse(localStorage.getItem('pithy_intro_v1')); s.lastDeclineAt -= d; s.lastVisitAt -= d; localStorage.setItem('pithy_intro_v1', JSON.stringify(s)) }, DAY)
    await page.reload()
    await expect(invite(page)).toContainText(INTRO_TEXTS.inviteAgain, { timeout: 30_000 })
    await invite(page).getByRole('button', { name: INTRO_TEXTS.later }).click()
    await expect(invite(page)).toHaveCount(0, { timeout: 6000 })
    expect((await intro(page)).declines).toBe(3)
    await page.evaluate(d => { const s = JSON.parse(localStorage.getItem('pithy_intro_v1')); s.lastDeclineAt -= 10 * d; s.lastVisitAt -= 10 * d; localStorage.setItem('pithy_intro_v1', JSON.stringify(s)) }, DAY)
    await page.reload()
    await expect(learnBtn(page)).toBeVisible({ timeout: 30_000 })
    await page.waitForTimeout(2500)
    await expect(invite(page)).toHaveCount(0)
  })
  await test.step('вручную: Профиль → шестерёнка → «Сыграть с Питом» открывает игру', async () => {
    await page.getByRole('button', { name: 'Профиль', exact: true }).click()
    await page.getByTitle('Настройки').click()
    await shot(page, 'flow-05-manual-row-375')
    await page.getByTestId('intro-manual-btn').click()
    await expect(page.getByTestId('fake-intro')).toBeVisible()
    await page.getByTestId('fake-intro-close').click()
    await expect(page.locator('.feedSlideWrapActive')).toBeVisible() // запуск вернул в ленту
  })
})

test('гость: «Играем» → игра → вкладка «Память» появляется, Пит рассказывает, панель заперта → «В ленту»', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page, { mistakes: ['keep', 'you'] })
  await openFeed(page)
  await invite(page).getByRole('button', { name: INTRO_TEXTS.play }).click()
  await expect(invite(page)).toHaveCount(0, { timeout: 3000 })

  await test.step('игру бросили — снова приглашение, замок на месте', async () => {
    await page.getByTestId('fake-intro-leave').click()
    await expect(invite(page)).toContainText(INTRO_TEXTS.invite)
    await expect(learnBtn(page)).toHaveCount(0)
    expect((await intro(page)).step).toBe('offered')
    await invite(page).getByRole('button', { name: INTRO_TEXTS.play }).click()
  })

  await page.getByTestId('fake-intro-play').click()
  await test.step('вкладка «Память» появилась и открыта, идёт рассказ', async () => {
    await expect(story(page)).toBeVisible({ timeout: 8000 })
    await expect(learnTab(page)).toHaveClass(/shellV2NavBtnActive/)
    await expect(learnTab(page)).toHaveClass(/shellV2NavBtn--pop/)
    await expect(page.locator('.shellV2Nav')).toHaveClass(/shellV2Nav--locked/)
    await expect(story(page).locator('.memStoryLine--now')).toHaveText(INTRO_TEXTS.story[0])
    await expect(story(page).locator('.memStoryPit img')).toBeVisible() // Пит в кружке
    await noHScroll(page)
    await shot(page, 'flow-06-story-375')
    expect((await intro(page)).step).toBe('played')
  })
  await test.step('пока идёт рассказ, уйти нельзя: ни панелью, ни тапом по фону', async () => {
    await page.getByRole('button', { name: 'Профиль', exact: true }).dispatchEvent('click')
    await page.locator('.lrSheetBack').click({ position: { x: 10, y: 10 } })
    await expect(story(page)).toBeVisible()
    await expect(learnTab(page)).toHaveClass(/shellV2NavBtnActive/)
  })
  await test.step('рассказ: четыре фразы и фраза про положенные слова; «В ленту»', async () => {
    const lines = await readStory(page)
    expect(lines.slice(0, 4)).toEqual(INTRO_TEXTS.story)
    expect(lines[4]).toBe(INTRO_TEXTS.mistakesFew.replace('{words}', 'keep, you'))
    await shot(page, 'flow-07-story-end-375')
    await page.getByTestId('intro-story-cta').click()
  })
  await test.step('лента открыта, модули доступны, вкладка осталась, слова в памяти гостя', async () => {
    await expect(story(page)).toHaveCount(0)
    await expect(learnBtn(page)).toBeVisible()
    await expect(learnTab(page)).toBeVisible()
    await expect(page.locator('.shellV2Nav')).not.toHaveClass(/shellV2Nav--locked/)
    expect((await intro(page)).step).toBe('done')
    expect((await intro(page)).result.seeded).toEqual(['keep', 'you'])
    expect(Object.keys(await page.evaluate(() => JSON.parse(localStorage.getItem('pithy_guest_memory_v1'))))).toEqual(['keep', 'you'])
    await shot(page, 'flow-08-feed-after-375')
  })
  await test.step('обычный рассказ о «Памяти» второй раз не показывается; после перезагрузки приглашения нет', async () => {
    await learnTab(page).click()
    await page.waitForTimeout(800)
    await expect(page.locator('.lrSheetBack')).toHaveCount(0)
    await shot(page, 'flow-09-memory-tab-375')
    await page.reload()
    await expect(learnBtn(page)).toBeVisible({ timeout: 30_000 })
    await expect(learnTab(page)).toBeVisible()
    await page.waitForTimeout(2000)
    await expect(invite(page)).toHaveCount(0)
    await expect(page.locator('.lrSheetBack')).toHaveCount(0)
  })
})

test('закрыли приложение между игрой и рассказом — при открытии сразу вкладка с рассказом, с начала', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page, { mistakes: [] })
  await openFeed(page)
  await invite(page).getByRole('button', { name: INTRO_TEXTS.play }).click()
  await page.getByTestId('fake-intro-play').click()
  await expect(story(page)).toBeVisible({ timeout: 8000 })
  await story(page).getByRole('button', { name: 'Дальше' }).click()
  await page.reload() // «закрыли посреди рассказа»
  await expect(story(page)).toBeVisible({ timeout: 30_000 })
  await expect(story(page).locator('.memStoryLine--now')).toHaveText(INTRO_TEXTS.story[0])
  await expect(learnTab(page)).toHaveClass(/shellV2NavBtnActive/)
  const lines = await readStory(page)
  expect(lines[4]).toBe(INTRO_TEXTS.mistakesNone) // ошибок не было
  await page.getByTestId('intro-story-cta').click()
  await expect(learnBtn(page)).toBeVisible()
  await expect(learnTab(page)).toBeVisible() // слов нет, но вкладка остаётся
  expect((await intro(page)).step).toBe('done')
})

test('вошедший: слова уходят в memory_seed_word, состояние — в профиль (set_intro_result)', async ({ page }) => {
  const server = introServer()
  const session = fakeSession()
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v) }, [SESSION_KEY, JSON.stringify(session)])
  const calls = await prepareNewbie(page, { stub: { session, rpc: { set_prompt_group: 'prompts', ...server.rpc }, tables: server.tables } })
  await stubIntroModules(page, { mistakes: ['keep', 'you', 'where'] })
  await openFeed(page)
  await expect(invite(page)).toContainText(INTRO_TEXTS.invite, { timeout: 15_000 })
  await expect(learnBtn(page)).toHaveCount(0)
  await invite(page).getByRole('button', { name: INTRO_TEXTS.play }).click()
  await page.getByTestId('fake-intro-play').click()
  await expect(story(page)).toBeVisible({ timeout: 8000 })
  const lines = await readStory(page)
  expect(lines[4]).toBe(INTRO_TEXTS.mistakesFew.replace('{words}', 'keep, you, where'))
  await page.getByTestId('intro-story-cta').click()
  await expect(learnBtn(page)).toBeVisible()
  expect(server.seeded).toEqual(['keep', 'you', 'where'])
  expect(rpcCalls(calls, 'memory_seed_word').map(c => c.body.p_module_id)).toEqual(['nb-m0', 'nb-m1', 'nb-m4'])
  await expect.poll(() => server.row.intro_done_at).not.toBeNull()
  expect(server.row.intro_played_at).not.toBeNull()
  expect(server.row.intro_result.seeded).toEqual(['keep', 'you', 'where'])
})

test('вошедший, запись слов не удалась: Пит не говорит, что положил слова', async ({ page }) => {
  const server = introServer({ seedOk: false })
  const session = fakeSession()
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v) }, [SESSION_KEY, JSON.stringify(session)])
  await prepareNewbie(page, { stub: { session, rpc: { set_prompt_group: 'prompts', ...server.rpc }, tables: server.tables } })
  await stubIntroModules(page, { mistakes: ['keep', 'you'] })
  await openFeed(page)
  await invite(page).getByRole('button', { name: INTRO_TEXTS.play }).click()
  await page.getByTestId('fake-intro-play').click()
  await expect(story(page)).toBeVisible({ timeout: 8000 })
  const lines = await readStory(page)
  expect(lines).toEqual(INTRO_TEXTS.story)
  await page.getByTestId('intro-story-cta').click()
  await expect(learnBtn(page)).toBeVisible()
})

test('вошедший, знакомство пройдено на другом устройстве: ни приглашения, ни замка, вкладка есть', async ({ page }) => {
  const server = introServer()
  server.row.intro_played_at = server.row.intro_done_at = new Date(Date.now() - DAY).toISOString()
  const session = fakeSession()
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v) }, [SESSION_KEY, JSON.stringify(session)])
  await prepareNewbie(page, { stub: { session, rpc: { set_prompt_group: 'prompts', ...server.rpc }, tables: server.tables } })
  await stubIntroModules(page)
  await openFeed(page)
  await expect(learnBtn(page)).toBeVisible({ timeout: 15_000 })
  await expect(learnTab(page)).toBeVisible()
  await page.waitForTimeout(2500)
  await expect(invite(page)).toHaveCount(0)
  await learnTab(page).click()
  await page.waitForTimeout(800)
  await expect(page.locator('.lrSheetBack')).toHaveCount(0) // обычный рассказ тоже не показываем
})

test('действующий ученик (слово в памяти) и «игра не собирается» — знакомство не навязывается', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page, { ready: false }) // настоящая проверка: на заглушке одно слово — игра не собирается
  await openFeed(page)
  await expect(learnBtn(page)).toBeVisible({ timeout: 20_000 }) // замок ожидания снят
  await page.waitForTimeout(1500)
  await expect(invite(page)).toHaveCount(0)

  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await prepareNewbie(page)
  await stubIntroModules(page)
  await page.evaluate(() => {
    localStorage.removeItem('pithy_intro_v1')
    const d = new Date(Date.now() + 86_400_000).toLocaleDateString('sv')
    localStorage.setItem('pithy_guest_memory_v1', JSON.stringify({ keep: { word: 'keep', step: 1, due_on: d, last_card_id: null, reviews: 0, lapses: 0 } }))
  })
  await page.reload()
  await expect(learnBtn(page)).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(2500)
  await expect(invite(page)).toHaveCount(0)
})

test.describe('экран 320', () => {
  test.use({ viewport: { width: 320, height: 568 } })
  test('приглашение и рассказ помещаются без горизонтального скролла', async ({ page }) => {
    await prepareNewbie(page)
    await stubIntroModules(page, { mistakes: ['keep', 'you', 'where', 'good', 'later'] })
    await openFeed(page)
    await expect(invite(page)).toContainText(INTRO_TEXTS.invite, { timeout: 15_000 })
    await noHScroll(page)
    const box = await invite(page).boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
    expect(await invite(page).locator('.promptSheetText').evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true) // текст не обрезан
    await shot(page, 'flow-10-invite-320')
    await invite(page).getByRole('button', { name: INTRO_TEXTS.play }).click()
    await page.getByTestId('fake-intro-play').click()
    await expect(story(page)).toBeVisible({ timeout: 8000 })
    await noHScroll(page)
    const lines = await readStory(page)
    expect(lines[4]).toBe(INTRO_TEXTS.mistakesMany)
    await noHScroll(page)
    const cta = await page.getByTestId('intro-story-cta').boundingBox()
    expect(cta.y + cta.height).toBeLessThanOrEqual(568)
    await shot(page, 'flow-11-story-end-320')
  })
})
