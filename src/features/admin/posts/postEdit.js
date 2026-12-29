// Правки поста в конструкторе — чистые функции (пост на входе не меняется). Модель — features/posts/postModel.js.
import { normalizePost, emptySlide, MAX_SLIDES, MAX_ROWS } from '../../posts/postModel.js'

const newId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `p${Date.now()}${Math.random().toString(16).slice(2)}`)
const rowsKey = s => (s.type === 'pairs' ? 'rows' : s.type === 'photo' ? 'blocks' : 'parts')

/** Новый пост-черновик; from — заготовка (пример, JSON, копия) */
export const newPost = (from = {}, sort = 0) => ({ ...normalizePost(from), id: newId(), published: false, previewOnly: false, sort })

export function addSlide(post, type) {
  return post.slides.length >= MAX_SLIDES ? post : { ...post, slides: [...post.slides, emptySlide(type)] }
}
export const removeSlide = (post, i) => ({ ...post, slides: post.slides.filter((_, k) => k !== i) })
export function moveSlide(post, i, dir) {
  const j = i + dir
  if (j < 0 || j >= post.slides.length) return post
  const slides = [...post.slides]
  ;[slides[i], slides[j]] = [slides[j], slides[i]]
  return { ...post, slides }
}
const patchSlide = (post, i, fn) => ({ ...post, slides: post.slides.map((s, k) => (k === i ? fn(s) : s)) })

/** Поле слайда (note у формулы) */
export const setSlideField = (post, i, field, value) => patchSlide(post, i, s => ({ ...s, [field]: value }))
/** Поле строки / блока / части слайда: en, ru, img, play, note, ex, exRu */
export const setRowField = (post, i, j, field, value) => patchSlide(post, i, s => ({ ...s, [rowsKey(s)]: s[rowsKey(s)].map((r, k) => (k === j ? { ...r, [field]: value } : r)) }))
/** Вторая строка / блок (у формулы частей всегда три) */
export function addRow(post, i) {
  return patchSlide(post, i, s => (s.type === 'formula' || s[rowsKey(s)].length >= MAX_ROWS ? s : { ...s, [rowsKey(s)]: [...s[rowsKey(s)], emptySlide(s.type)[rowsKey(s)][0]] }))
}
export function removeRow(post, i, j) {
  return patchSlide(post, i, s => (s.type === 'formula' || s[rowsKey(s)].length <= 1 ? s : { ...s, [rowsKey(s)]: s[rowsKey(s)].filter((_, k) => k !== j) }))
}

/** Отличается ли черновик от сохранённого (статус и порядок в ленте не считаются: они меняются сразу) */
const body = p => JSON.stringify([p.title, p.showTranslation, p.gameEnabled, p.slides])
export const isDirty = (draft, saved) => !saved || body(draft) !== body(saved)
