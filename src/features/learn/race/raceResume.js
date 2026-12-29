import { viewSession } from '../../../shared/api/viewSession.js'
import { localDate } from '../../../shared/lib/memory/dailyPick.js'
import { wordKey } from '../../../shared/lib/wordAudio/wordKey.js'
import { notifyMemoryChanged } from '../../../shared/lib/memoryChangedEvent.js'
import { normalizePlan } from '../../rehearsal/rehearsalPlan.js'
import { sprintWords } from '../../pitrace/raceWords.js'
import { buildRaceActs } from '../../pitrace/raceRecipe.js'
import { onRaceLeave } from '../../pitrace/raceLeave.js'

// «Продолжить игру» в «Моей памяти» (решение владельца 2026-12-28). Игру «Встряхни память» бросили, пройдя ≥ 30 %: движок записал
// отыгранные слова и прислал сигнал (pitrace/raceLeave.onRaceLeave). Здесь точка возврата хранится локально — по пользователю,
// до конца дня (локальная дата) — и из неё собирается план продолжения. Механику игры не трогаем: игра запускается с
// подготовленным планом и (если нужно) начальным этапом, как «начать с этапа».
//   точка: { who (uid | 'guest'), day, stage ('words' | 'phrases' | 'boss' — недоигранный этап), share, sent { слово: исход }, plan }
//   resumePlan(point) → план | null (продолжать нечего):
//     • бросили в «Конвейере слов» — остались несыгранные слова (≥ RESUME_MIN_WORDS): игра с начала, но только с ними;
//       иначе — со следующего этапа («Скажи», а без него — экзамен Мии);
//     • бросили в «Скажи» — с начала «Скажи»; бросили на экзамене — экзамен с неотвеченными словами (их меньше трёх — экзамена нет);
//     • plan.resume.sent — слова, уже ушедшие в память: игра их второй раз не пишет (кроме исхода «не вспомнил»).
export const RESUME_KEY = 'pithy_race_resume_v1'
export const RESUME_MIN_WORDS = 3 // меньше несыгранных слов — конвейер не собираем (один-два слова — не круг), идём к следующему этапу

const whoNow = async () => { try { return (await viewSession())?.user?.id ?? 'guest' } catch { return 'guest' } }

export function readResume(who, today, store = globalThis.localStorage) {
  let p = null
  try { p = JSON.parse(store?.getItem(RESUME_KEY) ?? 'null') } catch { p = null }
  if (!p || typeof p !== 'object') return null
  if (p.day !== today) { try { store?.removeItem(RESUME_KEY) } catch { /* не стёрлось — отсеется по дате */ } return null } // до конца дня
  return p.who === who && p.plan ? p : null
}

export function saveResume(point, store = globalThis.localStorage) {
  try { store?.setItem(RESUME_KEY, JSON.stringify(point)); return true } catch { return false }
}

export function clearResume(store = globalThis.localStorage) {
  try { store?.removeItem(RESUME_KEY) } catch { /* нет хранилища */ }
  notify()
}

const actsOf = plan => { const n = normalizePlan(plan); return n ? { plan: n, ids: buildRaceActs(n, false, true).acts.map(a => a.id) } : null }

export function resumePlan(point) {
  const base = point?.plan
  if (!base || base.game !== 'race') return null
  const sent = point.sent && typeof point.sent === 'object' ? point.sent : {}
  const gone = new Set(Object.keys(sent))
  const cut = list => (Array.isArray(list) ? list : []).filter(w => !gone.has(wordKey(w?.text)))
  const tries = []
  if (point.stage === 'words') { // несыгранные слова ЭТОЙ игры: конвейер исходного плана без записанных (запас памяти, не попавший в игру, не добираем)
    const keep = new Set(sprintWords(base).map(w => wordKey(w.text)).filter(k => !gone.has(k)))
    const only = list => (Array.isArray(list) ? list : []).filter(w => keep.has(wordKey(w?.text)))
    const rest = { ...base, words: only(base.words), extraWords: only(base.extraWords) }
    const left = sprintWords(rest)
    if (left.length >= RESUME_MIN_WORDS && left.every(w => keep.has(wordKey(w.text)))) tries.push([rest, 'sprint'])
  }
  if (point.stage === 'words' || point.stage === 'phrases') tries.push([{ ...base, startAt: 'phrases-ann' }, 'phrases'])
  tries.push([{ ...base, exam: cut(base.exam), ...(point.stage === 'boss' ? { phrases: [] } : {}), startAt: 'boss-intro-ann' }, 'boss'])
  for (const [raw, first] of tries) {
    const built = actsOf({ ...raw, resume: { sent } })
    if (built?.ids.includes(first)) return built.plan
  }
  return null
}

// Подписка на изменение точки (кнопка «Продолжить игру» перечитывает её)
const subs = new Set()
const notify = () => { for (const fn of [...subs]) fn() }
export function onResumeChanged(fn) { subs.add(fn); return () => subs.delete(fn) }

/** Точка текущего пользователя на сегодня (или null) */
export async function loadResume({ now = Date.now(), store = globalThis.localStorage } = {}) {
  return readResume(await whoNow(), localDate(now), store)
}

// Сигнал движка «игру бросили» — один слушатель на приложение (модуль грузится вместе с шапкой «Моей памяти»)
onRaceLeave(async info => {
  if (!info?.plan) return
  const plan = { ...info.plan }
  delete plan.resume; delete plan.startAt; delete plan.startLabel // точка хранит исходный план; продолжение собирается заново
  saveResume({ who: await whoNow(), day: localDate(Date.now()), stage: info.stage, share: info.share, sent: info.sent ?? {}, plan, at: Date.now() })
  notify()
  notifyMemoryChanged() // слова записаны (гость — без серверного сигнала): вкладка перечитывает память
})
