import { describe, it, expect } from 'vitest'
import { voicePitLines } from '../../rehearsal/rehearsalVoice.js'
import { FEED_LINES_OF } from '../../pitrace/intro/introLines.js'
import { sceneVoiceOf } from './introSceneVoice.js'
import { introScene, sceneVoiced } from './introScene.js'

// Цепочка «владелец озвучил реплики в админке → слайд Пита звучит» на НАСТОЯЩЕМ формате записи: запись в app_settings.rotate_cat_lines
// собирает сам voicePitLines (с заглушками диктора, загрузки и сохранения), дальше — наш код чтения и сборки сцены.
const R2 = 'https://pub-045dc128a8954174a6d82f218e0836b9.r2.dev'
// Ответ диктора как у tts-elevenlabs: слова со знаками, время в секундах, конец слова e есть не всегда
const speakAs = shape => async ({ text }) => {
  const ws = String(text).split(/\s+/).filter(Boolean)
  return { file: new File([new Uint8Array(64)], 'a.mp3', { type: 'audio/mpeg' }), voiceId: 'v', wordTimings: ws.map((w, i) => shape(w, i, ws.length)) }
}
async function voiceAll(speak) {
  let saved = null, n = 0
  const ids = Object.values(FEED_LINES_OF).flat()
  const res = await voicePitLines({
    ids, speak, upload: async () => `${R2}/audio/line-${++n}.mp3`, probe: async () => 1.5, load: async () => null,
    save: async v => { saved = v }, loadVoice: async () => {}, remove: async () => {}, context: false,
  })
  return { res, saved, ids }
}

describe('озвучка админки доходит до сцены слайда Пита', () => {
  it('запись voicePitLines (слова с концом e) → все реплики озвучены → в сцене файл и тайминги каждой реплики', async () => {
    const { res, saved, ids } = await voiceAll(speakAs((w, i) => ({ w, t: i * 0.31, e: i * 0.31 + 0.27 })))
    expect(res.failed).toEqual({})
    expect(res.done).toBe(ids.length)
    const voice = sceneVoiceOf(saved)
    expect(Object.keys(voice).sort()).toEqual([...ids].sort())
    for (const v of ['invite', 'again', 'later']) {
      const scene = introScene(v, voice)
      expect(sceneVoiced(scene), v).toBe(true)
      for (const l of scene.timeline) { expect(l.audioUrl).toMatch(/^https:\/\/pub-.*\.r2\.dev\//); expect(l.wordTimings.length).toBeGreaterThan(0) }
    }
  })

  it('слова без конца e и с неровным временем (как отдаёт ElevenLabs) сцену не ломают: звук остаётся', async () => {
    const { saved } = await voiceAll(speakAs((w, i, n) => (i === n - 1 ? { w, t: i * 0.3 } : { w, t: i * 0.3, e: i * 0.3 + 0.4 }))) // конец слова позже начала следующего
    const scene = introScene('invite', sceneVoiceOf(saved))
    expect(scene.timeline.every(l => l.audioUrl)).toBe(true)
  })

  it('озвучена только часть реплик — озвученные звучат, остальные идут без звука', async () => {
    const { saved } = await voiceAll(speakAs((w, i) => ({ w, t: i * 0.3, e: i * 0.3 + 0.2 })))
    delete saved.lines.intro_invite_name
    const scene = introScene('invite', sceneVoiceOf(saved))
    expect(scene.timeline.map(l => !!l.audioUrl)).toEqual([true, false, true])
  })
})
