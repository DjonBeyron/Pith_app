import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import IntroHost from './IntroHost.jsx'
import { INTRO_TEXTS, resultLines, mistakesKey } from '../../shared/lib/intro/introTexts.js'
import { storyVoiceOf, loadStoryVoice } from './introStoryVoice.js'
import { storyOf } from './introFlow.js'
import { STORY_LINES, STORY_LINES_OF } from '../pitrace/intro/introStoryLines.js'
import { INTRO_LINES } from '../pitrace/intro/introLines.js'

// Конец игры-знакомства (владелец 2026-12-31): в «Мою память» — только по кнопке «Далее», а не сама; рассказ Пита там звучит голосом.
const words = (...bs) => bs.map((b, i) => ({ word: `w${i}`, b }))

describe('окно итога первой игры', () => {
  it('текст: реплика Пита + «Ты знаешь N из M слов» без оценок; все / ни одного / ранняя остановка — свои поддерживающие строки', () => {
    expect(resultLines({ words: words('ok', 'ok', 'late', 'wrong', 'unknown') })).toEqual([INTRO_TEXTS.resultLead, 'Ты знаешь 2 из 5 слов.', INTRO_TEXTS.resultGo])
    expect(resultLines({ words: words('ok', 'ok') })).toEqual([INTRO_TEXTS.resultLead, INTRO_TEXTS.resultAll, INTRO_TEXTS.resultGo])
    expect(resultLines({ words: words('late', 'unknown') })).toEqual([INTRO_TEXTS.resultLead, INTRO_TEXTS.resultNone, INTRO_TEXTS.resultGo])
    expect(resultLines({ words: words('ok', 'unknown', 'unknown'), metrics: { stopped: true, level: null } })).toEqual([INTRO_TEXTS.resultLead, INTRO_TEXTS.resultZero, INTRO_TEXTS.resultGo])
    expect(resultLines({ words: words('ok', 'ok', 'ok', 'ok', 'late', 'late'), metrics: { stopped: true, level: 'A1' } })[1]).toBe('Ты знаешь 4 из 6 слов.') // остановка выше «с нуля» — обычный счёт
    expect(resultLines(null)).toEqual([INTRO_TEXTS.resultLead, INTRO_TEXTS.resultGo]); expect(resultLines({ words: [] })).toEqual([INTRO_TEXTS.resultLead, INTRO_TEXTS.resultGo]) // приглашение во вкладку — всегда последним
    for (const t of [INTRO_TEXTS.resultAll, INTRO_TEXTS.resultNone, INTRO_TEXTS.resultZero]) expect(t).not.toMatch(/плохо|слаб|ошиб|провал|неверн/i)
  })
  it('окно: реплика, результат, XP (если начислен) и ОДНА кнопка «Далее»; нажатие мимо окна — то же «Далее»', () => {
    const html = renderToStaticMarkup(<IntroHost result={{ lines: ['Отлично, теперь я знаю, с чего начать.', 'Ты знаешь 7 из 15 слов.'], xp: 14 }} onResultNext={vi.fn()} />)
    expect(html).toContain('data-testid="intro-result"'); expect(html).toContain('Ты знаешь 7 из 15 слов.'); expect(html).toMatch(/data-testid="intro-result-xp"[^>]*>[^<]*14/)
    expect(html.match(/<button/g)).toHaveLength(1); expect(html).toMatch(/data-testid="intro-result-next"[^>]*>Пойдём</)
    expect(renderToStaticMarkup(<IntroHost result={{ lines: ['x'], xp: 0 }} onResultNext={() => {}} />)).not.toContain('intro-result-xp')
    expect(renderToStaticMarkup(<IntroHost />)).not.toContain('intro-result')
    const host = readFileSync(new URL('./IntroHost.jsx', import.meta.url), 'utf8'); expect(host).toMatch(/className="introResult" onClick=\{onResultNext\}/)
  })
  it('сценарий: конец игры только показывает итог; в «Мою память» ведёт кнопка; пока окно открыто — вкладки заперты', () => {
    const flow = readFileSync(new URL('./useIntroFlow.js', import.meta.url), 'utf8')
    expect(flow).toMatch(/onSaid: showResult/); expect(flow).toMatch(/onDone: showResult/); expect(flow).toMatch(/onResultNext: \(\) => \{ blessStoryVoice\(\); openStory\(result\) \}/)
    expect(flow).toMatch(/const navLocked = inStory \|\| !!result/); expect(flow).not.toMatch(/onSaid: openStory|onDone: openStory/)
  })
})

describe('голос рассказа в «Моей памяти»', () => {
  const raw = ids => Object.fromEntries(STORY_LINES.filter(l => ids.includes(l.id)).map(l => [l.id, { text: l.text, tts: l.tts, url: `u/${l.id}`, duration: 2 }]))
  it('каждая строка рассказа разложена на реплики каталога; варианты про слова — свои', () => {
    const ids = new Set(INTRO_LINES.map(l => l.id))
    for (const list of [...STORY_LINES_OF.story, STORY_LINES_OF.mistakesNone, STORY_LINES_OF.mistakesOwn, STORY_LINES_OF.mistakesFew, STORY_LINES_OF.mistakesMany, STORY_LINES_OF.aborted]) for (const id of list) expect(ids.has(id), id).toBe(true)
    expect(STORY_LINES_OF.story).toHaveLength(INTRO_TEXTS.story.length); expect(STORY_LINES).toHaveLength(18)
    expect(mistakesKey(['a'], 1)).toBe('mistakesFew'); expect(mistakesKey(['a', 'b', 'c', 'd'], 6)).toBe('mistakesMany'); expect(mistakesKey([], 0)).toBe('mistakesNone')
  })
  it('строка звучит, только когда озвучены ВСЕ её реплики; остальные идут текстом; изменённый текст — не звучит', () => {
    const says = storyOf({ seeded: ['you'], total: 1 }).says
    const v = storyVoiceOf(raw(['intro_story_1a', 'intro_story_1b', 'intro_story_2a', 'intro_story_3', 'intro_story_few', 'intro_story_few_b']), says)
    expect(v).toEqual([['u/intro_story_1a', 'u/intro_story_1b'], null, ['u/intro_story_3'], null, ['u/intro_story_few', 'u/intro_story_few_b']])
    const stale = raw(['intro_story_3']); stale.intro_story_3.text = 'Другой текст'
    expect(storyVoiceOf(stale, says)[2]).toBeNull(); expect(storyVoiceOf(null, says)).toEqual([null, null, null, null, null])
  })
  it('настройки не прочитались — рассказ идёт текстом, а не ломается', async () => {
    expect(await loadStoryVoice([['intro_story_3']], async () => { throw new Error('сеть') })).toEqual([null])
    expect(await loadStoryVoice([['intro_story_3']], async () => raw(['intro_story_3']))).toEqual([['u/intro_story_3']])
  })
})
