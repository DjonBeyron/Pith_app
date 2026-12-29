// Выход из игры «Встряхни память» посреди игры (решение владельца 2026-12-28). Чистые функции + сигнал «игру бросили»; механику игры не трогает — читает стадии и состояние.
//  • leaveShare(stages, cur, race, m) — доля пройденного 0…1 по ШАГАМ-ОТВЕТАМ основного пути: пилюли проходов A и B, ходы «Скажи», слова экзамена Мии. «Допрос у Мии» и бонус-круг
//    в счёт не идут (их может не быть). Стадии до текущей — целиком; в текущей — сколько шагов уже отыграно (пилюли проходов A / B, ходы «Скажи», слова экзамена).
//  • LEAVE_MIN — порог 30 %: меньше — память не пишется и «Продолжить игру» не предлагается.
//  • playedOnly(race) — состояние только с отыгранными пилюлями: итог (raceSim.scoreRace) считает невыехавшую пилюлю прохода B промахом, а при выходе её просто не было.
//  • examPlayed(m, stages) — исходы только тех слов экзамена, на которые уже ответили (верно) или которые уже ушли; неназванные впереди — не «again».
//  • resumeFields(raw) — поля плана «Продолжить игру», которые пропускает normalizePlan: startAt (sid плашки, с которой начать — как «начать с этапа», но память пишется) и
//    resume.sent — слова, уже записанные до выхода (в память повторно не идут: useRaceMemoryWrite кладёт их в свой sent).
//  • onRaceLeave / emitRaceLeave — сигнал после записи: { plan, stage ('words' | 'phrases' | 'boss'), share, sent }. Слушает вкладка «Моя память» (learn/race/raceResume.js).
import { wordKey } from '../../shared/lib/wordAudio/wordKey.js'
import { examOutcome } from './boss/examNorm.js'

export const LEAVE_MIN = 0.3

const isCore = st => st?.type === 'student' && !st.bonus && !(st.mia && st.act !== 'boss')
const unitsOf = st => Math.max(1, st.words?.length ?? st.turns?.length ?? 1)
const played = r => !!r && (r.hit || r.miss || 'ms' in r)

/** Сколько шагов текущей стадии уже отыграно (не больше её размера) */
function doneIn(cur, race, m) {
  if (!isCore(cur)) return 0
  let n = 0
  if ((cur.act === 'sprint' || cur.act === 'catch') && cur.sid === cur.act) n = Object.values(race?.[cur.act]?.results ?? {}).filter(played).length
  else if (cur.act === 'phrases') n = (race?.phrases ?? []).length // событие на каждый сыгранный ход «Скажи»
  else if (cur.act === 'boss' && m) n = (cur.words ?? []).filter((_, i) => m.won?.[i + (cur.offset ?? 0)] || m.dug?.[i + (cur.offset ?? 0)]).length
  return Math.min(unitsOf(cur), n)
}

export function leaveShare(stages, cur, race, m = null) {
  const core = (stages ?? []).filter(isCore)
  const total = core.reduce((a, st) => a + unitsOf(st), 0)
  if (!total || !cur) return 0
  const before = core.filter(st => st.idx < cur.idx).reduce((a, st) => a + unitsOf(st), 0)
  return Math.min(1, (before + doneIn(cur, race, m)) / total)
}

function trimQueue(q) {
  if (!q || !Array.isArray(q.words)) return q
  const keep = q.words.map((_, i) => i).filter(i => played(q.results?.[i]))
  if (keep.length === q.words.length) return q
  return { ...q, words: keep.map(i => q.words[i]), traps: keep.map(i => !!q.traps?.[i]), results: Object.fromEntries(keep.map((i, n) => [n, q.results[i]])) }
}

export function playedOnly(race) {
  if (!race) return race
  const one = q => (q ? { ...trimQueue(q), r2: q.r2 ? trimQueue(q.r2) : q.r2 } : q)
  return { ...race, sprint: one(race.sprint), catch: one(race.catch) }
}

export function examPlayed(m, stages) {
  if (!(m?.total > 0)) return {}
  const out = {}
  for (const st of (stages ?? []).filter(x => x.sid === 'boss' || x.sid === 'boss2')) {
    (st.words ?? []).forEach((w, i) => {
      const gi = i + (st.offset ?? 0), k = wordKey(w?.text)
      if (!k || gi >= m.total || !(m.won?.[gi] || m.dug?.[gi])) return
      const ok = !!m.won?.[gi], zone = ok ? m.zones?.[gi] ?? 'fast' : null
      out[k] = { word: k, outcome: examOutcome({ ok, zone }), exam: true, zone }
    })
  }
  return out
}

const OUTCOMES = ['good', 'hard', 'again']

export function resumeFields(raw) {
  const r = raw?.resume
  if (!r || typeof r !== 'object') return {}
  const sent = Object.fromEntries(Object.entries(r.sent && typeof r.sent === 'object' ? r.sent : {}).filter(([k, v]) => k && OUTCOMES.includes(v)).slice(0, 60))
  return { resume: { sent }, ...(typeof raw.startAt === 'string' && raw.startAt ? { startAt: raw.startAt.slice(0, 40), startLabel: 'продолжение игры' } : {}) }
}

const subs = new Set()
export function onRaceLeave(fn) { subs.add(fn); return () => subs.delete(fn) }
export function emitRaceLeave(info) { for (const fn of [...subs]) { try { fn(info) } catch { /* слушатель не должен ломать выход из игры */ } } }
