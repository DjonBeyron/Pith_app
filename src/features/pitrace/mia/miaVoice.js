// Голос Мии (прототип, 2026-11-14): второй аккаунт ElevenLabs (секреты ELEVENLABS_API_KEY_MIA и ELEVENLABS_VOICE_ID_MIA, edge-функция tts-elevenlabs, account 'mia').
// ID голоса задаёт СЕКРЕТ ELEVENLABS_VOICE_ID_MIA (менять голос можно в Supabase без выкладки сайта). Free-аккаунт через API пускает только стандартные (default) голоса:
// Elli (MF3mGyEYCl7XYWbV9V6O) оказалась «библиотечной» и дала 402 paid_plan_required, пробуем Sarah (EXAVITQu4vr4xnSDxMaL). Для пафосной манеры стабильность ниже
// (живее интонация), скорость чуть выше. Реплики Пита в эпизоде (pit_*) озвучиваются обычным голосом Пита. voiceOf(id) → настройки для generateSpeech или null.
import { isMiaLine } from './miaLines.js'
import { getAppSetting } from '../../../shared/api/appSettingsApi.js'

export const MIA_VOICE = { account: 'mia', modelId: 'eleven_multilingual_v2', voiceSettings: { stability: 0.4, similarity_boost: 0.8, speed: 1.05 } }
// Манера Мии (решение владельца 2026-12-02: «пафосное, будто ЧСВ»): три готовых набора настроек, выбирается в админке («Озвучка Мии»), хранится в браузере админа — озвучивает только он.
// Чем пафоснее: стабильность ниже (интонация живее и размашистее), стиль выше (ElevenLabs «усиливает манеру» самого голоса), темп чуть быстрее. Стиль усиливает то, что уже есть в голосе:
// из нейтрального голоса высокомерную он не сделает — манеру задают выбор голоса и знаки в тексте для диктора. Чем выше стиль, тем менее предсказуем дубль — поэтому дубли с выбором лучшего.
export const MIA_MANNERS = {
  calm: { title: 'Сдержанная', voiceSettings: { stability: 0.5, similarity_boost: 0.8, style: 0, use_speaker_boost: true, speed: 1.0 } },
  proud: { title: 'Пафосная', voiceSettings: { stability: 0.4, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true, speed: 1.05 } },
  diva: { title: 'Очень пафосная («ЧСВ»)', voiceSettings: { stability: 0.3, similarity_boost: 0.8, style: 0.6, use_speaker_boost: true, speed: 1.05 } },
}
export const DEFAULT_MIA_MANNER = 'proud'
export const MIA_MANNER_KEY = 'pithy_tts_mia_manner_v1'
export const readMiaManner = (store = globalThis.localStorage) => { try { const v = store?.getItem(MIA_MANNER_KEY); return MIA_MANNERS[v] ? v : DEFAULT_MIA_MANNER } catch { return DEFAULT_MIA_MANNER } }
export const writeMiaManner = (v, store = globalThis.localStorage) => { try { if (MIA_MANNERS[v]) store?.setItem(MIA_MANNER_KEY, v) } catch { /* выбор живёт до перезагрузки */ } }
/** Голос Мии для запроса озвучки: аккаунт, модель, выбранный голос и настройки манеры */
export const miaVoice = (store = globalThis.localStorage) => ({ ...MIA_VOICE, voiceSettings: { ...MIA_MANNERS[readMiaManner(store)].voiceSettings }, ...(chosen ? { voiceId: chosen.voiceId } : {}) })

export const MIA_VOICE_KEY = 'race_mia_voice' // app_settings: { voiceId, name } — голос, выбранный в админке («Выбрать голос Мии»); главнее секрета ELEVENLABS_VOICE_ID_MIA

let chosen = null
/** Запомнить выбранный голос ({ voiceId, name } или null): им озвучиваются реплики Мии */
export const setMiaVoice = v => { chosen = v?.voiceId ? { voiceId: String(v.voiceId), name: v.name ?? '' } : null }
export const miaVoiceChosen = () => chosen
/** Прочитать выбранный голос из настроек приложения (ошибка чтения — остаёмся на секрете); → { voiceId, name } | null */
export async function loadMiaVoice(get = getAppSetting) {
  try { setMiaVoice(await get(MIA_VOICE_KEY)) } catch { /* нет доступа к настройкам — голос из секрета */ }
  return chosen
}
export const voiceOf = id => (isMiaLine(id) ? miaVoice() : null)

/** Голос, который на Free-аккаунте работает через API: стандартный (premade); библиотечные дают 402 paid_plan_required */
export const isFreeVoice = v => v?.category === 'premade'
