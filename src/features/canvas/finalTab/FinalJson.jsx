// Режим «⇄» вкладки «Финал»: JSON диалога целиком (он — единственный источник) и действия с ним: новый пустой финал, копия под новым id, образец, импорт файла, экспорт (с вшитой озвучкой).
export default function FinalJson({ json, onJson, onSample, onNew, onCopy, onFile, onExport, canExport }) {
  return (
    <>
      <div className="ftIo">
        <button type="button" className="ftBtn" onClick={onNew} data-testid="final-new" title="Пустой каркас со своим id: ничего из образца, заглушки нужно заполнить">Новый финал</button>
        <button type="button" className="ftBtn" disabled={!onCopy} onClick={onCopy ?? undefined} data-testid="final-copy" title="Тот же диалог под новым id — основа для финала другого модуля; озвучка остаётся рабочей">Копия как новый</button>
        <button type="button" className="ftBtn" onClick={onSample}>Образец «Микафе»</button>
        <label className="ftBtn">Импорт .json…<input type="file" accept=".json,application/json" onChange={onFile} hidden /></label>
        <button type="button" className="ftBtn" disabled={!canExport} onClick={onExport}>Экспорт .json</button>
      </div>
      <textarea className="ftJson" value={json} onChange={e => onJson(e.target.value)} spellCheck={false} placeholder="Вставьте JSON диалога (format: «pit-dialog») или обёртку с полем pitDialog / dialog" aria-label="JSON диалога" />
    </>
  )
}
