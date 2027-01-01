import { expect } from '../fixtures.js'

// Шаги знакомства версии 2 для сценариев новичка: приглашение Пита — обычный слайд ленты после трёх просмотренных роликов.
export const pitSlide = page => page.locator('.feedSlideWrapActive [data-testid="intro-slide"]')
export const anyPitSlide = page => page.getByTestId('intro-slide')
/** Облачко реплики Пита на его слайде (слайд — живая сцена, реплики идут по очереди) */
export const pitLine = page => pitSlide(page).locator('.scn-bubble__text')
/** Пит на слайде сказал весь текст text — по предложению на облачко, в любом порядке круга сцены */
export async function pitSays(page, text, timeout = 40_000) {
  const want = text.match(/[^.!?]+[.!?]+/g).map(x => x.trim()), seen = new Set()
  await expect.poll(async () => {
    const t = await pitLine(page).first().textContent({ timeout: 500 }).catch(() => null)
    if (t) seen.add(t.trim())
    return want.filter(w => !seen.has(w))
  }, { timeout, intervals: [120], message: 'Пит сказал не всё' }).toEqual([])
  expect([...seen].filter(t => !want.includes(t)), 'лишних реплик нет').toEqual([])
}
export const plate = page => page.getByTestId('intro-plate')
export const backWin = page => page.getByTestId('intro-back')
export const coach = page => page.locator('.feedSlideWrapActive [data-testid="feed-coach"]')
export const learnBtn = page => page.locator('.feedSlideWrapActive .feedLearnBtn')
export const story = page => page.getByTestId('intro-story')
export const introState = page => page.evaluate(() => JSON.parse(localStorage.getItem('pithy_intro_v1') ?? 'null'))
export const openFeed = async page => { await page.goto('/'); await expect(page.locator('.feedSlideWrapActive')).toBeVisible({ timeout: 30_000 }) }
export const noHScroll = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

/** Следующий слайд ленты (клавиша — тот же переход, что свайп вверх) */
export async function nextSlide(page) {
  const was = await page.locator('.feedSlideWrapActive').getAttribute('data-swiper-slide-index')
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => page.locator('.feedSlideWrapActive').getAttribute('data-swiper-slide-index'), { timeout: 5000 }).not.toBe(was)
  await page.waitForTimeout(350)
}

/** Пролистать ролики до слайда Пита (не больше max переходов); → сколько роликов пролистано */
export async function toPit(page, max = 6) {
  for (let i = 0; i < max; i++) {
    if (await pitSlide(page).count()) return i
    await nextSlide(page)
  }
  await expect(pitSlide(page)).toBeVisible({ timeout: 5000 })
  return max
}

/** Рассказ во вкладке «Память» (Пит-проводник) до конца кнопкой «Дальше»; → тексты всех показанных реплик по порядку показа
 * (фраза про слова из игры стоит перед последней — guide/guideSteps.js) */
export async function readStory(page) {
  const lines = []
  for (let i = 0; i < 8; i++) {
    await expect(page.getByTestId('intro-story-text')).toBeVisible({ timeout: 5000 })
    lines.push(await page.getByTestId('intro-story-text').innerText())
    if (await page.getByTestId('intro-story-cta').count()) break
    const was = await story(page).getAttribute('data-step')
    await page.getByTestId('intro-story-next').click()
    await expect(story(page)).not.toHaveAttribute('data-step', was ?? '', { timeout: 5000 })
  }
  return [...new Set(lines)]
}

/** Досмотреть рассказ и уйти в ленту */
export async function finishStory(page) {
  for (let i = 0; i < 8 && !(await page.getByTestId('intro-story-cta').count()); i++) { await page.getByTestId('intro-story-next').click(); await page.waitForTimeout(250) }
  await page.getByTestId('intro-story-cta').click()
}

/** Дойти до слайда Пита и нажать «Играем» (открывается слой игры) */
export async function startGame(page) {
  await toPit(page)
  await pitSlide(page).getByTestId('intro-play').click()
}

/** Окно итога первой игры (реплика Пита, «Ты знаешь N из M слов», одна кнопка «Пойдём») */
export const resultWin = page => page.getByTestId('intro-result')
/** Сыграть игру на стенде и нажать «Пойдём» в окне итога: во вкладку «Память» ведёт только эта кнопка */
export async function playFake(page) {
  await page.getByTestId('fake-intro-play').click()
  await expect(resultWin(page)).toBeVisible({ timeout: 8000 })
  await page.getByTestId('intro-result-next').click()
}
