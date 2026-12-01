import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import DialogScreen from '../../dialog/ui/DialogScreen.jsx'
import { MIKAFE } from '../../dialog/engine/mikafeSample.js'
import { validateDialog } from '../../dialog/engine/dialogModel.js'
import { unlockSceneAudio } from '../../scene/v2/sceneAudioUnlock.js'
import { confirmMicBeforeStart } from '../../../shared/lib/micAccess.js'
import { closeGameMic } from '../../../shared/lib/gameMic.js'

// Админ → «Голос» → «Финал-диалог (Микафе)»: пройти пример диалога (engine/mikafeSample.js) на весь экран без урока и модуля. Тап по кнопке — жест:
// разблокирует звук сцен и (на iPhone) один раз спрашивает микрофон, как «Начать урок». Внизу — результат: огоньки, самостоятельность целевых ходов,
// замечание Пита и весь разговор с русским переводом реплик Мии (ru из JSON), чтобы видеть ветки без озвучки. Билет и XP здесь не выдаются.
const WHO = { npc: 'Мия', coach: 'Пит', you: 'Ты' }

export default function DialogTestBlock() {
  const [open, setOpen] = useState(false)
  const [runs, setRuns] = useState(0)
  const [result, setResult] = useState(null)
  const problems = useMemo(() => validateDialog(MIKAFE), [])
  const errors = problems.filter(p => p.level === 'error').length

  function start() {
    unlockSceneAudio()
    const go = () => { setResult(null); setRuns(n => n + 1); setOpen(true) }
    Promise.resolve(confirmMicBeforeStart()).then(go, go)
  }
  function close() { setOpen(false); try { closeGameMic?.() } catch { /* микрофон уже закрыт */ } }

  return (
    <section className="aspBlock" data-testid="dialog-test">
      <h3 className="aspH">Финал-диалог (Микафе) — тест</h3>
      <p className="aspHint">Мия за стойкой ведёт диалог по JSON-сценарию, Пит подсказывает «на созвоне». Тап по кружку — говоришь, остановка сама; можно ввести ответ текстом.
        Линтер сценария: {errors ? <span className="aspErr">ошибок {errors}</span> : <span className="aspOk">ошибок нет</span>}, предупреждений {problems.length - errors}.</p>
      <div className="aspRow"><button type="button" className="aspSay" onClick={start} data-testid="dialog-test-start">{runs ? 'Ещё раз' : 'Играть «Микафе»'}</button></div>
      {open && createPortal(
        <div className="dlgOverlay"><DialogScreen key={runs} dialog={MIKAFE} seed={runs} allowTyping withLog onDone={(summary, log) => setResult({ summary, log })} onClose={close} /></div>,
        document.body,
      )}
      {result && (
        <div data-testid="dialog-test-result">
          <p className="aspHint">
            Огоньков потрачено: {result.summary.lights.used} из 3 ({result.summary.lights.ticketOk ? 'билет' : 'без билета'}{result.summary.lights.clean ? ', «Чистый финал»' : ''}).
            Целевые ходы: {result.summary.targetHits.map(h => `${h.role} (помощь ${h.help})`).join(', ') || 'нет'}. Замечание Пита: {result.summary.note ? JSON.stringify(result.summary.note) : 'нет'}.
          </p>
          <ul className="aspHint">
            {result.log.map((l, i) => <li key={i}>{WHO[l.who]}{l.kind && l.who !== 'npc' ? ` [${l.kind}]` : ''}: {l.text}{l.ru ? ` — ${l.ru}` : ''}</li>)}
          </ul>
        </div>
      )}
    </section>
  )
}
