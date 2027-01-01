import { supabase } from '../../../../shared/api/supabase.js'
import { getCatLines } from '../../../../shared/api/catLinesApi.js'
import { getAppSetting } from '../../../../shared/api/appSettingsApi.js'
import { listPosts } from '../../../../shared/api/postsApi.js'
import { listWordAudio } from '../../../../shared/lib/wordAudio/wordAudioApi.js'
import { loadPlanDeps } from '../../../pitrace/plan/racePlanSources.js'
import { LADDER_KEY } from '../../../pitrace/intro/introLadder.js'
import { getRacePlanVoice } from './racePlanVoice.js'

// Данные сводки «Что не озвучено» одним пакетом — через существующие API приложения. Каждый источник читается отдельно: сбой одного
// (сеть, нет таблицы) не валит остальные — его раздел в сводке будет «не прочиталось». Пакет держится в памяти сессии VOICE_TTL_MS:
// счётчик на вкладке «Голос» перечитывается при смене вкладок админки и не должен каждый раз ходить в базу шестью запросами.
export const VOICE_TTL_MS = 60000

async function finalsList() { // финалы модулей: диалог лежит в уроке (script.pitDialog), озвучка вшита в него
  const { data, error } = await supabase.from('lessons').select('id, title, dialog:script->pitDialog').not('script->pitDialog', 'is', null)
  if (error) throw new Error(error.message)
  return (data ?? []).map(r => ({ lessonId: r.id, title: r.title ?? '', dialog: r.dialog }))
}
async function postsList() { const r = await listPosts(); if (r.error && !r.missing) throw new Error(r.error); return r.rows }
async function libMap() { const m = await listWordAudio(true); if (!(m instanceof Map)) throw new Error('библиотека слов не прочиталась'); return m }
async function catRaw() { const r = await getCatLines({ fresh: true }); return r ?? {} }

const SOURCES = { cat: catRaw, lib: libMap, deps: () => loadPlanDeps({ force: true }), ladder: () => getAppSetting(LADDER_KEY).then(v => v ?? null), posts: postsList, finals: finalsList }
const EMPTY = { cat: undefined, lib: null, deps: null, ladder: undefined, posts: null, finals: null }

let cache = null // { at, data }
/** → { cat, lib, deps, ladder, posts, finals, errors: { источник: текст } } — не бросает. fresh — мимо кэша (после озвучки) */
export async function loadVoiceBundle({ fresh = false, now = Date.now(), sources = SOURCES } = {}) {
  if (!fresh && cache && now - cache.at < VOICE_TTL_MS) return { ...cache.data, racePlan: getRacePlanVoice() } // счёт плана — всегда свежий (его ведёт таблица Пита)
  const names = Object.keys(sources)
  const res = await Promise.allSettled(names.map(n => Promise.resolve().then(() => sources[n]())))
  const data = { ...EMPTY, errors: {} }
  res.forEach((r, i) => { if (r.status === 'fulfilled') data[names[i]] = r.value; else data.errors[names[i]] = r.reason?.message || String(r.reason) })
  cache = { at: now, data }
  return { ...data, racePlan: getRacePlanVoice() }
}
export function dropVoiceBundle() { cache = null }
