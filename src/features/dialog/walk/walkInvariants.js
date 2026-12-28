// Что обязано держаться на каждом шаге обхода сцены (walkScene.test.js). Нарушения копятся по названию с первым путём ответов — отчёт падения показывает, как воспроизвести.
import { turnOf } from '../engine/dialogDirector.js'
import { briefSteps } from '../engine/dialogBrief.js'
import { hintsUsed, starsInfo } from '../engine/dialogStars.js'
import { collectVoiceLines, voiceKey, spokenText } from '../dialogVoice.js'
import { label } from './walkDirector.js'

export function collector() {
  const found = new Map()
  return {
    add(name, path, detail = '') { const key = `${name} ${detail}`; if (!found.has(key)) found.set(key, `${key} ← путь: ${path.map(label).join(' | ')}`) },
    list: () => [...found.values()],
  }
}

const marks = (dialog, s) => briefSteps(dialog, s.got ?? [], s.turnId, s.done) ?? []
const prefix = (was, now) => (was ?? []).every((x, i) => now?.[i] === x)

export function edgeChecks(dialog, base, bad) {
  const voiced = new Set(collectVoiceLines(base).map(l => l.key))
  return (node, a, res, path) => {
    const was = node.state, now = res.state, fail = (name, detail) => bad.add(name, path(), detail)
    if (!turnOf(dialog, now.turnId)) fail('ход не существует', now.turnId)
    for (const l of res.say) {
      if (l.silent || l.who !== 'npc') continue
      if (!spokenText(l.text)) fail('пустая реплика собеседника', `${was.turnId}/${l.kind}`)
      else if (!voiced.has(voiceKey(spokenText(l.text)))) fail('реплика не попадает в список озвучки', `«${l.text}»`)
    }
    // ученик что-то сделал — на экране сцены это видно: реплика собеседника (реплики Пита из режиссёра сцена не показывает), новые пилюли или конец
    const shown = res.say.some(l => l.who === 'npc') || now.done || (!!now.nudged?.[now.turnId] && !was.nudged?.[now.turnId])
    if (a.kind === 'say' && !shown && !(was.nudged?.[was.turnId] && a.text === 'pit help')) fail('на ответ ученика на экране ничего не происходит', `ход ${was.turnId}, «${a.text}»`)
    if (!prefix(was.got, now.got)) fail('принятые ответы переписаны', was.turnId)
    for (const [k, v] of Object.entries(was.counters)) if ((now.counters[k] ?? 0) < v) fail('счётчик уменьшился', k)
    const before = marks(dialog, was), after = marks(dialog, now)
    // ни один шаг не закрывается сам: в принятые ответы попадает только то, что ученик сказал (или подтвердил «yes»), а галочка и крестик появляются только с ними или с приходом на ход (reach)
    const spoken = res.judge?.kind === 'intent' ? res.judge.intent.id : res.judge?.side === 'yes' ? was.confirm?.intent : null
    for (const id of (now.got ?? []).slice((was.got ?? []).length)) if (id !== spoken) fail('ответ засчитан без слов ученика', id)
    const rows = dialog.scene?.brief?.steps ?? []
    before.forEach((m, i) => {
      if (spoken == null && !rows[i].reach && (after[i].done !== m.done || after[i].failed !== m.failed)) fail('шаг просьбы изменился сам', m.ru)
      if (m.done && !after[i].done) fail('галочка просьбы снялась', m.ru)
      if (m.failed && !after[i].failed) fail('крестик просьбы пропал или стал галочкой', m.ru)
    })
    if (was.model?.[was.turnId] && now.turnId !== was.turnId && spoken == null) fail('ход с образцом ушёл без ответа ученика', was.turnId)
    for (const id of Object.keys(now.model ?? {})) if (!now.nudged?.[id]) fail('образец Пита не на экране', id)
    if (now.assisted.length > was.assisted.length && now.assisted.some(x => x.forced && !now.model?.[x.turn] && now.turnId === x.turn)) fail('подсказка снята, а образца не видно', was.turnId)
    if (hintsUsed(now) < hintsUsed(was)) fail('подсказок стало меньше', was.turnId)
    if (now.done) {
      const stars = starsInfo(now, dialog)
      if (!(stars.count >= 0 && stars.count <= 3 && stars.count === stars.list.filter(Boolean).length)) fail('звёзды не сходятся', JSON.stringify(stars))
      if (!stars.list[0]) fail('сцена окончена, а первой звезды нет', '')
      if (stars.hints > 1 && stars.list[2]) fail('третья звезда при лишних подсказках', `${stars.hints}`)
      if (!Number.isInteger(stars.hints) || stars.hints < 0) fail('число подсказок странное', `${stars.hints}`)
    }
  }
}
