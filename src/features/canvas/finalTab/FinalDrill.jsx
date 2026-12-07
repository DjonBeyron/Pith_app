import { DRILL_TITLE, DRILL_TEXT } from '../../dialog/drill/dialogDrill.js'
import { MIKAFE_PARTS } from '../../dialog/engine/mikafeParts.js'

// «Репетиция заказа» в разборе финала (владелец 2026-12-07: «не вижу обновлённый скрипт урока с игрой Пита»): игра перед кафе была в диалоге (dialog.drill), но редактор её не показывал.
// Здесь видно и правится: реплика Пита в чате перед игрой и пункты по порядку — английский (куски через « | »), прямой перевод, «по переводу» (без диктора, обычно последний пункт).
// Репетиции нет — кнопка добавляет её из образца «Микафе». Слова репетиции озвучиваются отдельно: ⚡ озвучка → «Репетиция заказа».
export default function FinalDrill({ dialog, onChange }) {
  const drill = dialog.drill
  const items = Array.isArray(drill?.items) ? drill.items : []
  const set = patch => onChange({ ...dialog, drill: { ...(drill ?? {}), ...patch } })
  const setItem = (i, patch) => set({ items: items.map((it, k) => (k === i ? { ...it, ...patch } : it)) })
  if (!items.length) return (
    <div className="drvDrill" data-testid="final-drill">
      <p className="drvColTitle">{DRILL_TITLE}: в этом диалоге её нет</p>
      <p className="drvDrillHint">Без репетиции в чате перед сценой одна карточка — «Отправиться в кафе», без замка.</p>
      <button type="button" className="ftSampleBtn" onClick={() => onChange({ ...dialog, drill: MIKAFE_PARTS.drill })} data-testid="final-drill-add">Добавить репетицию из образца</button>
    </div>
  )
  return (
    <details className="drvDrill" open data-testid="final-drill">
      <summary className="drvColTitle">{DRILL_TITLE}: игра перед кафе, пунктов {items.length}</summary>
      <p className="drvDrillHint">В чате две карточки: «{DRILL_TITLE}» и «Отправиться в кафе» под замком до конца репетиции. В игре: перевод на табличке → диктор → ученик.</p>
      <label className="fcField"><span>Пит в чате перед игрой</span><textarea rows={2} value={drill.intro ?? ''} placeholder={DRILL_TEXT.intro} onChange={e => set({ intro: e.target.value })} /></label>
      {items.map((it, i) => (
        <div key={i} className="drvDrillRow">
          <em>{i + 1}</em>
          <input value={it.en ?? ''} placeholder="Large, | please" aria-label="Английский, куски через |" onChange={e => setItem(i, { en: e.target.value })} />
          <input value={it.ru ?? ''} placeholder="большую, пожалуйста" aria-label="Перевод" onChange={e => setItem(i, { ru: e.target.value })} />
          <label title="Без диктора: ученик говорит по переводу"><input type="checkbox" checked={!!it.blind} onChange={e => setItem(i, { blind: e.target.checked })} /> по переводу</label>
          <button type="button" title="Убрать пункт" aria-label="Убрать пункт" onClick={() => set({ items: items.filter((_, k) => k !== i) })}>✕</button>
        </div>
      ))}
      <button type="button" className="ftSampleBtn" disabled={items.length >= 14} onClick={() => set({ items: [...items, { en: '', ru: '' }] })}>+ пункт</button>
    </details>
  )
}
