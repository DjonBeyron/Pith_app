import { supabase } from './supabase.js'
import { dbg } from '../lib/debug.js'
import { getAppSetting, saveAppSetting } from './appSettingsApi.js'

// Посты ленты — таблица feed_posts (миграция 20261229130000_feed_posts.sql). Читают все опубликованные (гость тоже), черновики и
// превью — только админ (RLS), пишет только админ. Без миграции (таблицы нет) клиент работает мягко: постов просто нет,
// на экране ошибок нет; конструктор в админке отдельно показывает, что миграция не применена (missing: true).
// Настройка «после скольких роликов пост» — app_settings.feed_posts: { every: N }.
const TABLE = 'feed_posts'
export const POSTS_SETTING_KEY = 'feed_posts'
const isMissing = e => e?.code === '42P01' || e?.code === 'PGRST205' || /does not exist|could not find the table|schema cache/i.test(e?.message ?? '')

/** Все посты, которые видит текущий пользователь, по порядку ленты: { rows, missing, error } — не бросает */
export async function listPosts() {
  try {
    const { data, error } = await supabase.from(TABLE).select('*').order('sort', { ascending: true }).order('created_at', { ascending: true })
    if (error) { dbg('[DB ERROR] feed_posts list', error.message); return { rows: [], missing: isMissing(error), error: error.message } }
    return { rows: Array.isArray(data) ? data : [], missing: false, error: null }
  } catch (e) { return { rows: [], missing: false, error: e?.message || 'ошибка сети' } }
}

/** Записать пост целиком (строка таблицы — postModel.postRow). Отсечённая политикой запись — ошибка, а не «успех» */
export async function savePostRow(row) {
  dbg('[DB WRITE] feed_posts', row.id)
  const { data, error } = await supabase.from(TABLE).upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'id' }).select()
  if (error) { dbg('[DB ERROR] feed_posts save', error.message); throw new Error(isMissing(error) ? 'таблицы постов в базе ещё нет — нужна миграция' : error.message) }
  if (!data?.length) throw new Error('сервер не подтвердил запись (нужны права админа)')
  cache = null
  return data[0]
}

export async function deletePostRow(id) {
  dbg('[DB DELETE] feed_posts', id)
  const { error } = await supabase.from(TABLE).delete().eq('id', id)
  if (error) { dbg('[DB ERROR] feed_posts delete', error.message); throw new Error(error.message) }
  cache = null
}

export const getPostsSetting = () => getAppSetting(POSTS_SETTING_KEY)
export const savePostsSetting = value => { cache = null; return saveAppSetting(POSTS_SETTING_KEY, value) }

// Лента: опубликованные посты и настройка шага — один общий запрос на всё приложение (кэш до force / записи из админки)
let cache = null, inflight = null
export const cachedFeedPosts = () => cache

/** → { rows (published; превью — тоже, их отсеивает лента у не-админа), setting } — не бросает */
export function loadFeedPosts({ force = false } = {}) {
  if (cache && !force) return Promise.resolve(cache)
  if (inflight) return inflight
  inflight = Promise.all([listPosts(), getPostsSetting().catch(() => null)])
    .then(([list, setting]) => { cache = { rows: list.rows.filter(r => r.published), setting }; return cache })
    .catch(() => ({ rows: [], setting: null }))
    .finally(() => { inflight = null })
  return inflight
}
