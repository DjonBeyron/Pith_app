import PostPhraseField from './PostPhraseField.jsx'
import PostImageField from './PostImageField.jsx'
import { MAX_ROWS, LIMITS } from '../../posts/postModel.js'
import { POST_TEXTS as T, TPL_TEXT, fill } from '../../posts/postTexts.js'

// Один слайд в конструкторе: шапка (номер, шаблон, ↑ ↓, удалить) и поля шаблона — фразы, фото, пояснения. Правки уходят наверх
// готовыми операциями (ops — обёртки над postEdit.js). ruKeyOf(row) — ключ озвучки перевода, если слово идёт в настоящую игру.
const HINT = { pairs: T.tplPairsHint, photo: T.tplPhotoHint, formula: T.tplFormulaHint }
const IMG_HINT = { pairs: T.imgHintPairs, photo: T.imgHintPhoto, formula: T.imgHintFormula }
const PARTS = [T.partA, T.partB, T.partC]

export default function PostSlideEditor({ slide, index, total, ops, voice, ruKeyOf, disabled = false, upload }) {
  const rows = slide.rows ?? slide.blocks ?? slide.parts
  const many = slide.type !== 'formula'
  const set = (j, field) => value => ops.setRow(index, j, field, value)
  const name = fill(T.slideName, { n: index + 1, tpl: TPL_TEXT[slide.type] })
  return (
    <section className="pstSlide" data-testid="post-slide-editor" data-type={slide.type}>
      <div className="pstSlideHead">
        <span className="pstSlideName">{name}</span>
        <div className="pstBtns">
          <button type="button" className="pstBtn pstBtn--sq" disabled={disabled || index === 0} onClick={() => ops.move(index, -1)} aria-label={`${T.slideUp}: ${index + 1}`}>↑</button>
          <button type="button" className="pstBtn pstBtn--sq" disabled={disabled || index === total - 1} onClick={() => ops.move(index, 1)} aria-label={`${T.slideDown}: ${index + 1}`}>↓</button>
          <button type="button" className="pstBtn pstBtn--sq pstBtn--del" disabled={disabled} onClick={() => ops.remove(index)} aria-label={`${T.slideDelete}: ${index + 1}`}>✕</button>
        </div>
      </div>
      <p className="pstHint">{HINT[slide.type]}</p>
      {rows.map((r, j) => (
        <div className="pstRow" key={j} data-testid="post-row-editor">
          {!many && <span className="pstRowName">{PARTS[j]}</span>}
          <PostPhraseField
            en={r.en} ru={r.ru} play={r.play} onEn={set(j, 'en')} onRu={set(j, 'ru')} onPlay={set(j, 'play')} voice={voice} disabled={disabled}
            ruKey={ruKeyOf(r)} labels={{ en: slide.type === 'pairs' ? T.phEn : T.phWord, ru: T.phRu }}
          />
          {slide.type === 'photo' && (
            <>
              <label className="pstField"><span className="pstLabel">{T.phNote}</span>
                <input className="pstInput" value={r.note} maxLength={LIMITS.note} disabled={disabled} onChange={e => set(j, 'note')(e.target.value)} /></label>
              <PostPhraseField en={r.ex} ru={r.exRu} onEn={set(j, 'ex')} onRu={set(j, 'exRu')} voice={voice} disabled={disabled} labels={{ en: T.phEx, ru: T.phExRu }} />
            </>
          )}
          <PostImageField value={r.img} onChange={set(j, 'img')} hint={IMG_HINT[slide.type]} label={`${name}, ${j + 1}`} disabled={disabled} upload={upload} />
          {many && rows.length > 1 && <button type="button" className="pstBtn pstBtn--del" disabled={disabled} onClick={() => ops.removeRow(index, j)}>{slide.type === 'photo' ? T.delBlock : T.delRow}</button>}
        </div>
      ))}
      {many && rows.length < MAX_ROWS && <button type="button" className="pstAdd" disabled={disabled} onClick={() => ops.addRow(index)} data-testid="post-add-row">{slide.type === 'photo' ? T.addBlock : T.addRow}</button>}
      {slide.type === 'formula' && (
        <label className="pstField"><span className="pstLabel">{T.phFormulaNote}</span>
          <input className="pstInput" value={slide.note} maxLength={LIMITS.note} disabled={disabled} onChange={e => ops.setSlide(index, 'note', e.target.value)} /></label>
      )}
    </section>
  )
}
