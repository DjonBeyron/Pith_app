import { useCallback, useEffect, useMemo, useState } from 'react'
import { generateSpeech, getElevenLabsQuota } from '../../../shared/lib/ttsApi.js'
import { localTtsHealth, ttsEngine, setTtsEngine, TTS_ENGINE_NAMES, missingRoles, noVoiceText } from '../../../shared/lib/localTtsApi.js'
import TtsPick from '../../../shared/ui/TtsPick.jsx'
import { setTtsBorrow } from '../../../shared/lib/ttsBorrow.js'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'
import { uploadToR2 } from '../../../shared/lib/r2.js'
import { probeAudioDuration } from '../../../shared/lib/audioUtils.js'
import { loadMiaVoice, miaVoiceChosen } from '../../pitrace/mia/miaVoice.js'
import { voiceDialog, voiceStats, voiceBySummary, collectVoiceLines } from '../../dialog/dialogVoice.js'
import DialogVoiceLines from './DialogVoiceLines.jsx'
import '../../../styles/admin-speech.css'
import '../../../styles/dialog-voice-lines.css'
import { saveDialogVoice, loadVoiceTrash, addToVoiceTrash } from '../../dialog/dialogVoiceStore.js'
import { ownUrls } from '../../dialog/dialogVoiceInherit.js'

// «Озвучить Микафе» (Админ → «Голос» → тест финала-диалога): реплики Мии — голосом Мии (второй аккаунт ElevenLabs, тот же голос и ключи, что в игре «Встряхни
// память»; выбрать голос можно в блоке «Голос Мии»), подсказки Пита — голосом Пита. Файл → R2 → карта озвучки лежит в настройках приложения
// (dialogVoiceStore.js, ключ `pit_dialog_voice_<id диалога>`) и вшивается в диалог (dialog.voice): тест и запись в финал берут её отсюда. Озвучивается только недостающее; сбой одной реплики
// не мешает остальным. Лимиты ElevenLabs (остаток символов) видны до запуска.
export default function DialogVoiceBlock({ dialog, voice, onVoice }) {
  const [busy, setBusy] = useState('')     // '' | 'mia' | 'pit' | 'all'
  const [step, setStep] = useState(null)   // { text, done, total } — ход озвучки для полосы прогресса
  const [failed, setFailed] = useState({})
  const [quota, setQuota] = useState({})
  const [info, setInfo] = useState('')
  const [engine, setEngine] = useState(ttsEngine) // чем озвучивать: 'eleven' | 'qwen' | 'moss' — выбор на этом устройстве (тот же, что в Админка → «Озвучка ПК»); generateSpeech сам уходит на ПК
  const [local, setLocal] = useState('')
  const [trash, setTrash] = useState([])  // адреса прежних файлов «к удалению» (удалятся с сервера при записи диалога в урок)
  useEffect(() => { let live = true; loadVoiceTrash(dialog).then(t => live && setTrash(t)); return () => { live = false } }, [dialog?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (engine === 'eleven') return undefined
    let live = true
    localTtsHealth().then(h => { if (!live) return; const miss = missingRoles(h.voices ?? []); setLocal(miss.length ? `⚠ ${miss.map(noVoiceText).join('; ')}` : `✓ сервер работает: ${h.engine}, ${h.device === 'cuda' ? 'видеокарта' : 'процессор (медленно)'}`) }).catch(e => live && setLocal(`⚠ ${e.message}`))
    return () => { live = false }
  }, [engine])
  const by = useMemo(() => voiceBySummary(dialog, voice), [dialog, voice])
  const stats = useMemo(() => voiceStats(dialog, voice), [dialog, voice])
  const total = useMemo(() => collectVoiceLines(dialog).length, [dialog])
  const exactN = useMemo(() => collectVoiceLines(dialog).filter(l => l.who === 'mia' && voice?.[l.key]?.url && voice[l.key].exact).length, [dialog, voice])
  const refreshQuota = useCallback(() => {
    getElevenLabsQuota('mia').then(q => setQuota(o => ({ ...o, mia: q }))).catch(() => {})
    getElevenLabsQuota().then(q => setQuota(o => ({ ...o, pit: q }))).catch(() => {})
  }, [])
  useEffect(() => { refreshQuota() }, [refreshQuota])

  async function run(only, extra = {}) { // extra: { force } — заменить уже озвученное; { keys, voice } — одна реплика из таблицы (со свежим «как сказать»)
    if (extra.force && !extra.keys && !extra.sure && !window.confirm(`Переозвучить заново ${only === 'mia' ? 'все реплики Мии' : only === 'pit' ? 'все реплики Пита' : 'ВСЕ реплики'}? Прежняя озвучка заменится.`)) return
    setBusy(only ?? 'all'); setFailed({}); setInfo('')
    try {
      if (only !== 'pit') await loadMiaVoice() // голос Мии, выбранный в админке (иначе — из секрета аккаунта Мии)
      const r = await voiceDialog({
        dialog, voice: extra.voice ?? voice, only, force: !!extra.force, by: ttsEngine(), keys: extra.keys ?? null, speak: generateSpeech, upload: uploadToR2, probe: probeAudioDuration, onStep: (text, done, total) => setStep({ text, done, total }),
        onSave: async (map, replaced) => { // сначала прежние файлы в корзину (не потерять адрес при сбое), потом карта
          if (replaced.length) setTrash(await addToVoiceTrash(dialog, replaced))
          await saveDialogVoice(dialog, map); onVoice(map)
        },
      })
      onVoice(r.voice); setFailed(r.failed)
      // Кончились кредиты у одного аккаунта ElevenLabs — спрашиваем, занять ли у другого (владелец 2026-12-20: «не нужны кнопки, просто попап»). Голос остаётся свой, платит другой аккаунт; заём — только на этот повтор
      const who = Object.fromEntries(collectVoiceLines(dialog).map(l => [l.key, l.who === 'mia' ? 'mia' : 'pit']))
      const out = [...new Set(Object.entries(r.failed).filter(([, m]) => /закончились кредиты/.test(m)).map(([k]) => who[k]).filter(Boolean))]
      if (!extra.lent && out.length === 1) {
        const from = out[0] === 'mia' ? 'pit' : 'mia', name = { mia: 'Мии', pit: 'Пита' }, q = await getElevenLabsQuota(from === 'mia' ? 'mia' : null).catch(() => null), rest = q ? Math.max(0, q.limit - q.used) : null
        if (rest !== 0 && window.confirm(`У аккаунта ElevenLabs ${name[out[0]]} закончились кредиты. Занять у аккаунта ${name[from]}${rest != null ? ` (осталось ${rest})` : ''}? Реплики озвучатся голосом ${name[out[0]]}.`)) {
          setTtsBorrow(out[0])
          try { return await run(only, { ...extra, lent: true, sure: true, keys: Object.keys(r.failed), voice: r.voice }) } finally { setTtsBorrow('') }
        }
      }
      setInfo(r.done ? `Озвучено реплик: ${r.done}` : Object.keys(r.failed).length ? '' : 'Всё уже озвучено')
    } catch (e) { setInfo(`Не получилось: ${e?.message ?? e}`) }
    setBusy(''); setStep(null); refreshQuota()
  }
  async function reset() {
    if (!window.confirm(`Сбросить всю озвучку «${dialog?.title || dialog?.id || 'диалога'}»? Диалог перестанет на неё ссылаться, а сами файлы удалятся с сервера при следующей записи диалога в урок (унаследованные от другого финала и нужные другим урокам — останутся).`)) return
    try { setTrash(await addToVoiceTrash(dialog, ownUrls(voice))); await saveDialogVoice(dialog, {}); onVoice({}); setInfo('Озвучка сброшена') } catch (e) { setInfo(`Не получилось: ${e?.message ?? e}`) }
  }
  const left = q => (q ? `осталось ${Math.max(0, q.limit - q.used)} символов из ${q.limit}` : '…')
  const errs = Object.entries(failed)
  const sceneMiss = total - stats.mia.done - stats.pit.done, lock = !!busy
  return (
    <div data-testid="dialog-voice">
      <p className="aspHint">
        <b>Озвучка.</b> Мия (её голос{miaVoiceChosen()?.name ? `: ${miaVoiceChosen().name}` : ''}): {stats.mia.done} из {stats.mia.total}; Пит: {stats.pit.done} из {stats.pit.total}. Осталось озвучить ≈ {stats.chars} символов.
        Точные тайминги рта: {exactN} из {stats.mia.done} озвученных реплик Мии (остальные — рот по громкости; переозвучьте, чтобы стали точными). ElevenLabs Мии — {left(quota.mia)}; Пита — {left(quota.pit)}.
      </p>
      <div className="aspRow" data-testid="dialog-voice-provider">
        <span className="aspHint">Чем озвучивать:</span>
        <TtsPick at={engine} onPick={id => { setTtsEngine(id); setLocal(''); setEngine(id) }} />
        {engine !== 'eleven' && !local && <span className="aspHint">проверяю сервер…</span>}
      </div>
      {engine !== 'eleven' && local && <p className={local.startsWith('⚠') ? 'aspHint aspBad' : 'aspHint'} role="status" data-testid="dialog-voice-local">{TTS_ENGINE_NAMES[engine]}: {local}</p>}
      {stats.mia.done + stats.pit.done > 0 && <p className="aspHint" data-testid="dialog-voice-by">Озвучено: {[['moss', 'MOSS'], ['qwen', 'Квин'], ['eleven', 'ElevenLabs'], ['old', 'раньше']].filter(([k]) => by[k]).map(([k, n]) => `${n} — ${by[k]}`).join(', ')}. Кнопка «Переозвучить всё» заменит всё выбранным сейчас движком.</p>}
      {trash.length > 0 && <p className="aspHint" data-testid="dialog-voice-trash">Прежних файлов к удалению: {trash.length} — удалятся с сервера, когда запишете диалог в урок.</p>}
      <div className="aspRow">
        <button type="button" className={sceneMiss ? 'aspSay' : 'aspChip'} disabled={lock || !sceneMiss} onClick={() => run(null)} data-testid="dialog-voice-all">{lock ? 'Озвучиваю…' : `🎙 Озвучить всё недостающее (${sceneMiss})`}</button>
        <button type="button" className="aspChip" disabled={lock} onClick={() => run(null, { force: true })}>⟳ Переозвучить всё ({total})</button>
      </div>
      {busy && step && <ProgressLine done={step.done} total={step.total} text={step.text} />}
      {info && <p className="aspHint" role="status">{info}</p>}
      {errs.length > 0 && <ul className="aspHint" role="alert">{errs.map(([k, m]) => <li key={k} className="aspErr">«{k}»: {m}</li>)}</ul>}
      <div className="dvrBox" data-testid="dialog-voice-scene">
        <h4 className="aspH">Сцена, чат и урок с Питом — реплики Мии и Пита</h4>
        <div className="aspRow">
          <button type="button" className="aspChip" disabled={lock || sceneMiss === 0} onClick={() => run(null)}>🎙 Недостающее в блоке ({sceneMiss})</button>
          <button type="button" className="aspChip" disabled={lock} onClick={() => run(null, { force: true })}>⟳ Переозвучить блок ({total})</button>
          <button type="button" className="aspChip" disabled={lock || !stats.mia.total} onClick={() => run('mia', { force: true })}>⟳ Только Мия</button>
          <button type="button" className="aspChip" disabled={lock || !stats.pit.total} onClick={() => run('pit', { force: true })}>⟳ Только Пит</button>
          <button type="button" className="aspChip" disabled={lock} onClick={reset}>Сбросить озвучку</button>
        </div>
      <DialogVoiceLines dialog={dialog} voice={voice} busy={lock} failed={failed} onRevoice={(line, map) => run(line.who, { force: true, keys: [line.key], voice: map })} />
      </div>
    </div>
  )
}

