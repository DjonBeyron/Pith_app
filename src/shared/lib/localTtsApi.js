// Локальная озвучка (владелец 2026-12-04, вкладка «Озвучка ПК» — 2026-12-07): вместо ElevenLabs — сервер на компьютере админа (tools/local-tts, модель Qwen3-TTS на своей видеокарте).
// Ответ сервера той же формы, что у функции tts-elevenlabs, поэтому generateSpeech (ttsApi.js) сам уходит сюда, когда выбрано «Мой ПК» — так озвучка с ПК работает в любом редакторе.
// Работает в Chrome на том же компьютере, где запущен сервер (страница https → http://127.0.0.1 разрешено; Safari не пустит).
import { cleanStyle, styleBody } from './localTts/voiceStyle.js'
import { ttsLog } from './localTts/localTtsLog.js'
import { offerStart } from './localTts/localTtsOffer.js'

const URL_KEY = 'pithy_local_tts_url_v1'
const PROVIDER_KEY = 'pithy_tts_provider_v1'
const CFG_KEY = 'pithy_local_tts_cfg_v1'
const ENGINE_KEY = 'pithy_local_tts_engine_v1'
const MOSS_CFG_KEY = 'pithy_moss_tts_cfg_v1'
export const LOCAL_TTS_DEFAULT = 'http://127.0.0.1:8765'
export const MOSS_TTS_DEFAULT = 'http://127.0.0.1:8766'
export const LOCAL_TTS_OFF = 'озвучка на ПК не отвечает — откройте Админка → «Озвучка ПК» и нажмите «Запустить»'

const read = (k, d) => { try { return localStorage.getItem(k) || d } catch { return d } }
/** Движок озвучки на ПК (владелец 2026-12-11): 'qwen' — Qwen3-TTS, 'moss' — MOSS-TTS v1.5 (48 кГц). У каждого свой сервер, свои пресеты голосов и свои настройки */
export const localEngine = () => (read(ENGINE_KEY, 'qwen') === 'moss' ? 'moss' : 'qwen')
export function setLocalEngine(e) { try { localStorage.setItem(ENGINE_KEY, e === 'moss' ? 'moss' : 'qwen') } catch { /* приватный режим */ } }
export const localTtsUrl = (eng = 'qwen') => (eng === 'moss' ? MOSS_TTS_DEFAULT : read(URL_KEY, LOCAL_TTS_DEFAULT).replace(/\/+$/, ''))
/** 'eleven' | 'local' — чем озвучивать (выбор админа на этом устройстве) */
export const ttsProvider = () => (read(PROVIDER_KEY, 'eleven') === 'local' ? 'local' : 'eleven')
export function setTtsProvider(p) { try { localStorage.setItem(PROVIDER_KEY, p === 'local' ? 'local' : 'eleven') } catch { /* приватный режим */ } }
/** Единый выбор «чем озвучивать»: 'eleven' | 'qwen' | 'moss' (провайдер + движок ПК вместе) */
export const ttsEngine = () => (ttsProvider() === 'local' ? localEngine() : 'eleven')
export function setTtsEngine(id) { setTtsProvider(id === 'eleven' ? 'eleven' : 'local'); if (id !== 'eleven') setLocalEngine(id) }
export const TTS_ENGINE_NAMES = { eleven: 'ElevenLabs', qwen: 'Мой ПК · Квин', moss: 'Мой ПК · MOSS' }

/** Настройки движка во вкладке «Озвучка ПК»: какой пресет голоса у Пита и у Мии, какая модель запускается, считать ли тайминги слов */
export function localTtsCfg(eng = 'qwen') {
  let o = null
  try { o = JSON.parse(read(eng === 'moss' ? MOSS_CFG_KEY : CFG_KEY, 'null')) } catch { /* битая запись — по умолчанию */ }
  return { pit: o?.pit || 'pit', mia: o?.mia || 'mia', model: o?.model === '0.6B' ? '0.6B' : '1.7B', timings: o?.timings !== false, style: { pit: cleanStyle(o?.style?.pit, eng), mia: cleanStyle(o?.style?.mia, eng) } } // style — «как звучит» у Пита и у Мии (voiceStyle.js; сохраняется из «Пробы»)
}
export function setLocalTtsCfg(patch, eng = 'qwen') { const next = { ...localTtsCfg(eng), ...patch }; try { localStorage.setItem(eng === 'moss' ? MOSS_CFG_KEY : CFG_KEY, JSON.stringify(next)) } catch { /* приватный режим */ } return next }

/** Чего не хватает, чтобы озвучивать: голосам Пита / Мии не назначен существующий пресет → ['pit', 'mia'] (voices — коды пресетов с сервера) */
export const missingRoles = (voices, cfg = localTtsCfg(localEngine())) => ['pit', 'mia'].filter(w => !voices.includes(cfg[w]))
export const noVoiceText = who => `не выбран голос ${who === 'mia' ? 'Мии' : 'Пита'}: Админка → «Озвучка ПК» → «Голоса» → кнопка «Голос ${who === 'mia' ? 'Мии' : 'Пита'}» у нужного пресета`

/** Жив ли сервер: { ok, engine, device, voices: [] }; не отвечает — бросает Error с понятным текстом */
export async function localTtsHealth() {
  let res
  try { res = await fetch(`${localTtsUrl(localEngine())}/health`, { signal: AbortSignal.timeout(3000) }) } catch { throw new Error(LOCAL_TTS_OFF) }
  if (!res.ok) throw new Error(`сервер ответил ${res.status}`)
  return res.json()
}

/** Та же подпись, что у generateSpeech: voice.localVoice — код пресета; иначе voice.account 'mia' → пресет Мии, всё остальное → пресет Пита (из настроек вкладки).
 *  Движок — выбранный во вкладке (localEngine); проба шлёт свой (voice.engine) */
export async function generateSpeechLocal(text, voice = null) {
  const eng = voice?.engine === 'moss' || voice?.engine === 'qwen' ? voice.engine : localEngine()
  const cfg = localTtsCfg(eng)
  const code = voice?.localVoice || (voice?.account === 'mia' ? cfg.mia : cfg.pit)
  const style = cleanStyle(voice?.style ?? cfg.style[voice?.account === 'mia' ? 'mia' : 'pit'], eng) // проба шлёт свои настройки; редакторы — сохранённые для роли
  const t0 = Date.now()
  const post = () => fetch(`${localTtsUrl(eng)}/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice: code, timings: cfg.timings, ...styleBody(style, eng) }) })
  let res
  try { res = await post() } catch (e) {
    ttsLog(`[tts] ${code} «${text.slice(0, 60)}»: нет связи с сервером (${e?.message ?? e})`)
    if (!(await offerStart())) throw new Error(LOCAL_TTS_OFF) // сервер не запущен: окно «Запустить?» (LocalTtsStartOffer.jsx); согласие и «работает» — повторяем запрос
    ttsLog(`[tts] ${code}: сервер запущен из окна, повторяю запрос`)
    try { res = await post() } catch { throw new Error(LOCAL_TTS_OFF) }
  }
  if (!res.ok) {
    const b = await res.json().catch(() => null); ttsLog(`[tts] ${code} «${text.slice(0, 60)}»: ответ ${res.status} ${b?.detail ?? ''}`)
    if (res.status === 404) throw new Error(noVoiceText(voice?.account === 'mia' ? 'mia' : 'pit'))
    throw new Error(`озвучка на ПК: ${b?.detail ?? res.status}`)
  }
  const { audioBase64, contentType, wordTimings, voiceId, seconds, took, timingsBy } = await res.json()
  ttsLog(`[tts] ${code} «${text.slice(0, 60)}»: ${seconds ?? '?'} с звука за ${took ?? ((Date.now() - t0) / 1000).toFixed(1)} с, слов с таймингом ${wordTimings?.length ?? 0}${timingsBy === 'align' ? ' (точные, по тексту)' : ''}`)
  const type = contentType || 'audio/mpeg'
  const bytes = Uint8Array.from(atob(audioBase64), c => c.charCodeAt(0))
  const file = new File([bytes], `tts-local-${Date.now()}.${type === 'audio/wav' ? 'wav' : 'mp3'}`, { type })
  return { file, wordTimings: wordTimings ?? [], voiceId, exact: timingsBy === 'align' } // exact — тайминги точные (выравнивание по тексту, tools/local-tts/align.py): рот по буквам
}
