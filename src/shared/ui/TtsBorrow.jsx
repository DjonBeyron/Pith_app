import { useState } from 'react'
import { ttsBorrow, setTtsBorrow } from '../lib/ttsBorrow.js'

// Два чипа «занять кредиты ElevenLabs»: Мия у Пита / Пит у Мии (нажал — включил, ещё раз — выключил). Голос остаётся свой, меняется только аккаунт, который платит.
const OPTS = [['mia', 'Мия занимает у Пита'], ['pit', 'Пит занимает у Мии']]

export default function TtsBorrow({ disabled = false }) {
  const [at, setAt] = useState(ttsBorrow)
  const pick = id => { const next = at === id ? '' : id; setTtsBorrow(next); setAt(next) }
  return (
    <div className="aspRow" data-testid="tts-borrow">
      <span className="aspHint">Занять кредиты:</span>
      {OPTS.map(([id, name]) => <button key={id} type="button" aria-pressed={at === id} disabled={disabled} className={at === id ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => pick(id)} data-testid={`tts-borrow-${id}`}>{name}</button>)}
      {at && <span className="aspHint">{at === 'mia' ? 'реплики Мии — её голосом, платит аккаунт Пита' : 'реплики Пита — его голосом, платит аккаунт Мии'}</span>}
    </div>
  )
}
