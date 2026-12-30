import { test, expect } from './fixtures.js'
import { stubNewbieBackend } from './helpers/newbieBackend.js'
import { server, noScroll, shot, openWords, openMore } from './helpers/ladderServer.js'
import { THRESHOLDS } from '../src/features/admin/launch/launchThresholds.js'
import { HELP } from '../src/features/admin/launch/help/helpTexts.js'

// Вкладка Админ → «Запуск» целиком (стенд _stand/launch/index.html: настоящая вкладка, сервер — заглушка): общий итог про оба
// раздела, окна «?», путь «готовый набор → озвучить → осталось сохранить → сохранить» и связь разделов: после сохранения слов
// первой игры общий счёт условий вырастает на одно БЕЗ перезагрузки страницы.
const count = async page => { const el = page.getByTestId('launch-count'); return { passed: Number(await el.getAttribute('data-passed')), total: Number(await el.getAttribute('data-total')) } }
const help = (page, id) => page.locator(`[data-testid="help-btn"][data-help="${id}"]`)
const reds = page => page.evaluate(() => [...document.querySelectorAll('#root *')].filter(el => el.children.length === 0 && el.textContent.trim() && getComputedStyle(el).color === 'rgb(248, 113, 113)').map(el => el.closest('[data-testid]')?.dataset.testid))

for (const width of [375, 320]) {
  test(`вкладка «Запуск» на ${width}: общий итог → «?» → готовый набор → озвучить → «осталось сохранить» → сохранить → счёт условий +1 без перезагрузки`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    await stubNewbieBackend(page)
    await server(page, { slow: 60 })
    await page.goto('/_stand/launch/index.html')
    await page.evaluate(() => { window.__sameLoad = true })

    // общий итог: одна фраза про всё и обе части; первая игра — одно из условий наполнения
    const verdict = page.getByTestId('launch-verdict')
    await expect(page.getByTestId('launch-part-game')).toHaveText('Первая игра: не готова', { timeout: 30_000 })
    await expect(verdict).toHaveAttribute('data-tone', 'bad'); await expect(verdict).toContainText('К запуску пока не готово')
    const before = await count(page)
    await expect(page.getByTestId('launch-part-content')).toHaveText(`Наполнение: ${before.passed} из ${before.total}`)
    const todo = page.getByTestId('launch-todo')
    await expect(todo.locator('[data-id="intro"]')).toContainText('не готова')
    expect(await todo.getByTestId('launch-row').first().getAttribute('data-id')).toBe('intro') // с неё и начинать
    await expect(todo.locator('[data-status="ok"]')).toHaveCount(0) // на виду только невыполненное
    await expect(page.getByTestId('ladder-head').getByRole('button')).toHaveText('Взять готовый набор (12 слов)') // одно действие
    await expect(page.getByTestId('ladder-row')).toHaveCount(0)
    for (const b of await page.locator('#root button').all()) { const box = await b.boundingBox(); expect(box.height, await b.textContent()).toBeGreaterThanOrEqual(40) }
    await noScroll(page); await shot(page, `launch-${width}-a-unset`)

    // «?»: открывается, закрывается крестиком и тапом мимо; текст «зачем» условия — под его «?», а не на экране
    await expect(page.locator('#root')).not.toContainText(THRESHOLDS.feed.why)
    await help(page, 'game').click()
    const pop = page.getByTestId('help-pop')
    await expect(pop).toContainText('Как работает первая игра'); await expect(pop).toContainText(HELP.game.text[0])
    await expect(pop).toHaveCount(1)
    await page.waitForTimeout(500); await shot(page, `launch-${width}-d-help`, { full: false })
    await pop.getByRole('button', { name: 'Закрыть пояснение' }).click()
    await expect(pop).toHaveCount(0)
    await help(page, 'row-feed').click()
    await expect(pop).toContainText(THRESHOLDS.feed.why)
    await page.getByTestId('help-back').click({ position: { x: 5, y: 5 } }) // тап мимо окна
    await expect(pop).toHaveCount(0)
    await help(page, 'colors').click()
    await expect(pop).toContainText('Красный — мешает запуску')
    await page.setViewportSize({ width: 320, height: 568 }) // самое длинное окно помещается на маленьком экране
    for (const id of ['game', 'voice', 'levels', 'content', 'colors']) expect(HELP[id]).toBeTruthy()
    const box = await pop.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.y).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(320); expect(box.y + box.height).toBeLessThanOrEqual(568)
    await pop.getByRole('button', { name: 'Закрыть пояснение' }).click()
    await expect(pop).toHaveCount(0)
    await page.setViewportSize({ width, height: 812 })

    // готовый набор → шаг 2: одна главная кнопка; красного в разделе игры нет (идёт настройка)
    await page.getByTestId('ladder-use-preset').click()
    await expect(page.getByTestId('ladder-now')).toHaveText('Шаг 2 из 3 · озвучено 0 из 12')
    await expect(page.getByTestId('ladder-head').getByRole('button', { name: /Озвучить всё/ })).toHaveText('🔊 Озвучить всё (осталось 12 слов)')
    await expect(help(page, 'voice')).toBeVisible()
    await page.getByTestId('ladder-voice-all').click()
    await expect(page.getByTestId('ladder-progress')).toContainText(/Озвучиваю: \w+… \d+ из 24/)

    // озвучено, не сохранено: это состояние самое заметное; общий счёт ещё прежний — игра слов пока не использует
    await expect(page.getByTestId('ladder-now')).toHaveText('Шаг 3 из 3 · осталось сохранить', { timeout: 30_000 })
    await expect(page.getByTestId('ladder-head')).toHaveAttribute('data-tone', 'save')
    await expect(page.getByTestId('ladder-note')).toHaveText('Пока не сохранено, игра эти слова не использует.')
    expect((await page.getByTestId('ladder-save').boundingBox()).height).toBeGreaterThanOrEqual(48)
    await expect(page.getByTestId('launch-part-game')).toHaveText('Первая игра: не готова'); expect(await count(page)).toEqual(before)
    await noScroll(page); await shot(page, `launch-${width}-b-unsaved`)

    await page.getByTestId('ladder-save').click()
    await expect(page.getByTestId('ladder-now')).toHaveText('✓ Готова: 12 слов')
    await expect(page.getByTestId('launch-part-game')).toHaveText('Первая игра: готова')
    expect(await count(page)).toEqual({ passed: before.passed + 1, total: before.total }) // счёт вырос на одно
    await expect(page.getByTestId('launch-part-content')).toHaveText(`Наполнение: ${before.passed + 1} из ${before.total}`)
    await expect(todo.locator('[data-id="intro"]')).toHaveCount(0)
    expect(await page.evaluate(() => window.__sameLoad)).toBe(true) // страница не перезагружалась
    // всё готово у игры: в её разделе ни одного красного элемента; красное на вкладке — только общий итог и невыполненные условия
    expect((await reds(page)).filter(id => !['launch-row', 'launch-verdict', 'launch-part-content'].includes(id))).toEqual([])
    await expect(page.getByTestId('ladder-msg')).toHaveCount(0); await expect(page.getByTestId('ladder-row')).toHaveCount(0)
    const h = await page.evaluate(() => document.querySelector('#root').scrollHeight)
    test.info().annotations.push({ type: 'высота вкладки без раскрытий', description: `${h}px на ${width}` })
    await noScroll(page); await shot(page, `launch-${width}-c-ready`)

    // раскрытия: слова, «Ещё действия», выполненные условия, строка наполнения
    await openWords(page)
    await expect(page.getByTestId('ladder-row')).toHaveCount(12); await expect(page.locator('.ldRowBad')).toHaveCount(0)
    await page.getByRole('button', { name: 'Изменить pillow' }).click()
    await expect(page.getByTestId('ladder-row-edit')).toHaveCount(1)
    await noScroll(page); await shot(page, `launch-${width}-e-words`)
    await page.getByTestId('ladder-words').click()
    await openMore(page)
    await expect(page.getByTestId('ladder-more-panel')).toContainText('Убрать свою лесенку')
    await noScroll(page); await shot(page, `launch-${width}-f-more`)
    await page.getByTestId('ladder-more').click()
    await page.getByTestId('launch-done').click()
    await expect(page.locator('[data-testid="launch-row"][data-id="intro"]')).toHaveAttribute('data-status', 'ok')
    await page.getByTestId('launch-done').click()
    await expect(todo.locator('[data-id="feed"] .lnMain')).toBeDisabled() // раскрывать нечего — строка не нажимается
    await todo.locator('[data-id="diff_unset"] .lnMain').click()
    await expect(page.getByTestId('launch-row-more')).toContainText('Newbie phrase number 1')
    await noScroll(page); await shot(page, `launch-${width}-g-row`)
  })
}
