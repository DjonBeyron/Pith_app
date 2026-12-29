import { useCallback, useEffect, useState } from 'react'
import { listPosts, savePostRow, deletePostRow, getPostsSetting, savePostsSetting } from '../../../shared/api/postsApi.js'
import { normalizePost, postRow, statusFlags } from '../../posts/postModel.js'
import { everyOf } from '../../posts/postFeedMix.js'
import { POST_TEXTS as T, STATUS_TEXT, fill } from '../../posts/postTexts.js'
import { newPost } from './postEdit.js'

// Список постов в конструкторе: загрузка, создание (с нуля, из примера, из JSON, копией), удаление, порядок в ленте, статус и
// настройка «после скольких роликов пост». Каждое действие сразу пишется на сервер и перечитывает список.
// deps — подмена сети в тестах. → { loading, missing, error, posts, every, busy, msg, … }
export function usePostsAdmin(deps = {}) {
  const { list = listPosts, save = savePostRow, remove = deletePostRow, loadSetting = getPostsSetting, saveSetting = savePostsSetting, ask = text => window.confirm(text) } = deps
  const [data, setData] = useState(null) // null — загрузка; { posts, missing, error, every }
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // { kind: 'ok' | 'err', text }

  const fetchAll = useCallback(async () => {
    const [l, s] = await Promise.all([list(), Promise.resolve().then(loadSetting).catch(() => null)])
    return { posts: l.rows.map(normalizePost), missing: l.missing, error: l.missing ? null : l.error, every: everyOf(s) }
  }, [list, loadSetting])
  const reload = useCallback(async () => setData(await fetchAll()), [fetchAll])
  useEffect(() => { let live = true; fetchAll().then(d => { if (live) setData(d) }); return () => { live = false } }, [fetchAll])

  const run = useCallback(async (fn, okText = null) => {
    setBusy(true); setMsg(null)
    try { const r = await fn(); await reload(); if (okText) setMsg({ kind: 'ok', text: okText }); return r ?? true } catch (e) { setMsg({ kind: 'err', text: fill(T.saveErr, { err: e?.message || 'ошибка сети' }) }); return null } finally { setBusy(false) }
  }, [reload])

  const posts = data?.posts ?? []
  const nextSort = () => posts.reduce((m, p) => Math.max(m, p.sort), 0) + 1
  /** Создать пост из заготовки → пост (или null — не сохранилось) */
  const create = from => { const p = newPost(from, nextSort()); return run(async () => { await save(postRow(p)); return p }) }
  const copy = p => create({ ...p, title: `${p.title}${T.copySuffix}`.slice(0, 80) })
  const savePost = p => run(() => save(postRow(p)), T.saved)
  const setStatus = (p, status) => run(() => save(postRow({ ...p, ...statusFlags(status) })), fill(T.statusSet, { status: STATUS_TEXT[status] }))
  const del = p => (ask(fill(T.confirmDelete, { title: p.title || T.editorNewTitle })) ? run(() => remove(p.id), T.deleted) : Promise.resolve(null))
  /** Поменять местами с соседом в порядке ленты */
  const move = (p, dir) => {
    const i = posts.findIndex(x => x.id === p.id), other = posts[i + dir]
    if (!other) return Promise.resolve(null)
    const a = other.sort === p.sort ? p.sort + dir : other.sort
    return run(async () => { await save(postRow({ ...p, sort: a })); await save(postRow({ ...other, sort: p.sort })) })
  }
  const setEvery = n => run(() => saveSetting({ every: everyOf(n) }), fill(T.adminEverySaved, { n: everyOf(n) }))

  return { loading: data === null, missing: !!data?.missing, error: data?.error ?? null, posts, every: data?.every ?? everyOf(null), busy, msg, setMsg, reload: () => run(async () => {}), create, copy, savePost, setStatus, del, move, setEvery }
}
