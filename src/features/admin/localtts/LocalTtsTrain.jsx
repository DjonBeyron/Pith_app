import { useEffect, useMemo, useRef, useState } from 'react'
import { createLocalVoice, warmLocalVoice } from '../../../shared/lib/localTts/localTtsControl.js'
import { audioDuration, fitCut, clock, LONG_CUT } from './voiceCut.js'
import TrainTips from './LocalTtsTrainTips.jsx'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'
import { ttsLog } from '../../../shared/lib/localTts/localTtsLog.js'

// «Озвучка ПК» → «Обучение»: голос из своей записи, по шагам. 1 — файл (тут же плеер: послушать и найти чистый кусок); 2 — какой кусок взять: длина сама встаёт по длине записи
// (владелец 2026-12-11: «почему ограничение в 30 сек, сделай чтобы подхватывалось с длины аудио выбранного»), «с текущего места плеера» ставит начало; 3 — название и текст куска.
// Название и текст куска помнятся на этом устройстве (владелец 2026-12-11: «текст должен запоминаться локально»): закрыл вкладку, перезагрузил, создал голос — набранное на месте.
const DRAFT = 'pithy_ltt_train_draft'
const draft = () => { try { return JSON.parse(localStorage.getItem(DRAFT)) || {} } catch { return {} } }
// Ход создания — честный: этапы сообщает сам сервер (make: «разбираю файл», «вырезаю кусок», «распознаю текст»…), вкладка опрашивает его чаще, пока голос создаётся; старый сервер этапов не знает — видно только время.
export default function LocalTtsTrain({ make = null, refresh, onVoices = null, eng = 'qwen' }) {
  const moss = eng === 'moss' // MOSS слушает только звук образца: текст куска ему не нужен
  const [file, setFile] = useState(null)
  const [total, setTotal] = useState(null) // длительность записи, с (null — не узнали)
  const [title, setTitle] = useState(() => draft().title || '')
  const [text, setText] = useState(() => draft().text || '')
  useEffect(() => { try { localStorage.setItem(DRAFT, JSON.stringify({ title, text })) } catch { /* хранилище недоступно — просто не запомним */ } }, [title, text])
  const [start, setStart] = useState(0)
  const [seconds, setSeconds] = useState(18)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [bad, setBad] = useState(false)
  const [warm, setWarm] = useState(false) // образец сохранён, модель его разбирает (самая долгая часть)
  const player = useRef(null)
  useEffect(() => { if (!busy) return undefined; const t = setInterval(refresh, 700); return () => clearInterval(t) }, [busy, refresh]) // пока создаётся — этапы с сервера чаще
  const url = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const pick = async f => {
    setFile(f); setTotal(null); setMsg('')
    if (!f) return
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, ''))
    const u = URL.createObjectURL(f)
    const d = await audioDuration(u)
    URL.revokeObjectURL(u)
    setTotal(d); setStart(0)
    if (d) setSeconds(fitCut(0, null, d).seconds) // длина — вся запись
  }
  const cut = (s, len) => { const c = fitCut(s, len, total); setStart(c.start); setSeconds(c.seconds) }
  const fromPlayer = () => cut(player.current?.currentTime ?? 0, null)
  const toPlayer = () => { const t = player.current?.currentTime ?? 0; if (t > start) cut(start, t - start) }
  const create = async () => {
    setBusy(true); setMsg(''); setBad(false)
    ttsLog(`[голос] создаю «${title.trim()}»: файл ${file.name}, ${(file.size / 1048576).toFixed(1)} МБ, с ${start} с, длина ${seconds} с, текст ${text.trim().length} зн.`)
    try {
      const v = await createLocalVoice(file, { title: title.trim(), text: moss ? '' : text, start, seconds }, eng)
      refresh(); setWarm(true)
      const w = await warmLocalVoice(v.code, eng).catch(e => ({ error: e.message })) // образец уже сохранён: сбой разбора — не «голос не создан», а предупреждение
      ttsLog(`[голос] «${v.title}» (${v.code}): ${w?.error ? `модель не разобрала образец — ${w.error}` : w ? `модель разобрала образец за ${w.took} с` : 'сервер старый — образец разберётся при первой реплике'}`)
      if (w?.error) { setBad(true); setMsg(`Образец «${v.title}» сохранён, но модель не смогла его разобрать: ${w.error}. Попробуйте кусок короче (15–30 с) и проверьте текст.`) }
      else setMsg(`Голос «${v.title}» создан (образец ${v.seconds} с)${w ? `, модель разобрала его за ${w.took} с` : ''} — он уже в «Голосах».${moss ? '' : ` Текст образца: «${v.text || 'не распознан — будет только тембр'}»`}`)
    }
    catch (e) { ttsLog(`[голос] не получилось: ${e.message}`); setBad(true); setMsg(`Голос не создан: ${e.offline ? 'сервер не ответил (упал или перезапускается — посмотрите страницу «Сервер» и её журнал)' : e.message}`) }
    setBusy(false); setWarm(false)
  }
  return (
    <section className="aspBlock" data-testid="ltt-new">
      <h3 className="aspH">{moss ? 'Обучение по образцу: голос из своей записи' : 'Обучение: голос из своей записи'}</h3>
      <p className="aspHint">Это не тренировка модели: сама модель не меняется. Вкладка сохраняет образец (мгновенно), модель один раз его разбирает (секунды) и дальше при каждой реплике «слушает» его и говорит тем же голосом. Поэтому всё решает образец: сделайте 3–4 пресета из разных кусков и сравните в «Пробе».</p>
      <TrainTips />

      <div className="lttStep"><b>1</b><div>
        <label className="aspLabel">Файл записи (wav, mp3, flac, ogg)<input type="file" accept="audio/*,.wav,.mp3,.flac,.ogg" onChange={e => pick(e.target.files?.[0] ?? null)} data-testid="ltt-file" /></label>
        {file && <audio ref={player} controls preload="metadata" src={url} />}
        {file && <p className="aspHint" data-testid="ltt-total">{total ? `В записи ${clock(total)} (${Math.round(total)} с).` : 'Длину записи узнать не удалось — задайте кусок вручную.'} Послушайте и найдите чистый кусок: без музыки, шума, смеха и эха, ровная речь.</p>}
      </div></div>

      <div className="lttStep"><b>2</b><div>
        <div className="aspRow">
          <label className="aspLabel">Взять с секунды<input className="aspInput lttNum" type="number" min="0" step="0.1" value={start} onChange={e => cut(e.target.value, seconds)} data-testid="ltt-start" /></label>
          <label className="aspLabel">Длина, с<input className="aspInput lttNum" type="number" min="3" step="0.1" max={total ? Math.round(total) : undefined} value={seconds} onChange={e => cut(start, e.target.value)} data-testid="ltt-seconds" /></label>
        </div>
        {file && <div className="aspRow">
          <button type="button" className="aspChip" onClick={fromPlayer}>Начало — с места в плеере</button>
          <button type="button" className="aspChip" onClick={toPlayer}>Конец — на месте в плеере</button>
          {total && <button type="button" className="aspChip" onClick={() => cut(0, null)}>Вся запись</button>}
        </div>}
        <p className="aspHint">Начало и конец — на тишине, а не посреди слова.{seconds > LONG_CUT ? ` Образец ${Math.round(seconds)} с — длинный: модели обычно хватает 15–30 с, а с длинным каждая реплика озвучивается дольше и просит больше видеопамяти. Если озвучка станет медленной или упадёт — возьмите кусок короче.` : ''}</p>
      </div></div>

      <div className="lttStep"><b>3</b><div>
        <label className="aspLabel">Название пресета<input className="aspInput" value={title} onChange={e => setTitle(e.target.value)} placeholder="Пит — спокойный" /></label>
        {!moss && <label className="aspLabel">Что сказано в этом куске — слово в слово (можно не заполнять: распознается само, потом поправите у пресета). Текст запоминается на этом устройстве<textarea className="aspInput" rows={4} value={text} onChange={e => setText(e.target.value)} /></label>}
        {moss && <p className="aspHint">Текст образца этой модели не нужен — она слушает только звук. Образец сохраняется в исходном качестве (до 48 кГц): чем чище и ярче запись, тем ярче голос.</p>}
        <div className="aspRow"><button type="button" className="aspSay" disabled={busy || !file || !title.trim()} onClick={create} data-testid="ltt-make">{busy ? 'Создаю голос…' : 'Создать голос'}</button></div>
      </div></div>
      {busy && <ProgressLine done={warm ? 4 : make?.done ?? 0} total={5} text={warm ? 'модель разбирает образец голоса' : make?.text ?? 'отправляю запись и жду сервер'} unit="шагов" />}
      {msg && <p className={bad ? 'aspHint aspBad' : 'lttDone'} role={bad ? 'alert' : 'status'} data-testid="ltt-make-msg">{bad ? '' : '✓ '}{msg}{!bad && onVoices && <> <button type="button" className="lttLink" onClick={onVoices}>Открыть «Голоса»</button></>}</p>}
    </section>
  )
}
