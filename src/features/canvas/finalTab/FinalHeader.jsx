import BackButton from '../../../shared/ui/BackButton.jsx'
import SendLogButton from '../../../shared/ui/SendLogButton.jsx'

// Шапка вкладки «Финал» — тот же вид и те же значки, что у шапки классического урока (CanvasHeaderActions.jsx; владелец 2026-12-03: «позаимствовать окно кнопок
// классического урока»): 💾 с мигающей точкой (записать в финал), ▶ (сыграть финал), ⇄ (JSON: импорт, экспорт, образец), «Разбор», «Репетиция» (мини-редактор репетиции), 🗑 (убрать из финала), ⚡ (озвучка),
// значок проверки, 📤 (замечание), дальше вкладки «Граф» (назад к уроку), «Финал» (холст, подсвечена), «Правила». Здесь только разметка — действия приходят готовыми.
export default function FinalHeader({ mods, modId, onModule, tab, setTab, dialog, canSave, dirty, saving, onSave, onRemove, onPlay, onClose, check, unvoiced = 0, sendNote, onNote }) {
  const on = k => (tab === k ? ' canvasPageFilterOn' : '')
  return (
    <div className="canvasPageHeader">
      <BackButton onClick={onClose} label="Назад к уроку" />
      <select className="canvasPageTitle ftSel" value={modId} onChange={e => onModule(e.target.value)} aria-label="Модуль">
        <option value="">— финал какого модуля —</option>
        {mods.map(m => <option key={m.id} value={m.id}>{m.title || m.id}</option>)}
      </select>
      <div className="canvasPageActions">
        <button type="button" className="canvasPageSave" title={!canSave ? 'Записать в финал: выберите модуль и диалог без ошибок' : dirty ? 'Есть изменения, которых нет в финале модуля — записать' : 'Записать диалог в финал модуля'} onClick={onSave} disabled={!canSave || saving} data-testid="final-save">
          {saving ? '…' : '💾'}{dirty && !saving && <span className="canvasPageSaveDot" />}
        </button>
        <button type="button" className="canvasPagePlay" title="Сыграть финал, как его увидит игрок" onClick={onPlay} disabled={!dialog} data-testid="final-play">▶</button>
        <button type="button" className={`canvasPageShare${on('json')}`} title="JSON диалога: импорт, экспорт, образец «Микафе»" onClick={() => setTab('json')}>⇄</button>
        <button type="button" className={`canvasPageShare canvasPageReview${on('review')}`} title="Разбор: все реплики сцены и Пита, ветки, замечания проверки" onClick={() => setTab('review')}>Разбор</button>
        <button type="button" className={`canvasPageShare canvasPageReview${on('lesson')}`} title="Репетиция с Питом перед сценой: шаги, фразы, пилюли" onClick={() => setTab('lesson')} data-testid="final-lesson-tab">Репетиция</button>
        <button type="button" className="canvasPageShare canvasPageClear" title="Убрать диалог из финала: финал снова обычный чат-урок" onClick={onRemove} disabled={!modId}>🗑</button>
        <button type="button" className={`canvasPageBatchGen${on('voice')}`} title={unvoiced ? `Не озвучено реплик: ${unvoiced} — в сцене они прозвучат без голоса. Открыть озвучку` : 'Озвучка реплик Мии и Пита: всё озвучено'} onClick={() => setTab('voice')}>⚡{unvoiced > 0 && <b className="ftBadge">{unvoiced}</b>}</button>
        {check && <button type="button" className={`ftCheck${check.tone ? ` is-${check.tone}` : ''}`} onClick={() => setTab('review')} title="Проверка диалога — подробности в «Разборе»">{check.text}</button>}
        <SendLogButton className="canvasPageShare" label="📤" title="Замечание о финале — уйдёт в GitHub вместе с диалогом" prefill={`[финал${dialog?.id ? ` ${dialog.id}` : ''}]`} send={sendNote} onResult={onNote} data-testid="final-send-note" />
        <button type="button" className="pageTabBtn" onClick={onClose}>Граф</button>
        <button type="button" className={`pageTabBtn${tab === 'canvas' ? ' pageTabBtnActive' : ''}`} onClick={() => setTab('canvas')}>Финал</button>
        <button type="button" className={`pageTabBtn${tab === 'rules' ? ' pageTabBtnActive' : ''}`} onClick={() => setTab('rules')}>Правила</button>
      </div>
    </div>
  )
}
