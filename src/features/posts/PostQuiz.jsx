import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Volume2 } from 'lucide-react'
import { useHudPopupExit } from '../../app/hudPopupState.js'
import { buildQuiz, startQuiz, pickOption, nextRound, quizResult } from './postQuiz.js'
import { playPost, stopPost } from './postAudio.js'
import { POST_TEXTS as T, fill } from './postTexts.js'
import '../../styles/posts-quiz.css'

// Мини-игра поста «Выбери перевод» (portal в body): фраза звучит и показывается → три варианта перевода → «Дальше» → итог.
// Лёгкая: без таймеров и своих кадров — переход по кнопке, анимации только CSS (появление «пружинкой», скрытие схлопыванием —
// стандарт приложения). Логика — postQuiz.js. open — показана; после закрытия окно ещё доигрывает скрытие (useHudPopupExit).
//  • items — играющие фразы поста; pool — переводы всех фраз поста (запас неверных вариантов); resolve(en) → адрес озвучки.
const TONE = { all: T.quizAll, some: T.quizSome, few: T.quizFew }

export default function PostQuiz({ open, items, pool, seed, resolve, onClose }) {
  const { shown, closing } = useHudPopupExit(open)
  const [run, setRun] = useState(0)
  const rounds = useMemo(() => buildQuiz(items, pool, `${seed}:${run}`), [items, pool, seed, run])
  const [state, setState] = useState(() => startQuiz(rounds))
  const [shownRounds, setShownRounds] = useState(rounds)
  if (rounds !== shownRounds) { setShownRounds(rounds); setState(startQuiz(rounds)) } // новая игра («Ещё раз») — с начала
  const round = state.done ? null : state.rounds[state.at]
  const say = en => { const url = resolve?.(en); if (url) playPost(url) }
  useEffect(() => { if (open && round) say(round.en) }, [open, round]) // eslint-disable-line react-hooks/exhaustive-deps -- фраза звучит один раз на раунд
  useEffect(() => () => stopPost(), [])
  if (!shown) return null
  const res = state.done ? quizResult(state) : null
  const picked = state.picked != null ? round.options[state.picked] : null
  const last = round && state.at === state.rounds.length - 1

  return createPortal(
    <div className={`postQuiz${closing ? ' postQuiz--out' : ''}`} data-testid="post-quiz" role="dialog" aria-label={T.quizTitle}>
      <div className={`postQuizCard${closing ? ' postQuizCard--out' : ''}`}>
        <div className="postQuizHead">
          <span className="postQuizTitle">{T.quizTitle}</span>
          {round && <span className="postQuizStep" data-testid="post-quiz-step">{fill(T.quizStep, { n: state.at + 1, total: state.rounds.length })}</span>}
          <button type="button" className="postQuizX" onClick={onClose} aria-label={T.quizCloseAria} data-testid="post-quiz-close"><X size={18} /></button>
        </div>
        {round && (
          <>
            <button type="button" className="postQuizWord" onClick={() => say(round.en)} aria-label={T.quizAgainSay} data-testid="post-quiz-word">{round.en}<Volume2 size={18} aria-hidden="true" /></button>
            <div className="postQuizOpts">
              {round.options.map((o, i) => (
                <button
                  key={`${state.at}:${o.text}`} type="button" disabled={state.picked != null} onClick={() => setState(s => pickOption(s, i))}
                  className={`postQuizOpt${state.picked != null && o.right ? ' postQuizOpt--right' : ''}${state.picked === i && !o.right ? ' postQuizOpt--wrong' : ''}`}
                  data-testid="post-quiz-opt" data-right={o.right ? '1' : '0'}
                >{o.text}</button>
              ))}
            </div>
            <p className={`postQuizSay${picked ? (picked.right ? ' postQuizSay--ok' : ' postQuizSay--bad') : ''}`} role="status" data-testid="post-quiz-say">
              {picked ? (picked.right ? T.quizRight : fill(T.quizWrong, { ru: round.ru })) : '\u00a0'}
            </p>
            <button type="button" className="postQuizNext" disabled={state.picked == null} onClick={() => setState(nextRound)} data-testid="post-quiz-next">{last ? T.quizFinish : T.quizNext}</button>
          </>
        )}
        {res && (
          <div className="postQuizDone" data-testid="post-quiz-done">
            <p className="postQuizDoneTitle">{T.quizDoneTitle}</p>
            <p className="postQuizScore" data-testid="post-quiz-score">{fill(T.quizScore, res)}</p>
            <p className="postQuizTone">{TONE[res.tone]}</p>
            <div className="postQuizBtns">
              <button type="button" className="postQuizNext postQuizNext--ghost" onClick={() => setRun(n => n + 1)} data-testid="post-quiz-again">{T.quizAgain}</button>
              <button type="button" className="postQuizNext" onClick={onClose} data-testid="post-quiz-finish">{T.quizClose}</button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
