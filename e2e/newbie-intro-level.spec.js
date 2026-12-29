import { test, expect } from './fixtures.js'
import { prepareNewbie } from './helpers/newbieSteps.js'
import { SESSION_KEY, fakeSession, rpcCalls } from './helpers/newbieBackend.js'
import { stubIntroModules, introServer, curriculaWithDifficulty, diffOf, WEAK, STRONG } from './helpers/introStubs.js'
import { INTRO_TEXTS } from '../src/shared/lib/intro/introTexts.js'

// Знакомство, этап 5: уровень из первой игры подстраивает ленту. Игру заменяет заглушка (helpers/introStubs.js) с настоящими по
// форме наблюдениями уровня; модель уровня, отметка «учтено» и порядок ленты — настоящие. У модулей стенда сложность от админа
// идёт 3, 2, 1, 3, 2, 1… — первая фраза ленты показывает, на какой уровень она целится.
test.use({ viewport: { width: 375, height: 812 } })

const SHOTS = process.env.SHOTS
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null)
const invite = page => page.locator('.promptSheet--intro')
const story = page => page.getByTestId('intro-story')
const level = page => page.evaluate(() => JSON.parse(localStorage.getItem('pithy_level_v1') ?? 'null'))
const intro = page => page.evaluate(() => JSON.parse(localStorage.getItem('pithy_intro_v1') ?? 'null'))
const openFeed = async page => { await page.goto('/'); await expect(page.locator('.feedSlideWrapActive')).toBeVisible({ timeout: 30_000 }) }
// Номер фразы на экране — из адреса её ролика или постера (?n=…)
const firstPhrase = async page => {
  await expect(page.locator('.feedSlideWrapActive')).toBeVisible({ timeout: 30_000 })
  return page.locator('.feedSlideWrapActive').evaluate(el => Number(/[?&]n=(\d+)/.exec(el.innerHTML)?.[1] ?? -1))
}

async function playIntro(page) {
  await expect(invite(page)).toContainText(INTRO_TEXTS.invite, { timeout: 15_000 })
  await invite(page).getByRole('button', { name: INTRO_TEXTS.play }).click()
  await page.getByTestId('fake-intro-play').click()
  await expect(story(page)).toBeVisible({ timeout: 8000 })
}
async function finishStory(page) {
  for (let i = 0; i < 8 && !(await page.getByTestId('intro-story-cta').count()); i++) { await story(page).getByRole('button', { name: 'Дальше' }).click(); await page.waitForTimeout(150) }
  await page.getByTestId('intro-story-cta').click()
  await expect(story(page)).toHaveCount(0)
}
const guest = async (page, mistakes) => {
  await prepareNewbie(page, { stub: { tables: { curricula: curriculaWithDifficulty } } })
  await stubIntroModules(page, { mistakes })
  await openFeed(page)
}

test('до игры лента идёт в порядке админа; слабый результат — первой лёгкая фраза, и повторное открытие уровень не трогает', async ({ page }) => {
  await guest(page, WEAK)
  expect(await firstPhrase(page)).toBe(0) // порядок админа: первая фраза — трудная
  expect((await level(page))?.ear.n ?? 0).toBe(0) // наблюдений уровня ещё нет
  await playIntro(page)

  const after = await level(page) // уровень учтён сразу после игры, ещё до рассказа
  expect(after.ear.level).toBeLessThan(0.3); expect(after.vocab.level).toBeLessThan(0.3)
  expect((await intro(page)).result.levelFor).toBe('guest')

  await test.step('перезагрузка посреди рассказа: уровень тот же (сигнал не применён второй раз)', async () => {
    await page.reload()
    await expect(story(page)).toBeVisible({ timeout: 30_000 })
    expect(await level(page)).toEqual(after)
  })
  await finishStory(page)
  const n = await firstPhrase(page)
  expect(diffOf(n), `первая фраза №${n}`).toBe(1) // лёгкая
  await shot(page, 'level-weak-feed-375')

  await test.step('новое открытие приложения: уровень и первая фраза те же', async () => {
    await page.reload()
    expect(diffOf(await firstPhrase(page))).toBe(1)
    await page.waitForTimeout(1500)
    expect(await level(page)).toEqual(after)
    expect((await intro(page)).result.levelAt).toBeGreaterThan(0)
  })
})

test('сильный результат — первой идёт фраза посложнее, чем у слабого', async ({ page }) => {
  await guest(page, STRONG)
  await playIntro(page)
  const after = await level(page)
  expect(after.ear.level).toBeGreaterThan(0.55); expect(after.vocab.level).toBeGreaterThan(0.55)
  await finishStory(page)
  const n = await firstPhrase(page)
  expect(diffOf(n), `первая фраза №${n}`).toBe(2) // средняя: лесенка автоподбора кончается на B1, выше она не измеряет
  await shot(page, 'level-strong-feed-375')
  await page.reload()
  expect(diffOf(await firstPhrase(page))).toBe(2)
  expect(await level(page)).toEqual(after)
})

test('вошедший: уровень игры уходит в профиль (set_level_profile) сразу; повторное открытие сигнал второй раз не применяет', async ({ page }) => {
  const server = introServer()
  const session = fakeSession()
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v) }, [SESSION_KEY, JSON.stringify(session)])
  const calls = await prepareNewbie(page, { stub: { session, rpc: { set_prompt_group: 'prompts', ...server.rpc }, tables: { ...server.tables, curricula: curriculaWithDifficulty } } })
  await stubIntroModules(page, { mistakes: WEAK })
  await openFeed(page)
  await playIntro(page)
  await expect.poll(() => rpcCalls(calls, 'set_level_profile').length).toBeGreaterThan(0)
  const sent = rpcCalls(calls, 'set_level_profile')[0].body
  expect(sent.p_ear).toBeLessThan(0.3); expect(sent.p_vocab).toBeLessThan(0.3)
  await expect.poll(() => server.row.intro_result?.levelFor).toBe('nb-user-1') // отметка «учтено» — в профиле, вместе с итогом
  await finishStory(page)
  expect(diffOf(await firstPhrase(page))).toBe(1)
  await page.reload()
  await expect(page.locator('.feedSlideWrapActive')).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(2500)
  // Дальше уровень может уточнять обычное поведение в ленте (досмотрел фразу — растёт уверенность), но сам сигнал игры второй раз
  // не применяется: значения уровня во всех записях те же, что в первой
  for (const c of rpcCalls(calls, 'set_level_profile')) { expect(c.body.p_ear).toBe(sent.p_ear); expect(c.body.p_vocab).toBe(sent.p_vocab) }
  expect(server.row.ear_level).toBe(sent.p_ear) // уровень в профиле тот же: сигнал игры не применён второй раз
  expect((await level(page)).ear.level).toBeCloseTo(sent.p_ear, 6)
  expect(diffOf(await firstPhrase(page))).toBe(1)
})

test('уровень действует и без знакомства: у гостя с низким уровнем первой идёт лёгкая фраза, с пустым уровнем — порядок админа', async ({ page }) => {
  // знакомство трижды отклонено — Пит сам не зовёт и ленту не запирает (обычная сессия)
  const declined = { v: 1, step: 'none', declines: 3, offers: 3, visits: 4, lastVisitAt: Date.now(), lastOfferAt: Date.now() - 1000, lastDeclineAt: Date.now() - 1000 }
  await prepareNewbie(page, { stub: { tables: { curricula: curriculaWithDifficulty } } })
  await stubIntroModules(page)
  await page.addInitScript(([s]) => {
    if (!localStorage.getItem('pithy_intro_v1')) localStorage.setItem('pithy_intro_v1', s)
    if (sessionStorage.getItem('lvl')) localStorage.setItem('pithy_level_v1', JSON.stringify({ ear: { level: 0.15, sigma: 0.15, n: 4 }, vocab: { level: 0.2, sigma: 0.15, n: 4 }, updatedAt: 1 }))
  }, [JSON.stringify(declined)])
  await openFeed(page)
  expect(await firstPhrase(page)).toBe(0) // уровня нет — порядок админа (первая фраза трудная)
  await expect(invite(page)).toHaveCount(0)
  await page.evaluate(() => sessionStorage.setItem('lvl', '1')) // следующее открытие — с уровнем в хранилище устройства
  await page.reload()
  const n = await firstPhrase(page)
  expect(diffOf(n), `первая фраза №${n}`).toBe(1)
})
