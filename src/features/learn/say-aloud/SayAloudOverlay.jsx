import { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import VoskReadyNotice from '../../../shared/ui/VoskReadyNotice.jsx'
import { useVoskReady } from '../../../shared/lib/vosk/useVoskReady.js'
import { closeGameMic, openGameMic } from '../../../shared/lib/gameMic.js'
import { gameAudioSession } from '../../../shared/lib/gameMicSession.js'
import { gameMicGesture } from '../../../shared/lib/gameMicGesture.js'
import { setGameMicWanted } from '../../../shared/lib/gameMicWant.js'
import { installGameAudioLife, setGameMounted } from '../../../shared/lib/gameAudioLife.js'
import { installPageJournal } from '../../../shared/lib/gameJournalPage.js'
import { subscribePauseEvents } from '../../player/modules/rotate-phone/wordLanePauseEvents.js'
import { pLog } from '../../../shared/lib/debug.js'
import { leaveGameMic } from '../../../shared/lib/gameMicLeave.js'
import { track } from '../../../shared/lib/analytics/track.js'
import { SAY_ALOUD_ROUND } from '../../../shared/lib/analytics/eventNames.js'
import { sendSayAloudResult } from '../../../shared/api/sayAloudApi.js'
import SayAloudGame from './SayAloudGame.jsx'
import SayAloudResult from './SayAloudResult.jsx'
import { roundResult } from './sayAloudRound.js'

// Полноэкранный слой мини-игры «Скажи вслух» (portal в body поверх всего, как «Повтори за диктором»): сначала проверка готовности Vosk (модель в памяти или уведомление «Нужно скачать» —
// useVoskReady + VoskReadyNotice, один механизм на все места), готово — экран «Начать»: по его тапу (это жест) уходит запрос микрофона, потом игра и итог. Микрофон не просим, пока модели нет. Крестик — выйти в любой момент.
// Надёжность микрофона — те же механизмы, что у «Встряхнём память» (v3.3.422): тип аудиосессии из настройки админа ставится ДО запроса микрофона (gameAudioSession.begin) и возвращается на выходе;
// свернули приложение (visibilitychange / pagehide / freeze / blur — wordLanePauseEvents) — игра сразу на паузе, дорожка выключена, дальше микрофон открывает только тап «Продолжить» (жест);
// пока идёт раунд, уборка звука после возврата из фона игру не трогает (setGameMounted); события страницы пишутся в журнал игры. Диктора в этой игре нет: звук она не играет.
// Распознавание только Vosk: не готов — уведомление, системное не подставляется. Конец раунда: событие say_aloud_round (слов, найдено, мс) и итог в память — промах = слово завтра, XP с дневным потолком (sayAloudApi).
export default function SayAloudOverlay({ words, onClose }) {
  const vosk = useVoskReady()
  const [mic, setMic] = useState('idle')   // idle (ещё не просили) | pending | granted | denied | unavailable
  const [result, setResult] = useState(null)
  const [xp, setXp] = useState(0) // награда с сервера: приходит после показа итога, строка «+N XP» появляется, только если N > 0

  const [paused, setPaused] = useState('')   // '' | причина паузы (свернули приложение, микрофону нужен тап)
  const [resume, setResume] = useState({ busy: false, problem: '' })

  const aliveRef = useRef(true)
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false } }, [])
  useEffect(() => () => { gameAudioSession.end(); setGameMounted(false); leaveGameMic() }, []) // выход: тип аудиосессии возвращён, дорожка выключается (поток один на сеанс страницы, gameMic.js)
  // Тап «Начать» — жест: запрос микрофона уходит сразу, до любых await (на всех платформах один поток на весь раунд, gameMic, без эхо/шумоподавления)
  const begin = () => {
    setMic('pending')
    installGameAudioLife(); installPageJournal() // слежение за фоном / возвратом и журнал событий страницы — как у игры
    setGameMicWanted(true)
    gameAudioSession.begin() // тип аудиосессии (Админ → «Голос» → «Микрофон игры») — до getUserMedia, в этом же тапе
    const asked = openGameMic()
    asked.then(r => { pLog(`[say-aloud] старт: микрофон ${r || 'unavailable'}`); if (aliveRef.current) setMic(r || 'unavailable') })
  }

  // Пауза: дорожка выключена, дальше микрофон открывает только тап (вне жеста iOS показывает диалог доступа)
  const pausedRef = useRef(false)
  const pause = useCallback(why => {
    if (pausedRef.current) return // один раз за уход: hidden + pagehide + blur приходят вместе
    pausedRef.current = true
    pLog(`[say-aloud] пауза: ${why}`); closeGameMic(); gameMicGesture.require(); setPaused(why)
  }, [])
  const playing = mic === 'granted' && !result
  useEffect(() => {
    if (!playing) return undefined
    setGameMounted(true) // уборка звука после возврата из фона (gameAudioReturnClean) не закрывает контексты, пока идёт раунд
    const off = subscribePauseEvents(pause)
    return () => { off(); setGameMounted(false) }
  }, [playing, pause])
  // «Продолжить» — жест: в нём синхронно тип сессии и микрофон; открылся — слушатель создаётся заново
  const goOn = () => {
    setResume({ busy: true, problem: '' })
    gameAudioSession.begin()
    openGameMic().then(r => {
      pLog(`[say-aloud] «Продолжить»: микрофон ${r || 'unavailable'}`)
      if (!aliveRef.current) return
      if (r === 'granted') { pausedRef.current = false; setResume({ busy: false, problem: '' }); setPaused('') } else setResume({ busy: false, problem: r === 'denied' ? 'Нет доступа к микрофону. Разреши микрофон для сайта и нажми «Продолжить» ещё раз' : 'Микрофон не включился. Нажми «Продолжить» ещё раз' })
    })
  }

  const finished = useCallback(({ answers, ms }) => {
    closeGameMic(); gameAudioSession.end()
    const r = roundResult(answers)
    track(SAY_ALOUD_ROUND, { words: r.words, hits: r.hits, ms })
    setResult(r)
    sendSayAloudResult(r.items).then(res => { if (aliveRef.current && res?.xp > 0) setXp(res.xp) }).catch(() => {})
  }, [])

  let body
  if (result) body = <SayAloudResult result={result} xp={xp} onClose={onClose} />
  else if (vosk.status !== 'ready') body = <div className="sayCenter"><VoskReadyNotice vosk={vosk} /></div>
  else if (mic === 'idle') {
    body = (
      <div className="sayCenter" data-testid="say-start">
        <p className="sayTitle">Скажи слово вслух</p>
        <p className="saySub">Я покажу перевод — назови слово по-английски. Слов в раунде: {words.length}, не больше полутора минут</p>
        <button type="button" className="sayBtn" onClick={begin} data-testid="say-begin">Начать</button>
      </div>
    )
  } else if (mic === 'pending') body = <div className="sayCenter"><p className="saySub">Включаю микрофон…</p></div>
  else if (mic !== 'granted') {
    body = (
      <div className="sayCenter" data-testid="say-nomic">
        <p className="sayTitle">Нужен микрофон</p>
        <p className="saySub">Без него я не услышу слова. Разреши микрофон в настройках браузера и запусти игру снова</p>
        <button type="button" className="sayBtn" onClick={onClose}>Закрыть</button>
      </div>
    )
  } else {
    body = (
      <>
        <SayAloudGame words={words} onFinished={finished} onClose={onClose} paused={!!paused} onNeedTap={pause} />
        {paused && (
          <div className="sayCenter sayPause" data-testid="say-pause">
            <p className="sayTitle">Игра на паузе</p>
            <p className="saySub">{resume.problem || 'Нажми «Продолжить» — включу микрофон, и продолжим с этого же слова'}</p>
            <button type="button" className="sayBtn" onClick={goOn} disabled={resume.busy} data-testid="say-resume">{resume.busy ? 'Включаю микрофон…' : 'Продолжить'}</button>
          </div>
        )}
      </>
    )
  }

  return createPortal(
    <div className="wl say" data-testid="say-aloud">
      <div className="wlStage">{body}</div>
      <button type="button" className="wlClose" onClick={onClose} aria-label="Закрыть" data-testid="say-close"><X size={20} /></button>
    </div>,
    document.body,
  )
}
