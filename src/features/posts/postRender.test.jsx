import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

vi.mock('../../shared/lib/wordAudio/wordAudioApi.js', () => ({ listWordAudio: vi.fn(async () => new Map()), cachedWordAudio: () => null, subscribeWordAudio: () => () => {} }))
vi.mock('../../app/AdminContext.jsx', () => ({ useAdmin: () => ({ isAdmin: false }) }))

import PostCard from './PostCard.jsx'
import PostFeedSlide from './PostFeedSlide.jsx'
import FeedSlideEntry from '../feed/scene/sandbox/FeedSlideEntry.jsx'
import { normalizePost } from './postModel.js'
import { postModule } from './postFeedMix.js'
import { POST_TEXTS as T } from './postTexts.js'
import { POST_EXAMPLES } from '../admin/posts/postExamples.js'
import { normalizePlan } from '../rehearsal/rehearsalPlan.js'

// Рендер постов: три шаблона, перевод по настройке, кнопка игры, вход слайда ленты; сторожа производительности и «золотой» игры.
const [PAIRS, PHOTO, FORMULA] = POST_EXAMPLES.map((x, i) => ({ ...normalizePost(x), id: `ex${i}` }))
const html = el => renderToStaticMarkup(el)
const count = (s, re) => (s.match(re) ?? []).length
const css = name => readFileSync(fileURLToPath(new URL(`../../styles/${name}`, import.meta.url)), 'utf8')
const src = name => readFileSync(fileURLToPath(new URL(name, import.meta.url)), 'utf8')

describe('карточка поста', () => {
  it('«пары»: страницы по слайдам, фразы — кнопки с переводом, фото ленивые и без текста, точки и счётчик', () => {
    const s = html(<PostCard post={PAIRS} />)
    expect(count(s, /data-testid="post-page"/g)).toBe(3)
    expect(count(s, /data-testid="post-phrase"/g)).toBe(6)
    expect(s).toContain('Give me a minute')
    expect(s).toContain('Дай мне минутку')
    expect(count(s, /loading="lazy"/g)).toBe(6)
    expect(count(s, /alt=""/g)).toBe(6)
    expect(count(s, /data-testid="post-dot"/g)).toBe(3)
    expect(s).toContain('1/3')
  })
  it('«фото с подписью»: слово, пояснение после знака «=», пример отдельной живой фразой', () => {
    const s = html(<PostCard post={PHOTO} />)
    expect(s).toContain('= так говорят о себе: мне скучно')
    expect(s).toContain('I&#x27;m so bored today.')
    expect(count(s, /postPlate--bottom/g)).toBe(6)
  })
  it('«формула»: A + B = C и пояснение; без фото картинок нет', () => {
    const s = html(<PostCard post={FORMULA} />)
    expect(s).toContain('breakfast')
    expect(count(s, /class="postFSign/g)).toBe(6)
    expect(s).toContain('Поздний завтрак')
    expect(s).not.toContain('<img')
  })
  it('перевод «по нажатию»: до тапа перевода в разметке нет, стоит заглушка; «всегда» — перевод сразу', () => {
    const tap = html(<PostCard post={FORMULA} />)
    expect(tap).not.toContain('бранч')
    expect(count(tap, /data-testid="post-ru-hidden"/g)).toBe(9)
    expect(html(<PostCard post={{ ...FORMULA, showTranslation: 'always' }} />)).toContain('бранч')
  })
  it('пост не рядом с экраном (full=false) — только первая страница; один слайд — без точек', () => {
    const s = html(<PostCard post={PAIRS} full={false} />)
    expect(count(s, /data-testid="post-phrase"/g)).toBe(2)
    expect(html(<PostCard post={{ ...PAIRS, slides: PAIRS.slides.slice(0, 1) }} />)).not.toContain('post-dot')
  })
})

describe('слайд поста в ленте', () => {
  const props = { module: postModule(PAIRS), active: true, near: true, tabVisible: true, gradIdx: 1 }
  it('обычный пользователь: карточка и кнопка игры; видео, HUD и «Изучить фразу» не монтируются', () => {
    const s = html(<PostFeedSlide {...props} />)
    expect(s).toContain('data-testid="post-slide"')
    expect(s).toContain(T.playBtn)
    expect(s).not.toMatch(/<video|feedHud|feedLearnBtn/)
  })
  it('замок знакомства: пост показан, кнопки игры нет; игра выключена — кнопки нет', () => {
    expect(html(<PostFeedSlide {...props} introLock />)).not.toContain('post-play')
    expect(html(<PostFeedSlide {...props} module={postModule({ ...PAIRS, gameEnabled: false })} />)).not.toContain('post-play')
  })
  it('вход слайда ленты отдаёт посту свой компонент', () => {
    expect(html(<FeedSlideEntry {...props} />)).toContain('data-testid="post-slide"')
  })
})

describe('сторожа', () => {
  it('в покое у поста нет бесконечных анимаций, а свой requestAnimationFrame / таймеры / наблюдатели в просмотре не заводятся', () => {
    for (const f of ['posts.css', 'posts-quiz.css', 'posts-game.css']) expect(css(f), f).not.toMatch(/infinite/)
    for (const f of ['PostCard.jsx', 'PostPage.jsx', 'PostPhrase.jsx', 'PostFeedSlide.jsx', 'PostQuiz.jsx', 'postAudio.js', 'useFeedPosts.js']) {
      expect(src(`./${f}`), f).not.toMatch(/requestAnimationFrame|setInterval|setTimeout|IntersectionObserver|ResizeObserver|addEventListener\('(scroll|resize)/)
    }
  })
  it('флаг post доходит до плана только вместе с intro: обычная игра и знакомство его не получают', () => {
    const base = { chunks: ['cat'], game: 'race', round: 'intro', words: [{ text: 'cat', translation: 'кот' }] }
    expect(normalizePlan({ ...base, intro: true, post: true }).post).toBe(true)
    expect(normalizePlan({ ...base, intro: true })).not.toHaveProperty('post')
    expect(normalizePlan({ ...base, post: true })).not.toHaveProperty('post')
    expect(normalizePlan({ ...base, game: undefined, intro: true, post: true })).not.toHaveProperty('post')
  })
  it('ветки игры под флагом post: итог без реплики знакомства и без строки XP, кнопка «Готово»', () => {
    expect(src('../pitrace/useRaceActs.js')).toContain('say: miaStays(mb) || plan.post ? null :')
    expect(src('../rehearsal/useRehearsalActs.js')).toContain("plan?.post ? null : plan?.intro ? 'intro_done'")
    expect(src('../pitrace/RaceSummary.jsx')).toContain('{plan.post ? null : <>{plan.intro ? <IntroXpRow />')
    expect(src('../pitrace/RaceSummary.jsx')).toContain("plan.intro && !plan.post ? 'Дальше' : 'Готово'")
  })
  it('стили укладываются в лимит строк', () => {
    for (const f of ['posts.css', 'posts-quiz.css', 'posts-admin.css']) expect(css(f).split('\n').length, f).toBeLessThanOrEqual(250)
  })
})
