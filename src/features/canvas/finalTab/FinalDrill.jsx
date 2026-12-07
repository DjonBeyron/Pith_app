import { DRILL_TITLE } from '../../dialog/drill/dialogDrill.js'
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
      <p className="drvDrillHint">В чате две карточки: «{DRILL_TITLE}» и «Отправиться в кафе» под замком до конца репетиции. В игре: слова («как сказать …») → фразы по ситуации → те же фразы в ответ на вопрос из кафе. У фразы три поля: ситуация, вопрос, перевод вопроса.</p>
      <label className="fcField"><span>Пит в чате перед игрой</span><textarea rows={2} value={drill.intro ?? ''} placeholder="Необязательно: о разминке говорит кружок Пита" onChange={e => set({ intro: e.target.value })} /></label>
      {items.map((it, i) => (
        <div key={i} className="drvDrillRow">
          <em>{i + 1}</em>
          <input value={it.en ?? ''} placeholder="Large, | please" aria-label="Английский, куски через |" onChange={e => setItem(i, { en: e.target.value })} />
          <input value={it.ru ?? ''} placeholder="большую, пожалуйста" aria-label="Перевод" onChange={e => setItem(i, { ru: e.target.value })} />
          <button type="button" title="Убрать пункт" aria-label="Убрать пункт" onClick={() => set({ items: items.filter((_, k) => k !== i) })}>✕</button>
          {/\s/.test(String(it.en ?? '').replace('|', ' ').trim()) && <div className="drvDrillMore">
            <input value={it.cue ?? ''} placeholder="ситуация: а если ты экономишь" aria-label="Ситуация от Пита (этап фраз)" onChange={e => setItem(i, { cue: e.target.value })} />
            <input value={it.ask ?? ''} placeholder="вопрос: Small or large?" aria-label="Вопрос из кафе (этап вопросов)" onChange={e => setItem(i, { ask: e.target.value })} />
            <input value={it.askRu ?? ''} placeholder="перевод вопроса" aria-label="Перевод вопроса" onChange={e => setItem(i, { askRu: e.target.value })} />
          </div>}
        </div>
      ))}
      <button type="button" className="ftSampleBtn" disabled={items.length >= 14} onClick={() => set({ items: [...items, { en: '', ru: '' }] })}>+ пункт</button>
    </details>
  )
}
