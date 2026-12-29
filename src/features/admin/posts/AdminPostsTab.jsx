import { useState } from 'react'
import PostEditor from './PostEditor.jsx'
import PostJsonImport from './PostJsonImport.jsx'
import { usePostsAdmin } from './usePostsAdmin.js'
import { usePostVoice } from './usePostVoice.js'
import { POST_EXAMPLES } from './postExamples.js'
import { statusOf } from '../../posts/postModel.js'
import { MAX_EVERY } from '../../posts/postFeedMix.js'
import { POST_TEXTS as T, STATUS_TEXT, STATUS_HINT, fill } from '../../posts/postTexts.js'
import '../../../styles/posts-admin.css'

// Админ → «Посты»: конструктор постов ленты. Список постов со статусом (черновик → превью → опубликован), порядок в ленте,
// создание (с нуля, из примера, из JSON), копия, удаление; тап «Открыть» — редактор поста (PostEditor). Сверху — настройка
// «пост после каждых N роликов». Логика и сеть — usePostsAdmin; deps — подмена сети, озвучки и загрузки фото в тестах.
const EXAMPLE_TEXT = { pairs: T.examplePairs, photo: T.examplePhoto, formula: T.exampleFormula }

export default function AdminPostsTab({ deps = {} }) {
  const admin = usePostsAdmin(deps)
  const voice = usePostVoice(deps.generate ? { generate: deps.generate } : undefined)
  const [openId, setOpenId] = useState(null)
  const [menu, setMenu] = useState(null) // null | 'examples' | 'import'
  const [every, setEvery] = useState(null) // правка числа до сохранения
  const open = admin.posts.find(p => p.id === openId)
  const create = async from => { const p = await admin.create(from); if (p?.id) { setMenu(null); setOpenId(p.id) } }

  if (open) return <div className="pstWrap"><PostEditor key={open.id} saved={open} admin={admin} voice={voice} onBack={() => { admin.setMsg(null); setOpenId(null) }} upload={deps.upload} ask={deps.ask} /></div>
  return (
    <div className="pstWrap" data-testid="posts-tab">
      <div className="aeHead"><span className="aeTitle">{T.adminTitle}</span><button className="aeRefresh" onClick={admin.reload} disabled={admin.busy || admin.loading}>{T.adminRefresh}</button></div>
      <p className="aeHint">{T.adminHint}</p>
      {admin.loading && <p className="aeHint">{T.adminLoading}</p>}
      {admin.missing && <p className="pstWarn" data-testid="posts-missing">{T.adminNoTable}</p>}
      {admin.error && <p className="aeError">{fill(T.adminLoadError, { err: admin.error })}</p>}
      {!admin.loading && !admin.missing && (
        <>
          <div className="pstEvery">
            <label className="pstEveryRow">{T.adminEveryLabel}
              <input className="pstInput pstInput--num" type="number" inputMode="numeric" min={1} max={MAX_EVERY} value={every ?? admin.every} onChange={e => setEvery(e.target.value)} data-testid="posts-every" />
              {T.adminEveryUnit}</label>
            {every != null && String(every) !== String(admin.every) && <button type="button" className="pstBtn pstBtn--go" disabled={admin.busy} onClick={async () => { await admin.setEvery(every); setEvery(null) }} data-testid="posts-every-save">{T.save}</button>}
            <span className="pstHint">{T.adminEveryHint}</span>
          </div>
          <div className="pstBtns">
            <button type="button" className="primaryBtn" disabled={admin.busy} onClick={() => create({})} data-testid="posts-new">{T.adminNew}</button>
            <button type="button" className="pstBtn" disabled={admin.busy} onClick={() => setMenu(menu === 'examples' ? null : 'examples')} data-testid="posts-examples">{T.adminFromExample}</button>
            <button type="button" className="pstBtn" disabled={admin.busy} onClick={() => setMenu(menu === 'import' ? null : 'import')} data-testid="posts-import">{T.adminImport}</button>
          </div>
          {menu === 'examples' && <div className="pstBtns">{POST_EXAMPLES.map(x => <button key={x.key} type="button" className="pstAdd" disabled={admin.busy} onClick={() => create(x)} data-testid={`posts-example-${x.key}`}>{EXAMPLE_TEXT[x.key]}</button>)}</div>}
          {menu === 'import' && <PostJsonImport busy={admin.busy} onCreate={create} onCancel={() => setMenu(null)} />}
          {admin.posts.length === 0 && <p className="aeHint" data-testid="posts-empty">{T.adminEmpty}</p>}
          <ul className="pstList">
            {admin.posts.map((p, i) => {
              const st = statusOf(p), name = p.title || T.editorNewTitle
              return (
                <li key={p.id} className="pstItem" data-testid="posts-row" data-status={st}>
                  <button type="button" className="pstItemMain" onClick={() => { admin.setMsg(null); setOpenId(p.id) }} aria-label={`${T.rowOpen}: ${name}`}>
                    <span className="pstItemTitle">{name}</span>
                    <span className="pstItemMeta"><span className={`pstStatus pstStatus--${st}`}>{STATUS_TEXT[st]}</span> {STATUS_HINT[st]} · {fill(T.rowSlides, { n: p.slides.length })}</span>
                  </button>
                  <div className="pstBtns">
                    <button type="button" className="pstBtn pstBtn--sq" disabled={admin.busy || i === 0} onClick={() => admin.move(p, -1)} aria-label={`${T.rowUp}: ${name}`}>↑</button>
                    <button type="button" className="pstBtn pstBtn--sq" disabled={admin.busy || i === admin.posts.length - 1} onClick={() => admin.move(p, 1)} aria-label={`${T.rowDown}: ${name}`}>↓</button>
                    <button type="button" className="pstBtn" disabled={admin.busy} onClick={() => admin.copy(p)} aria-label={`${T.rowCopy}: ${name}`}>{T.rowCopy}</button>
                    <button type="button" className="pstBtn pstBtn--del" disabled={admin.busy} onClick={() => admin.del(p)} aria-label={`${T.rowDelete}: ${name}`}>{T.rowDelete}</button>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
      {admin.msg && <p className={admin.msg.kind === 'ok' ? 'pstOk' : 'aeError'} role="status" data-testid="posts-msg">{admin.msg.text}</p>}
    </div>
  )
}
