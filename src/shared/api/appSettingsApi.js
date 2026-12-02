import { supabase } from './supabase.js'
import { dbg } from '../lib/debug.js'
import { EMPTY_TEACHER } from '../lib/teacherResolve.js'

// Глобальные настройки приложения — таблица app_settings (ключ → jsonb).
// Ключи: учитель по умолчанию для всех уроков, провайдер генерации фото,
// его дневная выработка (см. ImageProviderSettings.jsx), диагностический
// набор в шапке урока для не-админов (см. usePlayerDebugUi.js) и заморозка
// спектра голосовых на пике громкости (см. useAudioStaticWaveform.js).
const TEACHER_KEY = 'teacher_default'
const IMAGE_PROVIDER_KEY = 'image_provider'
const IMAGE_GEN_USAGE_KEY = 'image_gen_usage'
const PLAYER_DEBUG_UI_KEY = 'player_debug_ui'
const AUDIO_STATIC_WAVEFORM_KEY = 'audio_static_waveform'

let cache    = null // последнее прочитанное значение (живёт до перезагрузки)
let inflight = null // текущий запрос, чтобы три вызова не сделали три запроса

export function getCachedDefaultTeacher() {
  return cache
}

// { name, logo, crop }. Ошибку не бросает: без учителя плеер просто
// покажет заглушку «Учитель», урок из-за этого падать не должен.
export async function getDefaultTeacher() {
  if (cache) return cache
  if (inflight) return inflight
  dbg('[DB READ] app_settings', TEACHER_KEY)
  inflight = supabase
    .from('app_settings')
    .select('value')
    .eq('key', TEACHER_KEY)
    .maybeSingle()
    .then(({ data, error }) => {
      if (error) {
        dbg('[DB ERROR] app_settings read', error.message)
        return EMPTY_TEACHER
      }
      cache = { ...EMPTY_TEACHER, ...(data?.value ?? {}) }
      dbg('[DB OK] default teacher', cache.name || '(без имени)', cache.logo ? 'с лого' : 'без лого')
      return cache
    })
  const result = await inflight
  inflight = null
  return result
}

// Пишет только админ (RLS app_settings_write_admin). .select() обязателен:
// без него UPDATE, отсечённый политикой, выглядел бы как успех.
export async function saveDefaultTeacher({ name, logo, crop }) {
  const value = { name: name ?? '', logo: logo ?? null, crop: crop ?? null }
  dbg('[DB WRITE] app_settings', TEACHER_KEY, value.name)
  const { data, error } = await supabase
    .from('app_settings')
    .upsert({ key: TEACHER_KEY, value, updated_at: new Date().toISOString() }, { onConflict: 'key' })
    .select('key')
  if (error) { dbg('[DB ERROR] app_settings save', error.message); throw error }
  if (!data?.length) {
    dbg('[DB WARN] app_settings save matched 0 rows — RLS или нет прав админа')
    throw new Error('Сохранение не применилось: сервер не подтвердил запись')
  }
  cache = value
  return value
}

// Какой провайдер сейчас реально генерирует фото (см. generate-image/index.ts
// — секрет IMAGE_PROVIDER остаётся дефолтом, если строки ещё нет в базе).
export async function getImageProvider() {
  const { data, error } = await supabase
    .from('app_settings').select('value').eq('key', IMAGE_PROVIDER_KEY).maybeSingle()
  if (error) { dbg('[DB ERROR] image_provider read', error.message); return null }
  return data?.value?.provider ?? null
}

// Пишет только админ (та же политика app_settings_write_admin).
export async function saveImageProvider(provider) {
  const { error } = await supabase
    .from('app_settings')
    .upsert({ key: IMAGE_PROVIDER_KEY, value: { provider }, updated_at: new Date().toISOString() }, { onConflict: 'key' })
  if (error) { dbg('[DB ERROR] image_provider save', error.message); throw error }
}

// Счётчик генераций через Cloudflare за сегодня (UTC) — свой подсчёт, не
// официальная квота (Cloudflare не отдаёт точный остаток бюджета через API).
// Пишет сама edge function generate-image после каждой удачной генерации.
export async function getImageGenUsage() {
  const { data, error } = await supabase
    .from('app_settings').select('value').eq('key', IMAGE_GEN_USAGE_KEY).maybeSingle()
  if (error) { dbg('[DB ERROR] image_gen_usage read', error.message); return null }
  const today = new Date().toISOString().slice(0, 10)
  return data?.value?.date === today ? data.value.count ?? 0 : 0
}

// Диагностический набор в шапке урока — кнопка «⬇ лог» и номер версии.
// Админ видит его всегда; этот ключ решает, видят ли его ОСТАЛЬНЫЕ. Держим
// в базе, а не в localStorage: настройка про чужие устройства, а не про своё.
// Строки нет — считаем «выключено» (у ключа один флаг, версия и кнопка
// включаются вместе: это один набор для одного и того же — отчёта о баге).
export async function getPlayerDebugUi() {
  const { data, error } = await supabase
    .from('app_settings').select('value').eq('key', PLAYER_DEBUG_UI_KEY).maybeSingle()
  if (error) { dbg('[DB ERROR] player_debug_ui read', error.message); return null }
  return !!data?.value?.on
}

// Пишет только админ (RLS app_settings_write_admin). .select() обязателен:
// без него UPDATE, отсечённый политикой, выглядел бы как успех.
export async function savePlayerDebugUi(on) {
  dbg('[DB WRITE] app_settings', PLAYER_DEBUG_UI_KEY, on)
  const { data, error } = await supabase
    .from('app_settings')
    .upsert({ key: PLAYER_DEBUG_UI_KEY, value: { on: !!on }, updated_at: new Date().toISOString() }, { onConflict: 'key' })
    .select('key')
  if (error) { dbg('[DB ERROR] player_debug_ui save', error.message); throw error }
  if (!data?.length) {
    dbg('[DB WARN] player_debug_ui save matched 0 rows — RLS или нет прав админа')
    throw new Error('Сохранение не применилось: сервер не подтвердил запись')
  }
  return !!on
}

// Заморозка спектра голосовых — глобально для ВСЕХ уроков (см.
// useAudioStaticWaveform.js). Включено: вместо живой анимации колебания
// каждый бар спектра встаёт на высоту САМОЙ громкой амплитуды всей записи
// и больше не двигается — ни во время игры, ни на паузе, ни после конца.
export async function getAudioStaticWaveform() {
  const { data, error } = await supabase
    .from('app_settings').select('value').eq('key', AUDIO_STATIC_WAVEFORM_KEY).maybeSingle()
  if (error) { dbg('[DB ERROR] audio_static_waveform read', error.message); return null }
  return !!data?.value?.on
}

// Пишет только админ (RLS app_settings_write_admin). .select() обязателен:
// без него UPDATE, отсечённый политикой, выглядел бы как успех.
export async function saveAudioStaticWaveform(on) {
  dbg('[DB WRITE] app_settings', AUDIO_STATIC_WAVEFORM_KEY, on)
  const { data, error } = await supabase
    .from('app_settings')
    .upsert({ key: AUDIO_STATIC_WAVEFORM_KEY, value: { on: !!on }, updated_at: new Date().toISOString() }, { onConflict: 'key' })
    .select('key')
  if (error) { dbg('[DB ERROR] audio_static_waveform save', error.message); throw error }
  if (!data?.length) {
    dbg('[DB WARN] audio_static_waveform save matched 0 rows — RLS или нет прав админа')
    throw new Error('Сохранение не применилось: сервер не подтвердил запись')
  }
  return !!on
}

// Любой ключ app_settings целиком (jsonb). Ошибку чтения не бросает: нет строки / нет прав — null.
export async function getAppSetting(key) {
  dbg('[DB READ] app_settings', key)
  const { data, error } = await supabase.from('app_settings').select('value').eq('key', key).maybeSingle()
  if (error) { dbg('[DB ERROR] app_settings read', key, error.message); return null }
  return data?.value ?? null
}

// Записать ключ целиком (только админ, RLS app_settings_write_admin; .select() — отсечённый политикой UPDATE не выглядит успехом).
export async function saveAppSetting(key, value) {
  dbg('[DB WRITE] app_settings', key)
  const { data, error } = await supabase.from('app_settings').upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' }).select('key')
  if (error) { dbg('[DB ERROR] app_settings save', key, error.message); throw error }
  if (!data?.length) throw new Error('Сохранение не применилось: сервер не подтвердил запись (нужны права админа)')
  return value
}

// Смысл фраз игры «Встряхнём память» по-русски (этап 2 «Фразы», CONCEPT_PHRASES.md): ключ race_phrase_ru, значение { [normText фразы]: текст }.
// Читает план из памяти (pitrace/plan/racePlanSources.js), пишет админ (RacePhraseMeaning.jsx через saveAppSetting). Нет строки, нет прав или ошибка — {} (смысл берётся из curricula.title_translation).
export const RACE_PHRASE_RU_KEY = 'race_phrase_ru'
export async function getRacePhraseRu() {
  const v = await getAppSetting(RACE_PHRASE_RU_KEY)
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
}

// Ситуация фраз для круга 1 «Пойми» (этап 2 «Фразы», CONCEPT_PHRASES.md): ключ race_phrase_scene, значение { [normText фразы]: текст } — по образцу race_phrase_ru.
// Читает план из памяти (racePlanSources.js), пишет админ (RacePhraseMeaning.jsx, таблица озвучки). Нет строки, нет прав или ошибка — {} (ситуация — черновик кода или пусто).
export const RACE_PHRASE_SCENE_KEY = 'race_phrase_scene'
export async function getRacePhraseScene() {
  const v = await getAppSetting(RACE_PHRASE_SCENE_KEY)
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
}
