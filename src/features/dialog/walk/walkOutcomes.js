// Всё, что строится ПОСЛЕ сцены, для каждого различимого конца: прохождение повторяется настоящим редьюсером экрана (ui/dialogRun.js — он пишет журнал разговора),
// дальше статистика, итог, сообщения чата Пита и реплики озвучки — как в PitDialogFinal. Ни одна строка не пустая и не с «undefined», «NaN», «{…}».
import { initialRun, runPhase, advance, onHeard, onIdle, onRepeat, onHelp } from '../ui/dialogRun.js'
import { summarize } from '../engine/dialogDirector.js'
import { buildStats } from '../ui/dialogStats.js'
import { outroMessages } from '../ui/dialogChatText.js'
import { collectVoiceLines, voiceKey, spokenText } from '../dialogVoice.js'
import { circleText } from '../circleText.js'
import { hintsOf } from '../ui/useDialogEnd.js'
import { pizzaReady } from '../ui/pizzaReady.js'
import { pickupOf } from '../data/dialogNames.js'

const REWARDS = [null, { guest: false, awarded: 20, ticket: { ok: true, tickets: 1, clean: true } }, { guest: true, awarded: 0, ticket: null }, { guest: false, awarded: 0, ticket: null, failed: true }]
const BROKEN = /undefined|NaN|\bnull\b|\[object|\{|\}/
const drain = r => { let x = r; while (runPhase(x) === 'speaking') x = advance(x, x.idx); return x }
const strings = (v, at, out) => {
  if (typeof v === 'string') out.push([at, v])
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strings(x, `${at}.${k}`, out)
  return out
}

export function replay(dialog, actions) {
  let r = drain(initialRun(dialog, {}))
  for (const a of actions) r = drain(a.kind === 'idle' ? onIdle(r, dialog) : a.kind === 'repeat' ? onRepeat(r, dialog) : a.kind === 'help' ? onHelp(r, dialog) : onHeard(r, dialog, a.text))
  return r
}

export function checkOutcomes(dialog, run, bad) {
  const voiced = new Set(collectVoiceLines(dialog).map(l => l.key))
  const seen = new Set()
  for (const node of run.nodes) {
    if (!node.state.done) continue
    const s = node.state
    const key = JSON.stringify([(s.got ?? []).slice().sort(), (s.chosen ?? []).slice().sort(), s.sampled?.length > 1, s.assisted.length, s.targetHits.map(h => `${h.role}${h.help > 0}`)])
    if (seen.has(key)) continue
    seen.add(key)
    const path = run.path(node), r = replay(dialog, path)
    const fail = (name, detail) => bad.add(name, path, detail)
    if (!r.game.done) { fail('повтор пути экраном не дошёл до конца', r.game.turnId); continue }
    const summary = summarize(r.game, dialog), stats = buildStats(r.log, summary, dialog)
    if (!(Number.isInteger(hintsOf(summary)) && hintsOf(summary) >= 0)) fail('подсказки для сервера', `${hintsOf(summary)}`)
    if ((pickupOf(dialog) === 'none') === pizzaReady(dialog, false, true)) fail('предмет в конце не по scene.pickup', pickupOf(dialog))
    for (const reward of REWARDS) {
      const msgs = outroMessages({ stats, summary, reward, dialog })
      for (const [at, text] of strings(msgs, 'outro', [])) {
        if (/\.(said|saidRu|spoken|heard)\b/.test(at)) continue // слова самого ученика
        if (BROKEN.test(text) || (!text.trim() && /\.(text|title|label)$|\.lines\./.test(at) && !/goals|saidRu|gaps|order/.test(at))) fail('битая строка в чате после сцены', `${at}=«${text}»`)
      }
      const closing = msgs.at(-1)
      if (closing?.kind !== 'circle') fail('нет прощального кружка', closing?.kind)
      else if (!voiced.has(voiceKey(spokenText(circleText(closing.lines))))) fail('прощальный кружок не озвучивается', circleText(closing.lines))
    }
  }
  return seen.size
}
