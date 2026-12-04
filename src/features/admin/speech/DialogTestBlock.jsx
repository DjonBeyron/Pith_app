import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import PitDialogFinal from '../../dialog/PitDialogFinal.jsx'
import { MIKAFE_PARTS as MIKAFE } from '../../dialog/engine/mikafeParts.js'
import { validateDialog } from '../../dialog/engine/dialogModel.js'
import { unlockSceneAudio } from '../../scene/v2/sceneAudioUnlock.js'
import { confirmMicBeforeStart } from '../../../shared/lib/micAccess.js'
import { closeGameMic } from '../../../shared/lib/gameMic.js'
import { loadCurricula } from '../../../shared/lib/curriculaApi.js'
import { savePitDialog } from '../../dialog/dialogApi.js'
import DialogVoiceBlock from './DialogVoiceBlock.jsx'
import { loadDialogVoice } from '../../dialog/dialogVoiceStore.js'

// Админ → «Голос» → «Финал-диалог (Микафе)»: пройти пример диалога (engine/mikafeSample.js) всей цепочкой — чат Пита → кафе → чат с разбором — без урока и модуля. Тап по кнопке — жест:
// разблокирует звук сцен и (на iPhone) один раз спрашивает микрофон, как «Начать урок». Внизу — результат: огоньки, самостоятельность целевых ходов,
// замечание Пита и весь разговор с русским переводом реплик Мии (ru из JSON), чтобы видеть ветки без озвучки. Билет и XP здесь не выдаются.
const WHO = { npc: 'Мия', coach: 'Пит', you: 'Ты' }

export default function DialogTestBlock() {
  const [open, setOpen] = useState(false)
  const [runs, setRuns] = useState(0)
  const [result, setResult] = useState(null)
  const [voice, setVoice] = useState({})      // озвучка из настроек приложения (DialogVoiceBlock): вшивается в диалог для теста и записи в финал
  useEffect(() => { loadDialogVoice(MIKAFE).then(setVoice) }, [])
  const dialog = useMemo(() => ({ ...MIKAFE, voice }), [voice])
  const problems = useMemo(() => validateDialog(MIKAFE), [])
  const errors = problems.filter(p => p.level === 'error').length
  const [mods, setMods] = useState([])
  const [modId, setModId] = useState('')
  const [saved, setSaved] = useState('')
  useEffect(() => { loadCurricula().then(rows => setMods(rows.filter(r => (r.lesson_ids ?? []).length > 1))).catch(() => {}) }, [])
  const finalOf = mods.find(m => m.id === modId)?.lesson_ids?.at(-1) ?? null
  async function put(dialog) {
    if (!finalOf) return
    const what = dialog ? 'ЗАПИСАТЬ «Микафе» в финал' : 'УБРАТЬ диалог из финала'
    if (!window.confirm(`${what} модуля «${mods.find(m => m.id === modId)?.title}»? Игроки этого модуля увидят ${dialog ? 'диалог вместо чат-финала' : 'обычный чат-финал'}.`)) return
    try { await savePitDialog(finalOf, dialog); setSaved(dialog ? 'Записано: финал модуля теперь диалог' : 'Убрано: финал снова чат-урок') } catch (e) { setSaved(`Не получилось: ${e?.message ?? e}`) }
  }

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
      <DialogVoiceBlock dialog={MIKAFE} voice={voice} onVoice={setVoice} />
      <div className="aspRow"><button type="button" className="aspSay" onClick={start} data-testid="dialog-test-start">{runs ? 'Ещё раз' : 'Играть «Микафе»'}</button></div>
      {open && createPortal(
        <div className="dlgOverlay"><PitDialogFinal key={runs} dialog={dialog} lessonId={null} finalTicket={null} onDone={(summary, log) => setResult({ summary, log })} onClose={close} onSummaryClose={close} /></div>,
        document.body,
      )}
      <div className="aspRow" data-testid="dialog-attach">
        <select className="aspInput" value={modId} onChange={e => { setModId(e.target.value); setSaved('') }} aria-label="Модуль">
          <option value="">— финал какого модуля —</option>
          {mods.map(m => <option key={m.id} value={m.id}>{m.title || m.id}</option>)}
        </select>
        <button type="button" className="aspChip" disabled={!finalOf || errors > 0} onClick={() => put(dialog)}>Записать «Микафе» в финал</button>
        <button type="button" className="aspChip" disabled={!finalOf} onClick={() => put(null)}>Убрать из финала</button>
      </div>
      {saved && <p className="aspHint" role="status" data-testid="dialog-attach-note">{saved}</p>}
      <p className="aspHint">Запись меняет только поле script.pitDialog последнего урока выбранного модуля (ноды чата не трогаются). Делай на тестовом модуле: игроки увидят диалог вместо чат-финала.</p>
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
