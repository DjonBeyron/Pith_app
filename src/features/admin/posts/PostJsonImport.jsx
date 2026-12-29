import { useState } from 'react'
import { parsePostJson } from '../../posts/postModel.js'
import { POST_TEXTS as T } from '../../posts/postTexts.js'

// «Загрузить из JSON»: вставить текст или выбрать файл → новый пост-черновик (фото и озвучку добавляют потом в редакторе).
// Формат — тот же, что отдаёт «Скачать JSON» (postModel.postJson): { format: 'pithy-post', title, showTranslation, gameEnabled, slides }.
const ERR = { bad: T.importErrBad, format: T.importErrFormat, empty: T.importErrEmpty }

export default function PostJsonImport({ onCreate, onCancel, busy = false }) {
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const file = async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setErr(''); setText(await f.text()) } }
  function go() {
    const r = parsePostJson(text)
    if (r.error) { setErr(ERR[r.error]); return }
    onCreate(r.post)
  }
  return (
    <section className="pstImport" data-testid="post-import">
      <b>{T.importTitle}</b>
      <p className="pstHint">{T.importHint}</p>
      <label className="pstField"><span className="pstLabel">{T.importPaste}</span>
        <textarea className="pstInput pstArea" rows={6} value={text} onChange={e => { setErr(''); setText(e.target.value) }} spellCheck={false} data-testid="post-import-text" /></label>
      <div className="pstBtns">
        <label className="pstBtn pstBtn--file">{T.importFile}<input type="file" accept="application/json,.json,text/plain" hidden onChange={file} /></label>
        <button type="button" className="primaryBtn" disabled={busy || !text.trim()} onClick={go} data-testid="post-import-go">{T.importGo}</button>
        <button type="button" className="pstBtn" onClick={onCancel}>{T.importCancel}</button>
      </div>
      {err && <p className="aeError" role="alert" data-testid="post-import-err">{err}</p>}
    </section>
  )
}
