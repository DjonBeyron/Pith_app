import { test, expect } from './fixtures.js'
import { prepareNewbie, learnTab } from './helpers/newbieSteps.js'
import { stubIntroModules, shiftClock } from './helpers/introStubs.js'
import { pitSlide, pitLine, pitSays, anyPitSlide, plate, backWin, coach, learnBtn, story, introState as intro, openFeed, noHScroll, nextSlide, toPit, startGame, readStory, playFake, resultWin } from './helpers/introSteps.js'
import { INTRO_TEXTS } from '../src/shared/lib/intro/introTexts.js'

// Знакомство нового пользователя, версия 2 (решения владельца 2026-12-30): новичок свободно листает ленту — три ролика в тихом
// режиме, на каждом одна подсказка → слайд Пита (обычный слайд, его можно пролистать) → «Играем» → игра → вкладка «Память»
// появляется, Пит рассказывает → «В ленту». «Не сейчас», пролистанный слайд и брошенная игра — Пит объясняет, что можно
// вернуться, внизу ленты остаётся плашка «Пит ждёт». Игру заменяет заглушка (helpers/introStubs.js); всё остальное — настоящее
// приложение на заглушке бэкенда. Экран 375×812 (и 320 — отдельным тестом). SHOTS=каталог — снимки экрана шагов (для отчёта)
test.use({ viewport: { width: 375, height: 812 } })

const DAY = 86_400_000
const SHOTS = process.env.SHOTS
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null)
const backDays = (page, days) => page.evaluate(d => { const s = JSON.parse(localStorage.getItem('pithy_intro_v1')); s.lastDeclineAt -= d; s.lastVisitAt -= d; localStorage.setItem('pithy_intro_v1', JSON.stringify(s)) }, days * DAY)

test('гость, первое посещение: три ролика с подсказками в тихом режиме, потом слайд Пита; «Не сейчас» — слайд объясняет, как вернуться', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page)
  await openFeed(page)
  let playBox = null

  await test.step('ролик 1: Пит не зовёт, одна подсказка «смотри и листай», входа в модуль и вкладки «Память» нет', async () => {
    await expect(coach(page)).toHaveText(INTRO_TEXTS.coach[0], { timeout: 15_000 })
    await expect(anyPitSlide(page)).toHaveCount(0)
    await expect(page.locator('.promptSheet')).toHaveCount(0) // попапа поверх ленты нет
    await expect(learnBtn(page)).toHaveCount(0)
    await expect(learnTab(page)).toHaveCount(0)
    expect((await intro(page)).step).toBe('none') // приглашение ещё не показано
    await noHScroll(page)
    await shot(page, 'v2-01-slide1-375')
  })
  await test.step('ролик 2: «тапни по шарикам»; ролик 3: «открой фразу и тапни слово»', async () => {
    await nextSlide(page)
    await expect(coach(page)).toHaveText(INTRO_TEXTS.coach[1])
    await expect(page.locator('.feedSlideWrapActive [data-testid="feed-coach"]')).toHaveCount(1) // подсказка одна
    await shot(page, 'v2-02-slide2-375')
    await nextSlide(page)
    await expect(coach(page)).toHaveText(INTRO_TEXTS.coachOpenFirst)
    await expect(learnBtn(page)).toHaveCount(0)
    await shot(page, 'v2-03-slide3-375')
  })
  await test.step('следующий слайд — Пит: реплика в облачке, «Играем» и серая «Не сейчас» под ней; показ отмечен', async () => {
    await nextSlide(page)
    await expect(pitSlide(page)).toBeVisible()
    await pitSays(page, INTRO_TEXTS.invite) // живая сцена: Пит говорит приглашение по предложению на облачко
    await expect(pitSlide(page).getByTestId('intro-play')).toHaveText(INTRO_TEXTS.play)
    await expect(pitSlide(page).getByTestId('intro-later')).toHaveText(INTRO_TEXTS.later)
    await expect(pitSlide(page).locator('.slideSceneRoot .scn [data-skin="kit"]')).toBeVisible() // сцена штатного плеера ленты, Пит крупно
    await expect(pitSlide(page).locator('.pitWin, .pitWinBubble, .feedPhrase')).toHaveCount(0) // ни кружка, ни абзаца текста
    await expect(plate(page)).toHaveCount(0)
    await expect.poll(async () => (await intro(page)).step).toBe('offered')
    await noHScroll(page)
    const play = await pitSlide(page).getByTestId('intro-play').boundingBox(), text = await pitLine(page).first().boundingBox(), later = await pitSlide(page).getByTestId('intro-later').boundingBox()
    const nav = await page.locator('.shellV2Nav').boundingBox()
    const gaps = b => [Math.round(b.x), Math.round(375 - b.x - b.width), Math.round(nav.y - b.y - b.height), Math.round(b.height)]
    expect(gaps(later), '«Не сейчас» — под «Играем»: по 16 с боков, 12 над панелью, та же высота').toEqual([16, 16, 12, 51])
    expect(gaps(play), '«Играем» — над ней через 8: поднята на высоту второй кнопки').toEqual([16, 16, 71, 51])
    expect(text.y + text.height, 'субтитр не лежит на кнопках').toBeLessThanOrEqual(play.y + 1); expect(play.y + play.height).toBeLessThanOrEqual(later.y)
    expect(await pitSlide(page).getByTestId('intro-later').evaluate(el => getComputedStyle(el, '::after').content), 'у серой кнопки блика нет').toBe('none')
    await page.waitForTimeout(900)
    // Цена слайда: одна живая сцена в бюджете узлов; бесконечные анимации — только idle сцены (не больше 9) и блик кнопки, тот же, что у
    // «Изучить фразу». Слабое устройство и неактивный слайд — newbie-intro-selfie.spec.js
    const cost = await pitSlide(page).evaluate(el => { const inf = el.getAnimations({ subtree: true }).filter(a => a.effect?.getComputedTiming().iterations === Infinity && a.playState === 'running'); return { scenes: el.querySelectorAll('.scn').length, nodes: el.querySelector('.scn').querySelectorAll('*').length, idle: inf.filter(a => a.animationName !== 'feedShine').length, shine: inf.filter(a => a.animationName === 'feedShine').length } })
    expect(cost.scenes).toBe(1); expect(cost.nodes).toBeLessThanOrEqual(250); expect(cost.idle).toBeLessThanOrEqual(9); expect(cost.shine).toBe(1)
    await shot(page, 'v2-04-pit-slide-375')
  })
  await test.step('«Не сейчас»: слайд меняется — вернуться можно и зачем; тихий режим снят, плашка — на других слайдах', async () => {
    await pitSlide(page).getByTestId('intro-later').click()
    await expect(pitSlide(page)).toHaveAttribute('data-variant', 'later')
    await pitSays(page, INTRO_TEXTS.declined)
    await expect(pitSlide(page).getByTestId('intro-play')).toHaveText(INTRO_TEXTS.playNow)
    await expect(pitSlide(page).getByTestId('intro-later')).toHaveCount(0)
    const pb = await pitSlide(page).getByTestId('intro-play').boundingBox(); playBox = [Math.round(pb.x), Math.round(pb.y), Math.round(pb.width), Math.round(pb.height)] // одна кнопка — на месте «Изучить фразу»
    await shot(page, 'v2-05-pit-later-375')
    expect(await intro(page)).toMatchObject({ step: 'none', declines: 1 })
    await nextSlide(page)
    await expect(learnBtn(page)).toBeVisible() // вход в модуль открыт
    await expect(coach(page)).toHaveCount(0)   // подсказок новичка больше нет
    await expect(plate(page)).toHaveText(INTRO_TEXTS.plate)
    await noHScroll(page)
    await shot(page, 'v2-06-plate-375')
    await page.waitForTimeout(900)
    const cost = await plate(page).evaluate(el => ({ nodes: el.querySelectorAll('*').length, endless: el.getAnimations({ subtree: true }).filter(a => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).length }))
    expect(cost.endless, 'бесконечных анимаций у плашки').toBe(0); expect(cost.nodes).toBeLessThan(12)
    const p = await plate(page).boundingBox(), b = await learnBtn(page).boundingBox()
    expect([Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)], 'единственная кнопка слайда «вернуться можно» стояла ровно там же, где «Изучить фразу»').toEqual(playBox)
    expect(p.height).toBeGreaterThanOrEqual(40); expect(p.y + p.height <= b.y || p.y >= b.y + b.height).toBe(true) // плашка не закрывает «Изучить фразу»
  })
  await test.step('плашка открывает игру', async () => {
    await plate(page).click()
    await expect(page.getByTestId('fake-intro')).toBeVisible()
    await page.getByTestId('fake-intro-close').click()
    await expect(plate(page)).toBeVisible()
  })
})

test('гость пролистал слайд Пита, не ответив: это «позже» — плашка внизу ленты, слайд при возврате объясняет', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page)
  await openFeed(page)
  await toPit(page)
  await expect.poll(async () => (await intro(page)).step).toBe('offered')
  await nextSlide(page) // пролистал
  await expect.poll(async () => (await intro(page)).declines).toBe(1)
  await expect(plate(page)).toBeVisible()
  await expect(learnBtn(page)).toBeVisible()
  await expect(page.locator('.pitWinBack')).toHaveCount(0) // окно поверх ленты не выскакивает
  await page.keyboard.press('ArrowUp')
  await expect(pitSlide(page)).toHaveAttribute('data-variant', 'later', { timeout: 5000 })
  await expect(plate(page)).toHaveCount(0) // на самом слайде Пита плашки нет
  expect((await intro(page)).declines).toBe(1) // повторный уход со слайда отказом не считается
  await nextSlide(page)
  expect((await intro(page)).declines).toBe(1)
})

test('гость: повторное приглашение на следующий день и ещё через день, потом только вручную (настройки)', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page)
  await openFeed(page)
  await toPit(page)
  await pitSlide(page).getByTestId('intro-later').click()
  expect((await intro(page)).declines).toBe(1)

  await test.step('тот же день, новая загрузка — слайда Пита нет, плашка есть, лента обычная', async () => {
    await page.reload()
    await expect(learnBtn(page)).toBeVisible({ timeout: 30_000 })
    await expect(plate(page)).toBeVisible()
    for (let i = 0; i < 4; i++) await nextSlide(page)
    await expect(anyPitSlide(page)).toHaveCount(0)
  })
  await test.step('следующий день — слайд Пита снова после трёх роликов, текст повторного приглашения; тихого режима нет', async () => {
    await shiftClock(page, DAY)
    await page.reload()
    await expect(learnBtn(page)).toBeVisible({ timeout: 30_000 })
    await toPit(page)
    await expect(pitLine(page)).toHaveText(INTRO_TEXTS.inviteAgain, { timeout: 10_000 })
    await shot(page, 'v2-07-pit-again-375')
    await pitSlide(page).getByTestId('intro-later').click()
    expect((await intro(page)).declines).toBe(2)
  })
  await test.step('ещё через день — снова; после третьего отказа Пит сам больше не зовёт, плашки в новой сессии нет', async () => {
    await backDays(page, 1)
    await page.reload()
    await expect(learnBtn(page)).toBeVisible({ timeout: 30_000 })
    await toPit(page)
    await nextSlide(page) // пролистал — третий отказ
    await expect.poll(async () => (await intro(page)).declines).toBe(3)
    await expect(plate(page)).toBeVisible() // в этой сессии плашка ещё есть
    await backDays(page, 10)
    await page.reload()
    await expect(learnBtn(page)).toBeVisible({ timeout: 30_000 })
    for (let i = 0; i < 4; i++) await nextSlide(page)
    await expect(anyPitSlide(page)).toHaveCount(0)
    await expect(plate(page)).toHaveCount(0)
  })
  await test.step('вручную: Профиль → шестерёнка → «Сыграть с Питом» открывает игру', async () => {
    await page.getByRole('button', { name: 'Профиль', exact: true }).click()
    await page.getByTitle('Настройки').click()
    await page.getByTestId('intro-manual-btn').click()
    await expect(page.getByTestId('fake-intro')).toBeVisible()
    await page.getByTestId('fake-intro-close').click()
    await expect(page.locator('.feedSlideWrapActive')).toBeVisible() // запуск вернул в ленту
  })
})

test('гость: «Играем» → бросил игру → окно «вернуться можно» → плашка → игра → вкладка «Память», рассказ → «В ленту»', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page, { mistakes: ['keep', 'you'] })
  await openFeed(page)
  await startGame(page)
  await expect(page.getByTestId('fake-intro')).toBeVisible()

  await test.step('вышел досрочно — окно Пита: игра не закончена, вернуться можно и зачем', async () => {
    await page.getByTestId('fake-intro-leave').click()
    await expect(backWin(page)).toBeVisible()
    await expect(backWin(page).locator('.pitWinBubble')).toHaveText(INTRO_TEXTS.aborted)
    await expect(page.getByTestId('intro-back-play')).toHaveText(INTRO_TEXTS.playAgain)
    await expect(page.getByTestId('intro-back-later')).toHaveText(INTRO_TEXTS.backLater)
    await noHScroll(page)
    await shot(page, 'v2-08-back-window-375')
    expect(await intro(page)).toMatchObject({ step: 'none', declines: 1 })
    await page.getByTestId('intro-back-later').click()
    await expect(backWin(page)).toHaveCount(0, { timeout: 3000 })
    await expect(pitSlide(page)).toHaveAttribute('data-variant', 'later') // слайд, с которого уходили в игру, теперь объясняет
    await nextSlide(page)
    await expect(plate(page)).toBeVisible()
    await expect(learnBtn(page)).toBeVisible()
  })
  await test.step('плашка «Пит ждёт» → игра сыграна: окно итога, во вкладку сама игра НЕ уводит', async () => {
    await plate(page).click()
    await page.getByTestId('fake-intro-play').click()
    await expect(resultWin(page)).toBeVisible({ timeout: 8000 })
    await expect(resultWin(page).locator('.pitWinBubble').first()).toHaveText(INTRO_TEXTS.resultLead)
    await expect(resultWin(page)).toContainText(INTRO_TEXTS.resultAll)
    await expect(resultWin(page).getByRole('button')).toHaveCount(1)
    await expect(page.getByTestId('intro-result-next')).toHaveText(INTRO_TEXTS.go)
    await page.waitForTimeout(2500) // ждём дольше прежнего автоперехода: окно на месте, рассказа нет
    await expect(resultWin(page)).toBeVisible(); await expect(story(page)).toHaveCount(0)
    expect((await intro(page)).step).toBe('played') // результат записан ДО нажатия
    await noHScroll(page)
    await shot(page, 'v2-08b-result-375')
    await page.getByTestId('intro-result-next').click()
    await expect(resultWin(page)).toHaveCount(0)
  })
  await test.step('вкладка «Память» появилась и открыта, идёт рассказ Пита-проводника', async () => {
    await expect(story(page)).toBeVisible({ timeout: 8000 })
    await expect(learnTab(page)).toHaveClass(/shellV2NavBtnActive/)
    await expect(learnTab(page)).toHaveClass(/shellV2NavBtn--pop/)
    await expect(page.locator('.shellV2Nav')).toHaveClass(/shellV2Nav--locked/)
    await expect(page.getByTestId('intro-story-text')).toHaveText(INTRO_TEXTS.story[0])
    await expect(page.getByTestId('intro-story-pit').locator('svg [data-part="head"]')).toBeVisible() // Пит-проводник: голова без кружка
    await expect(page.getByTestId('intro-story-pit').locator('[data-part="body"], [data-part="tail"]')).toHaveCount(0)
    await noHScroll(page)
    await shot(page, 'v2-09-story-375')
    expect((await intro(page)).step).toBe('played')
  })
  await test.step('пока идёт рассказ, уйти нельзя: ни панелью, ни тапом по фону', async () => {
    await page.getByRole('button', { name: 'Профиль', exact: true }).dispatchEvent('click')
    await expect(story(page)).toBeVisible()
    await expect(learnTab(page)).toHaveClass(/shellV2NavBtnActive/)
  })
  await test.step('рассказ: четыре фразы и фраза про положенные слова; «В ленту»', async () => {
    const lines = await readStory(page)
    expect([...lines.slice(0, 3), lines[4]]).toEqual(INTRO_TEXTS.story) // фраза про слова — перед последней (про ленту)
    expect(lines[3]).toBe(INTRO_TEXTS.mistakesFew.replace('{words}', 'keep, you'))
    await shot(page, 'v2-10-story-end-375')
    await page.getByTestId('intro-story-cta').click()
  })
  await test.step('лента открыта, модули доступны, слайда Пита и плашки больше нет, слова в памяти гостя', async () => {
    await expect(story(page)).toHaveCount(0)
    await expect(learnBtn(page)).toBeVisible()
    await expect(learnTab(page)).toBeVisible()
    await expect(page.locator('.shellV2Nav')).not.toHaveClass(/shellV2Nav--locked/)
    await expect(plate(page)).toHaveCount(0)
    await expect(anyPitSlide(page)).toHaveCount(0)
    expect((await intro(page)).step).toBe('done')
    expect((await intro(page)).result.seeded).toEqual(['keep', 'you'])
    expect(Object.keys(await page.evaluate(() => JSON.parse(localStorage.getItem('pithy_guest_memory_v1'))))).toEqual(['keep', 'you'])
    await shot(page, 'v2-11-feed-after-375')
  })
  await test.step('обычный рассказ о «Памяти» второй раз не показывается; после перезагрузки Пит не зовёт', async () => {
    await learnTab(page).click()
    await page.waitForTimeout(800)
    await expect(page.locator('.lrSheetBack, .pitWinBack')).toHaveCount(0)
    await page.reload()
    await expect(learnBtn(page)).toBeVisible({ timeout: 30_000 })
    await expect(learnTab(page)).toBeVisible()
    for (let i = 0; i < 4; i++) await nextSlide(page)
    await expect(anyPitSlide(page)).toHaveCount(0)
    await expect(plate(page)).toHaveCount(0)
  })
})

test('окно «вернуться можно»: «Сыграть заново» сразу открывает игру; крестик слоя до старта — просто назад к слайду', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page, { mistakes: [] })
  await openFeed(page)
  await startGame(page)
  await page.getByTestId('fake-intro-close').click() // закрыл слой, не начав
  await expect(backWin(page)).toHaveCount(0)
  await expect(pitSlide(page)).toHaveAttribute('data-variant', 'invite')
  expect((await intro(page)).declines).toBe(0)
  await pitSlide(page).getByTestId('intro-play').click()
  await page.getByTestId('fake-intro-leave').click()
  await expect(backWin(page)).toBeVisible()
  await page.getByTestId('intro-back-play').click()
  await expect(page.getByTestId('fake-intro')).toBeVisible()
  await playFake(page)
  await expect(story(page)).toBeVisible({ timeout: 8000 })
})

test('закрыли приложение между игрой и рассказом — при открытии сразу вкладка с рассказом, с начала', async ({ page }) => {
  await prepareNewbie(page)
  await stubIntroModules(page, { mistakes: [] })
  await openFeed(page)
  await startGame(page)
  await playFake(page)
  await expect(story(page)).toBeVisible({ timeout: 8000 })
  await page.getByTestId('intro-story-next').click()
  await page.reload() // «закрыли посреди рассказа»
  await expect(story(page)).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('intro-story-text')).toHaveText(INTRO_TEXTS.story[0])
  await expect(learnTab(page)).toHaveClass(/shellV2NavBtnActive/)
  const lines = await readStory(page)
  expect(lines[3]).toBe(INTRO_TEXTS.mistakesNone) // ошибок не было
  await page.getByTestId('intro-story-cta').click()
  await expect(learnBtn(page)).toBeVisible()
  await expect(learnTab(page)).toBeVisible() // слов нет, но вкладка остаётся
  expect((await intro(page)).step).toBe('done')
})

test.describe('экран 320', () => {
  test.use({ viewport: { width: 320, height: 568 } })
  test('слайд Пита, плашка, окно «вернуться можно» и рассказ помещаются без горизонтального скролла', async ({ page }) => {
    await prepareNewbie(page)
    await stubIntroModules(page, { mistakes: ['keep', 'you', 'where', 'good', 'later'] })
    await openFeed(page)
    await expect(coach(page)).toBeVisible({ timeout: 15_000 })
    const c = await coach(page).boundingBox()
    expect(c.x).toBeGreaterThanOrEqual(0); expect(c.x + c.width).toBeLessThanOrEqual(320)
    await toPit(page)
    await noHScroll(page)
    const nav = await page.locator('.shellV2Nav').boundingBox()
    for (const id of ['intro-play', 'intro-later']) {
      const b = await pitSlide(page).getByTestId(id).boundingBox()
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(320); expect(b.y + b.height).toBeLessThanOrEqual(nav.y); expect(b.height).toBeGreaterThanOrEqual(40)
    }
    const bubble = await pitLine(page).first().boundingBox()
    expect(bubble.y).toBeGreaterThanOrEqual(40) // реплика не уезжает под шапку ленты
    await shot(page, 'v2-12-pit-slide-320')
    await pitSlide(page).getByTestId('intro-play').click()
    await page.getByTestId('fake-intro-leave').click()
    await expect(backWin(page)).toBeVisible()
    await noHScroll(page)
    const later = await page.getByTestId('intro-back-later').boundingBox()
    expect(later.y + later.height).toBeLessThanOrEqual(568)
    await shot(page, 'v2-13-back-window-320')
    await page.getByTestId('intro-back-later').click()
    await nextSlide(page)
    await expect(plate(page)).toBeVisible()
    const p = await plate(page).boundingBox()
    expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x + p.width).toBeLessThanOrEqual(320)
    await noHScroll(page)
    await shot(page, 'v2-14-plate-320')
    await plate(page).click()
    await page.getByTestId('fake-intro-play').click()
    await expect(resultWin(page)).toBeVisible({ timeout: 8000 })
    const nx = await page.getByTestId('intro-result-next').boundingBox()
    expect(nx.x).toBeGreaterThanOrEqual(0); expect(nx.x + nx.width).toBeLessThanOrEqual(320); expect(nx.y + nx.height).toBeLessThanOrEqual(568); expect(nx.height).toBeGreaterThanOrEqual(44)
    await noHScroll(page)
    await page.waitForTimeout(400); await shot(page, 'v2-14b-result-320')
    await page.locator('.introResult .pitWinBack').click({ position: { x: 8, y: 8 } }) // тап мимо окна — то же «Далее»
    await expect(story(page)).toBeVisible({ timeout: 8000 })
    await noHScroll(page)
    const lines = await readStory(page)
    expect(lines[3]).toBe(INTRO_TEXTS.mistakesMany)
    await noHScroll(page)
    const cta = await page.getByTestId('intro-story-cta').boundingBox()
    expect(cta.y + cta.height).toBeLessThanOrEqual(568)
    await shot(page, 'v2-15-story-end-320')
  })
})
