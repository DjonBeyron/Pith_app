import { test as rawTest } from '@playwright/test'
import { test, expect } from './fixtures.js'
import { stubNewbieBackend, SESSION_KEY, fakeSession } from './helpers/newbieBackend.js'
import { prepareNewbie } from './helpers/newbieSteps.js'
import { postsServer } from './helpers/postsServer.js'
import { POST_EXAMPLES } from '../src/features/admin/posts/postExamples.js'
import { normalizePost, phrasesOf, postRow } from '../src/features/posts/postModel.js'
import { raceItems } from '../src/features/posts/postCheck.js'
import { POST_TEXTS as T } from '../src/features/posts/postTexts.js'

// Посты ленты (решение владельца 2026-12-29) на заглушке сервера:
//  1) конструктор (стенд _stand/posts/index.html): пост из примера → «Озвучить всё» → опубликовать; правки не теряются; JSON;
//  2) лента гостя: пост стоит на своём месте между роликами, слайды листаются, фраза звучит, перевод по настройке, мини-игра до итога;
//  3) шесть озвученных слов — открывается настоящая «Встряхни память» (саму игру проходит стенд _stand/posts/game.html);
//  4) без миграции (таблицы нет) лента работает как раньше.
// SHOTS=каталог — снимки экрана для отчёта.
test.use({ hasTouch: true })
const SHOTS = process.env.SHOTS
const shot = (page, name, full = false) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full }) : null)
const noScroll = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
const [PAIRS, PHOTO, FORMULA] = POST_EXAMPLES.map((x, i) => ({ ...postRow({ ...normalizePost(x), id: `00000000-0000-4000-8000-00000000000${i}`, published: true, sort: i + 1 }), created_at: '2026-12-29T00:00:00Z' }))
const keysOf = row => { const p = normalizePost(row); return [...phrasesOf(p).map(x => x.key), ...raceItems(p).map(w => `ru:${w.translation.toLowerCase()}`)] }
const active = page => page.locator('.feedSlideWrapActive')
const openFeed = async page => { await page.goto('/'); await expect(active(page)).toBeVisible({ timeout: 30_000 }) }
const down = async (page, n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(450) } }

for (const width of [375, 320]) {
  test(`конструктор на ${width}: пример → озвучить всё → опубликовать; правки переживают перезагрузку`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    const session = fakeSession()
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [SESSION_KEY, JSON.stringify(session)])
    await stubNewbieBackend(page, { session })
    const store = await postsServer(page, { admin: true })
    await page.goto('/_stand/posts/index.html')
    await expect(page.getByTestId('posts-empty')).toBeVisible({ timeout: 30_000 })
    await noScroll(page); await shot(page, `admin-${width}-1-empty`, true)

    await page.getByTestId('posts-examples').click()
    await page.getByTestId('posts-example-photo').click()
    await expect(page.getByTestId('post-editor')).toBeVisible()
    await expect(page.getByTestId('post-status')).toContainText(T.statusDraft)
    await expect(page.getByTestId('post-game-kind')).toHaveAttribute('data-kind', 'quiz') // слов шесть, но не озвучено
    await expect(page.getByTestId('post-blockers')).toContainText('Не озвучено')
    await expect(page.getByTestId('post-to-published')).toBeDisabled()
    await noScroll(page); await shot(page, `admin-${width}-2-editor`, true)

    await page.getByTestId('post-voice-all').click()
    await expect(page.getByTestId('post-ready')).toBeVisible({ timeout: 30_000 })
    expect(store.tts).toHaveLength(18) // 12 английских фраз и 6 переводов голосом Пита
    expect(store.tts).toContain("I'm so bored today.")
    expect(store.tts).toContain('скучающий')
    await expect(page.getByTestId('post-game-kind')).toHaveAttribute('data-kind', 'race')
    await expect(page.getByTestId('post-preview').getByTestId('post-phrase').first()).toContainText('bored')

    await page.getByTestId('post-to-published').click()
    await expect(page.getByTestId('post-status')).toContainText(T.statusPublished)
    expect(store.posts[0]).toMatchObject({ published: true, preview_only: false, title: 'Bored или boring?' })
    await noScroll(page); await shot(page, `admin-${width}-3-published`, true)

    // правка без сохранения → перезагрузка → правка на месте, статус нельзя менять до сохранения
    await page.getByTestId('post-title').fill('Bored или boring? Разбираемся')
    await expect(page.getByTestId('post-dirty')).toBeVisible()
    await page.reload()
    await page.getByTestId('posts-row').first().getByRole('button', { name: /Открыть/ }).click()
    await expect(page.getByTestId('post-restored')).toBeVisible()
    await expect(page.getByTestId('post-title')).toHaveValue('Bored или boring? Разбираемся')
    await page.getByTestId('post-to-draft').click()
    await expect(page.getByTestId('post-msg')).toContainText(T.statusNeedSave)
    await page.getByTestId('post-save').click()
    await expect(page.getByTestId('post-msg')).toContainText(T.saved)
    expect(store.posts[0].title).toBe('Bored или boring? Разбираемся')

    // к списку → копия, порядок, JSON, удаление
    await page.getByTestId('post-back').click()
    await page.getByRole('button', { name: /^Копия/ }).click()
    await expect(page.getByTestId('posts-row')).toHaveCount(2)
    await expect(page.getByTestId('posts-row').nth(1)).toHaveAttribute('data-status', 'draft')
    await page.getByTestId('posts-import').click()
    await page.getByTestId('post-import-text').fill('{"format":"pithy-lesson"}')
    await page.getByTestId('post-import-go').click()
    await expect(page.getByTestId('post-import-err')).toContainText('другого вида')
    await page.getByTestId('post-import-text').fill(JSON.stringify({ format: 'pithy-post', title: 'Из JSON', slides: [{ type: 'formula', parts: [{ en: 'sun', ru: 'солнце' }, { en: 'day', ru: 'день' }, { en: 'Sunday', ru: 'воскресенье', play: true }], note: 'День солнца.' }] }))
    await page.getByTestId('post-import-go').click()
    await expect(page.getByTestId('post-title')).toHaveValue('Из JSON')
    await expect(page.getByTestId('post-game-kind')).toHaveAttribute('data-kind', 'none') // играет одна фраза — игры нет, причина названа
    await page.getByTestId('post-back').click()
    await expect(page.getByTestId('posts-row')).toHaveCount(3)
    await page.getByRole('button', { name: /^Удалить: Из JSON/ }).click()
    await expect(page.getByTestId('posts-row')).toHaveCount(2)
    await page.getByTestId('posts-every').fill('2')
    await page.getByTestId('posts-every-save').click()
    await expect(page.getByTestId('posts-msg')).toContainText('после каждых 2 роликов')
    expect(store.settings.feed_posts).toEqual({ every: 2 })
    await noScroll(page); await shot(page, `admin-${width}-4-list`, true)
  })
}

// Гость в ленте. Замок знакомства на стенде не встаёт (игра-знакомство на заглушке бэкенда не собирается) — кнопка игры видна
async function guestFeed(page, { posts, every = 2, width = 375, height = 812 }) {
  await page.setViewportSize({ width, height })
  await prepareNewbie(page)
  const store = await postsServer(page, { posts, settings: { feed_posts: { every } }, audio: posts.flatMap(keysOf) })
  await openFeed(page)
  await expect(page.locator('.feedSlideWrapActive .feedLearnBtn')).toBeVisible({ timeout: 15_000 }) // тихий режим новичка снят (игра-знакомство на этом стенде не собирается) — посты встают в ленту
  await page.waitForTimeout(600) // лента пересобирается с постами
  return store
}
// Свайп пальцем: настоящие события касания (CDP) — браузер сам решает, что листать: карусель поста или ленту
async function swipe(page, from, to) {
  const cdp = await page.context().newCDPSession(page)
  const at = k => [{ x: Math.round(from.x + (to.x - from.x) * k), y: Math.round(from.y + (to.y - from.y) * k), id: 1 }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) })
  for (let i = 1; i <= 16; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / 16) }); await page.waitForTimeout(16) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(700)
}
const swipeLeft = (page, box) => swipe(page, { x: box.x + box.width * 0.85, y: box.y + box.height / 2 }, { x: box.x + box.width * 0.1, y: box.y + box.height / 2 })
const swipeUp = (page, box) => swipe(page, { x: box.x + box.width / 2, y: box.y + box.height * 0.8 }, { x: box.x + box.width / 2, y: box.y + box.height * 0.15 })

test('гость: пост стоит после двух роликов, слайды листаются, фраза звучит, перевод виден, мини-игра проходит до итога', async ({ page }) => {
  const store = await guestFeed(page, { posts: [PAIRS, { ...FORMULA, preview_only: true }] })
  await expect(active(page).getByTestId('post-slide')).toHaveCount(0) // первый слайд — ролик
  await down(page, 2)
  const post = active(page).getByTestId('post-slide')
  await expect(post).toBeVisible()
  await expect(post).toHaveAttribute('data-post', PAIRS.id)
  await expect(post.getByTestId('post-count')).toHaveText('1/3')
  await expect(post.getByTestId('post-ru').first()).toHaveText('Дай мне минутку') // перевод виден сразу
  await noScroll(page); await shot(page, 'feed-375-pairs')

  // тап по фразе — звук голосом Пита (запрос файла озвучки этой фразы)
  await post.getByTestId('post-phrase').first().click()
  await expect.poll(() => store.played).toContain('give me a minute.wav')

  // карусель: свайп вбок — вторая страница, лента при этом на месте; точка — третья
  await swipeLeft(page, await post.getByTestId('post-track').boundingBox())
  await expect(post.getByTestId('post-count')).toHaveText('2/3')
  await expect(active(page).getByTestId('post-slide')).toHaveAttribute('data-post', PAIRS.id)
  await post.getByTestId('post-dot').nth(2).click()
  await expect(post.getByTestId('post-count')).toHaveText('3/3')
  await noScroll(page)

  // мини-игра: шесть фраз, три варианта, до итога
  await post.getByTestId('post-play').click()
  const quiz = page.getByTestId('post-quiz')
  await expect(quiz).toBeVisible()
  await expect(quiz.getByTestId('post-quiz-step')).toHaveText('1 из 6')
  await page.waitForTimeout(500); await shot(page, 'feed-375-quiz')
  for (let i = 0; i < 6; i++) {
    await expect(quiz.getByTestId('post-quiz-opt')).toHaveCount(3)
    await expect(quiz.getByTestId('post-quiz-next')).toBeDisabled()
    await quiz.locator(`[data-testid="post-quiz-opt"][data-right="${i === 0 ? 0 : 1}"]`).first().click() // первый ответ — мимо
    await expect(quiz.getByTestId('post-quiz-say')).toContainText(i === 0 ? 'Правильно:' : T.quizRight)
    await quiz.getByTestId('post-quiz-next').click()
  }
  await expect(quiz.getByTestId('post-quiz-score')).toHaveText('Верно 5 из 6')
  await noScroll(page); await shot(page, 'feed-375-quiz-done')
  await page.keyboard.press('ArrowDown') // пока игра открыта, лента не листается
  await page.waitForTimeout(450)
  await expect(active(page).getByTestId('post-slide')).toHaveAttribute('data-post', PAIRS.id)
  await quiz.getByTestId('post-quiz-finish').click()
  await expect(quiz).toHaveCount(0)

  // свайп вверх по карточке листает ленту дальше: снова ролики; превью-пост гостю не показывается нигде
  await swipeUp(page, await post.getByTestId('post-track').boundingBox())
  await expect(active(page).getByTestId('post-slide')).toHaveCount(0)
  expect(store.posts).toHaveLength(2)
  await down(page, 6)
  await expect(page.locator(`[data-post="${FORMULA.id}"]`)).toHaveCount(0)
})

test('гость: перевод «по нажатию» открывается тапом по фразе; шаблон «формула»', async ({ page }) => {
  const store = await guestFeed(page, { posts: [FORMULA] })
  await down(page, 2)
  const post = active(page).getByTestId('post-slide')
  await expect(post.getByTestId('post-ru')).toHaveCount(0)
  await expect(post.getByTestId('post-ru-hidden').first()).toBeVisible()
  await shot(page, 'feed-375-formula')
  await post.locator('[data-testid="post-phrase"][data-id="0.2"]').click()
  await expect(post.locator('[data-id="0.2"]').getByTestId('post-ru')).toHaveText('бранч')
  await expect.poll(() => store.played).toContain('brunch.wav')
  await expect(post.getByTestId('post-ru')).toHaveCount(1) // остальные переводы закрыты
  await noScroll(page); await shot(page, 'feed-375-formula-open')
})

test('гость, шесть озвученных слов: «Прогнать слова» открывает настоящую «Встряхни память»; шаблон «фото с подписью»', async ({ page }) => {
  await guestFeed(page, { posts: [PHOTO] })
  await down(page, 2)
  const post = active(page).getByTestId('post-slide')
  await expect(post.getByTestId('post-phrase').first()).toContainText('bored')
  await noScroll(page); await shot(page, 'feed-375-photo')
  await post.getByTestId('post-play').click()
  const sheet = page.getByTestId('post-game-sheet')
  await expect(sheet).toBeVisible({ timeout: 20_000 })
  await expect(sheet.getByTestId('post-game-sub')).toHaveText('Слова из поста: 6')
  await expect(page.getByTestId('post-quiz')).toHaveCount(0)
  await shot(page, 'feed-375-race-sheet')
  await sheet.getByTestId('post-game-close').click()
  await expect(sheet).toHaveCount(0)
})

for (const [width, height] of [[320, 568], [402, 638]]) {
  test(`гость на ${width}×${height}: три шаблона без горизонтального скролла, всё помещается`, async ({ page }) => {
    await guestFeed(page, { posts: [PAIRS, PHOTO, FORMULA], every: 1, width, height })
    for (const [i, row] of [PAIRS, PHOTO, FORMULA].entries()) {
      await down(page, i === 0 ? 1 : 2)
      const post = active(page).getByTestId('post-slide')
      await expect(post).toHaveAttribute('data-post', row.id)
      await noScroll(page)
      // карточка и кнопка игры целиком на экране, над нижней панелью
      const out = await post.evaluate(el => {
        const nav = document.querySelector('.shellV2Nav')?.getBoundingClientRect().top ?? innerHeight
        return [...el.querySelectorAll('.postCard, .postPlayBtn, .postPage:first-child .postPh')].map(n => [n.className, n.getBoundingClientRect()]).filter(([, r]) => r.width > 0 && (r.left < 0 || r.right > innerWidth + 0.5 || r.bottom > nav + 0.5)).map(([c, r]) => `${c} ${Math.round(r.left)}..${Math.round(r.right)} низ ${Math.round(r.bottom)} (панель ${Math.round(nav)})`)
      })
      expect(out, `пост ${row.title}: всё на экране`).toEqual([])
      // текст не обрезан: ни одна фраза не вылезает за свою страницу карусели
      const cut = await post.evaluate(el => [...el.querySelectorAll('.postPage')].slice(0, 1).flatMap(pg => { const b = pg.getBoundingClientRect(); return [...pg.querySelectorAll('.postPh, .postNote, .postFNote')].filter(n => { const r = n.getBoundingClientRect(); return r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5 || r.right > b.right + 0.5 }).map(n => n.textContent.slice(0, 30)) }))
      expect(cut, `пост ${row.title}: обрезанный текст`).toEqual([])
      await shot(page, `feed-${width}-${['pairs', 'photo', 'formula'][i]}`)
    }
  })
}

// Без миграции: PostgREST отвечает на таблицу 404 — браузер пишет это в консоль как ошибку ресурса, поэтому «ловец багов» (fixtures.js)
// здесь не подключён; исключения страницы проверяются вручную
rawTest('без миграции (таблицы постов нет): лента работает как раньше, ошибок на экране нет', async ({ page }) => {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.setViewportSize({ width: 375, height: 812 })
  await prepareNewbie(page)
  await postsServer(page, { missing: true })
  await openFeed(page)
  await down(page, 5)
  await expect(active(page).locator('.feedSlide')).toBeVisible()
  await expect(page.getByTestId('post-slide')).toHaveCount(0)
  await expect(page.locator('.feedV2')).not.toContainText(/ошибк/i)
  expect(errors).toEqual([])
})

rawTest('конструктор без миграции: понятное сообщение, создавать посты не предлагает', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const session = fakeSession()
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [SESSION_KEY, JSON.stringify(session)])
  await stubNewbieBackend(page, { session })
  await postsServer(page, { admin: true, missing: true })
  await page.goto('/_stand/posts/index.html')
  await expect(page.getByTestId('posts-missing')).toContainText('20261229130000_feed_posts.sql', { timeout: 30_000 })
  await expect(page.getByTestId('posts-new')).toHaveCount(0)
})
