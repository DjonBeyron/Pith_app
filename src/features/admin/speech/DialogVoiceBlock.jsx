import { useCallback, useEffect, useMemo, useState } from 'react'
import { generateSpeech, getElevenLabsQuota } from '../../../shared/lib/ttsApi.js'
import { localTtsHealth, ttsProvider, missingRoles, noVoiceText } from '../../../shared/lib/localTtsApi.js'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'
import { uploadToR2 } from '../../../shared/lib/r2.js'
import { probeAudioDuration } from '../../../shared/lib/audioUtils.js'
import { loadMiaVoice, miaVoiceChosen } from '../../pitrace/mia/miaVoice.js'
import { voiceDialog, voiceStats, collectVoiceLines } from '../../dialog/dialogVoice.js'
import DialogVoiceLines from './DialogVoiceLines.jsx'
import '../../../styles/admin-speech.css'
import '../../../styles/dialog-voice-lines.css'
import { DrillVoiceView } from '../../dialog/drill/DrillVoice.jsx'
import useDrillVoice from '../../dialog/drill/useDrillVoice.js'
import { saveDialogVoice } from '../../dialog/dialogVoiceStore.js'

// «Озвучить Микафе» (Админ → «Голос» → тест финала-диалога): реплики Мии — голосом Мии (второй аккаунт ElevenLabs, тот же голос и ключи, что в игре «Встряхни
// память»; выбрать голос можно в блоке «Голос Мии»), подсказки Пита — голосом Пита. Файл → R2 → карта озвучки лежит в настройках приложения
// (dialogVoiceStore.js, ключ `pit_dialog_voice_<id диалога>`) и вшивается в диалог (dialog.voice): тест и запись в финал берут её отсюда. Озвучивается только недостающее; сбой одной реплики
// не мешает остальным. Лимиты ElevenLabs (остаток символов) видны до запуска.
export default function DialogVoiceBlock({ dialog, voice, onVoice, drill: drillFrom = null }) { // drill — состояние озвучки «Репетиции заказа» из редактора финала (useDrillVoice); нет — блок заводит своё
  const own = useDrillVoice(drillFrom ? null : dialog)
  const drill = drillFrom ?? own
  const [busy, setBusy] = useState('')     // '' | 'mia' | 'pit' | 'all'
  const [step, setStep] = useState(null)   // { text, done, total } — ход озвучки для полосы прогресса
  const [failed, setFailed] = useState({})
  const [quota, setQuota] = useState({})
  const [info, setInfo] = useState('')
  const provider = ttsProvider() // чем озвучивать — выбирается в Админка → «Озвучка ПК»; generateSpeech сам уходит на ПК
  const [local, setLocal] = useState('')
  useEffect(() => {
    if (provider !== 'local') return undefined
    let live = true
    localTtsHealth().then(h => { if (!live) return; const miss = missingRoles(h.voices ?? []); setLocal(miss.length ? `⚠ ${miss.map(noVoiceText).join('; ')}` : `✓ сервер работает: ${h.engine}, ${h.device === 'cuda' ? 'видеокарта' : 'процессор (медленно)'}`) }).catch(e => live && setLocal(`⚠ ${e.message}`))
    return () => { live = false }
  }, [provider])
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
        dialog, voice: extra.voice ?? voice, only, force: !!extra.force, keys: extra.keys ?? null, speak: generateSpeech, upload: uploadToR2, probe: probeAudioDuration, onStep: (text, done, total) => setStep({ text, done, total }),
        onSave: async map => { await saveDialogVoice(dialog, map); onVoice(map) },
      })
      onVoice(r.voice); setFailed(r.failed)
      setInfo(r.done ? `Озвучено реплик: ${r.done}` : Object.keys(r.failed).length ? '' : 'Всё уже озвучено')
    } catch (e) { setInfo(`Не получилось: ${e?.message ?? e}`) }
    setBusy(''); setStep(null); refreshQuota()
  }
  async function reset() {
    if (!window.confirm('Сбросить всю озвучку «Микафе»? Файлы останутся в хранилище, но диалог перестанет на них ссылаться.')) return
    try { await saveDialogVoice(dialog, {}); onVoice({}); setInfo('Озвучка сброшена') } catch (e) { setInfo(`Не получилось: ${e?.message ?? e}`) }
  }
  const left = q => (q ? `осталось ${Math.max(0, q.limit - q.used)} символов из ${q.limit}` : '…')
  const errs = Object.entries(failed)
  const sceneMiss = total - stats.mia.done - stats.pit.done, missAll = sceneMiss + drill.missing.length, lock = !!busy || !!drill.busy
  return (
    <div data-testid="dialog-voice">
      <p className="aspHint">
        <b>Озвучка.</b> Мия (её голос{miaVoiceChosen()?.name ? `: ${miaVoiceChosen().name}` : ''}): {stats.mia.done} из {stats.mia.total}; Пит: {stats.pit.done} из {stats.pit.total}. Осталось озвучить ≈ {stats.chars} символов.
        Точные тайминги рта: {exactN} из {stats.mia.done} озвученных реплик Мии (остальные — рот по громкости; переозвучьте, чтобы стали точными). ElevenLabs Мии — {left(quota.mia)}; Пита — {left(quota.pit)}.
      </p>
      <p className="aspHint" data-testid="dialog-voice-provider">Чем озвучивать: <b>{provider === 'local' ? 'Мой ПК' : 'ElevenLabs'}</b> (меняется в Админка → «Озвучка ПК»){provider === 'local' && !local ? ' · проверяю сервер…' : ''}</p>
      {provider === 'local' && local && <p className={local.startsWith('⚠') ? 'aspHint aspBad' : 'aspHint'} role="status" data-testid="dialog-voice-local">{local}</p>}
      <div className="aspRow">
        <button type="button" className={missAll ? 'aspSay' : 'aspChip'} disabled={lock || !missAll} onClick={async () => { await run(null); await drill.run(drill.missing) }} data-testid="dialog-voice-all">{lock ? 'Озвучиваю…' : `🎙 Озвучить всё недостающее (${missAll})`}</button>
        <button type="button" className="aspChip" disabled={lock} onClick={async () => { if (!window.confirm(`Переозвучить заново ВСЁ: сцену, чат и репетицию (${total + drill.items.length})? Прежние записи заменятся.`)) return; await run(null, { force: true, sure: true }); await drill.run(drill.items) }} data-testid="dialog-voice-again">⟳ Переозвучить всё ({total + drill.items.length})</button>
      </div>
      {busy && step && <ProgressLine done={step.done} total={step.total} text={step.text} />}
      {!busy && drill.busy && <p className="aspHint" role="status">Озвучиваю репетицию: ход — в блоке «Репетиция заказа» ниже.</p>}
      {info && <p className="aspHint" role="status">{info}</p>}
      {errs.length > 0 && <ul className="aspHint" role="alert">{errs.map(([k, m]) => <li key={k} className="aspErr">«{k}»: {m}</li>)}</ul>}
      <DrillVoiceView state={drill} />
      <div className="dvrBox" data-testid="dialog-voice-scene">
        <h4 className="aspH">Сцена и чат — реплики Мии и Пита</h4>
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

