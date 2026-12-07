import { useMemo, useRef, useState } from 'react'
import { collectVoiceLines, sayOf, withSay } from '../../dialog/dialogVoice.js'

// Таблица реплик в озвучке финала (владелец 2026-12-07): у каждой реплики — послушать, что записано (▶), переозвучить одну (⟳), и «как сказать» (✎) — свой текст для диктора
// (ударение, произношение, другое написание), на экране реплика остаётся прежней. ⟳ заменяет прежнюю запись. Фильтр: все / Мия / Пит / без озвучки.
export default function DialogVoiceLines({ dialog, voice, busy, failed = {}, onRevoice }) {
  const lines = useMemo(() => collectVoiceLines(dialog), [dialog])
  const [show, setShow] = useState('all')
  const [edit, setEdit] = useState(null) // { key, text } — открытое поле «как сказать»
  const [playing, setPlaying] = useState('')
  const audio = useRef(null)
  const play = l => {
    audio.current?.pause()
    if (playing === l.key) { setPlaying(''); return }
    const a = audio.current = new Audio(voice[l.key].url)
    a.onended = a.onerror = () => setPlaying(p => (p === l.key ? '' : p))
    setPlaying(l.key); a.play().catch(() => setPlaying(''))
  }
  const list = lines.filter(l => show === 'all' || (show === 'none' ? !voice[l.key]?.url : l.who === show))
  return (
    <div className="dvl" data-testid="dialog-voice-lines">
      <div className="aspRow">
        <span className="aspHint">Реплики:</span>
        {[['all', `все ${lines.length}`], ['mia', 'Мия'], ['pit', 'Пит'], ['none', 'без озвучки']].map(([k, t]) => <button key={k} type="button" className={show === k ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => setShow(k)}>{t}</button>)}
      </div>
      {list.map(l => {
        const has = !!voice[l.key]?.url; const say = sayOf(voice, l.key); const open = edit?.key === l.key
        return (
          <div key={l.key} className="dvlRow" data-testid="dvl-row">
            <div className="dvlHead">
              <button type="button" className="dvlBtn" disabled={!has} onClick={() => play(l)} title={has ? 'Послушать запись' : 'Ещё не озвучено'} aria-label="Послушать">{playing === l.key ? '■' : '▶'}</button>
              <span className={`dvlWho dvlWho--${l.who}`}>{l.who === 'mia' ? 'Мия' : 'Пит'}</span>
              <span className="dvlText">{l.text}{say && <small>диктору: {say}</small>}{failed[l.key] && <small className="aspBad">{failed[l.key]}</small>}{!has && !failed[l.key] && <small className="aspBad">нет озвучки</small>}</span>
              <button type="button" className="dvlBtn" onClick={() => setEdit(open ? null : { key: l.key, text: say || l.text })} title="Как сказать: свой текст для диктора" aria-label="Как сказать">✎</button>
              <button type="button" className="dvlBtn" disabled={busy} onClick={() => onRevoice(l, voice)} title={has ? 'Переозвучить (заменить запись)' : 'Озвучить'} aria-label="Переозвучить">⟳</button>
            </div>
            {open && (
              <div className="aspRow">
                <input className="aspInput dvlInput" value={edit.text} onChange={e => setEdit({ key: l.key, text: e.target.value })} aria-label="Текст для диктора" />
                <button type="button" className="aspChip" disabled={busy || !edit.text.trim()} onClick={() => { onRevoice(l, withSay(voice, l.key, edit.text.trim() === l.text ? '' : edit.text)); setEdit(null) }}>Озвучить так</button>
                {say && <button type="button" className="aspChip" disabled={busy} onClick={() => { onRevoice(l, withSay(voice, l.key, '')); setEdit(null) }}>Вернуть исходный текст</button>}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
