import { test, expect } from './fixtures.js'
import { prepareNewbie } from './helpers/newbieSteps.js'
import { SESSION_KEY, fakeSession, rpcCalls } from './helpers/newbieBackend.js'
import { stubIntroModules, introServer } from './helpers/introStubs.js'
import { INTRO_TEXTS } from '../src/shared/lib/intro/introTexts.js'

// XP за игру-знакомство (решение владельца 2026-12-29): что показал счётчик игры, то начисляется по-настоящему, один раз.
// Игру заменяет заглушка (helpers/introStubs.js: итог несёт xp — 2 за каждую принятую пилюлю); начисление, отметка и экран — настоящие,
// сервер — заглушка с правилами миграции 20261229120000_intro_xp.sql.
test.use({ viewport: { width: 375, height: 812 } })

const SHOTS = process.env.SHOTS
const invite = page => page.locator('.promptSheet--intro')
const story = page => page.getByTestId('intro-story')
const badge = page => page.getByTestId('intro-story-xp')
const intro = page => page.evaluate(() => JSON.parse(localStorage.getItem('pithy_intro_v1') ?? 'null'))

async function play(page) {
  await page.goto('/')
  await expect(invite(page)).toContainText(INTRO_TEXTS.invite, { timeout: 30_000 })
  await invite(page).getByRole('button', { name: INTRO_TEXTS.play }).click()
  await page.getByTestId('fake-intro-play').click()
  await expect(story(page)).toBeVisible({ timeout: 8000 })
}
async function signedIn(page, server, mistakes) {
  const session = fakeSession()
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v) }, [SESSION_KEY, JSON.stringify(session)])
  const calls = await prepareNewbie(page, { stub: { session, rpc: { set_prompt_group: 'prompts', ...server.rpc }, tables: server.tables } })
  await stubIntroModules(page, { mistakes })
  return calls
}

test('вошедший: XP со счётчика игры начислен один раз, Пит показывает «+N XP»; повторное открытие не начисляет', async ({ page }) => {
  const server = introServer()
  const calls = await signedIn(page, server, ['keep', 'you']) // 14 принятых пилюль из 16 → 28 XP
  await play(page)
  await expect(badge(page)).toHaveText('+28 XP за первую игру')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/xp-story-375.png` })
  expect(server.row.xp).toBe(128); expect(server.row.intro_xp).toBe(28)
  expect(rpcCalls(calls, 'claim_intro_xp').map(c => c.body.p_xp)).toEqual([28])
  await expect.poll(() => server.row.intro_result?.xpGot).toBe(28) // отметка — в профиле, вместе с итогом
  await page.reload()
  await expect(story(page)).toBeVisible({ timeout: 30_000 }) // рассказ с начала
  await expect(badge(page)).toHaveText('+28 XP за первую игру')
  await page.waitForTimeout(1500)
  expect(rpcCalls(calls, 'claim_intro_xp').length).toBe(1); expect(server.row.xp).toBe(128)
})

test('вошедший: на другом устройстве XP уже начислен — второй раз не прибавляется, показано начисленное раньше', async ({ page }) => {
  const server = introServer()
  server.row.intro_xp = 20; server.row.xp = 120
  await signedIn(page, server, [])
  await play(page)
  await expect(badge(page)).toHaveText('+20 XP за первую игру')
  expect(server.row.xp).toBe(120)
})

test('сервер без миграции XP: игра и рассказ идут как раньше, XP не обещан', async ({ page }) => {
  const server = introServer({ xp: false })
  const calls = await signedIn(page, server, ['keep'])
  await play(page)
  await expect.poll(() => rpcCalls(calls, 'claim_intro_xp').length).toBe(1)
  await page.waitForTimeout(800)
  await expect(badge(page)).toHaveCount(0)
  expect((await intro(page)).result.xpGot).toBeUndefined()
  for (let i = 0; i < 8 && !(await page.getByTestId('intro-story-cta').count()); i++) { await story(page).getByRole('button', { name: 'Дальше' }).click(); await page.waitForTimeout(150) }
  await page.getByTestId('intro-story-cta').click()
  await expect(page.locator('.feedSlideWrapActive .feedLearnBtn')).toBeVisible()
  expect(rpcCalls(calls, 'claim_intro_xp').length).toBe(1) // в этой сессии больше не спрашиваем
})

test('гость: сервер не зовётся, XP не обещан; число со счётчика ждёт в итоге на устройстве (начислится при входе)', async ({ page }) => {
  const calls = await prepareNewbie(page)
  await stubIntroModules(page, { mistakes: ['keep', 'you'] })
  await play(page)
  await page.waitForTimeout(1200)
  await expect(badge(page)).toHaveCount(0)
  expect(rpcCalls(calls, 'claim_intro_xp').length).toBe(0)
  expect((await intro(page)).result).toMatchObject({ xp: 28 }); expect((await intro(page)).result.xpGot).toBeUndefined()
})
