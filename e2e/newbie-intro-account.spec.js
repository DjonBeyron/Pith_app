import { test, expect } from './fixtures.js'
import { prepareNewbie, learnTab } from './helpers/newbieSteps.js'
import { SESSION_KEY, fakeSession, rpcCalls } from './helpers/newbieBackend.js'
import { stubIntroModules, introServer } from './helpers/introStubs.js'
import { anyPitSlide, plate, coach, learnBtn, story, openFeed, nextSlide, startGame, readStory } from './helpers/introSteps.js'
import { INTRO_TEXTS } from '../src/shared/lib/intro/introTexts.js'

// Знакомство версии 2 у ВОШЕДШЕГО и у тех, кому оно не положено: запись слов и состояния в профиль, отказ записи слов,
// знакомство пройдено на другом устройстве, действующий ученик, «игра не собирается». Путь гостя — newbie-intro.spec.js.
test.use({ viewport: { width: 375, height: 812 } })

const DAY = 86_400_000

test('вошедший: слова уходят в memory_seed_word, состояние — в профиль (set_intro_result)', async ({ page }) => {
  const server = introServer()
  const session = fakeSession()
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v) }, [SESSION_KEY, JSON.stringify(session)])
  const calls = await prepareNewbie(page, { stub: { session, rpc: { set_prompt_group: 'prompts', ...server.rpc }, tables: server.tables } })
  await stubIntroModules(page, { mistakes: ['keep', 'you', 'where'] })
  await openFeed(page)
  await expect(coach(page)).toBeVisible({ timeout: 15_000 })
  await expect(learnBtn(page)).toHaveCount(0)
  await startGame(page)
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
  await startGame(page)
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
  for (let i = 0; i < 4; i++) await nextSlide(page)
  await expect(anyPitSlide(page)).toHaveCount(0)
  await expect(plate(page)).toHaveCount(0)
  await learnTab(page).click()
  await page.waitForTimeout(800)
  await expect(page.locator('.lrSheetBack, .pitWinBack')).toHaveCount(0) // обычный рассказ тоже не показываем
})

test('действующий ученик (слово в памяти) и «игра не собирается» — знакомство не навязывается', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page, { ready: false }) // настоящая проверка: на заглушке одно слово — игра не собирается
  await openFeed(page)
  await expect(learnBtn(page)).toBeVisible({ timeout: 20_000 }) // тихий режим ожидания снят
  for (let i = 0; i < 4; i++) await nextSlide(page)
  await expect(anyPitSlide(page)).toHaveCount(0)
  await expect(coach(page)).toHaveCount(0)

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
  for (let i = 0; i < 4; i++) await nextSlide(page)
  await expect(anyPitSlide(page)).toHaveCount(0)
  await expect(plate(page)).toHaveCount(0)
})
