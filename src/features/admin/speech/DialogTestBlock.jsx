import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import PitDialogFinal from '../../dialog/PitDialogFinal.jsx'
import { MIKAFE_PARTS as MIKAFE } from '../../dialog/engine/mikafeParts.js'
import { validateDialog } from '../../dialog/engine/dialogModel.js'
import { unlockSceneAudio } from '../../scene/v2/sceneAudioUnlock.js'
import { confirmMicForDialog } from '../../../shared/lib/micAccess.js'
import { closeGameMic } from '../../../shared/lib/gameMic.js'
import { loadCurricula } from '../../../shared/lib/curriculaApi.js'
import { savePitDialog, readPitDialog } from '../../dialog/dialogApi.js'
import DialogVoiceBlock from './DialogVoiceBlock.jsx'
import { isSampleCopy } from '../../dialog/data/sampleCopy.js'
import { loadDialogVoice } from '../../dialog/dialogVoiceStore.js'

// Админ → «Голос» → «Финал-диалог»: пройти диалог всей цепочкой (образец «Микафе» — engine/mikafeParts.js; выбран модуль, в финале которого уже лежит диалог, — играется и озвучивается ОН) — чат Пита → кафе → чат с разбором — без урока и модуля. Тап по кнопке — жест:
// разблокирует звук сцен и (на iPhone) один раз спрашивает микрофон, как «Начать урок». Внизу — результат: огоньки, самостоятельность целевых ходов,
// замечание Пита и весь разговор с русским переводом реплик Мии (ru из JSON), чтобы видеть ветки без озвучки. Билет и XP здесь не выдаются.
const WHO = { npc: 'Мия', coach: 'Пит', you: 'Ты' }

export default function DialogTestBlock() {
  const [open, setOpen] = useState(false)
  const [runs, setRuns] = useState(0)
  const [result, setResult] = useState(null)
  const [voice, setVoice] = useState({})      // озвучка из настроек приложения (DialogVoiceBlock): вшивается в диалог для теста и записи в финал
  const [mods, setMods] = useState([])
  const [modId, setModId] = useState('')
  const [saved, setSaved] = useState('')
  const [own, setOwn] = useState(null)        // { of: id урока-финала, dialog } — диалог, который лежит в финале выбранного модуля (нет — играем образец)
  useEffect(() => { loadCurricula().then(rows => setMods(rows.filter(r => (r.lesson_ids ?? []).length > 1))).catch(() => {}) }, [])
  const finalOf = mods.find(m => m.id === modId)?.lesson_ids?.at(-1) ?? null
  useEffect(() => { let live = true; if (finalOf) readPitDialog(finalOf).then(d => live && setOwn({ of: finalOf, dialog: d })).catch(() => {}); return () => { live = false } }, [finalOf, saved])
  const base = (own?.of === finalOf && own.dialog) || MIKAFE
  const name = base.title || base.id || 'диалог'
  useEffect(() => { let live = true; loadDialogVoice(base).then(m => live && setVoice({ ...(base.voice ?? {}), ...m })); return () => { live = false } }, [base])
  const dialog = useMemo(() => ({ ...base, voice }), [base, voice])
  const problems = useMemo(() => validateDialog(base), [base])
  const errors = problems.filter(p => p.level === 'error').length
  async function put(sample) {
    if (!finalOf) return
    const there = own?.of === finalOf ? own.dialog : await readPitDialog(finalOf).catch(() => undefined) // что лежит в финале СЕЙЧАС: чужой финал образцом не затираем
    if (sample && there === undefined) { setSaved('Не получилось проверить, что лежит в финале модуля, — образец не записан'); return }
    if (sample && there && !isSampleCopy(there)) { setSaved(`⚠ В финале этого модуля лежит свой диалог «${there.title || there.id}» — образец поверх него не пишется. Замените его во вкладке «Финал» канваса (⇄), если это и нужно.`); return }
    const dialog = sample ? { ...MIKAFE, voice: await loadDialogVoice(MIKAFE).catch(() => ({})) } : null // в финал пишется образец со своей озвучкой, даже если сейчас играется диалог модуля
    const what = dialog ? 'ЗАПИСАТЬ образец «Микафе» в финал' : 'УБРАТЬ диалог из финала'
    if (!window.confirm(`${what} модуля «${mods.find(m => m.id === modId)?.title}»? Игроки этого модуля увидят ${dialog ? 'диалог вместо чат-финала' : 'обычный чат-финал'}.`)) return
    try { await savePitDialog(finalOf, dialog); setSaved(dialog ? 'Записано: финал модуля теперь диалог' : 'Убрано: финал снова чат-урок') } catch (e) { setSaved(`Не получилось: ${e?.message ?? e}`) }
  }

  function start() {
    unlockSceneAudio()
    const go = () => { setResult(null); setRuns(n => n + 1); setOpen(true) }
    Promise.resolve(confirmMicForDialog()).then(go, go)
  }
  function close() { setOpen(false); try { closeGameMic?.() } catch { /* микрофон уже закрыт */ } }

  return (
    <section className="aspBlock" data-testid="dialog-test">
      <h3 className="aspH">Финал-диалог — тест: {base === MIKAFE ? 'образец «Микафе»' : `финал модуля, «${name}»`}</h3>
      <p className="aspHint">Мия за стойкой ведёт диалог по JSON-сценарию, Пит подсказывает «на созвоне». Тап по кружку — говоришь, остановка сама; можно ввести ответ текстом.
        Линтер сценария: {errors ? <span className="aspErr">ошибок {errors}</span> : <span className="aspOk">ошибок нет</span>}, предупреждений {problems.length - errors}.</p>
      <DialogVoiceBlock dialog={base} voice={voice} onVoice={setVoice} />
      <div className="aspRow"><button type="button" className="aspSay" onClick={start} data-testid="dialog-test-start">{runs ? 'Ещё раз' : `Играть «${name}»`}</button></div>
      {open && createPortal(
        <div className="dlgOverlay"><PitDialogFinal key={runs} dialog={dialog} lessonId={null} finalTicket={null} onDone={(summary, log) => setResult({ summary, log })} onClose={close} onSummaryClose={close} /></div>,
        document.body,
      )}
      <div className="aspRow" data-testid="dialog-attach">
        <select className="aspInput" value={modId} onChange={e => { setModId(e.target.value); setSaved('') }} aria-label="Модуль">
          <option value="">— финал какого модуля —</option>
          {mods.map(m => <option key={m.id} value={m.id}>{m.title || m.id}</option>)}
        </select>
        <button type="button" className="aspChip" disabled={!finalOf || (own?.of === finalOf && !!own.dialog && !isSampleCopy(own.dialog))} title="Только в пустой финал или поверх копии образца: свой финал образцом не затирается" onClick={() => put(true)}>Записать образец «Микафе» в финал</button>
        <button type="button" className="aspChip" disabled={!finalOf} onClick={() => put(false)}>Убрать из финала</button>
      </div>
      {saved && <p className="aspHint" role="status" data-testid="dialog-attach-note">{saved}</p>}
      <p className="aspHint">{finalOf && base !== MIKAFE ? `В финале этого модуля уже лежит диалог «${name}» — тест и озвучка выше идут по нему.` : 'Выберите модуль, в финале которого лежит диалог, — тест и озвучка пойдут по нему; иначе играется образец «Микафе».'}</p>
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
