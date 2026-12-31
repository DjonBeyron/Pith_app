import { describe, it, expect, vi } from 'vitest'
import { INTRO_LINES, FEED_LINES_OF } from '../../pitrace/intro/introLines.js'
import { INTRO_TEXTS } from '../../../shared/lib/intro/introTexts.js'
import { CAT_LINES, MAX_LINE_CHARS } from '../../player/modules/rotate-phone/wordLaneCatLines.js'
import { ttsProblem } from '../../rehearsal/tts/ttsText.js'
import { validateSceneV2 } from '../../scene/v2/sceneValidate.js'
import { isSolo } from '../../scene/v2/scenePit.js'
import { facesOf } from '../../scene/v2/sprites/mascot/mascots.js'
import { resolveFeedFrame } from '../../scene/v2/sceneFeedFrame.js'
import { introScene, sceneLines, sceneVoiced } from './introScene.js'
import { sceneVoiceOf, loadSceneVoice } from './introSceneVoice.js'
import { slideView } from './introFeed.js'

const byId = id => INTRO_LINES.find(l => l.id === id)
const VARIANTS = ['invite', 'again', 'later']
const TEXT_OF = { invite: INTRO_TEXTS.invite, again: INTRO_TEXTS.inviteAgain, later: INTRO_TEXTS.declined }
const ALL_IDS = VARIANTS.flatMap(v => FEED_LINES_OF[v])

describe('реплики слайда Пита в каталоге «Знакомство»', () => {
  it('все реплики ленты есть в каталоге голоса, не длиннее лимита и без знаков, которые ломают озвучку', () => {
    expect(ALL_IDS).toEqual(['intro_invite_hi', 'intro_invite_name', 'intro_invite', 'intro_invite_again', 'intro_later_ok', 'intro_later_back', 'intro_later_why'])
    for (const id of ALL_IDS) {
      const line = byId(id)
      expect(line, id).toBeTruthy()
      expect(CAT_LINES.find(l => l.id === id)?.text).toBe(line.text)
      expect(line.text.length).toBeLessThanOrEqual(MAX_LINE_CHARS)
      expect(line.text).not.toMatch(/[.!—]/)
      expect(ttsProblem(line.text, line.tts)).toBeNull()
    }
  })

  it('текст владельца не переписан: реплики варианта подряд дают ровно текст слайда, а диктор читает те же слова', () => {
    for (const v of VARIANTS) {
      const lines = sceneLines(v)
      expect(lines.map(l => l.text).join(' ')).toBe(TEXT_OF[v])
      expect(lines.map(l => l.id)).toEqual(FEED_LINES_OF[v])
      // тире в облачке диктору заменено запятой (знак отдельным словом в tts запрещён) — слова те же
      for (const l of lines) expect(ttsProblem(l.text.replace(/ — /g, ', '), byId(l.id).tts), `${l.id}: слова облачка и диктора`).toBeNull()
    }
  })
})

describe('сцена слайда Пита — формат сцен приложения', () => {
  it('каждый вариант — валидная одиночная сцена с Питом-маскотом, зацикленная, с кадром ленты', () => {
    for (const v of VARIANTS) {
      const scene = introScene(v)
      expect(validateSceneV2(scene, { minLines: 1 })).toEqual([])
      expect(isSolo(scene)).toBe(true)
      expect(scene.characters.a.skin).toBe('kit')
      expect(scene.options.loop).toBe(true)
      expect(resolveFeedFrame(scene.options).scale).toBe(1.6)
      expect(scene.timeline.map(l => l.text)).toEqual(sceneLines(v).map(l => l.text))
      for (const l of scene.timeline) { expect(l.who).toBe('a'); expect(facesOf('kit')).toContain(l.face) }
      expect(sceneVoiced(scene)).toBe(false)
    }
  })

  it('Пит «играет»: у приглашения и у «вернуться можно» лицо или поза меняются от реплики к реплике', () => {
    for (const v of ['invite', 'later']) {
      const acts = introScene(v).timeline.map(l => `${l.face}/${l.pose}/${l.emotion}`)
      expect(new Set(acts).size).toBe(acts.length)
    }
  })

  it('озвученная реплика идёт в сцену файлом и таймингами слов; неозвученные — по таймеру', () => {
    const voice = { intro_invite_hi: { url: 'https://pub-abc.r2.dev/hi.mp3', words: [{ w: 'Привет', t: 0.05, e: 0.6 }] } }
    const scene = introScene('invite', voice)
    expect(scene.timeline[0].audioUrl).toBe('https://pub-abc.r2.dev/hi.mp3')
    expect(scene.timeline[0].wordTimings).toEqual([{ word: 'Привет', start: 0.05, end: 0.6 }])
    expect(scene.timeline[1].audioUrl).toBeUndefined()
    expect(sceneVoiced(scene)).toBe(true)
  })

  it('запись озвучки не проходит проверку сцен (чужой адрес) — сцена всё равно есть, без звука', () => {
    const scene = introScene('again', { intro_invite_again: { url: 'http://elsewhere.test/a.mp3', words: null } })
    expect(scene.timeline).toHaveLength(1)
    expect(sceneVoiced(scene)).toBe(false)
  })

  it('кнопки слайда: приглашение — «Играем» и «Не сейчас», «вернуться можно» — только «Сыграть сейчас»', () => {
    expect(slideView('invite')).toEqual({ main: INTRO_TEXTS.play, link: INTRO_TEXTS.later })
    expect(slideView('again')).toEqual({ main: INTRO_TEXTS.play, link: INTRO_TEXTS.later })
    expect(slideView('later')).toEqual({ main: INTRO_TEXTS.playNow, link: null })
  })
})

describe('озвучка реплик слайда из каталога', () => {
  const text = byId('intro_later_ok').text
  const raw = { intro_later_ok: { text, url: 'https://pub-abc.r2.dev/ok.mp3', duration: 1.4, words: [{ w: 'Хорошо', t: 0, e: 0.4 }] }, intro_start: { text: 'x', url: 'https://pub-abc.r2.dev/s.mp3' } }

  it('берутся только озвученные реплики слайда (реплики игры не нужны)', () => {
    expect(sceneVoiceOf(raw)).toEqual({ intro_later_ok: { url: 'https://pub-abc.r2.dev/ok.mp3', words: [{ w: 'Хорошо', t: 0, e: 0.4 }] } })
    expect(sceneVoiceOf(null)).toEqual({})
  })

  it('файл говорит старый текст — реплика считается неозвученной', () => {
    expect(sceneVoiceOf({ intro_later_ok: { text: 'Ладно, потом', url: 'https://pub-abc.r2.dev/ok.mp3' } })).toEqual({})
  })

  it('сеть упала — пусто, ошибки наружу нет', async () => {
    expect(await loadSceneVoice(async () => { throw new Error('сеть') })).toEqual({})
    const read = vi.fn(async () => raw)
    expect(Object.keys(await loadSceneVoice(read))).toEqual(['intro_later_ok'])
  })
})
