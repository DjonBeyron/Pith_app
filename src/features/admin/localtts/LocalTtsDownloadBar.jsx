import '../../../styles/progress-line.css'

const gb = n => (n >= 1e9 ? `${(n / 1e9).toFixed(2)} ГБ` : `${(n / 1e6).toFixed(0)} МБ`)
const mmss = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

// Честный ход внутри одного шага — считает программа на ПК: d = { have, total, speed, label, unit }. total известен — полоса и «из стольких-то»; неизвестен (null: установщик пакетов
// заранее размер не сообщает) — полосы нет, только сколько уже записано на диск и скорость: процентов не выдумываем. unit: байты (по умолчанию), 'файлов', 'sec' (минуты записи). idle — сколько секунд число не меняется: с 30 с пишем «нет движения» (видно зависание, а не «идёт»).
// Модель при первом запуске: всё скачано, а сервер ещё «запускается» — она грузится в видеокарту.
export default function LocalTtsDownloadBar({ d }) {
  const label = d.label || 'Скачиваю модель'
  const full = d.total && d.have >= d.total * 0.999
  const num = n => (d.unit === 'sec' ? mmss(n) : d.unit ? `${n}` : gb(n))
  const left = !d.unit && d.total && d.speed > 0 && !full ? ` · осталось ≈ ${mmss((d.total - d.have) / d.speed)}` : ''
  return (
    <div className="prgLine" data-testid="ltt-dl-bar">
      {d.total ? <div className="prgBar"><span style={{ width: `${Math.min(100, (d.have / d.total) * 100)}%` }} /></div> : null}
      <p className="prgText">{full && !d.label ? 'Модель скачана — загружаю в видеокарту…' : full && !d.unit ? `${label}: всё скачано (${num(d.total)}) — проверяю и раскладываю файлы…` : `${label}: ${num(d.have)}${d.total ? ` из ${num(d.total)}` : ''}${d.unit && d.unit !== 'sec' ? ` ${d.unit}` : ''}${d.total ? ` (${Math.floor((d.have / d.total) * 100)}%)` : ''}${d.speed > 0 ? ` · ${(d.speed / 1e6).toFixed(1)} МБ/с` : ''}${left}`}{d.idle >= 30 && !full ? <b className="aspBad" data-testid="ltt-dl-idle"> · нет движения {mmss(d.idle)}</b> : null}</p>
    </div>
  )
}
