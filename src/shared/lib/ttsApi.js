import { authHeaders } from './r2.js'
import { ttsProvider, generateSpeechLocal } from './localTtsApi.js'
import { ttsErrorText } from './ttsError.js'
import { ttsPayer } from './ttsBorrow.js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const TTS_URL   = `${SUPABASE_URL}/functions/v1/tts-elevenlabs`
const QUOTA_URL = `${SUPABASE_URL}/functions/v1/elevenlabs-quota`

/**
 * Генерирует голосовое из текста через ElevenLabs (edge function tts-elevenlabs,
 * только админ — в Authorization уходит JWT сессии, см. authHeaders).
 * Возвращает готовый File (mp3) — дальше заводится в ноду тем же путём, что
 * и ручная загрузка файла (см. NodeAudioTts.jsx), плюс тайминги слов, которые
 * ElevenLabs отдаёт сразу вместе с аудио.
 *
 * voice — необязательно (сцены «два кота»: свой голос у каждого персонажа):
 * { voiceId?, modelId?, voiceSettings?: { stability, similarity_boost, style, use_speaker_boost, speed, clone_strength }, seed? }.
 * Без него — голос из серверного секрета ELEVENLABS_VOICE_ID, как у аудио-нод.
 *
 * @param {string} text
 * voice.account: 'mia' — второй аккаунт ElevenLabs (голос Мии, секреты ELEVENLABS_API_KEY_MIA / ELEVENLABS_VOICE_ID_MIA).
 *
 * @param {{ voiceId?: string, modelId?: string, voiceSettings?: object, account?: 'mia' }} [voice]
 * @param {{ previousText?: string, nextText?: string }} [context] — что звучит до и после этой реплики (ElevenLabs previous_text / next_text: интонация «в разговоре»);
 *   функция сама не шлёт их модели eleven_v3 и повторяет запрос без них, если ElevenLabs их отверг. Старая (не обновлённая) функция лишние поля просто не читает.
 * @returns {Promise<{ file: File, wordTimings: Array<{ w: string, t: number, e?: number }>, voiceId?: string }>}
 */
export async function generateSpeech(text, voice = null, context = null) {
  if (ttsProvider() === 'local') return generateSpeechLocal(text, voice) // Админка → «Озвучка ПК» → «Мой ПК»: любой редактор озвучивает сервером на компьютере
  const body = { text }
  if (voice?.voiceId) body.voiceId = voice.voiceId
  if (voice?.modelId) body.modelId = voice.modelId
  if (voice?.voiceSettings) body.voiceSettings = voice.voiceSettings
  if (Number.isInteger(voice?.seed)) body.seed = voice.seed // повторяемость дубля «по возможности» (ElevenLabs seed); старая функция поле не читает
  if (voice?.account === 'mia') body.account = 'mia'
  const own = voice?.account === 'mia' ? 'mia' : 'pit', payer = ttsPayer(voice?.account)
  if (payer !== own) body.payer = payer // «занять кредиты» (ttsBorrow.js): голос свой, платит ключ другого аккаунта
  if (typeof context?.previousText === 'string' && context.previousText.trim()) body.previousText = context.previousText.trim()
  if (typeof context?.nextText === 'string' && context.nextText.trim()) body.nextText = context.nextText.trim()

  const res = await fetch(TTS_URL, {
    method:  'POST',
    headers: await authHeaders(),
    body:    JSON.stringify(body),
  })

  if (!res.ok) {
    const raw = await res.text()
    if (payer !== own && !/"payer"/.test(raw)) throw new Error('Занять кредиты не вышло: функция озвучки на сервере старая и платит по-прежнему своим аккаунтом — нужен деплой функции tts-elevenlabs') // новая функция в ответе называет, кто платил
    throw new Error(ttsErrorText(res.status, raw, payer === 'mia' ? 'mia' : null, payer !== own ? own : null)) // причина по-человечески: «закончились кредиты: осталось 0, нужно 91» (ttsError.js)
  }

  const { audioBase64, contentType, wordTimings, voiceId, error } = await res.json()
  if (error) throw new Error(`[generateSpeech] ${error}`)

  const bytes = Uint8Array.from(atob(audioBase64), c => c.charCodeAt(0))
  const blob  = new Blob([bytes], { type: contentType || 'audio/mpeg' })
  const file  = new File([blob], `tts-${Date.now()}.mp3`, { type: blob.type })

  return { file, wordTimings: wordTimings ?? [], voiceId, exact: true } // тайминги ElevenLabs — из самого синтезатора (точные)
}

/** Остаток бесплатного лимита символов ElevenLabs за текущий период; account 'mia' — второй аккаунт (голос Мии). */
export async function getElevenLabsQuota(account = null) {
  const res = await fetch(account === 'mia' ? `${QUOTA_URL}?account=mia` : QUOTA_URL, {
    method:  'GET',
    headers: await authHeaders(),
  })
  if (!res.ok) throw new Error(`[getElevenLabsQuota] ${res.status}`)

  const { used, limit, error } = await res.json()
  if (error) throw new Error(`[getElevenLabsQuota] ${error}`)
  return { used, limit }
}

/**
 * Голоса аккаунта ElevenLabs (edge function tts-elevenlabs, kind 'voices'; нужен ключ с правом Voices: Read; account 'mia' — второй аккаунт).
 * → [{ id, name, category ('premade' — стандартные, на Free работают через API), gender, accent, age, description, useCase, preview (ссылка на пример), legacy }]
 */
export async function listVoices(account = null) {
  const res = await fetch(TTS_URL, { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ kind: 'voices', ...(account === 'mia' ? { account: 'mia' } : {}) }) })
  if (!res.ok) throw new Error(`[listVoices] ${res.status}: ${await res.text()}`)
  const { voices, error } = await res.json()
  if (error) throw new Error(`[listVoices] ${error}`)
  return voices ?? []
}
