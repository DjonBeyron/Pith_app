import { useState } from 'react'
import LaunchRow from './LaunchRow.jsx'
import HelpButton from './help/HelpButton.jsx'

// Раздел «Наполнение приложения» вкладки «Запуск»: «N из M выполнено» с полоской и по умолчанию ТОЛЬКО невыполненные условия
// (в порядке «что делать сначала»: первая игра → фразы и их сложность → уроки и колоды → игры ленты → озвучка → пуши).
// Выполненные и справочные строки — под своими кнопками. stats — buildLaunchStats(...).
function Fold({ label, rows, testid }) {
  const [open, setOpen] = useState(false)
  if (!rows.length) return null
  return (
    <>
      <button type="button" className="ldFold" aria-expanded={open} onClick={() => setOpen(o => !o)} data-testid={testid}>{label} ({rows.length}) {open ? '▴' : '▾'}</button>
      {open && <div className="lnList">{rows.map(r => <LaunchRow key={r.id} row={r} />)}</div>}
    </>
  )
}

export default function LaunchContent({ stats, loading, error, onReload }) {
  const s = stats?.summary
  const rows = stats?.rows ?? []
  const todo = rows.filter(r => r.status === 'fail' || r.status === 'nodata')
  const soft = rows.filter(r => r.status === 'ok' && r.soft) // выполнено, но стоит поправить — жёлтым, на виду
  return (
    <section className="ldCard" data-testid="launch-content">
      <div className="lnSecHead">
        <span className="lnSecTitle">Наполнение приложения</span>
        <HelpButton id="content" />
        <button type="button" className="lnReload" onClick={onReload} disabled={loading} aria-label="Пересчитать наполнение">↻</button>
      </div>
      {loading && <p className="ldActNote">Считаю наполнение…</p>}
      {error && <p className="aeError">Не удалось посчитать: {error}</p>}
      {s && (
        <>
          <div className="lnCount" data-testid="launch-count" data-passed={s.passed} data-total={s.total}>
            <span>{s.passed} из {s.total} выполнено{s.unknown ? ` · ещё ${s.unknown} без данных` : ''}</span>
            <span className="ldProgBar"><span style={{ width: `${s.total ? Math.round((100 * s.passed) / s.total) : 0}%` }} /></span>
          </div>
          {todo.length > 0
            ? <div className="lnList" data-testid="launch-todo">{todo.map(r => <LaunchRow key={r.id} row={r} />)}</div>
            : <p className="ldOk">✓ Все условия выполнены</p>}
          {soft.length > 0 && <div className="lnList" data-testid="launch-soft">{soft.map(r => <LaunchRow key={r.id} row={r} />)}</div>}
          <Fold label="Выполнено" rows={rows.filter(r => r.status === 'ok' && !r.soft)} testid="launch-done" />
          <Fold label="Справочно" rows={rows.filter(r => r.status === 'info')} testid="launch-info" />
        </>
      )}
    </section>
  )
}
