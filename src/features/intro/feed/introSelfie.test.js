import { describe, it, expect, vi } from 'vitest'
import { INTRO_LINES, INVITE_LINE_OF } from '../../pitrace/intro/introLines.js'
import { INTRO_TEXTS } from '../../../shared/lib/intro/introTexts.js'
import { CAT_LINES, MAX_LINE_CHARS, normalizeLines } from '../../player/modules/rotate-phone/wordLaneCatLines.js'
import { ttsProblem, dictorText } from '../../rehearsal/tts/ttsText.js'
import { slideView } from './introFeed.js'
import { inviteAudioOf, inviteAudio } from './introInviteLine.js'
import { createPitMouth, MOUTH_CYCLE } from './introPitMouth.js'

const byId = id => INTRO_LINES.find(l => l.id === id)

describe('реплики приглашения Пита в каталоге «Знакомство»', () => {
  it('обе реплики есть в каталоге голоса, не длиннее лимита и без знаков, которые ломают озвучку', () => {
    for (const id of Object.values(INVITE_LINE_OF)) {
      const line = byId(id)
      expect(line, id).toBeTruthy()
      expect(CAT_LINES.find(l => l.id === id)?.text).toBe(line.text)
      expect(line.text.length).toBeLessThanOrEqual(MAX_LINE_CHARS)
      expect(line.text).not.toMatch(/[.!—]/)
      expect(ttsProblem(line.text, line.tts)).toBeNull()
    }
  })

  it('диктор читает ровно то, что написано на слайде: первое и повторное приглашение', () => {
    expect(byId('intro_invite').tts).toBe(INTRO_TEXTS.invite)
    expect(byId('intro_invite_again').tts).toBe(INTRO_TEXTS.inviteAgain)
    expect(slideView('invite').text).toBe(dictorText('intro_invite', { text: byId('intro_invite').text }))
    expect(slideView('again').text).toBe(dictorText('intro_invite_again', { text: byId('intro_invite_again').text }))
    expect(INVITE_LINE_OF.later).toBeUndefined() // «вернуться можно» — без голоса
  })
})

describe('озвучка приглашения для слайда', () => {
  const text = byId('intro_invite').text
  const voiced = { intro_invite: { text, url: 'https://cdn/invite.mp3', voicedText: text, duration: 6.2 } }

  it('озвученная реплика — адрес файла и длительность', () => {
    expect(Object.keys(normalizeLines(voiced))).toContain('intro_invite')
    expect(inviteAudioOf('invite', voiced)).toEqual({ url: 'https://cdn/invite.mp3', ms: 6200 })
  })

  it('не озвучена, озвучен другой вариант или вариант «вернуться можно» — озвучки нет, слайд остаётся текстом', () => {
    expect(inviteAudioOf('invite', {})).toBeNull()
    expect(inviteAudioOf('invite', null)).toBeNull()
    expect(inviteAudioOf('again', voiced)).toBeNull()
    expect(inviteAudioOf('later', voiced)).toBeNull()
  })

  it('сеть упала — озвучки нет, ошибки наружу нет', async () => {
    expect(await inviteAudio('invite', async () => { throw new Error('сеть') })).toBeNull()
    expect(await inviteAudio('invite', async () => voiced)).toEqual({ url: 'https://cdn/invite.mp3', ms: 6200 })
    const read = vi.fn()
    expect(await inviteAudio('later', read)).toBeNull()
    expect(read).not.toHaveBeenCalled()
  })
})

describe('рот Пита на слайде', () => {
  const fakeTimers = () => {
    let fn = null, cleared = 0
    return { setInterval: f => { fn = f; return 7 }, clearInterval: () => { fn = null; cleared += 1 }, tick: () => fn?.(), live: () => !!fn, cleared: () => cleared }
  }

  it('пока идёт звук — формы по кругу; пишется только смена формы', () => {
    const timers = fakeTimers(), drawn = []
    const mouth = createPitMouth({ draw: s => drawn.push(s), timers })
    mouth.start(); mouth.start() // второй запуск таймер не дублирует
    for (let i = 0; i < MOUTH_CYCLE.length; i++) timers.tick()
    expect(drawn).toEqual(['half', 'open', 'half', 'closed', 'open', 'half', 'closed'])
    expect(mouth.running()).toBe(true)
  })

  it('стоп закрывает рот и снимает таймер; без запуска ничего не рисует', () => {
    const timers = fakeTimers(), drawn = []
    const mouth = createPitMouth({ draw: s => drawn.push(s), timers })
    mouth.stop()
    expect(drawn).toEqual([])
    mouth.start(); timers.tick(); mouth.stop()
    expect(drawn).toEqual(['half', 'closed'])
    expect(timers.live()).toBe(false); expect(mouth.running()).toBe(false)
  })
})
