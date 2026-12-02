// Какой репликой Пит заканчивает игру (итог). Стенд и уроки — прежние race_done_gold / race_done. Игра из «Моей памяти» (plan.starter) — с вариантами (решение владельца 2026-12-02):
//  • был экзамен Мии — race_done_exam_1…2;
//  • экзамена не было и усвоенных слов «пора» не хватает: одного-двух — race_done_near_1…2 («осталось чуть-чуть»), трёх — race_done_far_1…2 («когда слова окрепнут, будет экзамен»).
// Вариант выбирает семя плана (одна игра — одна реплика). Новая реплика ещё не озвучена (нет url в lines) — звучит прежняя озвученная: итог не должен остаться немым.
import { rngFor } from '../rehearsal/rehearsalSeed.js'

const VARIANTS = 2
const NEAR_MAX = 2 // не хватает столько усвоенных слов или меньше — «осталось чуть-чуть»

/** → id реплики. old — прежняя реплика итога (золото / обычная), exam — был ли экзамен Мии, plan — план игры, lines — реплики с озвучкой (id → { url }) */
export function raceDoneLine({ plan, exam = false, lines = null, old = 'race_done' }) {
  if (!plan?.starter) return old
  const kind = exam ? 'exam' : plan.examLeft > NEAR_MAX ? 'far' : plan.examLeft > 0 ? 'near' : null
  if (!kind) return old // слова для экзамена есть, но его не было (режим «Пальцами»): про экзамен не говорим
  const id = `race_done_${kind}_${1 + Math.floor(rngFor(plan.seed, 'race-done')() * VARIANTS)}`
  return lines && !lines[id]?.url ? old : id
}
