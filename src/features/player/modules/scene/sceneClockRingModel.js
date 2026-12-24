// Модель кольца «по часам звука» (useSceneClockRing.js) — чистая, без DOM: время приходит аргументом.
// Шкала прохода в миллисекундах: реплика i занимает [starts[i], starts[i] + plan[i]], между репликами — стык jointMs (на iPhone следующий файл
// стартует 0,3–0,5 с: журнал v3.3.580). Положение звука a = starts[i] + plan[i] × доля файла; кольцо v идёт СВОИМ ходом по часам страницы
// и только подстраивает скорость под звук — поэтому не стоит ни на стыке, ни пока главный поток занят (ход рисует композитор, см. хук):
//  · звук идёт: кольцо в пределах TOL_MS от звука — скорость 1; убежало вперёд — SLOW, отстало — FAST (не больше ±18 %), пока разрыв не сойдёт;
//  · звука нет (стык, файл ещё не зазвучал, буферизация): накат с прежней скоростью, но не дальше COAST_MS от последнего положения звука,
//    затем ползок CRAWL до CRAWL_MS и только потом стоп;
//  · до первого звука прохода кольцо стоит в нуле; назад не идёт (кроме нового прохода / повтора реплики — rebase).
// plan(now, obs) отдаёт отрезки хода вперёд на горизонт HORIZON_MS: [{ to: доля 0…1, ms }] от from — их играет линейная анимация;
// следующий вызов начинает с того места, куда кольцо по этому плану уже дошло (value(now)).
export const JOINT_MS = 400 // закладка на стык в длине прохода (журнал: 340–530 мс)
export const COAST_MS = 600 // накат без звука: покрывает самый длинный стык из журнала
export const CRAWL_MS = 900
export const CRAWL = 0.2
export const SLOW = 0.82
export const FAST = 1.18
export const TOL_MS = 40
export const HORIZON_MS = 900

const clamp01 = v => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0))

export function createClockRing(plan, { jointMs = JOINT_MS } = {}) {
  const starts = []
  let total = 0
  plan.forEach((d, i) => { starts.push(total); total += d + (i < plan.length - 1 ? jointMs : 0) })
  let t0 = 0, v0 = 0, segs = [] // текущий план хода: от v0 в момент t0, отрезки [{ to (мс шкалы), ms }]
  let heard = false, aLast = 0, liveIndex = 0, liveFrac = 0 // aLast — последнее известное положение звука; liveIndex / liveFrac — на какой реплике и где он был

  function value(now) {
    let t = Math.max(0, now - t0), v = v0
    for (const s of segs) {
      if (t >= s.ms) { t -= s.ms; v = s.to; continue }
      return v + (s.to - v) * (t / s.ms)
    }
    return v
  }
  const hold = (now, v) => { t0 = now; v0 = v; segs = [] }
  const share = v => (total > 0 ? Math.min(1, Math.max(0, v / total)) : 0)

  return {
    total, starts,
    p: now => share(value(now)),
    reset(now = 0) { heard = false; aLast = 0; liveIndex = 0; liveFrac = 0; hold(now, 0) },
    /** Реплика index пошла заново (повтор, продолжение после паузы): кольцо не впереди её начала */
    rebase(index, now) { const s = starts[index] ?? 0; hold(now, Math.min(value(now), s)); aLast = Math.min(aLast, s); liveIndex = index; liveFrac = 0; if (s === 0) heard = false },
    stop(now) { hold(now, value(now)) },
    /** obs: { index, live — часы звука идут, frac — доля файла 0…1, rate — скорость воспроизведения }. → { from, steps: [{ to, ms }] } в долях кольца */
    plan(now, { index = 0, live = false, frac = 0, rate = 1 } = {}) {
      const v = value(now)
      const r = rate > 0 ? rate : 1
      const s = starts[index] ?? total, d = plan[index] ?? 0
      const list = []
      const go = (from, to, k) => { if (to > from + 0.01 && k > 0) { list.push({ to, ms: Math.max(1, (to - from) / (k * r)) }); return to } return from }
      if (live) {
        heard = true
        const a = s + d * clamp01(frac)
        aLast = a; liveIndex = index; liveFrac = clamp01(frac)
        const gap = v - a
        const k = gap > TOL_MS ? SLOW : gap < -TOL_MS ? FAST : 1
        const end = Math.min(total, s + d + COAST_MS) // файл кончится — тот же план и есть накат через стык
        go(v, Math.min(v + k * r * HORIZON_MS, end), k)
      } else if (heard) {
        // Файл сменился (номер реплики вырос или часы элемента вернулись к нулю): прошлая реплика доиграла до конца — звук стоит в её конце, а не там, где его застал последний опрос
        if (index > liveIndex || clamp01(frac) + 0.5 < liveFrac) aLast = Math.max(aLast, (starts[liveIndex] ?? 0) + (plan[liveIndex] ?? 0))
        const mid = go(v, Math.min(total, Math.max(v, aLast + COAST_MS)), 1)
        go(mid, Math.min(total, Math.max(mid, aLast + CRAWL_MS)), CRAWL)
      }
      t0 = now; v0 = v; segs = list
      return { from: share(v), steps: list.map(x => ({ to: share(x.to), ms: Math.round(x.ms) })) }
    },
  }
}
