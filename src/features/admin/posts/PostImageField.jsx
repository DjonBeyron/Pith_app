import { useRef, useState } from 'react'
import { POST_TEXTS as T, fill } from '../../posts/postTexts.js'
import { imageProblem, uploadPostImage } from './postImageUpload.js'

// Фото строки / блока / части слайда: миниатюра, «Выбрать фото» (сжатие и загрузка в R2 — postImageUpload.js), «Убрать фото».
// hint — какой размер и пропорции картинки подходят этому шаблону. upload — подмена загрузки в тестах.
export default function PostImageField({ value, onChange, hint, label, disabled = false, upload = uploadPostImage }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function pick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const bad = imageProblem(file)
    if (bad) { setErr(bad === 'type' ? T.imgErrType : T.imgErrBig); return }
    setBusy(true); setErr('')
    try { onChange(await upload(file)) } catch (x) { setErr(fill(T.imgErrLoad, { err: x?.message || 'ошибка сети' })) } finally { setBusy(false) }
  }
  return (
    <div className="pstImg" data-testid="post-img-field">
      {value ? <img className="pstImgThumb" src={value} alt="" loading="lazy" /> : <span className="pstImgThumb pstImgThumb--empty" aria-hidden="true" />}
      <div className="pstImgSide">
        <div className="pstBtns">
          <button type="button" className="pstBtn" disabled={disabled || busy} onClick={() => input.current?.click()} aria-label={`${value ? T.imgReplace : T.imgPick}: ${label}`}>{busy ? T.imgBusy : value ? T.imgReplace : T.imgPick}</button>
          {value && <button type="button" className="pstBtn pstBtn--del" disabled={disabled || busy} onClick={() => onChange('')} aria-label={`${T.imgRemove}: ${label}`}>{T.imgRemove}</button>}
        </div>
        <span className="pstHint">{hint}</span>
        {err && <span className="pstErr" role="alert">{err}</span>}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} data-testid="post-img-input" />
    </div>
  )
}
