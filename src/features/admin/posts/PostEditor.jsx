import { useMemo, useState } from 'react'
import PostCard from '../../posts/PostCard.jsx'
import PostSlideEditor from './PostSlideEditor.jsx'
import { usePostDraft } from './usePostDraft.js'
import { addSlide, removeSlide, moveSlide, setSlideField, setRowField, addRow, removeRow } from './postEdit.js'
import { normalizePost, postJson, statusOf, SLIDE_TYPES, MAX_SLIDES, LIMITS } from '../../posts/postModel.js'
import { gameOf, publishBlockers, voiceJobs, raceShaped, raceItems, audioOf } from '../../posts/postCheck.js'
import { ruKey } from '../../pitrace/plan/racePlanReady.js'
import { wordKey } from '../../../shared/lib/wordAudio/wordKey.js'
import { POST_TEXTS as T, STATUS_TEXT, STATUS_HINT, TPL_TEXT, fill } from '../../posts/postTexts.js'
import '../../../styles/posts.css'

// Редактор одного поста: название, настройки (перевод, игра), слайды по шаблонам, озвучка, ЖИВОЙ предпросмотр (та же карточка,
// что в ленте), какая игра получится, что мешает опубликовать, сохранение и статус, JSON. Черновик правок — usePostDraft
// (несохранённое не теряется). admin — usePostsAdmin (запись на сервер), voice — usePostVoice (озвучка и свежая библиотека).
const choice = (value, set, options, disabled, name) => (
  <div className="pstSeg" role="group" aria-label={name}>
    {options.map(([v, text]) => <button key={String(v)} type="button" className={value === v ? 'pstSegBtn pstSegBtn--on' : 'pstSegBtn'} aria-pressed={value === v} disabled={disabled} onClick={() => set(v)}>{text}</button>)}
  </div>
)
const download = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }

export default function PostEditor({ saved, admin, voice, onBack, upload, ask = text => window.confirm(text) }) {
  const d = usePostDraft(saved)
  const post = d.draft
  const [note, setNote] = useState('')
  const edit = fn => { setNote(''); admin.setMsg(null); d.edit(fn) }
  const ops = useMemo(() => ({
    move: (i, dir) => edit(p => moveSlide(p, i, dir)),
    remove: i => { if (ask(fill(T.confirmSlideDelete, { n: i + 1 }))) edit(p => removeSlide(p, i)) },
    setRow: (i, j, f, v) => edit(p => setRowField(p, i, j, f, v)),
    setSlide: (i, f, v) => edit(p => setSlideField(p, i, f, v)),
    addRow: i => edit(p => addRow(p, i)), removeRow: (i, j) => edit(p => removeRow(p, i, j)),
  }), []) // eslint-disable-line react-hooks/exhaustive-deps -- edit и ask стабильны по смыслу
  const clean = useMemo(() => normalizePost(post), [post])
  const lib = voice.lib
  const game = useMemo(() => gameOf(clean, lib), [clean, lib])
  const blockers = useMemo(() => publishBlockers(clean, lib), [clean, lib])
  const jobs = useMemo(() => voiceJobs(clean, lib), [clean, lib])
  const raceWords = useMemo(() => (raceShaped(clean) ? new Set(raceItems(clean).map(w => w.text)) : new Set()), [clean])
  const ruKeyOf = r => (r.play && raceWords.has(wordKey(r.en)) ? ruKey(r.ru) : null)
  const resolve = en => audioOf(en, lib)
  const busy = admin.busy
  const status = statusOf(saved)

  async function save() { setNote(''); const p = normalizePost(post); if (await admin.savePost(p)) d.edit(p) }
  const back = () => { if (!d.dirty || ask(T.confirmLeave)) onBack() }
  const discard = () => { if (ask(T.confirmDiscard)) d.reset() }
  const toStatus = s => { if (d.dirty) { setNote(T.statusNeedSave); return } setNote(''); admin.setStatus(saved, s) }
  const json = () => JSON.stringify(postJson(clean), null, 2)
  const copyJson = async () => { try { await navigator.clipboard.writeText(json()); setNote(T.copied) } catch { download('post.json', json()) } }
  const busyJob = jobs.find(j => j.key === voice.busy)

  return (
    <div className="pstEditor" data-testid="post-editor">
      <div className="pstTop">
        <button type="button" className="pstBtn" onClick={back} data-testid="post-back">{T.editorBack}</button>
        <span className={`pstStatus pstStatus--${status}`} data-testid="post-status">{STATUS_TEXT[status]} · {STATUS_HINT[status]}</span>
      </div>
      {d.restored && <p className="pstWarn" data-testid="post-restored">{T.restored}</p>}
      <label className="pstField"><span className="pstLabel">{T.fieldTitle}</span>
        <input className="pstInput" value={post.title} maxLength={LIMITS.title} disabled={busy} onChange={e => edit(p => ({ ...p, title: e.target.value }))} data-testid="post-title" /></label>
      <div className="pstField"><span className="pstLabel">{T.fieldTranslation}</span>
        {choice(post.showTranslation, v => edit(p => ({ ...p, showTranslation: v })), [['always', T.translationAlways], ['tap', T.translationTap]], busy, T.fieldTranslation)}</div>
      <div className="pstField"><span className="pstLabel">{T.fieldGame}</span>
        {choice(post.gameEnabled, v => edit(p => ({ ...p, gameEnabled: v })), [[true, T.gameOn], [false, T.gameOffBtn]], busy, T.fieldGame)}</div>

      <h3 className="pstH">{fill(T.slidesTitle, { n: post.slides.length, max: MAX_SLIDES })}</h3>
      {post.slides.map((s, i) => <PostSlideEditor key={i} slide={s} index={i} total={post.slides.length} ops={ops} voice={voice} ruKeyOf={ruKeyOf} disabled={busy} upload={upload} />)}
      {post.slides.length < MAX_SLIDES && (
        <div className="pstAddSlide"><span className="pstLabel">{T.addSlide}</span>
          <div className="pstBtns">{SLIDE_TYPES.map(t => <button key={t} type="button" className="pstAdd" disabled={busy} onClick={() => edit(p => addSlide(p, t))} data-testid={`post-add-${t}`}>{TPL_TEXT[t]}</button>)}</div>
        </div>
      )}
      {jobs.length > 0 && <button type="button" className="pstAdd pstAdd--voice" disabled={busy || voice.busy != null} onClick={() => voice.voice(jobs)} data-testid="post-voice-all">{busyJob ? fill(T.voiceAllBusy, { text: busyJob.text }) : fill(T.voiceAll, { n: jobs.length })}</button>}

      <h3 className="pstH">{T.previewTitle}</h3>
      {clean.slides.length > 0 && <div className="pstPreview" data-testid="post-preview"><PostCard post={clean} resolve={resolve} /></div>}
      <h3 className="pstH">{T.gameTitle}</h3>
      <p className={`pstGame pstGame--${game.kind}`} data-testid="post-game-kind" data-kind={game.kind}>{game.why}</p>
      {blockers.length > 0
        ? <div className="pstBlock" data-testid="post-blockers"><b>{T.blockersTitle}</b><ul>{blockers.map(b => <li key={b}>{b}</li>)}</ul></div>
        : <p className="pstOk" data-testid="post-ready">{T.blockersNone}</p>}

      <div className="pstBtns">
        <button type="button" className="primaryBtn" disabled={busy || !d.dirty} onClick={save} data-testid="post-save">{busy ? T.saving : T.save}</button>
        {d.dirty && <button type="button" className="pstBtn" disabled={busy} onClick={discard} data-testid="post-discard">{T.discard}</button>}
        {d.dirty && <span className="pstDirty" data-testid="post-dirty">{T.dirty}</span>}
      </div>
      <div className="pstBtns" role="group" aria-label={T.statusLabel}>
        <span className="pstLabel">{T.statusLabel}</span>
        <button type="button" className="pstBtn" disabled={busy || status === 'draft'} onClick={() => toStatus('draft')} data-testid="post-to-draft">{T.toDraft}</button>
        <button type="button" className="pstBtn" disabled={busy || status === 'preview' || !clean.slides.length} onClick={() => toStatus('preview')} data-testid="post-to-preview">{T.toPreview}</button>
        <button type="button" className="pstBtn pstBtn--go" disabled={busy || status === 'published' || blockers.length > 0} onClick={() => toStatus('published')} data-testid="post-to-published">{T.toPublished}</button>
      </div>
      <div className="pstBtns">
        <button type="button" className="pstBtn" onClick={() => download(`post-${(clean.title || 'new').replace(/[^\wа-яё]+/gi, '-').slice(0, 40)}.json`, json())} data-testid="post-export">{T.exportBtn}</button>
        <button type="button" className="pstBtn" onClick={copyJson} data-testid="post-copy-json">{T.copyBtn}</button>
      </div>
      {(note || admin.msg) && <p className={admin.msg?.kind === 'err' ? 'aeError' : 'pstOk'} role="status" data-testid="post-msg">{note || admin.msg.text}</p>}
    </div>
  )
}
