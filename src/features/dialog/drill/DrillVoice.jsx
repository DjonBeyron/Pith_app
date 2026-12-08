import { useState } from 'react'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'
import { MAX_LINE_CHARS } from '../../player/modules/rotate-phone/wordLaneCatLines.js'
import useDrillVoice from './useDrillVoice.js'
import { playUrl } from './drillPlay.js'

// Редактор финала → озвучка → «Репетиция заказа» (владелец 2026-12-08): единый вид со списком реплик сцены — блоки, в каждом строки «▶ послушать · текст · ⟳ переозвучить»
// (у реплик Пита ещё ✎ — поправить текст). Кнопки трёх уровней: вся репетиция (недостающее / заново), блок (недостающее / заново), одна запись. Ход озвучки — полосой сверху.
// state — готовое состояние useDrillVoice (редактор финала считает по нему «не озвучено» в шапке); без него блок заводит своё.
export function DrillVoiceView({ state: s }) {
  const [edit, setEdit] = useState(null) // { id, text } — открытая правка текста реплики
  if (!s.on) return <div className="dvrBox" data-testid="drill-voice"><h4 className="aspH">Репетиция заказа</h4><p className="aspHint">В этом диалоге репетиции нет. Добавьте её: «Разбор» → блок «Репетиция заказа» → «Добавить репетицию из образца».</p></div>
  const again = (list, what) => { if (window.confirm(`Переозвучить заново ${what} (${list.length})? Прежние записи заменятся.`)) s.run(list) }
  const lock = !!s.busy
  return (
    <div className="dvrBox" data-testid="drill-voice">
      <h4 className="aspH">Репетиция заказа — что говорит Пит в игре</h4>
      <p className="aspHint">Записей: {s.items.length}, озвучено: {s.items.length - s.missing.length}. Озвучка разминки записывается сразу и не зависит от обычной «Встряхнём память».</p>
      <div className="aspRow">
        <button type="button" className={s.missing.length ? 'aspSay' : 'aspChip'} disabled={lock || !s.missing.length} onClick={() => s.run(s.missing)} data-testid="drill-voice-btn">{lock ? 'Озвучиваю…' : `🎙 Озвучить недостающее (${s.missing.length})`}</button>
        <button type="button" className="aspChip" disabled={lock} onClick={() => again(s.items, 'всю репетицию')} data-testid="drill-voice-again">⟳ Переозвучить всю репетицию ({s.items.length})</button>
      </div>
      {s.busy && <ProgressLine done={s.busy.done} total={s.busy.total} text={s.busy.text} unit="записей" />}
      {!s.busy && s.note && <p className="aspHint aspOk" role="status" data-testid="drill-voice-note">{s.note}</p>}
      {s.errs.length > 0 && <ul className="aspHint" role="alert">{s.errs.map(e => <li key={e} className="aspErr">{e}</li>)}</ul>}
      {s.blocks.map(b => {
        const miss = b.items.filter(i => !i.url)
        return (
          <details key={b.id} className="dvrBlock" open={miss.length > 0} data-testid={`drill-block-${b.id}`}>
            <summary>{miss.length ? '⚠' : '✓'} {b.title}: {b.items.length - miss.length} из {b.items.length}</summary>
            <div className="aspRow">
              <button type="button" className="aspChip" disabled={lock || !miss.length} onClick={() => s.run(miss)}>🎙 Недостающее в блоке ({miss.length})</button>
              <button type="button" className="aspChip" disabled={lock} onClick={() => again(b.items, `блок «${b.title}»`)}>⟳ Переозвучить блок ({b.items.length})</button>
            </div>
            <div className="dvl">
              {b.items.map(it => {
                const src = it.url || it.alt, open = edit?.id === it.id
                return (
                  <div key={it.id} className="dvlRow" data-testid={`drill-voice-row-${it.id}`}>
                    <div className="dvlHead">
                      <button type="button" className="dvlBtn" disabled={!src} onClick={() => playUrl(src)} title={src ? 'Послушать запись' : 'Ещё не озвучено'} aria-label={`Послушать: ${it.text}`}>▶</button>
                      <span className="dvlText">{it.text}{it.note && <small>{it.note}</small>}{!it.url && <small className="aspBad">{it.alt ? 'своей записи нет — пока звучит запись из игры' : 'нет озвучки'}</small>}</span>
                      {it.line && <button type="button" className="dvlBtn" disabled={lock} onClick={() => setEdit(open ? null : { id: it.id, text: it.text })} title="Поправить текст реплики" aria-label="Поправить текст">✎</button>}
                      <button type="button" className="dvlBtn" disabled={lock} onClick={() => s.run([it])} title={it.url ? 'Переозвучить (заменить запись)' : 'Озвучить'} aria-label={`Переозвучить: ${it.text}`}>{s.busy?.id === it.id ? '…' : '⟳'}</button>
                    </div>
                    {open && (
                      <div className="aspRow">
                        <input className="aspInput dvlInput" maxLength={MAX_LINE_CHARS} value={edit.text} onChange={e => setEdit({ id: it.id, text: e.target.value })} aria-label="Текст реплики" />
                        <button type="button" className="aspChip" disabled={lock || !edit.text.trim() || edit.text.trim() === it.text} onClick={async () => { await s.saveText(it.id, edit.text); setEdit(null) }}>Сохранить текст</button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </details>
        )
      })}
    </div>
  )
}

export default function DrillVoice({ dialog, deps }) {
  return <DrillVoiceView state={useDrillVoice(dialog, deps)} />
}
