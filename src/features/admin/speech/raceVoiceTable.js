import { ttsEngine } from '../../../shared/lib/localTtsApi.js'
import { transKey, transTexts } from '../../pitrace/raceTrans.js'
import { meaningRows } from './racePhraseMeaning.js'
import { phrasesOf } from '../../pitrace/racePhraseData.js'
import { phraseWordKey } from '../../pitrace/racePhraseAudio.js'

// Таблица «Озвучка Пита» (Админ → «Голос» → «Встряхнём память», RaceVoiceTable.jsx): чистая сборка строк и статусов без React.
// Пять групп: фразы целиком (английская фраза плана одной записью: word_audio, ключ phrase:<normText>, generateWordAudio — голос диктора слов), реплики игры (каталог raceLines.js, текст и озвучка — из настроек rotate_cat_lines), смыслы фраз плана (plan.phrases[].ru, app_settings.race_phrase_ru, озвучка в word_audio ключом ru:смысл),
// ситуации фраз для круга 1 (plan.phrases[].scene, app_settings.race_phrase_scene, озвучка так же — ru:ситуация)
// и переводы слов (transTexts, только чтение: текст и есть ключ озвучки). Статус: ok — озвучено, none — нет озвучки, changed — текст изменён после озвучки (said ≠ text).
export const STATUS_LABEL = { ok: 'озвучено', none: 'нет озвучки', changed: 'текст изменён после озвучки', stale: 'текст изменён, озвучка старая', new: 'новая реплика', nodur: 'нет длительности' } // stale / new / nodur — из аудита voiceAudit.js (сырые настройки против кода)

/** Статус реплики из настроек (normalizeLines): нет файла — none; файл говорит другой текст — changed; иначе ok */
export function lineStatus(line) {
  if (!line?.url) return 'none'
  return line.said != null && line.said !== line.text ? 'changed' : 'ok'
}

/** Строки реплик: [{ id, group: 'line', text, when, status, duration, editable, note }]; lines ещё не загрузились (null) — тексты каталога, статус none. audit — byId из voiceAudit.auditVoice: он знает то, что normalizeLines уже спрятал (новая реплика, текст в коде изменён: было → стало) и подменяет статус на new / stale / nodur, note — причина */
export const lineRows = (list, lines, audit = null) => (list ?? []).map(d => {
  const l = lines?.[d.id], a = audit?.[d.id]
  const status = a && ['new', 'stale', 'nodur'].includes(a.status) ? a.status : lineStatus(l)
  return { id: d.id, group: 'line', text: l?.text ?? d.text, when: d.when, status, duration: l?.duration ?? null, editable: true, ...(l?.url ? { url: l.url } : {}), ...(status !== 'ok' && a?.reason ? { note: a.reason } : {}), ...(status === 'ok' && a?.tone ? { tone: a.tone, toneNote: a.toneNote } : {}) } // url — для кнопки ▶ «Прослушать»
})

const libStatus = (text, lib) => {
  const row = text ? lib?.get(transKey(text)) : null
  return { status: row?.url ? 'ok' : 'none', duration: row?.duration ?? null }
}

/** Смыслы фраз плана: id — ключ фразы, label — английская фраза, text — смысл (сохранённый важнее плана) */
export const meaningVoiceRows = (plan, saved, lib) => (plan ? meaningRows(plan, saved) : []).map(r => ({ id: r.key, group: 'meaning', label: r.text, text: r.ru, ...libStatus(r.ru, lib), editable: true }))

/** Ситуации фраз (круг 1): id — 'scene:' + ключ фразы, phrase — ключ фразы (для сохранения), label — английская фраза, text — ситуация (сохранённая важнее плана; пустая — строка есть, её можно вписать) */
export const sceneVoiceRows = (plan, savedScene, lib) => (plan ? meaningRows(plan, {}, savedScene) : [])
  .map(r => ({ id: `scene:${r.key}`, phrase: r.key, group: 'scene', label: r.text, text: r.scene, ...libStatus(r.scene, lib), editable: true }))

/** Переводы слов плана без тех, что уже есть смыслами или ситуациями (meanings — строки обеих групп): id — ключ озвучки ru:…, текст не правится */
export function transVoiceRows(plan, meanings, lib) {
  if (!plan) return []
  const taken = new Set(meanings.map(r => transKey(r.text)).filter(Boolean))
  return transTexts(plan).filter(t => !taken.has(transKey(t))).map(t => ({ id: transKey(t), group: 'trans', text: t, ...libStatus(t, lib), editable: false }))
}

/** Фразы плана целиком: id и key — ключ записи word_audio phrase:…, текст — английская фраза (не правится), статус и длительность — по библиотеке */
export const wholeRows = (plan, lib) => (plan ? phrasesOf(plan) : []).filter(p => phraseWordKey(p)).map(p => {
  const row = lib?.get(phraseWordKey(p))
  return { id: phraseWordKey(p), key: phraseWordKey(p), group: 'whole', text: p.text, status: row?.url ? 'ok' : 'none', duration: row?.url ? row.duration ?? null : null, editable: false }
})

/** Строку можно озвучить: есть текст и в нём нет {word} */
export const voiceable = r => !!String(r.text ?? '').trim() && !r.text.includes('{')

/** «озвучено N из M» по озвучиваемым строкам */
export function voiceCount(rows) {
  const can = rows.filter(voiceable)
  return { done: can.filter(r => r.status === 'ok').length, total: can.length }
}

/** Кому не хватает озвучки (нет файла или текст изменён после озвучки) */
export const missingRows = rows => rows.filter(r => voiceable(r) && r.status !== 'ok')

/** Неозвученные — наверх списка (владелец, v3.3.277: «искать в списке, что не озвучено, сложно»); порядок внутри каждой половины прежний */
export const unvoicedFirst = rows => [...rows.filter(r => voiceable(r) && r.status !== 'ok'), ...rows.filter(r => !(voiceable(r) && r.status !== 'ok'))]

/** Озвученные строки, которые стоит переозвучить ради интонации (voiceAudit: tone 'redo' — текст диктора изменён, 'can' — озвучены без знаков) */
export const toneRows = rows => rows.filter(r => voiceable(r) && r.tone)

/** Плашка «не озвучено»: строка с числом и первыми id (null — всё озвучено) */
export function missingNote(rows, max = 6) {
  const m = missingRows(rows)
  return m.length ? `Не озвучено: ${m.length} — ${m.slice(0, max).map(r => r.id).join(', ')}${m.length > max ? '…' : ''}` : null
}

/** Длительность для колонки: 1.234 → «1,2 с»; нет — пусто */
export const durLabel = s => (s > 0 ? `${(Math.round(s * 10) / 10).toString().replace('.', ',')} с` : '')

/** Строки эпизода «Мия» (mia/miaLines.js): те же строки реплик, с пометкой, чьим голосом озвучиваются (Мия — второй аккаунт ElevenLabs, Пит — обычный голос) */
export const miaRows = (list, lines, audit = null) => lineRows(list, lines, audit).map((r, i) => ({ ...r, label: list[i].who === 'mia' ? 'Мия · второй аккаунт ElevenLabs (голос — секрет ELEVENLABS_VOICE_ID_MIA)' : 'Пит · обычный голос' }))

/** Пометка для confirm массовой озвучки: расход символов бывает только у ElevenLabs; с ПК — пусто */
export const spendNote = (engine = ttsEngine()) => (engine === 'eleven' ? ', тратит символы ElevenLabs' : '')
