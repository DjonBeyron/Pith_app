import { useState } from 'react'
import PolishSettings from './PolishSettings.jsx'
import MiaVoicePicker from './MiaVoicePicker.jsx'
import VoiceEnginePick from './VoiceEnginePick.jsx'
import RaceVoiceRow from './RaceVoiceRow.jsx'
import { getElevenLabsQuota } from '../../../shared/lib/ttsApi.js'
import { voiceCount, missingRows, voiceable, unvoicedFirst, missingNote, spendNote } from './raceVoiceTable.js'
import { isMiaLine } from '../../pitrace/mia/miaLines.js'
import { MIA_MANNERS, readMiaManner, writeMiaManner } from '../../pitrace/mia/miaVoice.js'

// Админ → «Голос» → «Встряхнём память» → «Озвучка Мии» (рядом с «Озвучкой Пита», сворачивается так же): реплики Мии эпизода и финала (mia_*, boss_mia_*; mia/miaLines.js) — голос второго аккаунта ElevenLabs (реплики Пита в эпизоде — в «Озвучке Пита», его голосом), свой счёт «озвучено N из M», «Озвучить Мию» (только недостающие) и «Переозвучить Мию» (все её реплики заново — после смены голоса; с подтверждением), остаток символов аккаунта Мии и выбор её голоса. Данные и действия — общие с таблицей Пита
// (useRaceVoiceTable): t — результат хука, off — кнопки заблокированы (идёт озвучка / игра), onSave / onVoice — как у строк Пита.
export default function RaceMiaVoice({ rows, t, off, open, onToggle, deps, confirm = q => globalThis.confirm?.(q) ?? false }) {
  const missing = missingRows(rows), count = voiceCount(rows)
  const hers = rows.filter(r => isMiaLine(r.id) && voiceable(r)) // реплики самой Мии (mia_*): после смены голоса их надо озвучить заново, реплики Пита (pit_*) голосом Мии не говорятся
  const revoice = () => { if (confirm(`Переозвучить ${hers.length} реплик Мии новым голосом (заменит прежнюю озвучку, прежние файлы удалятся${spendNote() && ', тратит символы второго аккаунта ElevenLabs'})?`)) t.voice(hers) }
  const [manner, setManner] = useState(readMiaManner) // манера Мии: набор настроек голоса (pitrace/mia/miaVoice.MIA_MANNERS); действует на следующую озвучку
  const [quota, setQuota] = useState('') // остаток символов второго аккаунта ElevenLabs (голос Мии)
  const checkQuota = () => { setQuota('смотрю…'); (deps?.quota ?? getElevenLabsQuota)('mia').then(q => setQuota(`осталось ${(q.limit - q.used).toLocaleString('ru-RU')} из ${q.limit.toLocaleString('ru-RU')} символов`), e => setQuota(`не получилось: ${e?.message ?? e}`)) }
  const row = r => <RaceVoiceRow key={`${r.id}|${r.text}`} row={r} locked={off} error={t.errors[r.id]} onSave={t.save} onVoice={x => t.voice([x])} />
  return (
    <PolishSettings title="Встряхни память → реплики Мии" open={open} onToggle={onToggle} summary={t.loaded ? `озвучено ${count.done} из ${count.total}${missing.length ? ` · НЕ озвучено ${missing.length}` : ''}` : 'загружаю…'} testid="mia-voice">
      <div className="rvTop" data-testid="rv-mia-top">
        <span data-testid="rv-mia-count">Озвучено {count.done} из {count.total}</span>
        {missing.length > 0 && <span className="aspErr" role="status" data-testid="rv-mia-missing">{missingNote(rows)}</span>}
        <button type="button" className="aspChip" disabled={off || !missing.length} onClick={() => t.voice(missing)} data-testid="rv-voice-mia">Озвучить Мию{missing.length ? ` (${missing.length})` : ''}</button>
        <button type="button" className="aspChip" disabled={off || !hers.length} onClick={revoice} data-testid="rv-revoice-mia">Переозвучить Мию ({hers.length})</button>
        <VoiceEnginePick />
        <button type="button" className="aspChip" onClick={checkQuota} data-testid="rv-mia-quota-btn">Остаток аккаунта Мии</button>
        {quota && <span className="rhpHint" data-testid="rv-mia-quota">{quota}</span>}
      </div>
      <label className="rhpHint">Манера Мии{' '}
        <select value={manner} disabled={off} onChange={e => { writeMiaManner(e.target.value); setManner(e.target.value) }} data-testid="rv-mia-manner">{Object.entries(MIA_MANNERS).map(([id, m]) => <option key={id} value={id}>{m.title}</option>)}</select>
        {' '}— после смены нажми «Переозвучить Мию». Чем пафоснее, тем сильнее разброс между дублями: ставь 3–5 дублей в блоке интонации Пита.
      </label>
      <MiaVoicePicker deps={deps?.voicePicker} />
      <p className="rhpHint">Как выбрать голос и манеру Мии — в памятке «📖 Голоса Пита и Мии» выше, раздел «Голос Мии: пафосная манера». Реплики Мии идут голосом второго аккаунта ElevenLabs. Реплики Пита в эпизоде и финале — в блоке «Озвучка Пита». Прослушать — кнопка ▶.</p>
      <ul className="rvList" data-testid="rv-mia">{unvoicedFirst(rows).map(row)}</ul>
    </PolishSettings>
  )
}
