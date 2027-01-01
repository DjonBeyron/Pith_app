import { useEffect, useRef, useState } from 'react'
import PitAvatar from '../../shared/ui/PitAvatar.jsx'
import PitWindow from '../../shared/ui/PitWindow.jsx'
import { track } from '../../shared/lib/analytics/track.js'
import { MEMORY_INTRO_OPEN } from '../../shared/lib/analytics/eventNames.js'
import { MEMORY_STORY } from './memoryStoryText.js'
import { paceMs } from './memoryStoryTiming.js'
import { startStory } from './memoryStoryPlayer.js'
import { startVoicedStory } from './memoryStoryVoice.js'
import { memoryStorySeen, markMemoryStorySeen } from './memoryStoryFlag.js'

// Первый вход во вкладку «Память» — один раз на устройстве: Пит коротко рассказывает, что здесь
// живёт. Голос — если в memoryStoryText.js задан файл озвучки; субтитры есть всегда (без звука —
// по таймеру). Внизу «Дальше» (пропустить) и после последней фразы — кнопка из текста рассказа.
// open — вкладка на экране (в скрытой вкладке рассказ не идёт и не звучит);
// onDone — рассказ закончен или закрыт (флаг уже поставлен)
// intro — рассказ-знакомство после первой игры (features/intro): { lines, cta, voice (по строке — файлы озвучки или null) } — показывается вместо обычного
// и независимо от флага; закрыть можно только кнопкой в конце (onIntroDone вместо onDone), «Дальше» листает по одной фразе. skip — знакомство пройдено:
// обычный рассказ этому человеку уже не нужен; introXp — XP за игру-знакомство, если он действительно начислен (метка под Питом)
const SHOWN = 3 // не больше трёх строк на экране: текущая и две прошедшие бледнее

export default function MemoryStory({ open, onDone, intro = null, onIntroDone, skip = false, introXp = null }) {
  const { lines, audioUrl, cta } = intro ?? MEMORY_STORY
  const voiced = intro?.voiced, voice = intro?.voice
  const [show, setShow] = useState(() => !memoryStorySeen())
  const [idx, setIdx] = useState(0)
  const [done, setDone] = useState(false)
  const player = useRef(null)
  const active = open && (intro ? true : show && !skip)

  useEffect(() => {
    if (!active) return undefined
    track(MEMORY_INTRO_OPEN, { voice: !!audioUrl })
    const on = { lines, onLine: setIdx, onEnd: () => setDone(true) }
    // Знакомство: голос по репликам (voice — адреса файлов по строкам); обычный рассказ — один файл или текст по таймеру
    player.current = intro ? startVoicedStory({ ...on, voice: voice ?? [] }) : startStory({ ...on, audioUrl, ...(voiced != null ? { voiced, totalMs: paceMs(lines) } : {}) })
    return () => { player.current?.stop(); player.current = null; setIdx(0); setDone(false) }
  }, [active, lines, audioUrl, voiced, voice, intro])

  if (!active) return null

  function close() {
    player.current?.stop()
    markMemoryStorySeen()
    setShow(false)
    onDone?.()
  }

  // Конец рассказа-знакомства: «Когда удобно учиться?» здесь не спрашиваем — человек идёт в ленту (features/intro)
  function closeIntro() {
    player.current?.stop()
    setShow(false)
    onIntroDone?.()
  }

  const from = Math.max(0, idx - (SHOWN - 1))
  // Рассказ-знакомство — в едином виде окон Пита (shared/ui/PitWindow): узор, Пит слева, реплики в облачках, одна кнопка
  if (intro) {
    return (
      <>
        <PitWindow
          variant="sheet" testid="intro-story" label="Пит рассказывает о Памяти" lines={lines.slice(from, idx + 1)}
          main={done ? { label: cta, onClick: closeIntro, testid: 'intro-story-cta' } : { label: 'Дальше', onClick: () => player.current?.next(), testid: 'intro-story-next' }}
        >
          {introXp > 0 && <p className="memStoryXp" data-testid="intro-story-xp">+{introXp} XP за первую игру</p>}
        </PitWindow>
      </>
    )
  }
  return (
    <div className="lrSheetBack" onClick={close}>
      <div className="lrSheet memStory" role="dialog" aria-label="Пит рассказывает о Памяти" onClick={e => e.stopPropagation()}>
        <div className="memStoryPit"><PitAvatar size={56} /></div>
        <div className="memStoryLines" aria-live="polite">
          {lines.slice(from, idx + 1).map((text, k) => (
            <p key={from + k} className={`memStoryLine${from + k === idx ? ' memStoryLine--now' : ''}`}>{text}</p>
          ))}
        </div>
        {done
          ? <button className="lrCta memStoryCta" onClick={close}>{cta}</button>
          : <button className="lrBtn lrBtnGhost memStoryNext" onClick={() => player.current?.skip()}>Дальше</button>}
      </div>
    </div>
  )
}
