import { useEffect, useRef, useState } from 'react'
import { setOfferUi } from '../lib/localTts/localTtsOffer.js'
import { launcherStatus, launcherCmd } from '../lib/localTts/localTtsControl.js'
import { localTtsCfg, localEngine } from '../lib/localTtsApi.js'
import { mossCmd } from '../lib/localTts/mossControl.js'

// Состояние выбранного движка из ответа пускателя: у Квина оно на верхнем уровне, у MOSS — в st.moss
const pickEngine = st => (localEngine() === 'moss' ? { ...(st.moss ?? { installed: false, server: 'off' }), start: () => mossCmd('start') } : { ...st, start: () => launcherCmd('start', localTtsCfg().model) })
import '../../styles/local-tts-offer.css'

const WAIT_MAX_S = 600 // первый запуск скачивает модель — ждём долго, окно можно закрыть

// Окно «Озвучка на ПК не запущена. Запустить?» поверх любого редактора (владелец 2026-12-07): озвучка через «Мой ПК» не достучалась до сервера — предлагаем запустить его прямо здесь,
// ждём «работает» и возвращаем true: редактор сам повторяет запрос. Пускатель не отвечает или озвучка не установлена — честно говорим, куда идти (Админка → «Озвучка ПК»).
export default function LocalTtsStartOffer() {
  const [view, setView] = useState(null) // null | { step: 'ask' | 'wait' | 'fail', text, sec }
  const done = useRef(null)
  const timer = useRef(0)
  const finish = ok => { clearInterval(timer.current); setView(null); done.current?.(ok); done.current = null }
  useEffect(() => {
    const off = setOfferUi(() => new Promise(resolve => { done.current = resolve; setView({ step: 'ask' }) }))
    return () => { off(); clearInterval(timer.current); done.current?.(false) }
  }, [])
  const fail = text => { clearInterval(timer.current); setView({ step: 'fail', text }) }
  const start = async () => {
    setView({ step: 'wait', sec: 0, text: 'проверяю компьютер…' })
    let st
    try { st = pickEngine(await launcherStatus()) } catch { return fail('Программа на компьютере не отвечает. Откройте Админка → «Озвучка ПК»: там написано, что сделать один раз.') }
    if (!st.installed) return fail('Озвучка на этом компьютере ещё не установлена. Откройте Админка → «Озвучка ПК» и нажмите «Установить».')
    if (st.server === 'on') return finish(true)
    if (st.server !== 'starting') { try { await st.start() } catch (e) { return fail(`Не получилось запустить: ${e.message}`) } }
    const t0 = Date.now()
    timer.current = setInterval(async () => {
      const sec = Math.round((Date.now() - t0) / 1000)
      let s
      try { s = pickEngine(await launcherStatus()) } catch { return fail('Связь с программой на компьютере пропала.') }
      if (s.server === 'on') return finish(true)
      if (s.server === 'crashed') return fail('Сервер не запустился. Откройте Админка → «Озвучка ПК» — там журнал и кнопка отправки лога.')
      if (sec > WAIT_MAX_S) return fail('Запуск идёт слишком долго. Посмотрите состояние в Админка → «Озвучка ПК».')
      const d = s.download, loading = d && !(d.total && d.have >= d.total * 0.999)
      setView({ step: 'wait', sec, text: loading ? `скачиваю модель: ${(d.have / 1e9).toFixed(2)} ГБ${d.total ? ` из ${(d.total / 1e9).toFixed(2)} ГБ` : ''}` : 'запускаю, обычно до минуты' })
    }, 2000)
  }
  if (!view) return null
  return (
    <div className="ltoBack" role="dialog" aria-modal="true" aria-label="Озвучка на ПК" data-testid="lto">
      <div className="ltoBox">
        <p className="ltoTitle">Озвучка на ПК не запущена</p>
        {view.step === 'ask' && <p className="ltoText">Выбрано «Мой ПК», но сервер озвучки сейчас выключен. Запустить его?</p>}
        {view.step === 'wait' && <p className="ltoText" role="status" data-testid="lto-wait">Сервер запускается: {view.text}{view.sec ? ` · ${view.sec} с` : ''}. Озвучка продолжится сама.</p>}
        {view.step === 'fail' && <p className="ltoText ltoBad" role="alert">{view.text}</p>}
        <div className="ltoRow">
          {view.step === 'ask' && <button type="button" className="ltoGo" onClick={start} data-testid="lto-start">Запустить</button>}
          <button type="button" className="ltoNo" onClick={() => finish(false)} data-testid="lto-close">{view.step === 'ask' ? 'Не сейчас' : view.step === 'wait' ? 'Отменить' : 'Закрыть'}</button>
        </div>
      </div>
    </div>
  )
}
