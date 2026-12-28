// Режим «⇄» вкладки «Финал»: JSON диалога целиком (он — единственный источник) и действия с ним: образец, импорт файла, экспорт (с вшитой озвучкой).
export default function FinalJson({ json, onJson, onSample, onFile, onExport, canExport }) {
  return (
    <>
      <div className="ftIo">
        <button type="button" className="ftBtn" onClick={onSample}>Образец «Микафе»</button>
        <label className="ftBtn">Импорт .json…<input type="file" accept=".json,application/json" onChange={onFile} hidden /></label>
        <button type="button" className="ftBtn" disabled={!canExport} onClick={onExport}>Экспорт .json</button>
      </div>
      <textarea className="ftJson" value={json} onChange={e => onJson(e.target.value)} spellCheck={false} placeholder="Вставьте JSON диалога (format: «pit-dialog») или обёртку с полем pitDialog / dialog" aria-label="JSON диалога" />
    </>
  )
}
