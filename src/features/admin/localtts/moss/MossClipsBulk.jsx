import { useState } from 'react'
import { dropClips } from '../../../../shared/lib/localTts/mossControl.js'

// «Дообучение» → «Проверка фраз»: удалить фразы пачкой (владелец 2026-12-15: «дай возможность удалять сразу пачкой, очистить всё») —
// все из одного загруженного файла или все отмеченные «не брать». Звук фраз стирается с диска на ПК; весь набор целиком удаляется кнопкой «Удалить» в списке наборов.
export default function MossClipsBulk({ name, clips, onDone }) {
  const [msg, setMsg] = useState('')
  const files = [...new Set(clips.map(c => c.src || ''))]
  const skipped = clips.filter(c => c.skip).length
  const latin = clips.filter(c => /[A-Za-z]/.test(c.text ?? '')).length // английские слова в русском наборе учат модель акценту
  const drop = async (body, ask) => {
    if (!window.confirm(`${ask} Вернуть будет нельзя.`)) return
    try { const r = await dropClips(name, body); setMsg(`Удалено фраз: ${r.gone}.`); onDone() } catch (e) { setMsg(`Не получилось: ${e.message}`) }
  }
  return (
    <div className="aspRow" data-testid="moss-clips-bulk">
      <span className="aspHint">Удалить пачкой:</span>
      {files.map(f => { const n = clips.filter(c => (c.src || '') === f).length; return (
        <button key={f} type="button" className="aspChip" onClick={() => drop({ src: f }, `Удалить все ${n} фраз из файла «${f || 'без имени'}»?`)}>файл «{f || 'без имени'}» · {n}</button>
      ) })}
      <button type="button" className="aspChip" disabled={!skipped} onClick={() => drop({ skipped: true }, `Удалить ${skipped} фраз, отмеченных «не брать»?`)}>отмеченные «не брать» · {skipped}</button>
      <button type="button" className="aspChip" disabled={!latin} onClick={() => drop({ latin: true }, `Удалить ${latin} фраз, в тексте которых есть английские слова (латинские буквы)?`)} data-testid="moss-clips-latin">с английскими словами · {latin}</button>
      {msg && <span className="aspHint" role="status">{msg}</span>}
    </div>
  )
}
