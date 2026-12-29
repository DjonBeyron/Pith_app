import PostPhrase from './PostPhrase.jsx'
import { POST_TEXTS as T } from './postTexts.js'

// Одна страница карусели поста по шаблону (postModel.js): «пары», «фото с подписью», «формула». Только разметка: состояние фраз —
// в ctx карточки (PostCard). Картинки — без текста, ленивые; место под фото задано заранее (страница не прыгает, пока фото грузится).
const Img = ({ src, className }) => (src
  ? <img className={`postImg ${className}`} src={src} alt="" loading="lazy" decoding="async" draggable={false} />
  : <span className={`postImg postImg--empty ${className}`} aria-hidden="true" />)

function Pairs({ slide, i, ctx }) {
  return (
    <div className="postPairs" data-rows={slide.rows.length}>
      {slide.rows.map((r, j) => (
        <div className="postPair" key={j}>
          <div className="postPairText"><PostPhrase id={`${i}.${j}`} en={r.en} ru={r.ru} ctx={ctx} size="l" /></div>
          <Img src={r.img} className="postPairImg" />
        </div>
      ))}
    </div>
  )
}

function Photos({ slide, i, ctx }) {
  return (
    <div className="postPhotos" data-rows={slide.blocks.length}>
      {slide.blocks.map((b, j) => (
        <div className="postPhoto" key={j}>
          <Img src={b.img} className="postPhotoImg" />
          <div className="postPlate postPlate--top">
            <PostPhrase id={`${i}.${j}`} en={b.en} ru={b.ru} ctx={ctx} />
            {b.note && <span className="postNote">{T.formulaEq} {b.note}</span>}
          </div>
          {b.ex && <div className="postPlate postPlate--bottom"><PostPhrase id={`${i}.${j}.ex`} en={b.ex} ru={b.exRu} ctx={ctx} size="s" /></div>}
        </div>
      ))}
    </div>
  )
}

function Formula({ slide, i, ctx }) {
  const part = (j, size) => (
    <div className={`postFPart${j === 2 ? ' postFPart--sum' : ''}`}>
      {slide.parts[j].img && <Img src={slide.parts[j].img} className="postFImg" />}
      <PostPhrase id={`${i}.${j}`} en={slide.parts[j].en} ru={slide.parts[j].ru} ctx={ctx} size={size} />
    </div>
  )
  return (
    <div className="postFormula">
      <div className="postFRow">{part(0, 'm')}<span className="postFSign" aria-hidden="true">{T.formulaPlus}</span>{part(1, 'm')}</div>
      <span className="postFSign postFSign--eq" aria-hidden="true">{T.formulaEq}</span>
      {part(2, 'l')}
      {slide.note && <p className="postFNote">{slide.note}</p>}
    </div>
  )
}

export default function PostPage({ slide, index, ctx }) {
  if (slide.type === 'photo') return <Photos slide={slide} i={index} ctx={ctx} />
  if (slide.type === 'formula') return <Formula slide={slide} i={index} ctx={ctx} />
  return <Pairs slide={slide} i={index} ctx={ctx} />
}
