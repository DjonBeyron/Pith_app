// Помощь ученику внутри хода (для dialogDirector.js): пилюли после молчания, «Пит, помоги» и образец целиком. Мутируют переданное состояние (копию делает режиссёр).
// Реплики Пита (who: 'coach') сцена не показывает (DialogScreen), поэтому всё, за что снимается звезда, ученик видит пилюлями: state.nudged — пилюли хода на экране,
// state.model — в них образец целиком (dialogNudge.nudgeOptions). Чистые функции, без React.
import { requestHelp, turnTarget, MAX_LEVEL } from './dialogHints.js'
import { nudgeOptions } from './dialogNudge.js'
import { speak, isGoalTurn } from './dialogSpeak.js'

/** Подсказка ступени задана автором как ТЕКСТ (turn.hintKinds[level-1] === 'text'): в мини-чате она только пишется, голосом не звучит */
const silentHint = (turn, level) => (turn.hintKinds?.[level - 1] === 'text' ? { silent: true } : {})

const assist = (s, turn, forced) => {
  const had = s.assisted.find(a => a.turn === turn.id)
  if (!had) s.assisted.push({ turn: turn.id, forced })
  else if (forced) had.forced = true
}

/** Образец целиком — на экран пилюлей; ход с этого места ждёт ответа ученика */
function revealModel(s, turn) {
  ;(s.model ??= {})[turn.id] = true
  ;(s.nudged ??= {})[turn.id] = true
}

/** Ученик молчит (таймер экрана; сказанное — в том числе мимо ответа — подсказок не зовёт, владелец 2026-12-25): над микрофоном появляются варианты ответа (dialogNudge.js, экран читает state.nudged) — бесплатно, огонёк не тратится, Пит не зовётся.
 *  На ходе с целевой фразой вариант — её начало, это первая ступень подсказки: «Пит, помоги» после неё даёт сразу вторую */
export function nudge(s, turn) {
  s.nudged ??= {}
  if (s.done || s.turnId !== turn.id || s.nudged[turn.id] || !nudgeOptions(turn)) return
  s.nudged[turn.id] = true
  if (turnTarget(turn) && isGoalTurn(turn)) s.helpLevel[turn.id] = Math.max(1, s.helpLevel[turn.id] ?? 0)
}

/** Ученик помощи просит словом («Pit help») или кнопкой — одно и то же */
export function help(s, out, turn, dialog) {
  const h = requestHelp(s, turn, s.seed, dialog?.pit?.tease)
  out.push({ who: 'coach', kind: 'tease', ...h.lead })
  if (h.chunk) out.push({ who: 'coach', kind: 'hint', text: h.chunk, level: h.level, ...silentHint(turn, h.level) })
  else speak(s, out, 'npc', 'choices', turn.choices ?? turn.ask, `${turn.id}:choices`) // хода без целевой фразы: помощь — варианты ответа
  if (h.level === MAX_LEVEL) { assist(s, turn, false); if (turnTarget(turn)) revealModel(s, turn) }
  return h
}

/** Неудачи кончились на ходе с фразой: Пит даёт образец — он встаёт пилюлей, Мия повторяет вопрос вариантами и ЖДЁТ. Образец уже на экране — просто переспрашивает */
export function giveModel(s, out, dialog, turn) {
  if (!s.model?.[turn.id]) {
    s.helpLevel[turn.id] = MAX_LEVEL - 1
    const h = requestHelp(s, turn, s.seed, dialog.pit?.tease)
    out.push({ who: 'coach', kind: 'tease', ...h.lead }, { who: 'coach', kind: 'model', text: h.chunk, level: h.level, ...silentHint(turn, h.level) })
    revealModel(s, turn)
    assist(s, turn, true)
  }
  speak(s, out, 'npc', 'choices', turn.choices ?? turn.reprompt ?? turn.ask, `${turn.id}:model`)
}
