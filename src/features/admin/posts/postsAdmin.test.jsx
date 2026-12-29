import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('../../../shared/lib/wordAudio/wordAudioApi.js', () => ({ listWordAudio: vi.fn(async () => new Map()), cachedWordAudio: () => new Map(), subscribeWordAudio: () => () => {} }))
vi.mock('../../../shared/lib/wordAudio/wordAudioGenerate.js', () => ({ generateWordAudio: vi.fn() }))
vi.mock('../../../shared/api/postsApi.js', () => ({ listPosts: vi.fn(), savePostRow: vi.fn(), deletePostRow: vi.fn(), getPostsSetting: vi.fn(), savePostsSetting: vi.fn() }))

import { newPost, addSlide, removeSlide, moveSlide, setRowField, setSlideField, addRow, removeRow, isDirty } from './postEdit.js'
import { imageProblem, fitSize, uploadPostImage, MAX_FILE_MB } from './postImageUpload.js'
import { POST_EXAMPLES } from './postExamples.js'
import PostEditor from './PostEditor.jsx'
import PostSlideEditor from './PostSlideEditor.jsx'
import PostJsonImport from './PostJsonImport.jsx'
import { normalizePost, phrasesOf, MAX_SLIDES } from '../../posts/postModel.js'
import { gameOf, publishBlockers, raceItems } from '../../posts/postCheck.js'
import { POST_TEXTS as T } from '../../posts/postTexts.js'
import { ruKey } from '../../pitrace/plan/racePlanReady.js'

// Конструктор постов: правки (чистые функции), фото, примеры и рендер редактора.
const html = el => renderToStaticMarkup(el)
const voiced = post => new Map([...phrasesOf(post).map(p => [p.key, { url: `u/${p.key}` }]), ...raceItems(post).map(w => [ruKey(w.translation), { url: 'u/ru' }])])
const voice = lib => ({ lib, busy: null, errors: {}, voice: () => {}, play: () => {} })
const admin = { busy: false, msg: null, setMsg: () => {}, savePost: async () => true, setStatus: async () => true }

describe('правки поста', () => {
  const base = newPost(POST_EXAMPLES[0], 7)
  it('новый пост — черновик со своим id и местом в ленте; заготовка не меняется', () => {
    expect(base).toMatchObject({ published: false, previewOnly: false, sort: 7, title: 'Когда нужна пауза' })
    expect(base.id).toBeTruthy()
    expect(newPost({}).id).not.toBe(newPost({}).id)
  })
  it('слайды: добавить (не больше пяти), удалить, поменять местами; края не двигаются', () => {
    let p = addSlide(base, 'formula')
    expect(p.slides.map(s => s.type)).toEqual(['pairs', 'pairs', 'pairs', 'formula'])
    p = addSlide(addSlide(p, 'photo'), 'photo')
    expect(p.slides).toHaveLength(MAX_SLIDES)
    expect(moveSlide(p, 3, 1).slides.map(s => s.type)).toEqual(['pairs', 'pairs', 'pairs', 'photo', 'formula'])
    expect(moveSlide(p, 0, -1)).toBe(p)
    expect(removeSlide(p, 0).slides).toHaveLength(4)
    expect(base.slides).toHaveLength(3)
  })
  it('поля строки и слайда; вторая строка добавляется и убирается, у формулы частей всегда три', () => {
    let p = setRowField(base, 0, 1, 'en', 'Hold on')
    expect(p.slides[0].rows[1].en).toBe('Hold on')
    expect(base.slides[0].rows[1].en).toBe('I need a break')
    p = removeRow(p, 0, 0)
    expect(p.slides[0].rows.map(r => r.en)).toEqual(['Hold on'])
    expect(removeRow(p, 0, 0).slides[0].rows).toHaveLength(1)
    expect(addRow(addRow(p, 0), 0).slides[0].rows).toHaveLength(2)
    const f = newPost(POST_EXAMPLES[2])
    expect(addRow(f, 0).slides[0].parts).toHaveLength(3)
    expect(removeRow(f, 0, 0).slides[0].parts).toHaveLength(3)
    expect(setSlideField(f, 0, 'note', 'x').slides[0].note).toBe('x')
  })
  it('несохранённые правки: текст и настройки считаются, статус и порядок — нет', () => {
    expect(isDirty(base, base)).toBe(false)
    expect(isDirty({ ...base, published: true, sort: 99 }, base)).toBe(false)
    expect(isDirty({ ...base, title: 'x' }, base)).toBe(true)
    expect(isDirty(setRowField(base, 0, 0, 'play', false), base)).toBe(true)
    expect(isDirty(base, null)).toBe(true)
  })
})

describe('фото поста', () => {
  it('годится JPG / PNG / WebP до 15 МБ', () => {
    expect(imageProblem({ type: 'image/png', size: 1000 })).toBeNull()
    expect(imageProblem({ type: 'image/gif', size: 1000 })).toBe('type')
    expect(imageProblem({ type: 'image/jpeg', size: (MAX_FILE_MB + 1) * 1024 * 1024 })).toBe('big')
    expect(imageProblem(null)).toBe('type')
  })
  it('сжатие: длинная сторона до 1280, пропорции те же; маленькая картинка не растёт', () => {
    expect(fitSize(2560, 1280)).toEqual({ w: 1280, h: 640 })
    expect(fitSize(1024, 2048)).toEqual({ w: 640, h: 1280 })
    expect(fitSize(400, 300)).toEqual({ w: 400, h: 300 })
  })
  it('загрузка: сжатый файл уходит в хранилище, наружу — адрес', async () => {
    const upload = vi.fn(async () => 'https://r2/x.webp')
    expect(await uploadPostImage('raw', { compress: async f => `small:${f}`, upload })).toBe('https://r2/x.webp')
    expect(upload).toHaveBeenCalledWith('small:raw')
  })
})

describe('примеры', () => {
  const [pairs, photo, formula] = POST_EXAMPLES.map(normalizePost)
  it('по одному на шаблон; после озвучки каждый можно публиковать', () => {
    expect(POST_EXAMPLES.map(x => x.slides[0].type)).toEqual(['pairs', 'photo', 'formula'])
    for (const p of [pairs, photo, formula]) expect(publishBlockers(p, voiced(p)), p.title).toEqual([])
  })
  it('игры примеров: пары и формула — мини-игра, фото — настоящая', () => {
    expect([pairs, photo, formula].map(p => gameOf(p, voiced(p)).kind)).toEqual(['quiz', 'race', 'quiz'])
  })
})

describe('редактор', () => {
  const saved = { ...normalizePost(POST_EXAMPLES[1]), id: 'p1' }
  it('показывает слайды, живой предпросмотр, какую игру и что мешает опубликовать (не озвучено)', () => {
    const s = html(<PostEditor saved={saved} admin={admin} voice={voice(new Map())} onBack={() => {}} />)
    expect(s.match(/data-testid="post-slide-editor"/g)).toHaveLength(3)
    expect(s).toContain('data-testid="post-preview"')
    expect(s).toContain('data-kind="quiz"')
    expect(s).toContain(T.blockersTitle)
    expect(s).toContain('Озвучить всё, чего не хватает (18)')
    expect(s).toMatch(/data-testid="post-to-published"[^>]*disabled|disabled[^>]*data-testid="post-to-published"/)
  })
  it('всё озвучено — настоящая игра, «можно публиковать», кнопки «Озвучить всё» нет', () => {
    const s = html(<PostEditor saved={saved} admin={admin} voice={voice(voiced(saved))} onBack={() => {}} />)
    expect(s).toContain('data-kind="race"')
    expect(s).toContain(T.blockersNone)
    expect(s).not.toContain('post-voice-all')
    expect(s).toContain(`▶ ${T.voiceRuNote}`)
  })
  it('слайд-формула: три части с названиями и поле пояснения; фото необязательны', () => {
    const f = normalizePost(POST_EXAMPLES[2]).slides[0]
    const s = html(<PostSlideEditor slide={f} index={0} total={1} ops={{}} voice={voice(new Map())} ruKeyOf={() => null} />)
    for (const t of [T.partA, T.partB, T.partC, T.phFormulaNote, T.imgHintFormula]) expect(s).toContain(t)
    expect(s).not.toContain('post-add-row')
  })
  it('окно загрузки JSON: кнопка выключена, пока текста нет', () => {
    expect(html(<PostJsonImport onCreate={() => {}} onCancel={() => {}} />)).toMatch(/disabled=""[^>]*data-testid="post-import-go"/)
  })
})
