import { useCallback, useEffect, useMemo, useState } from 'react'
import { generateSpeech, getElevenLabsQuota } from '../../../shared/lib/ttsApi.js'
import { generateSpeechLocal, localTtsHealth, ttsProvider, setTtsProvider } from '../../../shared/lib/localTtsApi.js'
import { uploadToR2 } from '../../../shared/lib/r2.js'
import { probeAudioDuration } from '../../../shared/lib/audioUtils.js'
import { loadMiaVoice, miaVoiceChosen } from '../../pitrace/mia/miaVoice.js'
import { voiceDialog, voiceStats, collectVoiceLines } from '../../dialog/dialogVoice.js'
import DrillVoiceRow from '../../dialog/drill/DrillVoiceRow.jsx'
import { saveDialogVoice } from '../../dialog/dialogVoiceStore.js'

// «Озвучить Микафе» (Админ → «Голос» → тест финала-диалога): реплики Мии — голосом Мии (второй аккаунт ElevenLabs, тот же голос и ключи, что в игре «Встряхни
// память»; выбрать голос можно в блоке «Голос Мии»), подсказки Пита — голосом Пита. Файл → R2 → карта озвучки лежит в настройках приложения
// (dialogVoiceStore.js, ключ `pit_dialog_voice_<id диалога>`) и вшивается в диалог (dialog.voice): тест и запись в финал берут её отсюда. Озвучивается только недостающее; сбой одной реплики
// не мешает остальным. Лимиты ElevenLabs (остаток символов) видны до запуска.
export default function DialogVoiceBlock({ dialog, voice, onVoice }) {
  const [busy, setBusy] = useState('')     // '' | 'mia' | 'pit' | 'all'
  const [step, setStep] = useState('')
  const [failed, setFailed] = useState({})
  const [quota, setQuota] = useState({})
  const [info, setInfo] = useState('')
  const [provider, setProvider] = useState(ttsProvider) // чем озвучивать: ElevenLabs или сервер на этом компьютере (tools/local-tts)
  const [local, setLocal] = useState('')
  useEffect(() => {
    if (provider !== 'local') return undefined
    let live = true
    localTtsHealth().then(h => live && setLocal(`✓ ${h.engine}, ${h.device === 'cuda' ? 'видеокарта' : 'процессор (медленно)'}; голоса: ${h.voices.join(', ') || 'нет — положите voices/pit.wav и pit.txt'}`)).catch(e => live && setLocal(`⚠ ${e.message}`))
    return () => { live = false }
  }, [provider])
  const pick = p => { setTtsProvider(p); setProvider(p); setLocal('') }
  const stats = useMemo(() => voiceStats(dialog, voice), [dialog, voice])
  const total = useMemo(() => collectVoiceLines(dialog).length, [dialog])
  const refreshQuota = useCallback(() => {
    getElevenLabsQuota('mia').then(q => setQuota(o => ({ ...o, mia: q }))).catch(() => {})
    getElevenLabsQuota().then(q => setQuota(o => ({ ...o, pit: q }))).catch(() => {})
  }, [])
  useEffect(() => { refreshQuota() }, [refreshQuota])

  async function run(only) {
    setBusy(only ?? 'all'); setFailed({}); setInfo('')
    try {
      if (only !== 'pit') await loadMiaVoice() // голос Мии, выбранный в админке (иначе — из секрета аккаунта Мии)
      const r = await voiceDialog({
        dialog, voice, only, speak: provider === 'local' ? generateSpeechLocal : generateSpeech, upload: uploadToR2, probe: probeAudioDuration, onStep: setStep,
        onSave: async map => { await saveDialogVoice(dialog, map); onVoice(map) },
      })
      onVoice(r.voice); setFailed(r.failed)
      setInfo(r.done ? `Озвучено реплик: ${r.done}` : Object.keys(r.failed).length ? '' : 'Всё уже озвучено')
    } catch (e) { setInfo(`Не получилось: ${e?.message ?? e}`) }
    setBusy(''); setStep(''); refreshQuota()
  }
  async function reset() {
    if (!window.confirm('Сбросить всю озвучку «Микафе»? Файлы останутся в хранилище, но диалог перестанет на них ссылаться.')) return
    try { await saveDialogVoice(dialog, {}); onVoice({}); setInfo('Озвучка сброшена') } catch (e) { setInfo(`Не получилось: ${e?.message ?? e}`) }
  }
  const left = q => (q ? `осталось ${Math.max(0, q.limit - q.used)} символов из ${q.limit}` : '…')
  const errs = Object.entries(failed)
  return (
    <div data-testid="dialog-voice">
      <p className="aspHint">
        <b>Озвучка.</b> Мия (её голос{miaVoiceChosen()?.name ? `: ${miaVoiceChosen().name}` : ''}): {stats.mia.done} из {stats.mia.total}; Пит: {stats.pit.done} из {stats.pit.total}. Осталось озвучить ≈ {stats.chars} символов.
        ElevenLabs Мии — {left(quota.mia)}; Пита — {left(quota.pit)}.
      </p>
      <div className="aspRow" data-testid="dialog-voice-provider">
        <span className="aspHint">Чем озвучивать:</span>
        <button type="button" className="aspChip" aria-pressed={provider === 'eleven'} onClick={() => pick('eleven')}>{provider === 'eleven' ? '● ' : ''}ElevenLabs</button>
        <button type="button" className="aspChip" aria-pressed={provider === 'local'} onClick={() => pick('local')}>{provider === 'local' ? '● ' : ''}Мой ПК</button>
        {provider === 'local' && <span className="aspHint" role="status">{local || 'проверяю сервер…'}</span>}
      </div>
      <div className="aspRow">
        <button type="button" className="aspSay" disabled={!!busy || !stats.chars} onClick={() => run(null)} data-testid="dialog-voice-all">{busy ? 'Озвучиваю…' : `🎙 Озвучить всё (${total} реплик)`}</button>
        <button type="button" className="aspChip" disabled={!!busy || !stats.mia.total || stats.mia.done === stats.mia.total} onClick={() => run('mia')}>Только Мия</button>
        <button type="button" className="aspChip" disabled={!!busy || !stats.pit.total || stats.pit.done === stats.pit.total} onClick={() => run('pit')}>Только Пит</button>
        <button type="button" className="aspChip" disabled={!!busy} onClick={reset}>Сбросить озвучку</button>
      </div>
      {busy && step && <p className="aspHint" role="status">Озвучиваю: «{step}»</p>}
      {info && <p className="aspHint" role="status">{info}</p>}
      {errs.length > 0 && <ul className="aspHint" role="alert">{errs.map(([k, m]) => <li key={k} className="aspErr">«{k}»: {m}</li>)}</ul>}
      <DrillVoiceRow dialog={dialog} />
    </div>
  )
}

