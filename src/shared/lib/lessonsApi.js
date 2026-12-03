import { supabase } from '../api/supabase.js'
import { dbg } from './debug.js'

export async function listLessons() {
  const { data, error } = await supabase
    .from('lessons')
    .select('id, title, created_at')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

// Опубликованные уроки для дропдауна ноды-ссылки (lesson_ref) — в отличие от
// listLessons() (все уроки, для админ-списка), тут только то, что реально
// можно показать ученику.
export async function listPublishedLessons() {
  const { data, error } = await supabase
    .from('lessons')
    .select('id, title')
    .eq('published', true)
    .order('title', { ascending: true })
  if (error) throw error
  return data
}

export async function createLesson(title) {
  const id = crypto.randomUUID()
  dbg('[DB WRITE] lesson create', id, title)
  const { data, error } = await supabase
    .from('lessons')
    .insert({ id, title, script: { nodes: [] } })
    .select('id, title, created_at')
    .single()
  if (error) { dbg('[DB ERROR] lesson create', error.message); throw error }
  dbg('[DB OK] lesson created', id)
  return data
}

export async function deleteLesson(id) {
  dbg('[DB DELETE] lesson', id)
  const { error } = await supabase
    .from('lessons')
    .delete()
    .eq('id', id)
  if (error) { dbg('[DB ERROR] lesson delete', error.message); throw error }
  dbg('[DB OK] lesson deleted', id)
}

// Колоду карточек повтора (script.reviewCards) и справку слова (script.wordCard)
// правят только свои страницы (features/reviewCards, features/wordCard; saveReviewCards /
// saveWordCard ниже). Редакторы урока — канвас и продакшен — пишут script целиком и о
// них не знают: чтобы их «Сохранить» их не стёрло, недостающие ключи подтягиваем с
// сервера перед записью. Не прочиталось — не сохраняем вовсе: лучше ошибка, чем молча
// стёртая колода или справка
// pitDialog (финал-диалог, вкладка «Финал») — тоже свой ключ: обычное «Сохранить» канваса шлёт сценарий без него и стирало записанный финал (v3.3.441)
const OWN_KEYS = { reviewCards: 'cards', wordCard: 'wc', pitDialog: 'pd' } // ключ script → псевдоним в select
async function keepOwnKeys(id, script) {
  if (!script) return script
  const missing = Object.keys(OWN_KEYS).filter(k => !(k in script))
  if (!missing.length) return script
  const { data, error } = await supabase
    .from('lessons')
    .select(missing.map(k => `${OWN_KEYS[k]}:script->${k}`).join(', '))
    .eq('id', id)
    .maybeSingle()
  if (error) { dbg('[DB ERROR] lesson own keys read', error.message); throw error }
  const next = { ...script }
  for (const k of missing) if (data?.[OWN_KEYS[k]]) next[k] = data[OWN_KEYS[k]]
  return next
}

export async function saveScript(id, rawScript) {
  const script = await keepOwnKeys(id, rawScript)
  const nodeCount = script?.nodes?.length ?? 0
  dbg('[DB WRITE] lesson script', id, nodeCount, 'nodes')
  // .select() обязателен: без него UPDATE, которому RLS тихо не дала совпасть
  // ни с одной строкой (это не ошибка PostgREST, а нормальный «0 строк»),
  // выглядел бы как успех — клиент решил бы, что сохранил, хотя на сервере
  // ничего не изменилось
  const { data, error } = await supabase
    .from('lessons')
    .update({ script })
    .eq('id', id)
    .select('id')
  if (error) { dbg('[DB ERROR] lesson saveScript', error.message); throw error }
  if (!data?.length) {
    dbg('[DB WARN] lesson saveScript matched 0 rows — RLS blocked or wrong id', id)
    throw new Error('Сохранение не применилось: сервер не подтвердил запись (0 строк изменено)')
  }
  dbg('[DB OK] lesson script saved', id)
}

export async function saveLesson(id, { title, script: rawScript }) {
  const script = await keepOwnKeys(id, rawScript)
  const nodeCount = script?.nodes?.length ?? 0
  // Подробный снимок того, что реально уходит на сервер — file_id/r2Url по
  // каждой ноде с медиа, чтобы ловить именно расхождения файлов при сохранении
  const fileSummary = (script?.nodes ?? [])
    .filter(n => n.typeData?.[n.type]?.file_id)
    .map(n => `${n.type}#${n.seq}:${(n.typeData[n.type].file_id ?? '').slice(0, 8)}→${n.typeData[n.type].r2Url ? 'r2Url✓' : 'r2Url✗НЕТ'}`)
    .join(', ')
  dbg('[DB WRITE] lesson save', id, `"${title}"`, nodeCount, 'nodes')
  if (fileSummary) dbg('[DB WRITE] lesson save files:', fileSummary)
  const { data, error } = await supabase
    .from('lessons')
    .update({ title, script })
    .eq('id', id)
    .select('id')
  if (error) { dbg('[DB ERROR] lesson save', error.message); throw error }
  if (!data?.length) {
    dbg('[DB WARN] lesson save matched 0 rows — RLS blocked or wrong id', id)
    throw new Error('Сохранение не применилось: сервер не подтвердил запись (0 строк изменено)')
  }
  dbg('[DB OK] lesson saved', id)
}

// Заголовки уроков по списку id — минимальный select для текстового поиска
// фразы по слову внутри её уроков (лента: FeedSearchPanel). Кэшируется на
// сессию на стороне вызывающего кода, здесь — просто один лёгкий запрос.
export async function fetchLessonTitles(ids) {
  if (!ids.length) return {}
  const { data, error } = await supabase
    .from('lessons')
    .select('id, title')
    .in('id', ids)
  if (error) { dbg('[DB ERROR] lesson titles', error.message); return {} }
  return Object.fromEntries((data ?? []).map(l => [l.id, l.title]))
}

// Урока нет или он снят с публикации — возвращаем null, а не бросаем: для
// вызывающего это разные случаи (сбой сети против «урок закрыли»), и сказать
// об этом нужно по-разному. Неопубликованный урок сервер не отдаёт никому,
// кроме админа (RLS lessons_select_all, миграция 20260729) — даже если открыто
// приложение со старым списком на экране
// Предзагрузка сценария: редактор открывает код страницы (отдельный chunk) и данные урока ПАРАЛЛЕЛЬНО, а не друг за другом (данные раньше стартовали
// только после того, как страница скачана и смонтирована). Результат живёт 20 с и отдаётся один раз — устаревшее не подсовываем
const PREFETCH_TTL_MS = 20_000
const prefetched = new Map()
export function prefetchScript(id) {
  if (!id) return
  const hit = prefetched.get(id)
  if (hit && Date.now() - hit.t < PREFETCH_TTL_MS) return
  const p = fetchScript(id)
  p.catch(() => {}) // ошибку покажет настоящая загрузка (loadScript повторит запрос)
  prefetched.set(id, { t: Date.now(), p })
}

export async function loadScript(id) {
  const hit = prefetched.get(id)
  prefetched.delete(id)
  if (hit && Date.now() - hit.t < PREFETCH_TTL_MS) { try { return await hit.p } catch { /* повторим обычным запросом */ } }
  return fetchScript(id)
}

async function fetchScript(id) {
  dbg('[DB READ] lesson script', id)
  const { data, error } = await supabase
    .from('lessons')
    .select('script, title')
    .eq('id', id)
    .maybeSingle()
  if (error) { dbg('[DB ERROR] lesson loadScript', error.message); throw error }
  if (!data) { dbg('[DB] lesson недоступен (закрыт или удалён)', id); return null }
  dbg('[DB OK] lesson loaded', id, data?.script?.nodes?.length ?? 0, 'nodes')
  return data
}

// Колода карточек повтора урока (этап 3 системы повторения, PROJECT.md →
// «Колоды»): меняем ТОЛЬКО script.reviewCards — ноды и настройки урока берём
// свежими с сервера, чтобы не затереть правки, сделанные в канвасе/продакшене
export async function saveReviewCards(id, cards) {
  dbg('[DB WRITE] lesson reviewCards', id, cards.length, 'cards')
  const { data: cur, error: readErr } = await supabase
    .from('lessons')
    .select('script')
    .eq('id', id)
    .maybeSingle()
  if (readErr) { dbg('[DB ERROR] reviewCards read', readErr.message); throw readErr }
  if (!cur) throw new Error('Урок не найден или недоступен')
  const script = { ...(cur.script ?? { nodes: [] }), reviewCards: cards }
  const { data, error } = await supabase
    .from('lessons')
    .update({ script })
    .eq('id', id)
    .select('id')
  if (error) { dbg('[DB ERROR] reviewCards save', error.message); throw error }
  if (!data?.length) throw new Error('Сохранение не применилось: сервер не подтвердил запись (0 строк изменено)')
  dbg('[DB OK] reviewCards saved', id)
}

// Справка слова урока-слова (PROJECT.md → «Макет «Карточка слова»»): меняем ТОЛЬКО
// script.wordCard — ноды и настройки урока берём свежими с сервера. null — убрать справку
export async function saveWordCard(id, wordCard) {
  dbg('[DB WRITE] lesson wordCard', id, wordCard?.nodes?.length ?? 0, 'blocks')
  const { data: cur, error: readErr } = await supabase
    .from('lessons')
    .select('script')
    .eq('id', id)
    .maybeSingle()
  if (readErr) { dbg('[DB ERROR] wordCard read', readErr.message); throw readErr }
  if (!cur) throw new Error('Урок не найден или недоступен')
  const { wordCard: _old, ...rest } = cur.script ?? { nodes: [] }
  const script = wordCard ? { ...rest, wordCard } : rest
  const { data, error } = await supabase
    .from('lessons')
    .update({ script })
    .eq('id', id)
    .select('id')
  if (error) { dbg('[DB ERROR] wordCard save', error.message); throw error }
  if (!data?.length) throw new Error('Сохранение не применилось: сервер не подтвердил запись (0 строк изменено)')
  dbg('[DB OK] wordCard saved', id)
}

// Справка слова для карточки слова и редактора: сырой JSON (чистит normalizeWordCard) или null
export async function loadWordCardRaw(id) {
  const { data, error } = await supabase
    .from('lessons')
    .select('wc:script->wordCard')
    .eq('id', id)
    .maybeSingle()
  if (error) { dbg('[DB ERROR] wordCard load', error.message); throw error }
  return data?.wc ?? null
}

// Лёгкий список уроков для карты памяти («Моё обучение»): название и есть ли
// колода повтора (id первой карточки или null) — без самих карточек
export async function listLessonDeckFlags() {
  const { data, error } = await supabase
    .from('lessons')
    .select('id, title, deck:script->reviewCards->0->>id')
  if (error) { dbg('[DB ERROR] lesson deck flags', error.message); throw error }
  return data ?? []
}

// Колоды всех уроков — для отчёта «Колоды» в админке и плеера повторения. Из
// скрипта берём только JSON-пути колоды и учителя урока: ноды уроков не тянем
export async function listLessonCards() {
  const { data, error } = await supabase
    .from('lessons')
    .select('id, title, cards:script->reviewCards, teacherMode:script->>teacherMode, teacherName:script->>teacherName, teacherLogo:script->>teacherLogo, teacherLogoCrop:script->teacherLogoCrop')
  if (error) { dbg('[DB ERROR] lesson cards list', error.message); throw error }
  return data ?? []
}
