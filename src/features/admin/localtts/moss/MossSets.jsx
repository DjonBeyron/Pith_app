import { useState } from 'react'
import { addRecording, deleteSet, slug, setVerdict } from '../../../../shared/lib/localTts/mossControl.js'
import { ttsLog } from '../../../../shared/lib/localTts/localTtsLog.js'
import ProgressLine from '../../../../shared/ui/ProgressLine.jsx'
import LocalTtsDownloadBar from '../LocalTtsDownloadBar.jsx'

// «Дообучение» → шаг 1 «Набор фраз»: загрузить длинную запись (или несколько по очереди в один набор) — сервер MOSS распознаёт речь и режет запись на фразы 3–12 секунд с текстом.
// Список наборов с оценкой объёма; «Проверить фразы» открывает шаг 2. Разбор часа записи занимает минуты; ход (этапы) сообщает сервер.
export default function MossSets({ on, sets, cut, refresh, open, onOpen }) {
  const [name, setName] = useState('pit')
  const [lang, setLang] = useState('')
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [bad, setBad] = useState(false)
  const add = async () => {
    setBusy(true); setMsg(''); setBad(false)
    ttsLog(`[набор] «${slug(name)}»: файл ${file.name}, ${(file.size / 1048576).toFixed(1)} МБ, язык ${lang || 'авто'}`)
    try { const s = await addRecording(file, { name: slug(name), lang }); setMsg(`Готово: в наборе «${s.name}» теперь ${s.clips} фраз. Проверьте текст фраз ниже.`); onOpen(s.name); setFile(null) }
    catch (e) { ttsLog(`[набор] не получилось: ${e.message}`); setBad(true); setMsg(`Не получилось: ${e.offline ? 'сервер не ответил (посмотрите «Установка и сервер» → журнал)' : e.message}`) }
    setBusy(false); refresh()
  }
  const run = busy || cut?.state === 'run' // разбор идёт на сервере: ушли на другую вкладку и вернулись — ход берём у сервера, а не из памяти этой страницы
  const drop = async s => { if (!window.confirm(`Удалить набор «${s.name}» со всеми фразами?`)) return; try { await deleteSet(s.name); if (open === s.name) onOpen(''); refresh() } catch (e) { setBad(true); setMsg(`Не получилось: ${e.message}`) } }
  const wipe = async () => {
    if (!window.confirm(`Удалить ВСЕ наборы (${sets.length}) со всеми фразами? Вернуть будет нельзя — только загрузить записи заново.`)) return
    try { for (const s of sets) await deleteSet(s.name); onOpen(''); setBad(false); setMsg('Все наборы удалены.') } catch (e) { setBad(true); setMsg(`Не получилось: ${e.message}`) }
    refresh()
  }
  return (
    <section className="aspBlock" data-testid="moss-sets">
      <h3 className="aspH">1. Набор фраз</h3>
      {sets.length === 0 && <p className="aspHint">Наборов пока нет — загрузите запись голоса.</p>}
      {sets.map(s => { const v = setVerdict(s); return (
        <div key={s.name} className="mossRow">
          <b>{s.name}</b><span className={v.ok ? 'aspHint' : 'aspHint aspBad'}>{v.text}</span>
          {on && <button type="button" className={open === s.name ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => onOpen(open === s.name ? '' : s.name)} data-testid={`moss-set-${s.name}`}>Проверить фразы</button>}
          <button type="button" className="aspChip" disabled={run} onClick={() => drop(s)} data-testid={`moss-set-del-${s.name}`}>Удалить набор</button>
        </div>
      ) })}
      {sets.length > 0 && <div className="aspRow"><button type="button" className="aspChip" disabled={run} onClick={wipe} data-testid="moss-sets-wipe">Удалить все наборы</button><span className="aspHint">Очистить всё разом. Часть фраз (один файл или отмеченные «не брать») удаляется в «Проверить фразы».</span></div>}
      {!on && <p className="aspHint">Чтобы загружать записи и проверять фразы, включите сервер MOSS («Установка и сервер» → «Запустить»).</p>}
      {on && <div className="lttStep"><b>+</b><div>
        <div className="aspRow">
          <label className="aspLabel">Набор (латиницей)<input className="aspInput" value={name} onChange={e => setName(e.target.value)} placeholder="pit" /></label>
          <label className="aspLabel">Язык записи<select className="aspInput" value={lang} onChange={e => setLang(e.target.value)}><option value="">определить самому</option><option value="ru">русский</option><option value="en">английский</option></select></label>
        </div>
        <label className="aspLabel">Запись голоса: wav, mp3, flac, ogg — хоть час целиком<input type="file" accept="audio/*,.wav,.mp3,.flac,.ogg" onChange={e => setFile(e.target.files?.[0] ?? null)} data-testid="moss-set-file" /></label>
        <div className="aspRow"><button type="button" className="aspSay" disabled={run || !file || !slug(name)} onClick={add} data-testid="moss-set-add">{run ? 'Разбираю запись…' : 'Разобрать на фразы'}</button><span className="aspHint">Фразы допишутся в набор «{slug(name) || '…'}»: можно загрузить несколько записей по очереди.</span></div>
      </div></div>}
      {run && <ProgressLine done={cut?.done ?? 0} total={cut?.total ?? 3} text={cut?.text ?? 'отправляю запись на сервер'} stepSec={cut?.sec} unit="шагов" eta={false} />}
      {run && cut?.sub && <LocalTtsDownloadBar d={cut.sub.label ? cut.sub : { ...cut.sub, label: 'Распознано записи', unit: 'sec' }} />}
      {!busy && !msg && cut?.state === 'fail' && <p className="aspHint aspBad" role="alert">Разбор записи не получился: {cut.error}</p>}
      {msg && <p className={bad ? 'aspHint aspBad' : 'lttDone'} role={bad ? 'alert' : 'status'} data-testid="moss-set-msg">{msg}</p>}
    </section>
  )
}
