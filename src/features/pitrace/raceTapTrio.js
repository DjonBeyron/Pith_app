// Режим «Тапаю» в игре «Встряхнём память»: ТРИ пилюли вместо одной (CONCEPT_RACE.md, «Режим тапа»). Голосовой режим не меняется — одна пилюля на слово. Когда в попапе выбрано «Тапаю» (pithy_wl_tap_v1), в проходах A и B слово
// круга едет тремя пилюлями почти на одном уровне, по одной на дорожку: одна ВЕРНАЯ и две ЧУЖИЕ. Правило: «Говорю» — пилюля = язык Пита; «Тапаю» — пилюли = ПРОТИВОПОЛОЖНЫЙ язык (это варианты ответа, ученик выбирает тапом):
// в проходе A Пит говорит русский перевод — на всех трёх пилюлях английские слова (верная — слово, чей перевод назвал Пит; чужие — английские слова других слов круга и добора);
// в проходе B Пит говорит английское слово — на всех трёх русские переводы (верная — перевод этого слова, чужие — переводы других слов круга и добора).
// Тап по верной дорожке — зачёт (взлёт, как после голоса), по чужой — ошибка (дрожь пилюли, miss), пропуск всех — «не успел» (fail). Скорость пилюль и +5 % те же: чужие едут с той же скоростью, что верная.
// Чистый модуль без React и DOM (проверяется в консоли, raceTapTrio.test.js): из ступени очереди (raceStageKit.queueStep) делает ступень для движка (верная пилюля всегда обычная: ловушка «Слушай и лови» в тапе не нужна — выбор и есть задание)
// и для каждого повтора — список чужих пилюль { lane, cap, dy }. Движок пилюль (useWordLanePills.js) выкатывает чужие рядом с верной; сдвиг dy — доля высоты экрана (по семени, ±TRIO_SHIFT %), поэтому три пилюли не стоят ровной линейкой.
// Случайность — только rngFor (по семени плана), поэтому одна сессия воспроизводима.
import { rngFor, rngShuffle } from '../rehearsal/rehearsalSeed.js'
import { PASS_CAP } from './intro/introPass.js'

export const TRIO_SHIFT = 8     // чужие пилюли сдвинуты по высоте относительно верной не больше чем на 8 % экрана (по семени)
export const TRIO_ACTS = ['sprint', 'catch'] // акты-очереди, где в режиме тапа три пилюли

/** Из какого поля слова берётся надпись пилюли в тапе — язык, ПРОТИВОПОЛОЖНЫЙ речи Пита: проход A (Пит говорит перевод) — text (английское слово), проход B (Пит говорит английское слово) — translation */
export const capKey = stage => (stage?.act === 'catch' ? 'translation' : 'text')

const lc = t => String(t ?? '').trim().toLowerCase() // перевод кириллицей: normText его стирает, сравниваем как есть
const ACT_OK = stage => stage?.type === 'student' && TRIO_ACTS.includes(stage.act) && !!stage.words?.length

/** Запас надписей для чужих пилюль: поле key (text / translation) слов плана и добора (plan.words, plan.extraWords) без повторов — запас на круги из двух-трёх слов */
export function transPool(plan, key = 'translation') {
  const seen = new Set()
  return [...(plan?.words ?? []), ...(plan?.extraWords ?? [])].map(w => w[key]).filter(t => { const k = lc(t); if (!k || seen.has(k)) return false; seen.add(k); return true })
}

/** Нужна ли стадии тройка пилюль: режим тапа включён (или проход B без русской модели, step.tapOnly) и это ступень прохода A / B */
export const trioFor = ({ tap, stage }) => (!!tap || !!stage?.step?.tapOnly) && ACT_OK(stage)

/** Что нужно тройке пилюль от хода игры: семя, слова стадии, поле надписи (язык ответа, противоположный речи Пита) и запас чужих надписей */
export const trioCtx = (plan, stage) => ({ seed: plan.seed, words: stage.words, key: capKey(stage), pool: transPool(plan, capKey(stage)), ...(stage.step?.pass ? { pass: PASS_CAP } : {}) }) // pass — игра-знакомство: один из трёх вариантов — «не знаю» (intro/introPass.js)

/**
 * Чужие пилюли одного повтора: две штуки на двух других дорожках, каждая — { lane, cap (чужая надпись того же языка, что верная — язык ответа), dy (% высоты экрана, ±TRIO_SHIFT) }.
 * words — слова круга, i — номер повтора (= номер слова), lane — дорожка верной пилюли, pool — запас надписей, key — поле надписи (text в проходе A, translation в проходе B).
 */
export function decoysOf({ seed, sid, words, i, lane, pool = [], key = 'translation', pass = null }) {
  const rng = rngFor(seed, `race-trio-${sid}-${i}`)
  const right = lc(words[i]?.[key])
  const seen = new Set([right])
  const others = [...words.map(w => w[key]), ...pool].filter(t => { const k = lc(t); if (!k || seen.has(k)) return false; seen.add(k); return true })
  const caps = rngShuffle(rng, others).slice(0, 2)
  const lanes = [0, 1, 2].filter(l => l !== lane)
  const out = lanes.map((l, j) => ({ lane: l, cap: caps[j] ?? '…', dy: +((rng() * 2 - 1) * TRIO_SHIFT).toFixed(2) }))
  if (pass) Object.assign(out[1], { cap: pass, pass: true }) // знакомство: вторая чужая пилюля — вариант «не знаю» (тап по ней — не ошибка, слово просто уходит)
  return out
}

/**
 * Ступень для движка в режиме тапа: у каждого повтора верная пилюля с обычной надписью (cap = поле ctx.key слова: английское слово в проходе A, перевод в проходе B; trap = false), плюс чужие пилюли. → { step, decoys: i => [{ lane, cap, dy }] } или null, если слов нет.
 * ctx = { seed, words (слова стадии), key, pool (transPool) } — см. trioCtx; step — ступень очереди (step.id, step.reps[i].lane).
 */
export function trioStep(step, ctx) {
  if (!step?.reps?.length || !ctx?.words?.length) return null
  const reps = step.reps.map((r, i) => ({ ...r, cap: ctx.words[i]?.[ctx.key ?? 'translation'] ?? r.cap, trap: false }))
  const decoys = reps.map((r, i) => decoysOf({ seed: ctx.seed, sid: step.id, words: ctx.words, i, lane: r.lane ?? 0, pool: ctx.pool, key: ctx.key, pass: ctx.pass ?? null }))
  return { step: { ...step, reps }, decoys: i => decoys[i] ?? [] }
}

/** На сколько мс чужая пилюля впереди верной: сдвиг dy % высоты при скорости speed (множитель к pxSpeed — % высоты в секунду); отрицательное — чужая позади, выкатится позже */
export const shiftMs = (dy, speed, pxSpeed) => (dy / (pxSpeed * (speed > 0 ? speed : 1))) * 1000
