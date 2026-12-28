// Повторные визиты в сцену финала модуля (решение владельца 2026-12-03). Чистые функции: когда какой визит предлагать и какой диалог в нём играть.
//  • визит 1 — сам финал модуля (сразу после уроков: проверяет краткую память);
//  • визит 2 — через VISIT2_DAYS дня: та же сцена, НОВОЕ содержание (dialog.revisit: другие люди, предметы, причина) — фразу надо применить заново, а не повторить прошлый разговор;
//  • визит 3 — через VISIT3_DAYS дней после финала: первый сценарий целиком. Если во втором визите понадобилась глубокая помощь (фраза с пропуском или образец),
//    третий приходит раньше — через EARLY_DAYS дня после второго («понадобилась помощь — вернётся раньше»).
// Визит ждёт WINDOW_DAYS дней и пропадает без последствий: он необязательный. Сразу два визита одного модуля не предлагаем (старший не раньше, чем закрыт или просрочен младший).
import { migrateDialog } from '../data/migrateDialog.js'
import { tokenize } from '../../../shared/lib/speech/speechMatch.js'

// rows — строки dialog_visits [{ module_id, visit, help, done_at }]; today — 'YYYY-MM-DD' по часам устройства.
export const VISIT2_DAYS = 2
export const VISIT3_DAYS = 7
export const EARLY_DAYS = 2
export const WINDOW_DAYS = 5
export const DEEP_HELP = 2 // помощь от «фразы с пропуском» и глубже

const pad = n => String(n).padStart(2, '0')
export const dayOf = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
export const addDays = (day, n) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); return dayOf(d) }

/** Какой визит модуля можно пройти сегодня: { visit: 2 | 3, from, until } или null */
export function dueVisit(rows, today) {
  const by = new Map((rows ?? []).map(r => [Number(r.visit), r]))
  const first = by.get(1)
  if (!first) return null
  const d1 = dayOf(first.done_at)
  const second = by.get(2)
  const from2 = addDays(d1, VISIT2_DAYS), until2 = addDays(d1, VISIT3_DAYS - 1)
  if (!second && today >= from2 && today <= until2) return { visit: 2, from: from2, until: until2 }
  if (by.get(3)) return null
  let from3 = addDays(d1, VISIT3_DAYS)
  if (second && Number(second.help) >= DEEP_HELP) { const early = addDays(dayOf(second.done_at), EARLY_DAYS); if (early < from3) from3 = early }
  const until3 = addDays(from3, WINDOW_DAYS)
  return today >= from3 && today <= until3 ? { visit: 3, from: from3, until: until3 } : null
}

/** Все визиты, доступные сегодня: [{ moduleId, visit, from, until }] — раньше открывшиеся первыми */
export function dueVisits(rows, today) {
  const byModule = new Map()
  for (const r of rows ?? []) { if (!byModule.has(r.module_id)) byModule.set(r.module_id, []); byModule.get(r.module_id).push(r) }
  return [...byModule].map(([moduleId, list]) => { const d = dueVisit(list, today); return d ? { moduleId, ...d } : null }).filter(Boolean).sort((a, b) => a.from.localeCompare(b.from))
}

/** Есть ли у диалога второе содержание */
export const hasRevisit = dialog => Array.isArray(dialog?.revisit?.turns) && dialog.revisit.turns.length > 0

/**
 * Диалог визита. 2 — второе содержание (dialog.revisit: { brief, start, turns }); нет его — null (визит 2 не предлагается). 3 — первый сценарий.
 * id остаётся прежним: озвучка одна на диалог (карта «текст реплики → файл»), реплики второго содержания лежат в ней же.
 */
export function visitDialog(source, visit) {
  const dialog = migrateDialog(source)
  if (!dialog) return null
  if (visit === 2) {
    if (!hasRevisit(dialog)) return null
    const { revisit, wish, ...base } = dialog
    const answers = new Set(revisit.turns.flatMap(t => (t.intents ?? []).map(i => i.id)))
    const own = revisit.wish ?? (wish?.intents?.some(id => answers.has(id)) ? wish : null) // просьба первого визита про другие ответы во втором не действует
    return { ...base, start: revisit.start ?? revisit.turns[0].id, turns: revisit.turns, scene: { ...(base.scene ?? {}), brief: revisit.brief ?? base.scene?.brief }, ...(own ? { wish: own } : {}), ...(revisit.outro ? { outro: { ...base.outro, ...revisit.outro } } : {}), visit: 2, ...(revisit.intro?.length ? { visitIntro: revisit.intro } : {}) }
  }
  const { revisit: _unused, ...base } = dialog
  return { ...base, visit }
}

/** Глубина помощи на целевой фразе из итога сцены (dialogDirector.summarize): 0…3 или null */
export const targetHelp = summary => (summary?.targetHits ?? []).find(h => h.role === 'target')?.help ?? null

/** Слова целевой фразы диалога (для памяти слов: при глубокой помощи сервер вернёт те из них, что есть у ученика, на повторение завтра) */
export const phraseWords = dialog => [...new Set(tokenize(dialog?.target?.phrase ?? ''))].slice(0, 20)
