import { test, expect } from './fixtures.js'
import { prepareNewbie, learnTab } from './helpers/newbieSteps.js'
import { stubIntroModules } from './helpers/introStubs.js'
import { story, openFeed, startGame, resultWin, learnBtn, noHScroll } from './helpers/introSteps.js'
import { INTRO_TEXTS } from '../src/shared/lib/intro/introTexts.js'
import { INTRO_LINES } from '../src/features/pitrace/intro/introLines.js'
import { GUIDE_TARGETS } from '../src/features/learn/guide/guideSteps.js'

// Пит-проводник во вкладке «Моя память» (рассказ после первой игры) и тишина ленты под знакомством.
// Жалобы владельца v3.3.620: «когда я заканчиваю игру, я сразу слышу звук следующего видео»; «Пит приглашал во вкладку диалогом,
// а там был не в виде чата, а в виде кота без туловища, как привидение: говорящий, прилетающий с места на место».
const SHOTS = process.env.GUIDE_SHOTS
const VOICE = 'https://pub-e2etest.r2.dev/intro/'
const voiced = q => (q.includes('rotate_cat_lines') ? { value: { lines: Object.fromEntries(INTRO_LINES.map(l => [l.id, { text: l.text, url: `${VOICE}${l.id}.wav`, duration: 1 }])) } } : [])
const wav = () => { const n = 8000, b = Buffer.alloc(44 + n, 128); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b }
// Шпион: какие файлы реплик запускали (не ролики пула, не прогрев тишиной)
const spy = () => {
  window.__said = []
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function () {
    const src = this.src || this.currentSrc
    if (!this.classList.contains('poolVideo') && !src.startsWith('data:')) window.__said.push(src.split('/').pop().replace('.wav', ''))
    return play.call(this)
  }
}
// Ролики ленты: сколько играет и сколько из них со звуком
const feedNoise = page => page.evaluate(() => { const v = [...document.querySelectorAll('video.poolVideo')].filter(x => !x.paused); return { playing: v.length, loud: v.filter(x => !x.muted).length } })
const silent = async (page, where) => { expect(await feedNoise(page), `лента молчит: ${where}`).toEqual({ playing: 0, loud: 0 }) }
const box = async loc => loc.evaluate(el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom } })
const apart = (a, b) => a.r <= b.x + 1 || b.r <= a.x + 1 || a.b <= b.y + 1 || b.b <= a.y + 1

async function toResult(page, { weak = false, mistakes = ['keep', 'you'] } = {}) {
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), ['pithy_weak_device_v6', weak ? '1' : '0'])
  await page.addInitScript(spy)
  await page.route(/pub-e2etest\.r2\.dev/, r => r.fulfill({ status: 200, contentType: 'audio/wav', body: wav(), headers: { 'access-control-allow-origin': '*' } }))
  await prepareNewbie(page, { stub: { tables: { app_settings: voiced } } })
  await stubIntroModules(page, { mistakes })
  await openFeed(page)
  await page.locator('.feedSlideWrapActive .feedSoundChip', { hasText: 'Включить звук' }).click() // звук ленты включён: утечку было бы слышно
  await expect.poll(async () => (await feedNoise(page)).loud, { timeout: 8000 }).toBeGreaterThan(0)
  await startGame(page)
  await page.getByTestId('fake-intro-play').click()
  await expect(resultWin(page)).toBeVisible({ timeout: 8000 })
}

for (const vp of [{ width: 375, height: 812 }, { width: 320, height: 568 }]) {
  test.describe(`экран ${vp.width}×${vp.height}`, () => {
    test.use({ viewport: vp })
    test('итог зовёт «Пойдём»; проводник проходит все места и уводит в ленту; лента всё это время молчит', async ({ page }) => {
      test.setTimeout(120_000)
      await toResult(page)
      await test.step('окно итога: Пит зовёт во вкладку, кнопка «Пойдём», реплика звучит, лента молчит', async () => {
        await expect(resultWin(page).locator('.pitWinBubble').last()).toHaveText(INTRO_TEXTS.resultGo)
        await expect(page.getByTestId('intro-result-next')).toHaveText(INTRO_TEXTS.go)
        await expect.poll(() => page.evaluate(() => window.__said)).toContain('intro_story_go')
        await silent(page, 'окно итога, сразу')
        await page.waitForTimeout(1500)
        await silent(page, 'окно итога, через 1,5 с')
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/0-result-${vp.width}.png` })
        await page.getByTestId('intro-result-next').click()
      })
      const want = [['count', 0], ['stairs', 1], ['fresh', 2], ['words', null], ['feed', 3]]
      for (const [n, [id, line]] of want.entries()) {
        await test.step(`шаг ${n + 1}: ${id}`, async () => {
          await expect(story(page)).toHaveAttribute('data-step', id, { timeout: 10_000 })
          const text = page.getByTestId('intro-story-text')
          if (line != null) await expect(text).toHaveText(INTRO_TEXTS.story[line])
          else await expect(text).toHaveText(INTRO_TEXTS.mistakesFew.replace('{words}', 'keep, you'))
          await page.waitForTimeout(1100) // перелёт и появление облачка
          const bubble = await box(page.locator('.mgBubble')), pit = await box(page.getByTestId('intro-story-pit')), ring = await box(page.getByTestId('intro-story-ring'))
          expect(bubble.x, 'облачко не вылезает слева').toBeGreaterThanOrEqual(0); expect(bubble.r, 'и справа').toBeLessThanOrEqual(vp.width)
          expect(bubble.y, 'и сверху').toBeGreaterThanOrEqual(0); expect(bubble.b, 'и снизу').toBeLessThanOrEqual(vp.height)
          expect(pit.x).toBeGreaterThanOrEqual(0); expect(pit.r).toBeLessThanOrEqual(vp.width + 1); expect(pit.y).toBeGreaterThanOrEqual(0); expect(pit.b).toBeLessThanOrEqual(vp.height + 1)
          const key = id === 'words' ? 'main' : id
          const cands = []
          for (const sel of GUIDE_TARGETS[key]) cands.push(await box(page.locator(sel).first()))
          const target = cands.find(c => Math.abs(ring.x + 6 - c.x) + Math.abs(ring.y + 6 - c.y) < 3 && Math.abs(ring.w - 12 - c.w) < 3)
          expect(target, `подсветка стоит на одном из мест шага (${JSON.stringify({ ring, cands })})`).toBeTruthy()
          if (vp.height > 700) expect(target, 'на обычном экране — место целиком (первый кандидат)').toEqual(cands[0])
          expect(apart(bubble, target), `облачко не закрывает цель (${JSON.stringify({ bubble, target })})`).toBe(true)
          expect(target.y, 'цель на экране целиком').toBeGreaterThanOrEqual(0); expect(target.b).toBeLessThanOrEqual(vp.height)
          expect(apart(pit, target) || pit.y >= target.b - 14 || pit.b <= target.y + 14, 'Пит цель не закрывает').toBe(true)
          await noHScroll(page)
          await silent(page, `шаг ${id}`)
          await expect(page.locator('.shellV2Nav')).toHaveClass(/shellV2Nav--locked/)
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n + 1}-${id}-${vp.width}.png` })
          if (n === 0) {
            await expect.poll(() => page.evaluate(() => window.__said)).toContain('intro_story_1a')
            const m = await page.evaluate(() => { const g = document.querySelector('.mg'); return { nodes: g.querySelectorAll('*').length, endless: g.getAnimations({ subtree: true }).filter(a => a.effect?.getComputedTiming().iterations === Infinity).length } })
            console.log(`[проводник ${vp.width}] узлов ${m.nodes}, бесконечных анимаций ${m.endless}`)
            expect(m.nodes).toBeLessThanOrEqual(250); expect(m.endless).toBeLessThanOrEqual(9)
          }
          if (n < want.length - 1) {
            await expect(page.getByTestId('intro-story-skip')).toBeVisible()
            if (n % 2) await page.mouse.click(vp.width - 6, 4) // тап мимо облачка — тоже «дальше»
            else await page.getByTestId('intro-story-next').click()
          }
        })
      }
      await test.step('рот двигался под голос; каждая реплика шага запускалась', async () => {
        const said = await page.evaluate(() => window.__said)
        for (const id of ['intro_story_1a', 'intro_story_2a', 'intro_story_3', 'intro_story_few', 'intro_story_4a']) expect(said, id).toContain(id)
      })
      await test.step('«В ленту»: Пит улетает, лента открыта и снова звучит; на другой вкладке — тишина', async () => {
        await expect(page.getByTestId('intro-story-skip')).toHaveCount(0)
        await expect(page.getByTestId('intro-story-cta')).toHaveText(INTRO_TEXTS.toFeed)
        await page.getByTestId('intro-story-cta').click()
        await expect(story(page)).toHaveCount(0, { timeout: 4000 })
        await expect(learnBtn(page)).toBeVisible()
        await expect(page.locator('.shellV2Nav')).not.toHaveClass(/shellV2Nav--locked/)
        await expect.poll(async () => (await feedNoise(page)).loud, { timeout: 8000, message: 'вернулись в ленту — ролик звучит' }).toBeGreaterThan(0)
        await learnTab(page).click()
        await expect.poll(() => feedNoise(page), { timeout: 4000 }).toEqual({ playing: 0, loud: 0 })
        await expect(story(page)).toHaveCount(0) // рассказ второй раз не идёт
        await expect(page.locator('.lrSheetBack')).toHaveCount(0)
      })
    })
  })
}

test.describe('проводник: пропуск и слабое устройство', () => {
  test.use({ viewport: { width: 375, height: 812 } })
  test('«Пропустить» на первом шаге сразу ведёт в ленту, знакомство пройдено', async ({ page }) => {
    await toResult(page, { mistakes: [] })
    await page.getByTestId('intro-result-next').click()
    await expect(page.getByTestId('intro-story-text')).toHaveText(INTRO_TEXTS.story[0], { timeout: 10_000 })
    await page.getByTestId('intro-story-skip').click()
    await expect(story(page)).toHaveCount(0, { timeout: 4000 })
    await expect(learnBtn(page)).toBeVisible()
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pithy_intro_v1')).step)).toBe('done')
  })
  test('слабое устройство: без полёта и бесконечных анимаций; фраза без места — по центру', async ({ page }) => {
    await toResult(page, { weak: true, mistakes: [] })
    await page.getByTestId('intro-result-next').click()
    await expect(page.getByTestId('intro-story-text')).toHaveText(INTRO_TEXTS.story[0], { timeout: 10_000 })
    await page.waitForTimeout(400)
    const m = await page.evaluate(() => ({ endless: document.querySelector('.mg').getAnimations({ subtree: true }).filter(a => a.effect?.getComputedTiming().iterations === Infinity).length, fly: getComputedStyle(document.querySelector('.mgFly')).transitionDuration }))
    expect(m.endless).toBe(0); expect(m.fly).toBe('0s')
    for (let i = 0; i < 3; i++) await page.getByTestId('intro-story-next').click()
    await expect(story(page)).toHaveAttribute('data-step', 'words')
    await expect(page.getByTestId('intro-story-text')).toHaveText(INTRO_TEXTS.mistakesNone)
    await expect(story(page)).toHaveAttribute('data-side', 'center')
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/weak-center-375.png` })
    await page.getByTestId('intro-story-next').click()
    await page.getByTestId('intro-story-cta').click()
    await expect(learnBtn(page)).toBeVisible({ timeout: 4000 })
  })
})
