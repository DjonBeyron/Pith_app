// Локальная озвучка (прототип, владелец 2026-12-04): вместо ElevenLabs — сервер на компьютере админа (tools/local-tts, модель Qwen3-TTS на своей видеокарте).
// Ответ сервера той же формы, что у функции tts-elevenlabs, поэтому generateSpeechLocal подставляется на место generateSpeech. Тайминги слов сервер пока не отдаёт.
// Работает в Chrome на том же компьютере, где запущен сервер (страница https → http://127.0.0.1 разрешено; Safari не пустит).
const URL_KEY = 'pithy_local_tts_url_v1'
const PROVIDER_KEY = 'pithy_tts_provider_v1'
export const LOCAL_TTS_DEFAULT = 'http://127.0.0.1:8765'

const read = (k, d) => { try { return localStorage.getItem(k) || d } catch { return d } }
export const localTtsUrl = () => read(URL_KEY, LOCAL_TTS_DEFAULT).replace(/\/+$/, '')
/** 'eleven' | 'local' — чем озвучивать (выбор админа на этом устройстве) */
export const ttsProvider = () => (read(PROVIDER_KEY, 'eleven') === 'local' ? 'local' : 'eleven')
export function setTtsProvider(p) { try { localStorage.setItem(PROVIDER_KEY, p === 'local' ? 'local' : 'eleven') } catch { /* приватный режим */ } }

/** Жив ли сервер: { ok, engine, device, voices: [] }; не отвечает — бросает Error с понятным текстом */
export async function localTtsHealth() {
  let res
  try { res = await fetch(`${localTtsUrl()}/health`, { signal: AbortSignal.timeout(3000) }) } catch { throw new Error('сервер на этом компьютере не отвечает — запустите tools/local-tts/start.bat') }
  if (!res.ok) throw new Error(`сервер ответил ${res.status}`)
  return res.json()
}

/** Та же подпись, что у generateSpeech: voice.account 'mia' → голос voices/mia, иначе voices/pit */
export async function generateSpeechLocal(text, voice = null) {
  let res
  try {
    res = await fetch(`${localTtsUrl()}/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice: voice?.account === 'mia' ? 'mia' : 'pit' }) })
  } catch { throw new Error('локальный сервер озвучки не отвечает — запустите tools/local-tts/start.bat') }
  if (!res.ok) { const b = await res.json().catch(() => null); throw new Error(`локальная озвучка: ${b?.detail ?? res.status}`) }
  const { audioBase64, contentType, wordTimings, voiceId } = await res.json()
  const type = contentType || 'audio/mpeg'
  const bytes = Uint8Array.from(atob(audioBase64), c => c.charCodeAt(0))
  const file = new File([bytes], `tts-local-${Date.now()}.${type === 'audio/wav' ? 'wav' : 'mp3'}`, { type })
  return { file, wordTimings: wordTimings ?? [], voiceId }
}
